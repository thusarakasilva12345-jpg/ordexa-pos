/**
 * Fix Tenant Isolation Script
 * This script diagnoses and fixes multi-tenant data issues
 */
require('dotenv').config();
const pg = require('pg');

const pool = new pg.Pool({
    host: process.env.DB_HOST,
    port: parseInt(process.env.DB_PORT || '5432'),
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
});

async function fixTenantIsolation() {
    const client = await pool.connect();

    try {
        console.log('\n' + '='.repeat(60));
        console.log('🔍 MULTI-TENANT DIAGNOSTIC & FIX TOOL');
        console.log('='.repeat(60));

        // 1. Get all companies
        console.log('\n📋 STEP 1: Companies in database');
        console.log('-'.repeat(40));
        const companies = await client.query(`
            SELECT id, name, email, subscription_status 
            FROM companies 
            ORDER BY name
        `);

        if (companies.rows.length === 0) {
            console.log('❌ No companies found! Creating default company...');
            const newCompany = await client.query(`
                INSERT INTO companies (name, email, subscription_status, subscription_plan)
                VALUES ('Default Company', 'admin@default.com', 'active', 'professional')
                RETURNING id, name
            `);
            companies.rows.push(newCompany.rows[0]);
            console.log(`✅ Created company: ${newCompany.rows[0].name} (${newCompany.rows[0].id})`);
        }

        companies.rows.forEach((c, i) => {
            console.log(`  ${i + 1}. ${c.name}`);
            console.log(`     ID: ${c.id}`);
            console.log(`     Status: ${c.subscription_status || 'N/A'}`);
        });

        // 2. Get all users and their company assignments
        console.log('\n📋 STEP 2: Users and their company assignments');
        console.log('-'.repeat(40));
        const users = await client.query(`
            SELECT u.id, u.username, u.full_name, u.role, u.company_id, c.name as company_name
            FROM users u
            LEFT JOIN companies c ON u.company_id = c.id
            ORDER BY u.username
        `);

        let usersWithoutCompany = [];
        users.rows.forEach(u => {
            const status = u.company_id ? '✅' : '⚠️';
            console.log(`  ${status} ${u.username.padEnd(20)} -> ${u.company_name || 'NO COMPANY ASSIGNED!'}`);
            if (!u.company_id) {
                usersWithoutCompany.push(u);
            }
        });

        // 3. Fix users without company
        if (usersWithoutCompany.length > 0) {
            console.log('\n🔧 STEP 3: Fixing users without company assignment');
            console.log('-'.repeat(40));

            // Use the first company as default
            const defaultCompany = companies.rows[0];

            for (const user of usersWithoutCompany) {
                console.log(`  Assigning ${user.username} to ${defaultCompany.name}...`);
                await client.query(
                    'UPDATE users SET company_id = $1 WHERE id = $2',
                    [defaultCompany.id, user.id]
                );
                console.log(`  ✅ Done`);
            }
        }

        // 4. Check transactions by tenant
        console.log('\n📋 STEP 4: Transactions by tenant');
        console.log('-'.repeat(40));
        const txnsByTenant = await client.query(`
            SELECT 
                tenant_id,
                COUNT(*) as count,
                CASE 
                    WHEN tenant_id IS NULL THEN 'NULL'
                    WHEN tenant_id = 'default' THEN 'default (orphaned)'
                    ELSE (SELECT name FROM companies WHERE id::text = tenant_id)
                END as company_name
            FROM transactions
            GROUP BY tenant_id
            ORDER BY count DESC
        `);

        txnsByTenant.rows.forEach(t => {
            const status = (t.tenant_id === 'default' || t.tenant_id === null) ? '⚠️' : '✅';
            console.log(`  ${status} ${(t.company_name || 'UNKNOWN').padEnd(30)} : ${t.count} transactions`);
        });

        // 5. Handle orphaned transactions - DELETE them instead of moving
        // (moving can cause unique constraint violations on transaction codes)
        const defaultTxns = await client.query(`
            SELECT id, code FROM transactions 
            WHERE tenant_id IS NULL OR tenant_id = 'default' OR tenant_id = ''
        `);

        if (defaultTxns.rows.length > 0) {
            console.log('\n🔧 STEP 5: Handling orphaned transactions');
            console.log('-'.repeat(40));
            console.log(`  Found ${defaultTxns.rows.length} orphaned transaction(s)`);

            // Delete related records first (foreign key constraints)
            for (const txn of defaultTxns.rows) {
                console.log(`  Deleting orphaned transaction: ${txn.code}...`);
                await client.query('DELETE FROM transaction_items WHERE transaction_id = $1', [txn.id]);
                await client.query('DELETE FROM cheques WHERE transaction_id = $1', [txn.id]);
                await client.query('DELETE FROM credit_purchases WHERE transaction_id = $1', [txn.id]);
                await client.query('DELETE FROM stock_movements WHERE transaction_id = $1', [txn.id]);
                await client.query('DELETE FROM transactions WHERE id = $1', [txn.id]);
            }

            console.log('  ✅ Orphaned transactions removed');
        }

        // 6. Summary
        console.log('\n' + '='.repeat(60));
        console.log('✅ FIX COMPLETE!');
        console.log('='.repeat(60));
        console.log('\n📌 Next steps:');
        console.log('   1. Refresh your browser and log in again');
        console.log('   2. Each user should now only see their company data');
        console.log('   3. If you have MULTIPLE companies, ensure each user');
        console.log('      has the correct company_id assigned\n');

    } catch (error) {
        console.error('\n❌ Error:', error.message);
        throw error;
    } finally {
        client.release();
        await pool.end();
    }
}

fixTenantIsolation()
    .then(() => process.exit(0))
    .catch(() => process.exit(1));
