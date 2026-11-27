
import { getDatabase } from './config/database';
import bcrypt from 'bcryptjs';

async function debugPostUsers() {
    const pool = getDatabase();
    try {
        console.log('--- Debugging POST /users logic ---');

        // 1. Get an admin user
        console.log('Fetching users...');
        const allUsers = await pool.query("SELECT id, username, role, company_id FROM users WHERE role IN ('admin', 'super_admin') LIMIT 5");
        console.log('Found admins:', allUsers.rows);

        const adminUser = allUsers.rows.find(u => u.username === 'kumar_admin') || allUsers.rows[0];

        if (!adminUser) {
            console.log('No admin users found.');
            return;
        }
        console.log('Testing with admin:', adminUser.username, 'Company ID:', adminUser.company_id);

        if (!adminUser.company_id) {
            console.error("❌ Admin has no company_id!");
            return;
        }

        // 2. CHECK USER LIMIT query
        console.log('\nRunning User Count Query...');
        const userCountRes = await pool.query(
            'SELECT COUNT(*) as count FROM users WHERE company_id = $1 AND is_super_admin = false',
            [adminUser.company_id]
        );
        const currentCount = parseInt(userCountRes.rows[0].count);
        console.log('Current User Count:', currentCount);

        console.log('\nRunning Max Users Query...');
        const companyRes = await pool.query(
            `SELECT max_users
             FROM companies
             WHERE id = $1`,
            [adminUser.company_id]
        );
        const maxUsers = companyRes.rows[0]?.max_users;
        console.log('Max Users:', maxUsers);

        if (currentCount >= (maxUsers || 5)) {
            console.log("Limit reached? Yes.");
        } else {
            console.log("Limit not reached.");
        }

        // 3. Perform Actual INSERT Test
        console.log('\nAttempting Actual INSERT...');
        const testUsername = `debug_user_${Date.now()}`;

        try {
            const result = await pool.query(
                `INSERT INTO users (
                    username, 
                    password_hash, 
                    full_name, 
                    email, 
                    role, 
                    active,
                    company_id,
                    is_super_admin,
                    created_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
                RETURNING id`,
                [
                    testUsername,
                    'hash_placeholder',
                    'Debug User',
                    null, // Testing null email
                    'user', // 'Cashier' maps to 'user'
                    true,
                    adminUser.company_id,
                    false
                ]
            );
            console.log('✅ INSERT Successful! ID:', result.rows[0].id);

            // Clean up
            await pool.query('DELETE FROM users WHERE id = $1', [result.rows[0].id]);
            console.log('✅ Cleaned up test user.');

        } catch (insertError: any) {
            console.error('❌ INSERT FAILED:', insertError.message);
            console.error('Detail:', insertError);
        }

    } catch (err: any) {
        console.error('Logic Failed!');
        console.error(err);
    } finally {
        await pool.end();
    }
}

debugPostUsers();
