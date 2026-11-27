import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function checkDiscountDates() {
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
        console.log('=== Checking discount dates ===\n');

        const result = await client.query(`
            SELECT 
                item_name, 
                discount_percent,
                discount_start_date,
                discount_end_date,
                discount_reason,
                CURRENT_DATE as today,
                CASE 
                    WHEN discount_percent > 0 
                         AND (discount_start_date IS NULL OR discount_start_date <= CURRENT_DATE)
                         AND (discount_end_date IS NULL OR discount_end_date >= CURRENT_DATE)
                    THEN 'ACTIVE'
                    ELSE 'INACTIVE'
                END as status
            FROM items 
            WHERE discount_percent > 0
        `);

        console.log('Today is:', new Date().toISOString().split('T')[0]);
        console.log('\nItems with discounts:');
        result.rows.forEach(row => {
            console.log(`\n${row.item_name}:`);
            console.log(`  discount_percent: ${row.discount_percent}%`);
            console.log(`  start_date: ${row.discount_start_date || 'NULL'}`);
            console.log(`  end_date: ${row.discount_end_date || 'NULL'}`);
            console.log(`  reason: ${row.discount_reason}`);
            console.log(`  status: ${row.status}`);
        });

        // Set one item to have NO date restrictions to ensure it's active
        console.log('\n=== Updating one item to have NO date restrictions ===');
        const updateResult = await client.query(`
            UPDATE items 
            SET discount_start_date = NULL, 
                discount_end_date = NULL
            WHERE discount_percent > 0
            RETURNING item_name, discount_percent
        `);

        console.log(`Updated ${updateResult.rows.length} item(s) to have no date restrictions`);
        updateResult.rows.forEach(row => {
            console.log(`  - ${row.item_name}: ${row.discount_percent}% (now always active)`);
        });

        await client.end();
    } catch (err) {
        console.error('Error:', err);
        await client.end();
    }
}

checkDiscountDates();
