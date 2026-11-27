import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function fixSequences() {
    console.log('Fixing sequences...');

    const client = new Client({
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '5432'),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
    });

    try {
        await client.connect();
        console.log('✅ Connected to DB');

        // Fix stock_batches sequence
        try {
            console.log('Fixing stock_batches_id_seq...');
            await client.query(`
                SELECT setval('stock_batches_id_seq', COALESCE((SELECT MAX(id) FROM stock_batches), 1));
            `);
            console.log('✅ Fixed stock_batches_id_seq');
        } catch (err: any) {
            console.error('❌ Failed to fix stock_batches:', err.message);
        }

        await client.end();
    } catch (err) {
        console.error('❌ Connection failed:', err);
    }
}

fixSequences();
