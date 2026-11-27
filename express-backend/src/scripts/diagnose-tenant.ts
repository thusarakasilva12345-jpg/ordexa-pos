/**
 * Diagnostic script to check tenant isolation
 * Run with: npx ts-node src/scripts/diagnose-tenant.ts
 */

import { getDatabase } from '../config/database';

async function diagnose() {
    const db = getDatabase();

    console.log('\n📊 TENANT ISOLATION DIAGNOSTIC\n');
    console.log('='.repeat(60));

    // 1. Check all companies
    console.log('\n1️⃣ Companies in database:');
    const companies = await db.query(`
        SELECT id, name, email, subscription_status 
        FROM companies 
        ORDER BY name
    `);
    console.table(companies.rows);

    // 2. Check users and their company assignments
    console.log('\n2️⃣ Users and their companies:');
    const users = await db.query(`
        SELECT u.id, u.username, u.full_name, u.role, u.company_id, c.name as company_name
        FROM users u
        LEFT JOIN companies c ON u.company_id = c.id
        ORDER BY c.name, u.username
    `);
    console.table(users.rows);

    // 3. Check transactions per tenant
    console.log('\n3️⃣ Transactions per tenant (company_id):');
    const txnPerTenant = await db.query(`
        SELECT 
            tenant_id,
            c.name as company_name,
            COUNT(*) as transaction_count,
            MIN(date_time)::date as first_transaction,
            MAX(date_time)::date as last_transaction
        FROM transactions t
        LEFT JOIN companies c ON t.tenant_id = c.id::text
        GROUP BY tenant_id, c.name
        ORDER BY transaction_count DESC
    `);
    console.table(txnPerTenant.rows);

    // 4. Check for transactions with NULL or 'default' tenant_id
    console.log('\n4️⃣ Transactions without proper tenant:');
    const orphanedTxns = await db.query(`
        SELECT COUNT(*) as count, tenant_id
        FROM transactions 
        WHERE tenant_id IS NULL OR tenant_id = 'default' OR tenant_id = ''
        GROUP BY tenant_id
    `);
    if (orphanedTxns.rows.length > 0) {
        console.log('⚠️ Found transactions without proper tenant_id:');
        console.table(orphanedTxns.rows);
    } else {
        console.log('✅ All transactions have proper tenant_id');
    }

    // 5. Check recent transactions to see which company they belong to
    console.log('\n5️⃣ Last 10 transactions (with company info):');
    const recentTxns = await db.query(`
        SELECT 
            t.code,
            t.type,
            t.amount,
            t.date_time::date as date,
            t.tenant_id,
            c.name as company_name,
            u.username as created_by
        FROM transactions t
        LEFT JOIN companies c ON t.tenant_id = c.id::text
        LEFT JOIN users u ON t.created_by::uuid = u.id
        ORDER BY t.date_time DESC
        LIMIT 10
    `);
    console.table(recentTxns.rows);

    console.log('\n' + '='.repeat(60));
    console.log('✅ Diagnostic complete\n');

    process.exit(0);
}

diagnose().catch(err => {
    console.error('❌ Diagnostic failed:', err);
    process.exit(1);
});
