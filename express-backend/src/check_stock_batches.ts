
import { getDatabase } from './config/database';

async function checkTable() {
    const pool = getDatabase();
    try {
        console.log('Checking stock_batches table...');
        const res = await pool.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'stock_batches';
        `);
        console.log('Columns:', res.rows);
    } catch (err) {
        console.error('Error:', err);
    } finally {
        process.exit();
    }
}

checkTable();
