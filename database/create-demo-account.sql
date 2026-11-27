-- =====================================================
-- MULTI-TENANT DEMO ACCOUNT SYSTEM
-- Creates isolated demo account with sample data
-- =====================================================

-- Step 1: Add tenant_id to users table
ALTER TABLE users ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) UNIQUE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS is_demo_account BOOLEAN DEFAULT false;

-- Update existing admin user to have tenant_id
UPDATE users SET tenant_id = 'main_account', is_demo_account = false WHERE username = 'admin';

-- Step 2: Create demo user account
-- Password: Demo@123 (hashed with bcrypt)
INSERT INTO users (username, password_hash, full_name, email, role, is_active, tenant_id, is_demo_account)
VALUES (
    'demo',
    '$2a$10$vK7L3h8jJHZ5qF4YZ5Z5ZeF5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z', -- Will be replaced
    'Demo Account',
    'demo@cafeflow.com',
    'admin',
    true,
    'demo_account',
    true
) ON CONFLICT (username) DO NOTHING;

-- =====================================================
-- Step 3: Add tenant_id to ALL data tables
-- =====================================================

-- Categories
ALTER TABLE categories ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_categories_tenant ON categories(tenant_id);

-- Items
ALTER TABLE items ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_items_tenant ON items(tenant_id);

-- Inventory Items
ALTER TABLE inventory_items ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_inventory_items_tenant ON inventory_items(tenant_id);

-- Batches
ALTER TABLE batches ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_batches_tenant ON batches(tenant_id);

-- Transactions
ALTER TABLE transactions ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_transactions_tenant ON transactions(tenant_id);

-- Transaction Items
ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_transaction_items_tenant ON transaction_items(tenant_id);

-- Expenses
ALTER TABLE expenses ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_expenses_tenant ON expenses(tenant_id);

-- Staff
ALTER TABLE staff ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_staff_tenant ON staff(tenant_id);

-- Staff Ledger
ALTER TABLE staff_ledger ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_staff_ledger_tenant ON staff_ledger(tenant_id);

-- Suppliers
ALTER TABLE suppliers ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_suppliers_tenant ON suppliers(tenant_id);

-- Purchases
ALTER TABLE purchases ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_purchases_tenant ON purchases(tenant_id);

-- Credit Purchases
ALTER TABLE credit_purchases ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_credit_purchases_tenant ON credit_purchases(tenant_id);

-- Cheques
ALTER TABLE cheques ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_cheques_tenant ON cheques(tenant_id);

-- Recipes
ALTER TABLE recipes ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_recipes_tenant ON recipes(tenant_id);

-- Recipe Items
ALTER TABLE recipe_items ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_recipe_items_tenant ON recipe_items(tenant_id);

-- Scopes
ALTER TABLE scopes ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_scopes_tenant ON scopes(tenant_id);

-- Scope Items
ALTER TABLE scope_items ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_scope_items_tenant ON scope_items(tenant_id);

-- Customers
ALTER TABLE customers ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_customers_tenant ON customers(tenant_id);

-- Short URLs
ALTER TABLE short_urls ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_short_urls_tenant ON short_urls(tenant_id);

-- Cash Balance
ALTER TABLE cash_balance ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_cash_balance_tenant ON cash_balance(tenant_id);

-- Item Ledger
ALTER TABLE item_ledger ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_item_ledger_tenant ON item_ledger(tenant_id);

-- Capital Accounts
ALTER TABLE capital_accounts ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_capital_accounts_tenant ON capital_accounts(tenant_id);

-- Capital Withdrawals
ALTER TABLE capital_withdrawals ADD COLUMN IF NOT EXISTS tenant_id VARCHAR(50) DEFAULT 'main_account';
CREATE INDEX IF NOT EXISTS idx_capital_withdrawals_tenant ON capital_withdrawals(tenant_id);

-- =====================================================
-- Step 4: Update existing main account data
-- =====================================================

UPDATE categories SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE items SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE inventory_items SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE batches SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE transactions SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE transaction_items SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE expenses SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE staff SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE staff_ledger SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE suppliers SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE purchases SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE credit_purchases SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE cheques SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE recipes SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE recipe_items SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE scopes SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE scope_items SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE customers SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE short_urls SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE cash_balance SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE item_ledger SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE capital_accounts SET tenant_id = 'main_account' WHERE tenant_id IS NULL;
UPDATE capital_withdrawals SET tenant_id = 'main_account' WHERE tenant_id IS NULL;

-- =====================================================
-- Step 5: Make tenant_id NOT NULL (after data migration)
-- =====================================================

ALTER TABLE categories ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE items ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE inventory_items ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE batches ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE transactions ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE transaction_items ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE expenses ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE staff ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE staff_ledger ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE suppliers ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE purchases ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE credit_purchases ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE cheques ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE recipes ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE recipe_items ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE scopes ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE scope_items ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE customers ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE short_urls ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE cash_balance ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE item_ledger ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE capital_accounts ALTER COLUMN tenant_id SET NOT NULL;
ALTER TABLE capital_withdrawals ALTER COLUMN tenant_id SET NOT NULL;

COMMENT ON COLUMN users.tenant_id IS 'Unique tenant identifier for data isolation';
COMMENT ON COLUMN users.is_demo_account IS 'Flag indicating if this is a demo account';

-- Verification query
SELECT username, tenant_id, is_demo_account, role FROM users;
