// Quick test to verify the API response includes discount fields
import { getDatabase } from './config/database';

async function testInventoryEndpoint() {
    console.log('Testing inventory items endpoint...\n');

    const db = getDatabase();

    // First, check ALL items with discounts (ignoring tenant)
    const discountedItems = await db.query(`
        SELECT 
            i.item_id,
            i.item_code,
            i.item_name,
            i.tenant_id,
            i.discount_percent,
            i.discount_reason
        FROM items i
        WHERE i.discount_percent > 0
    `);

    console.log(`ALL items with discounts in database: ${discountedItems.rows.length}`);
    discountedItems.rows.forEach(row => {
        console.log(`  - ${row.item_name} (tenant: ${row.tenant_id}): ${row.discount_percent}%`);
    });

    // Now check what tenants exist
    const tenants = await db.query(`SELECT DISTINCT tenant_id FROM items LIMIT 5`);
    console.log('\nTenants in items table:', tenants.rows.map(r => r.tenant_id).join(', '));

    // Now test with the first tenant
    if (tenants.rows.length > 0) {
        const tenant = tenants.rows[0].tenant_id;
        console.log(`\nQuerying items for tenant: ${tenant}`);

        const result = await db.query(`
            SELECT 
                i.item_id,
                i.item_code,
                i.item_name,
                COALESCE(i.discount_percent, 0) as discount_percent,
                i.discount_reason
            FROM items i
            WHERE i.tenant_id = $1
            AND i.active = true
            LIMIT 5
        `, [tenant]);

        console.log(`Sample items for ${tenant}:`);
        result.rows.forEach(row => {
            console.log(`  - ${row.item_name}: discount=${row.discount_percent} (${typeof row.discount_percent})`);
        });
    }
}

testInventoryEndpoint().catch(console.error);
