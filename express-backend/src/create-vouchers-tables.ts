import { Client } from 'pg';
import dotenv from 'dotenv';

dotenv.config();

async function createVouchersTables() {
    console.log('🎫 Creating Vouchers Tables...');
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

        // Create vouchers table
        console.log('📋 Creating vouchers table...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS vouchers (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                tenant_id UUID NOT NULL,
                voucher_code VARCHAR(50) NOT NULL,
                voucher_type VARCHAR(20) NOT NULL CHECK (voucher_type IN ('percentage', 'fixed_amount')),
                value DECIMAL(10,2) NOT NULL,
                min_purchase_amount DECIMAL(10,2),
                max_discount_amount DECIMAL(10,2),
                description TEXT,
                issuer_name VARCHAR(255) NOT NULL,
                issuer_contact VARCHAR(255),
                valid_from DATE NOT NULL DEFAULT CURRENT_DATE,
                valid_until DATE NOT NULL,
                usage_limit INTEGER,
                times_used INTEGER DEFAULT 0,
                status VARCHAR(20) DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'expired', 'fully_redeemed')),
                qr_code_data TEXT,
                barcode_data VARCHAR(100),
                notes TEXT,
                created_by INTEGER,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                UNIQUE(tenant_id, voucher_code)
            );
        `);
        console.log('   ✅ vouchers table created');

        // Create voucher_redemptions table
        console.log('📋 Creating voucher_redemptions table...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS voucher_redemptions (
                id SERIAL PRIMARY KEY,
                tenant_id UUID NOT NULL,
                voucher_id UUID NOT NULL REFERENCES vouchers(id) ON DELETE CASCADE,
                transaction_id UUID,
                discount_amount DECIMAL(10,2) NOT NULL,
                redeemed_by INTEGER,
                redeemed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `);
        console.log('   ✅ voucher_redemptions table created');

        // Create indexes for better performance
        console.log('📋 Creating indexes...');
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_vouchers_tenant ON vouchers(tenant_id);
            CREATE INDEX IF NOT EXISTS idx_vouchers_code ON vouchers(voucher_code);
            CREATE INDEX IF NOT EXISTS idx_vouchers_status ON vouchers(status);
            CREATE INDEX IF NOT EXISTS idx_vouchers_valid_until ON vouchers(valid_until);
            CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_tenant ON voucher_redemptions(tenant_id);
            CREATE INDEX IF NOT EXISTS idx_voucher_redemptions_voucher ON voucher_redemptions(voucher_id);
        `);
        console.log('   ✅ indexes created');

        // Verify tables
        console.log('\n📋 Verifying tables...');
        const vouchersColumns = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'vouchers'
            ORDER BY ordinal_position
        `);
        console.log('\n   vouchers table columns:');
        vouchersColumns.rows.forEach(row => {
            console.log(`      - ${row.column_name}: ${row.data_type}`);
        });

        const redemptionsColumns = await client.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'voucher_redemptions'
            ORDER BY ordinal_position
        `);
        console.log('\n   voucher_redemptions table columns:');
        redemptionsColumns.rows.forEach(row => {
            console.log(`      - ${row.column_name}: ${row.data_type}`);
        });

        console.log('\n=====================================');
        console.log('✅ VOUCHERS TABLES CREATED SUCCESSFULLY!');
        console.log('=====================================\n');

        await client.end();
    } catch (err: any) {
        console.error('❌ Migration failed:', err.message);
        await client.end();
        process.exit(1);
    }
}

createVouchersTables();
