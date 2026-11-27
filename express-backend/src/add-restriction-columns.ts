import { getDatabase } from './config/database';

async function run() {
    const db = getDatabase();
    const client = await db.connect();
    try {
        await client.query(`
      ALTER TABLE items 
      ADD COLUMN IF NOT EXISTS restrict_from_buying BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS restrict_from_selling BOOLEAN DEFAULT false;
    `);
        console.log('✅ Added restriction columns to items table');
    } catch (error) {
        console.error('❌ Failed to add columns:', error);
    } finally {
        client.release();
        process.exit();
    }
}

run();
