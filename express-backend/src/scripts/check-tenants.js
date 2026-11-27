require('dotenv').config();
const pg = require('pg');

const pool = new pg.Pool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
});

async function check() {
    const client = await pool.connect();

    console.log('\n=== USERS ===');
    const users = await client.query(`
        SELECT u.username, u.company_id, c.name as company_name 
        FROM users u 
        LEFT JOIN companies c ON u.company_id = c.id
        ORDER BY u.username
    `);
    users.rows.forEach(u => {
        console.log(`${(u.username || '').padEnd(20)} -> ${u.company_id || 'NULL'} (${u.company_name || 'No Company'})`);
    });

    console.log('\n=== TRANSACTIONS BY TENANT ===');
    const txns = await client.query(`
        SELECT tenant_id, COUNT(*) as count
        FROM transactions
        GROUP BY tenant_id
        ORDER BY count DESC
    `);
    txns.rows.forEach(t => {
        console.log(`Tenant ${t.tenant_id || 'NULL'}: ${t.count} transactions`);
    });

    client.release();
    await pool.end();
    process.exit(0);
}

check().catch(e => { console.error(e); process.exit(1); });
