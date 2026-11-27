
import { getDatabase } from './config/database';

async function fixStockBatches() {
    const pool = getDatabase();
    try {
        console.log('Checking stock_batches table schema...');

        // Check for batch_code
        const checkCode = await pool.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'stock_batches' AND column_name = 'batch_code'
        `);

        if (checkCode.rows.length === 0) {
            console.log('Adding missing column: batch_code');
            await pool.query(`ALTER TABLE stock_batches ADD COLUMN batch_code VARCHAR(100)`);
        } else {
            console.log('Column batch_code already exists.');
        }

        // Check for batch_number
        const checkNum = await pool.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'stock_batches' AND column_name = 'batch_number'
        `);

        if (checkNum.rows.length === 0) {
            console.log('Adding missing column: batch_number');
            await pool.query(`ALTER TABLE stock_batches ADD COLUMN batch_number VARCHAR(100)`);
        } else {
            console.log('Column batch_number already exists.');
        }

        console.log('✅ Schema fix completed.');

    } catch (err) {
        console.error('Error fixing schema:', err);
    } finally {
        process.exit();
    }
}

fixStockBatches();
