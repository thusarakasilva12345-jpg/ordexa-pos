// Test API endpoint to verify discount fields are returned
import express from 'express';
import { getDatabase } from './config/database';

async function testApiResponse() {
    console.log('Testing API response for discount fields...');

    const db = getDatabase();

    try {
        // Simulate what the GET /api/inventory/items endpoint returns
        const result = await db.query(`
            SELECT 
                i.item_id,
                i.item_code,
                i.item_name,
                i.selling_price,
                COALESCE(i.discount_percent, 0) as discount_percent,
                i.discount_start_date,
                i.discount_end_date,
                i.discount_reason
            FROM items i
            WHERE discount_percent > 0
            LIMIT 5
        `);

        console.log('\nItems with discounts from API query:');
        console.log(JSON.stringify(result.rows, null, 2));

        if (result.rows.length === 0) {
            console.log('No items with discount_percent > 0 found');

            // Check one raw item
            const raw = await db.query(`
                SELECT item_name, discount_percent, discount_reason 
                FROM items 
                LIMIT 3
            `);
            console.log('\nSample raw items:');
            console.log(JSON.stringify(raw.rows, null, 2));
        }

    } catch (err) {
        console.error('Error:', err);
    }
}

testApiResponse();
