import { Pool, PoolClient } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

let pool: Pool | null = null;
let connectionErrors = 0;
const MAX_RETRIES = 3;

export function getDatabase(): Pool {
    if (!pool) {
        console.log('🔌 Creating new database connection pool...');

        pool = new Pool({
            host: process.env.DB_HOST,
            port: parseInt(process.env.DB_PORT || '5432'),
            database: process.env.DB_NAME,
            user: process.env.DB_USER,
            password: process.env.DB_PASSWORD,
            ssl: process.env.DB_SSL === 'true' ? {
                rejectUnauthorized: false
            } : false,
            // Connection pool settings
            max: 10,                          // Maximum connections (reduced from 20)
            min: 2,                           // Minimum connections to keep alive
            idleTimeoutMillis: 60000,         // Close idle connections after 60s
            connectionTimeoutMillis: 10000,   // Timeout for new connections (10s)
            // Keep connections alive
            keepAlive: true,
            keepAliveInitialDelayMillis: 5000,
            // Statement timeout to prevent hung queries
            statement_timeout: 30000,
        });

        pool.on('connect', (client: PoolClient) => {
            console.log('✅ Database client connected');
            connectionErrors = 0; // Reset error count on successful connection
        });

        pool.on('error', (err) => {
            console.error('❌ Database pool error:', err.message);
            connectionErrors++;

            // If too many errors, reset pool completely
            if (connectionErrors >= MAX_RETRIES) {
                console.log('🔄 Too many errors, resetting connection pool...');
                pool?.end().catch(console.error);
                pool = null;
                connectionErrors = 0;
            }
        });

        pool.on('remove', () => {
            console.log('🔌 Database client removed from pool');
        });
    }

    return pool;
}

/**
 * Execute a query with automatic retry on connection errors
 */
export async function query(text: string, params?: any[]) {
    const db = getDatabase();

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            return await db.query(text, params);
        } catch (error: any) {
            const isConnectionError =
                error.code === 'ECONNRESET' ||
                error.code === 'ECONNREFUSED' ||
                error.code === 'ETIMEDOUT' ||
                error.message?.includes('Connection terminated') ||
                error.message?.includes('timeout');

            if (isConnectionError && attempt < MAX_RETRIES) {
                console.log(`⚠️ Connection error (attempt ${attempt}/${MAX_RETRIES}), retrying...`);

                // Reset pool on connection error
                pool?.end().catch(console.error);
                pool = null;

                // Wait before retry (exponential backoff)
                await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
                continue;
            }

            throw error;
        }
    }
}

/**
 * Health check - test database connection
 */
export async function checkDatabaseHealth(): Promise<boolean> {
    try {
        const db = getDatabase();
        await db.query('SELECT 1');
        return true;
    } catch (error) {
        console.error('Database health check failed:', error);
        return false;
    }
}

/**
 * Gracefully close the pool
 */
export async function closeDatabase(): Promise<void> {
    if (pool) {
        console.log('🔒 Closing database connection pool...');
        await pool.end();
        pool = null;
    }
}

