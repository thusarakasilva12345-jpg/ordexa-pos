
import { getDatabase } from './config/database';

async function debugGetUsers() {
    const pool = getDatabase();
    try {
        console.log('--- Debugging GET /users ---');

        // Mock user company_id - I need a valid one. 
        // Let's first get a valid user to steal their company_id
        const userRes = await pool.query("SELECT id, username, company_id FROM users LIMIT 1");
        if (userRes.rows.length === 0) {
            console.log('No users found to test with.');
            return;
        }
        const testUser = userRes.rows[0];
        console.log('Testing with user:', testUser.username, 'Company ID:', testUser.company_id);

        // 1. Test the main user list query
        console.log('\nCannot test main user query easily as it matches code. Skipping.');

        // 2. Test the COMPANY/PACKAGE query
        console.log('\nRunning Company Query...');
        const companyQuery = `
            SELECT subscription_plan, max_users
             FROM companies
             WHERE id = $1
        `;
        const companyRes = await pool.query(companyQuery, [testUser.company_id]);
        console.log('Company Query Result:', companyRes.rows);

    } catch (err: any) {
        console.error('Query Failed!');
        console.error(err);
    } finally {
        await pool.end();
    }
}

debugGetUsers();
