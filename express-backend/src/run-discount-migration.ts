import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function runDiscountMigration() {
    console.log('🚀 Starting Discount System Migration...');
    console.log('=====================================\n');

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

        // Step 1: Add discount columns to items table
        console.log('📦 Step 1: Adding discount columns to items table...');
        await client.query(`
            ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5, 2) DEFAULT 0;
            ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_start_date DATE;
            ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_end_date DATE;
            ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_reason VARCHAR(100);
        `);
        console.log('   ✅ items table updated\n');

        // Step 2: Add discount columns to stock_batches table
        console.log('📦 Step 2: Adding discount columns to stock_batches table...');
        await client.query(`
            ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5, 2) DEFAULT 0;
            ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_start_date DATE;
            ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_end_date DATE;
            ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_reason VARCHAR(100);
            ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS cost_price DECIMAL(10, 2);
        `);
        console.log('   ✅ stock_batches table updated\n');

        // Step 3: Add discount tracking to transaction_items
        console.log('📦 Step 3: Adding discount tracking to transaction_items table...');
        await client.query(`
            ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5, 2) DEFAULT 0;
            ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10, 2) DEFAULT 0;
            ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS original_price DECIMAL(10, 2);
            ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS batch_id INTEGER;
        `);
        console.log('   ✅ transaction_items table updated\n');

        // Step 4: Create indexes for performance
        console.log('📊 Step 4: Creating indexes for performance...');
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_items_discount ON items(discount_percent) WHERE discount_percent > 0;
            CREATE INDEX IF NOT EXISTS idx_items_discount_dates ON items(discount_start_date, discount_end_date);
            CREATE INDEX IF NOT EXISTS idx_batches_discount ON stock_batches(discount_percent) WHERE discount_percent > 0;
            CREATE INDEX IF NOT EXISTS idx_batches_discount_dates ON stock_batches(discount_start_date, discount_end_date);
        `);
        console.log('   ✅ Indexes created\n');

        // Step 5: Verify the changes
        console.log('🔍 Step 5: Verifying changes...');

        const itemsColumns = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'items' AND column_name LIKE 'discount%'
            ORDER BY column_name
        `);
        console.log('\n   items table discount columns:');
        itemsColumns.rows.forEach(row => {
            console.log(`   - ${row.column_name}: ${row.data_type}`);
        });

        const batchesColumns = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'stock_batches' AND column_name LIKE 'discount%'
            ORDER BY column_name
        `);
        console.log('\n   stock_batches table discount columns:');
        batchesColumns.rows.forEach(row => {
            console.log(`   - ${row.column_name}: ${row.data_type}`);
        });

        const txnColumns = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'transaction_items' AND column_name IN ('discount_percent', 'discount_amount', 'original_price', 'batch_id')
            ORDER BY column_name
        `);
        console.log('\n   transaction_items table discount columns:');
        txnColumns.rows.forEach(row => {
            console.log(`   - ${row.column_name}: ${row.data_type}`);
        });

        console.log('\n=====================================');
        console.log('✅ DISCOUNT SYSTEM MIGRATION COMPLETE!');
        console.log('=====================================\n');

        console.log('📝 Next steps:');
        console.log('   1. Update backend API to return discount fields');
        console.log('   2. To set a discount on an item, run:');
        console.log(`
   UPDATE items 
   SET discount_percent = 10, 
       discount_reason = 'Christmas Sale',
       discount_start_date = '2024-12-01',
       discount_end_date = '2024-12-31'
   WHERE item_code = 'YOUR_ITEM_CODE';
        `);

        await client.end();
    } catch (err) {
        console.error('❌ Migration failed:', err);
        await client.end();
        process.exit(1);
    }
}

runDiscountMigration();
