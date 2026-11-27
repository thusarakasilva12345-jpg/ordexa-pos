// Set discounts for items in ALL tenants
import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function setDiscountsForAllTenants() {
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
        console.log('Connected to database\n');

        // Get all tenants
        const tenants = await client.query(`SELECT DISTINCT tenant_id FROM items`);
        console.log(`Found ${tenants.rows.length} tenants`);

        for (const { tenant_id } of tenants.rows) {
            console.log(`\nProcessing tenant: ${tenant_id}`);

            // Set a 10% discount on first 2 active items for each tenant
            const updateResult = await client.query(`
                UPDATE items 
                SET 
                    discount_percent = CASE 
                        WHEN item_id IN (
                            SELECT item_id FROM items 
                            WHERE tenant_id = $1 AND active = true 
                            ORDER BY item_name LIMIT 1
                        ) THEN 10
                        WHEN item_id IN (
                            SELECT item_id FROM items 
                            WHERE tenant_id = $1 AND active = true 
                            ORDER BY item_name LIMIT 1 OFFSET 1
                        ) THEN 15
                        ELSE discount_percent
                    END,
                    discount_reason = CASE 
                        WHEN item_id IN (
                            SELECT item_id FROM items 
                            WHERE tenant_id = $1 AND active = true 
                            ORDER BY item_name LIMIT 2
                        ) THEN 'Auto Test Discount'
                        ELSE discount_reason
                    END,
                    discount_start_date = NULL,
                    discount_end_date = NULL
                WHERE tenant_id = $1
                AND item_id IN (
                    SELECT item_id FROM items 
                    WHERE tenant_id = $1 AND active = true 
                    ORDER BY item_name LIMIT 2
                )
                RETURNING item_name, discount_percent
            `, [tenant_id]);

            console.log(`  Updated ${updateResult.rows.length} items:`);
            updateResult.rows.forEach(row => {
                console.log(`    - ${row.item_name}: ${row.discount_percent}%`);
            });
        }

        // Verify all discounts
        console.log('\n=== All items with discounts ===');
        const allDiscounts = await client.query(`
            SELECT tenant_id, item_name, discount_percent, discount_reason
            FROM items WHERE discount_percent > 0
            ORDER BY tenant_id, item_name
        `);
        allDiscounts.rows.forEach(row => {
            console.log(`[${row.tenant_id.substring(0, 8)}...] ${row.item_name}: ${row.discount_percent}%`);
        });

        await client.end();
        console.log('\nDone!');
    } catch (err) {
        console.error('Error:', err);
        await client.end();
    }
}

setDiscountsForAllTenants();
