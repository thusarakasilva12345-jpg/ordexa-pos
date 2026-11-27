
import { getDatabase } from './config/database';

async function checkConstraints() {
    const pool = getDatabase();
    try {
        console.log('Checking transactions table constraints...');
        const res = await pool.query(`
            SELECT conname, pg_get_constraintdef(c.oid) as def
            FROM pg_constraint c
            JOIN pg_namespace n ON n.oid = c.connamespace
            WHERE conrelid = 'items'::regclass
            AND n.nspname = 'public';
        `);
        console.log('Constraints:', res.rows);
    } catch (err) {
        console.error('Error:', err);
    } finally {
        process.exit();
    }
}

checkConstraints();
