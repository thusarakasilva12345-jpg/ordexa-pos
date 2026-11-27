// Check user company_id and tenant_id mapping
import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function checkUserTenants() {
    const client = new Client({
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '5432'),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
    });

    try {
        await client.connect();
        console.log('=== Checking User Company IDs ===\n');

        // Get all users and their company_id
        const users = await client.query(`
            SELECT id, username, full_name, company_id, active, role
            FROM users 
            ORDER BY username
        `);

        console.log('All users:');
        users.rows.forEach(row => {
            console.log(`  ${row.username} (ID: ${row.id})`);
            console.log(`    company_id: ${row.company_id || 'NULL'}`);
            console.log(`    role: ${row.role}`);
            console.log(`    active: ${row.active}`);
        });

        // Get tenant IDs from items
        console.log('\n=== Tenant IDs in Items Table ===');
        const tenants = await client.query(`
            SELECT DISTINCT tenant_id, COUNT(*) as item_count
            FROM items 
            GROUP BY tenant_id
        `);
        tenants.rows.forEach(row => {
            console.log(`  Tenant: ${row.tenant_id} (${row.item_count} items)`);
        });

        // Check for mismatches
        console.log('\n=== Checking Matches ===');
        for (const user of users.rows) {
            const tenantMatch = tenants.rows.find(t => t.tenant_id === user.company_id);
            if (tenantMatch) {
                console.log(`✅ User ${user.username} company_id matches tenant with ${tenantMatch.item_count} items`);
            } else if (user.company_id) {
                console.log(`❌ User ${user.username} company_id "${user.company_id}" NOT FOUND in items!`);
            } else {
                console.log(`⚠️  User ${user.username} has NO company_id`);
            }
        }

        await client.end();
    } catch (err) {
        console.error('Error:', err);
        await client.end();
    }
}

checkUserTenants();
