// Test the full 1000 item query
import { getDatabase } from './config/database';

async function testFullQuery() {
    console.log('Testing full 1000 item query...\n');

    const db = getDatabase();

    const query = `
        SELECT 
            i.item_id,
            i.item_name,
            COALESCE(i.discount_percent, 0) as discount_percent,
            i.discount_reason
        FROM items i
        WHERE i.tenant_id = '96f9c9d6-3c19-42cf-850a-06816a4714b6'
        AND i.active = true
        ORDER BY i.item_name ASC
        LIMIT 1000
    `;

    try {
        const result = await db.query(query);

        console.log(`Total items: ${result.rows.length}`);

        const withDiscounts = result.rows.filter(r => parseFloat(r.discount_percent) > 0);
        console.log(`Items with discount_percent > 0: ${withDiscounts.length}`);
        withDiscounts.forEach(r => {
            console.log(`  - ${r.item_name}: ${r.discount_percent}%`);
        });

        // Check the raw JSON
        console.log('\nRaw JSON of first discounted item:');
        console.log(JSON.stringify(withDiscounts[0], null, 2));

    } catch (err) {
        console.error('Error:', err);
    }
}

testFullQuery();
