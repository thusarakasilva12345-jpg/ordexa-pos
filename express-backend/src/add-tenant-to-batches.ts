import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function fixTenantIdType() {
    console.log('🔧 Fixing tenant_id type in stock_batches');
    console.log('==========================================\n');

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

        // Check items.tenant_id data type
        console.log('📋 Checking items.tenant_id data type...');
        const itemsTenantType = await client.query(`
            SELECT data_type 
            FROM information_schema.columns 
            WHERE table_name = 'items' AND column_name = 'tenant_id'
        `);
        console.log(`   items.tenant_id is: ${itemsTenantType.rows[0]?.data_type || 'NOT FOUND'}\n`);

        // Check if stock_batches.tenant_id exists and its type
        console.log('📋 Checking stock_batches.tenant_id...');
        const batchesTenantType = await client.query(`
            SELECT data_type 
            FROM information_schema.columns 
            WHERE table_name = 'stock_batches' AND column_name = 'tenant_id'
        `);

        const batchesType = batchesTenantType.rows[0]?.data_type;
        console.log(`   stock_batches.tenant_id is: ${batchesType || 'NOT FOUND (needs to be added)'}\n`);

        // If already UUID but items is varchar, or needs to be created
        if (batchesType === 'uuid') {
            console.log('📋 Dropping and recreating column with correct type...');
            await client.query(`ALTER TABLE stock_batches DROP COLUMN IF EXISTS tenant_id`);
            console.log('   ✅ Dropped UUID column\n');
        }

        // Add tenant_id with matching type (character varying)
        console.log('📋 Adding tenant_id column as character varying...');
        await client.query(`
            ALTER TABLE stock_batches 
            ADD COLUMN IF NOT EXISTS tenant_id character varying(255)
        `);
        console.log('   ✅ Column added!\n');

        // Populate from items table
        console.log('📋 Populating tenant_id from items table...');
        const updateResult = await client.query(`
            UPDATE stock_batches sb
            SET tenant_id = i.tenant_id
            FROM items i
            WHERE sb.item_id = i.item_id
            AND (sb.tenant_id IS NULL OR sb.tenant_id = '')
        `);
        console.log(`   ✅ Updated ${updateResult.rowCount} batches\n`);

        // Create index
        console.log('📋 Creating index...');
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_stock_batches_tenant_id 
            ON stock_batches(tenant_id)
        `);
        console.log('   ✅ Index created!\n');

        // Final verification
        console.log('📋 Final verification:');
        const verification = await client.query(`
            SELECT 
                sb.tenant_id,
                COUNT(*) as batch_count
            FROM stock_batches sb
            WHERE sb.tenant_id IS NOT NULL
            GROUP BY sb.tenant_id
        `);

        console.log('\n   Batches per Tenant:');
        verification.rows.forEach(row => {
            console.log(`   - ${row.tenant_id}: ${row.batch_count} batches`);
        });

        // Check for nulls
        const nullCheck = await client.query(`
            SELECT COUNT(*) as count FROM stock_batches WHERE tenant_id IS NULL
        `);
        console.log(`\n   Batches with NULL tenant_id: ${nullCheck.rows[0].count}`);

        console.log('\n==========================================');
        console.log('✅ MIGRATION COMPLETE!');
        console.log('==========================================\n');

        await client.end();
    } catch (err) {
        console.error('❌ Migration failed:', err);
        await client.end();
        process.exit(1);
    }
}

fixTenantIdType();
