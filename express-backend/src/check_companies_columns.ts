
import { getDatabase } from './config/database';

async function checkSchema() {
    const pool = getDatabase();
    try {
        const res = await pool.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'companies';
        `);
        console.log('Class Columns:', res.rows);
    } catch (err) {
        console.error(err);
    } finally {
        await pool.end();
    }
}

checkSchema();
