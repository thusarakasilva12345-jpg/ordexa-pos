// Decode and verify a JWT token
import jwt from 'jsonwebtoken';
import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

// You can paste a token here to test, or we'll generate one
async function testToken() {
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

        // Get the admin user (On The Way Café)
        const result = await client.query(`
            SELECT id, username, role, company_id
            FROM users 
            WHERE username = 'admin'
        `);

        if (result.rows.length > 0) {
            const user = result.rows[0];
            console.log('Admin user:');
            console.log(`  ID: ${user.id}`);
            console.log(`  Username: ${user.username}`);
            console.log(`  Company ID: ${user.company_id}`);

            // Create a sample token like the auth would
            const JWT_SECRET = process.env.JWT_SECRET || 'your_super_secret_jwt_key_change_in_production';
            const token = jwt.sign(
                { userId: user.id, username: user.username, role: user.role },
                JWT_SECRET,
                { expiresIn: '24h' }
            );

            console.log('\nSample token (for testing):');
            console.log(token);

            // Decode to verify
            const decoded = jwt.verify(token, JWT_SECRET) as any;
            console.log('\nDecoded payload:');
            console.log(decoded);
        }

        await client.end();
    } catch (err) {
        console.error('Error:', err);
        await client.end();
    }
}

testToken();
