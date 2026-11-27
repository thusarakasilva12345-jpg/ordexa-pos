import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function checkDiscountColumns() {
    console.log('Checking discount columns in items table...');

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
        console.log('Connected!');

        const result = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'items' AND column_name LIKE 'discount%'
            ORDER BY column_name
        `);

        console.log('Discount columns in items table:');
        result.rows.forEach(row => {
            console.log(`  - ${row.column_name}: ${row.data_type}`);
        });

        if (result.rows.length === 0) {
            console.log('  NO DISCOUNT COLUMNS FOUND! Migration not run.');
        }

        await client.end();
    } catch (err) {
        console.error('Error:', err);
        await client.end();
        process.exit(1);
    }
}

checkDiscountColumns();
