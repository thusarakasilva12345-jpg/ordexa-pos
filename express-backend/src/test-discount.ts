import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function testDiscount() {
    console.log('🧪 Testing Discount System...\n');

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
        console.log('✅ Connected to database\n');

        // Get first 3 active items
        const itemsResult = await client.query(`
            SELECT item_id, item_code, item_name, selling_price, discount_percent
            FROM items 
            WHERE active = true 
            ORDER BY item_name 
            LIMIT 3
        `);

        if (itemsResult.rows.length === 0) {
            console.log('❌ No items found in database');
            await client.end();
            return;
        }

        console.log('📦 Found items to apply discount:');
        itemsResult.rows.forEach(item => {
            console.log(`   - ${item.item_name} (${item.item_code}) - Rs. ${item.selling_price}`);
        });

        // Apply a test discount to first item
        const testItem = itemsResult.rows[0];
        console.log(`\n🏷️  Applying 10% discount to: ${testItem.item_name}`);

        await client.query(`
            UPDATE items 
            SET discount_percent = 10,
                discount_reason = 'Test Discount - 10% OFF',
                discount_start_date = CURRENT_DATE,
                discount_end_date = CURRENT_DATE + INTERVAL '30 days'
            WHERE item_id = $1
        `, [testItem.item_id]);

        console.log('   ✅ Discount applied!\n');

        // Verify the discount
        const verifyResult = await client.query(`
            SELECT 
                item_id, 
                item_code, 
                item_name, 
                selling_price,
                discount_percent,
                discount_reason,
                discount_start_date,
                discount_end_date,
                ROUND(selling_price * (1 - discount_percent / 100), 2) as discounted_price
            FROM items 
            WHERE item_id = $1
        `, [testItem.item_id]);

        const updatedItem = verifyResult.rows[0];
        console.log('📊 Verification:');
        console.log(`   Item: ${updatedItem.item_name}`);
        console.log(`   Original Price: Rs. ${updatedItem.selling_price}`);
        console.log(`   Discount: ${updatedItem.discount_percent}%`);
        console.log(`   Discounted Price: Rs. ${updatedItem.discounted_price}`);
        console.log(`   Reason: ${updatedItem.discount_reason}`);
        console.log(`   Valid: ${updatedItem.discount_start_date} to ${updatedItem.discount_end_date}`);

        console.log('\n=====================================');
        console.log('✅ DISCOUNT TEST COMPLETE!');
        console.log('=====================================\n');
        console.log('🔄 Refresh the selling page to see the discount badge!');

        await client.end();
    } catch (err) {
        console.error('❌ Test failed:', err);
        await client.end();
        process.exit(1);
    }
}

testDiscount();
