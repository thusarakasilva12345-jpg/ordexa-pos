
import { getDatabase } from '../config/database';

async function addMaxUsersColumn() {
    const pool = getDatabase();
    try {
        console.log('Adding max_users column to packages table...');
        await pool.query(`
            ALTER TABLE packages 
            ADD COLUMN IF NOT EXISTS max_users INTEGER DEFAULT 5;
        `);
        console.log('✅ max_users column added successfully.');
    } catch (e) {
        console.error('❌ Error adding column:', e);
    }
}

addMaxUsersColumn();
