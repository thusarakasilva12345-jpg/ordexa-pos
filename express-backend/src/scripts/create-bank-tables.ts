import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function createBankTables() {
    console.log('🏦 Creating Bank Tables...');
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

        // Create bank_accounts table
        console.log('📋 Creating bank_accounts table...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS bank_accounts (
                account_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                tenant_id UUID NOT NULL,
                account_holder_name VARCHAR(255) NOT NULL,
                account_number VARCHAR(100) NOT NULL,
                bank_name VARCHAR(100) NOT NULL,
                branch VARCHAR(100),
                account_type VARCHAR(50) DEFAULT 'Savings',
                current_balance DECIMAL(15, 2) DEFAULT 0,
                ifsc_code VARCHAR(50),
                swift_code VARCHAR(50),
                notes TEXT,
                is_card_machine_linked BOOLEAN DEFAULT false,
                card_commission_percentage DECIMAL(5, 2) DEFAULT 0,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
                updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `);
        console.log('   ✅ bank_accounts table created');

        // Create bank_deposits table
        console.log('📋 Creating bank_deposits table...');
        await client.query(`
            CREATE TABLE IF NOT EXISTS bank_deposits (
                id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                tenant_id UUID NOT NULL,
                bank_account_id UUID NOT NULL REFERENCES bank_accounts(account_id),
                deposit_date DATE NOT NULL,
                amount DECIMAL(15, 2) NOT NULL,
                deposit_type VARCHAR(50) NOT NULL, -- 'Cash', 'ChequeReceived', 'ChequeGiven'
                reason TEXT,
                cheque_ids JSONB, -- Array of cheque IDs
                created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
            );
        `);
        console.log('   ✅ bank_deposits table created');

        // Create indexes
        console.log('📋 Creating indexes...');
        await client.query(`
            CREATE INDEX IF NOT EXISTS idx_bank_accounts_tenant ON bank_accounts(tenant_id);
            CREATE INDEX IF NOT EXISTS idx_bank_deposits_tenant ON bank_deposits(tenant_id);
            CREATE INDEX IF NOT EXISTS idx_bank_deposits_account ON bank_deposits(bank_account_id);
        `);
        console.log('   ✅ indexes created');

        console.log('\n=====================================');
        console.log('✅ BANK TABLES CREATED SUCCESSFULLY!');
        console.log('=====================================\n');

        await client.end();
    } catch (err: any) {
        console.error('❌ Migration failed:', err.message);
        await client.end();
        process.exit(1);
    }
}

createBankTables();
