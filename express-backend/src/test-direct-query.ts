// Direct test of the API endpoint logic
import { getDatabase } from './config/database';

async function testDirectQuery() {
    console.log('Testing direct inventory query...\n');

    const db = getDatabase();

    // The exact query from inventoryRoutes.ts line 125+
    const query = `
        SELECT 
            i.item_id,
            i.item_code,
            i.barcode,
            i.item_name,
            i.unit,
            i.company,
            i.buying_price,
            i.selling_price,
            i.current_stock,
            i.reorder_level,
            i.expire_date,
            i.description,
            i.active,
            i.item_type,
            i.is_transfer_source,
            i.is_transfer_created,
            i.linked_item_id,
            i.conversion_ratio,
            i.can_sell_by_scoop,
            i.can_sell_direct,
            i.scoop_price,
            i.container_price,
            i.container_size,
            i.package_size,
            i.restrict_from_buying,
            i.restrict_from_selling,
            COALESCE(i.discount_percent, 0) as discount_percent,
            i.discount_start_date,
            i.discount_end_date,
            i.discount_reason,
            c.name as category_name,
            c.id as category_id,
            s.name as supplier_name,
            s.supplier_id
        FROM items i
        LEFT JOIN categories c ON i.category_id = c.id
        LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
        WHERE i.tenant_id = '96f9c9d6-3c19-42cf-850a-06816a4714b6'
        ORDER BY i.item_name ASC
        LIMIT 10
    `;

    try {
        const result = await db.query(query);

        console.log(`Got ${result.rows.length} items`);
        console.log('\nFirst 5 items with their discount_percent:');
        result.rows.slice(0, 5).forEach((row, i) => {
            console.log(`  ${i + 1}. ${row.item_name}`);
            console.log(`     discount_percent: ${row.discount_percent} (type: ${typeof row.discount_percent})`);
            console.log(`     discount_reason: ${row.discount_reason || 'null'}`);
        });

        const withDiscounts = result.rows.filter(r => parseFloat(r.discount_percent) > 0);
        console.log(`\nItems with discount_percent > 0: ${withDiscounts.length}`);
        withDiscounts.forEach(r => {
            console.log(`  - ${r.item_name}: ${r.discount_percent}%`);
        });

    } catch (err) {
        console.error('Error:', err);
    }
}

testDirectQuery();
