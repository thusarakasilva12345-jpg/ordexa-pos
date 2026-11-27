
import { getDatabase } from './config/database';

async function checkSchema() {
    const pool = getDatabase();
    try {
        const res = await pool.query(`
            SELECT column_name, data_type, is_nullable, column_default
            FROM information_schema.columns
            WHERE table_name = 'packages';
        `);
        console.log(res.rows);
    } catch (e) {
        console.error(e);
    }
}

checkSchema();
