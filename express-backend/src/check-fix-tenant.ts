// Check tenant IDs and their names
import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function checkTenants() {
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

        // Check users/tenants
        const tenants = await client.query(`
            SELECT DISTINCT 
                i.tenant_id, 
                COUNT(*) as item_count,
                SUM(CASE WHEN i.discount_percent > 0 THEN 1 ELSE 0 END) as discounted_count
            FROM items i 
            GROUP BY i.tenant_id
        `);

        console.log('Tenant Summary:');
        tenants.rows.forEach(row => {
            console.log(`  Tenant ${row.tenant_id}: ${row.item_count} items, ${row.discounted_count} with discounts`);
        });

        // Check which tenant has 105 items (matching screenshot)
        const tenant105 = tenants.rows.find(r => parseInt(r.item_count) === 105);
        if (tenant105) {
            console.log(`\nTenant with 105 items: ${tenant105.tenant_id}`);
            console.log(`This tenant has ${tenant105.discounted_count} discounted items`);

            // Show discounted items for this tenant
            const discounted = await client.query(`
                SELECT item_name, discount_percent, discount_reason 
                FROM items 
                WHERE tenant_id = $1 AND discount_percent > 0
            `, [tenant105.tenant_id]);

            if (discounted.rows.length > 0) {
                console.log('\nDiscounted items for this tenant:');
                discounted.rows.forEach(r => console.log(`  - ${r.item_name}: ${r.discount_percent}%`));
            } else {
                console.log('\n⚠️ NO DISCOUNTED ITEMS FOR THIS TENANT!');

                // Set some discounts
                console.log('\nSetting discounts for first 3 items...');
                const setDiscount = await client.query(`
                    UPDATE items 
                    SET discount_percent = 15, 
                        discount_reason = 'Test Discount',
                        discount_start_date = NULL,
                        discount_end_date = NULL
                    WHERE tenant_id = $1 
                    AND active = true
                    AND item_id IN (
                        SELECT item_id FROM items 
                        WHERE tenant_id = $1 AND active = true 
                        LIMIT 3
                    )
                    RETURNING item_name, discount_percent
                `, [tenant105.tenant_id]);

                console.log(`Set discounts for ${setDiscount.rows.length} items:`);
                setDiscount.rows.forEach(r => console.log(`  ✓ ${r.item_name}: ${r.discount_percent}%`));
            }
        }

        await client.end();
    } catch (err) {
        console.error('Error:', err);
        await client.end();
    }
}

checkTenants();
