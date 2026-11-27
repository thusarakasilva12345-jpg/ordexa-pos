import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function diagnoseDiscountSystem() {
    console.log('===============================================');
    console.log('🔍 DISCOUNT SYSTEM DIAGNOSTIC');
    console.log('===============================================\n');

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
        console.log('✅ Connected to PostgreSQL database\n');

        // Step 1: Check if discount columns exist in items table
        console.log('📋 STEP 1: Checking discount columns in ITEMS table...');
        const itemsCols = await client.query(`
            SELECT column_name, data_type, column_default
            FROM information_schema.columns 
            WHERE table_name = 'items' 
            AND column_name IN ('discount_percent', 'discount_start_date', 'discount_end_date', 'discount_reason')
            ORDER BY column_name
        `);

        if (itemsCols.rows.length === 0) {
            console.log('   ❌ NO discount columns found in items table!');
            console.log('   🔧 FIX: Run the migration script to add columns');
        } else {
            console.log('   ✅ Found discount columns:');
            itemsCols.rows.forEach(row => {
                console.log(`      - ${row.column_name}: ${row.data_type} (default: ${row.column_default || 'null'})`);
            });
        }
        console.log('');

        // Step 2: Check if discount columns exist in stock_batches table
        console.log('📋 STEP 2: Checking discount columns in STOCK_BATCHES table...');
        const batchCols = await client.query(`
            SELECT column_name, data_type, column_default
            FROM information_schema.columns 
            WHERE table_name = 'stock_batches' 
            AND column_name IN ('discount_percent', 'discount_start_date', 'discount_end_date', 'discount_reason', 'cost_price')
            ORDER BY column_name
        `);

        if (batchCols.rows.length === 0) {
            console.log('   ❌ NO discount columns found in stock_batches table!');
            console.log('   🔧 FIX: Run the migration script to add columns');
        } else {
            console.log('   ✅ Found discount columns:');
            batchCols.rows.forEach(row => {
                console.log(`      - ${row.column_name}: ${row.data_type} (default: ${row.column_default || 'null'})`);
            });
        }
        console.log('');

        // Step 3: Check for any items with discounts
        console.log('📋 STEP 3: Checking for items WITH discounts...');
        const discountedItems = await client.query(`
            SELECT item_id, item_code, item_name, discount_percent, discount_reason, 
                   discount_start_date, discount_end_date
            FROM items 
            WHERE discount_percent IS NOT NULL AND discount_percent > 0
            LIMIT 10
        `);

        if (discountedItems.rows.length === 0) {
            console.log('   ⚠️  No items have discounts set currently');
        } else {
            console.log(`   ✅ Found ${discountedItems.rows.length} items with discounts:`);
            discountedItems.rows.forEach(row => {
                console.log(`      - ${row.item_name}: ${row.discount_percent}% (${row.discount_reason || 'no reason'})`);
            });
        }
        console.log('');

        // Step 4: Check for any batches with discounts
        console.log('📋 STEP 4: Checking for batches WITH discounts...');
        const discountedBatches = await client.query(`
            SELECT sb.id, sb.batch_code, i.item_name, sb.discount_percent, sb.discount_reason
            FROM stock_batches sb
            JOIN items i ON sb.item_id = i.item_id
            WHERE sb.discount_percent IS NOT NULL AND sb.discount_percent > 0
            LIMIT 10
        `);

        if (discountedBatches.rows.length === 0) {
            console.log('   ⚠️  No batches have discounts set currently');
        } else {
            console.log(`   ✅ Found ${discountedBatches.rows.length} batches with discounts:`);
            discountedBatches.rows.forEach(row => {
                console.log(`      - ${row.item_name} (${row.batch_code}): ${row.discount_percent}%`);
            });
        }
        console.log('');

        // Step 5: Test updating a discount
        console.log('📋 STEP 5: Testing discount UPDATE...');
        const testItem = await client.query(`
            SELECT item_id, item_name, discount_percent 
            FROM items 
            WHERE active = true
            LIMIT 1
        `);

        if (testItem.rows.length > 0) {
            const item = testItem.rows[0];
            console.log(`   Testing with item: ${item.item_name} (current discount: ${item.discount_percent || 0}%)`);

            // Try to update discount
            const updateResult = await client.query(`
                UPDATE items 
                SET discount_percent = 15, 
                    discount_reason = 'Test Discount',
                    discount_start_date = CURRENT_DATE,
                    discount_end_date = CURRENT_DATE + INTERVAL '7 days'
                WHERE item_id = $1
                RETURNING discount_percent, discount_reason, discount_start_date, discount_end_date
            `, [item.item_id]);

            if (updateResult.rows.length > 0) {
                console.log('   ✅ UPDATE SUCCESSFUL!');
                console.log(`      - discount_percent: ${updateResult.rows[0].discount_percent}`);
                console.log(`      - discount_reason: ${updateResult.rows[0].discount_reason}`);
                console.log(`      - discount_start_date: ${updateResult.rows[0].discount_start_date}`);
                console.log(`      - discount_end_date: ${updateResult.rows[0].discount_end_date}`);

                // Verify it was saved
                const verify = await client.query(`
                    SELECT discount_percent, discount_reason 
                    FROM items 
                    WHERE item_id = $1
                `, [item.item_id]);

                if (verify.rows[0].discount_percent === 15) {
                    console.log('   ✅ VERIFICATION: Discount persisted correctly in database!');
                } else {
                    console.log('   ❌ VERIFICATION FAILED: Discount not saved!');
                }
            } else {
                console.log('   ❌ UPDATE FAILED - no rows returned');
            }
        }
        console.log('');

        // Step 6: Summary
        console.log('===============================================');
        console.log('📊 SUMMARY');
        console.log('===============================================');

        const hasItemCols = itemsCols.rows.length >= 4;
        const hasBatchCols = batchCols.rows.length >= 4;

        if (hasItemCols && hasBatchCols) {
            console.log('✅ Database columns: OK');
        } else {
            console.log('❌ Database columns: MISSING - Run migration!');
        }

        if (discountedItems.rows.length > 0 || testItem.rows.length > 0) {
            console.log('✅ Database can store discounts: OK');
        }

        console.log('\n📌 If discounts are not showing in the frontend:');
        console.log('   1. Check browser console for errors');
        console.log('   2. Verify the API is returning discount fields');
        console.log('   3. Hard refresh the page (Ctrl+Shift+R)\n');

        await client.end();

    } catch (err) {
        console.error('❌ Database error:', err);
        await client.end();
        process.exit(1);
    }
}

diagnoseDiscountSystem();
