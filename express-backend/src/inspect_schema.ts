
import { getDatabase } from './config/database';

async function checkSchema() {
    const pool = getDatabase();
    try {
        console.log('--- Tables ---');
        const tables = await pool.query(`
            SELECT table_name 
            FROM information_schema.tables 
            WHERE table_schema = 'public'
        `);
        console.log(tables.rows.map(r => r.table_name));

        console.log('\n--- Companies Columns ---');
        const companies = await pool.query(`
            SELECT column_name, data_type 
            FROM information_schema.columns 
            WHERE table_name = 'companies'
        `);
        console.log(companies.rows);

        const subscriptionsExists = tables.rows.find(r => r.table_name === 'subscriptions');
        if (subscriptionsExists) {
            console.log('\n--- Subscriptions Columns ---');
            const subscriptions = await pool.query(`
                SELECT column_name, data_type 
                FROM information_schema.columns 
                WHERE table_name = 'subscriptions'
            `);
            console.log(subscriptions.rows);
        }

    } catch (err) {
        console.error(err);
    } finally {
        await pool.end();
    }
}

checkSchema();
