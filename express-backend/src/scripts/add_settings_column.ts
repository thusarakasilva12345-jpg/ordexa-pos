
import { getDatabase } from '../config/database';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

async function addSettingsColumn() {
    const db = getDatabase();

    try {
        console.log('🔄 Checking companies table for settings column...');

        // Check if column exists
        const checkResult = await db.query(`
            SELECT column_name 
            FROM information_schema.columns 
            WHERE table_name = 'companies' AND column_name = 'settings'
        `);

        if (checkResult.rows.length === 0) {
            console.log('➕ Adding settings column to companies table...');
            await db.query(`
                ALTER TABLE companies 
                ADD COLUMN settings JSONB DEFAULT '{}'::jsonb
            `);
            console.log('✅ Settings column added successfully');
        } else {
            console.log('ℹ️ Settings column already exists');
        }

    } catch (error) {
        console.error('❌ Error adding settings column:', error);
    } finally {
        process.exit();
    }
}

addSettingsColumn();
