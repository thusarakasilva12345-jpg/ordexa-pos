
import { getDatabase } from './config/database';

async function fixConstraints() {
    const pool = getDatabase();
    try {
        console.log('Fixing constraints on transactions table...');

        // 1. Drop the global unique constraint if it exists
        try {
            await pool.query('ALTER TABLE transactions DROP CONSTRAINT IF EXISTS transactions_code_key');
            console.log('Dropped transactions_code_key');
        } catch (e) {
            console.log('transactions_code_key might not exist or error:', e);
        }

        // 2. Add the composite unique constraint (code + tenant_id)
        // Check if it already exists first
        const check = await pool.query(`
            SELECT 1 FROM pg_constraint WHERE conname = 'transactions_code_tenant_key'
        `);

        if (check.rows.length === 0) {
            await pool.query('ALTER TABLE transactions ADD CONSTRAINT transactions_code_tenant_key UNIQUE (code, tenant_id)');
            console.log('Added transactions_code_tenant_key');
        } else {
            console.log('transactions_code_tenant_key already exists');
        }

        console.log('✅ Constraints updated successfully.');

    } catch (err) {
        console.error('Error fixing constraints:', err);
    } finally {
        process.exit();
    }
}

fixConstraints();
