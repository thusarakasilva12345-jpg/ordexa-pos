-- PostgreSQL Database Schema for Cafe Flow Viz
-- This schema supports the complete POS, inventory, and financial management system
-- SAFE VERSION: Uses IF NOT EXISTS to prevent data loss on re-run

-- ============================================
-- CATEGORIES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('product', 'expense')),
    description TEXT,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster lookups (use IF NOT EXISTS)
CREATE INDEX IF NOT EXISTS idx_categories_type ON categories(type);
CREATE INDEX IF NOT EXISTS idx_categories_name ON categories(name);

-- ============================================
-- SUPPLIERS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS suppliers (
    supplier_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(200) NOT NULL,
    phone VARCHAR(20),
    email VARCHAR(100),
    address TEXT,
    contact_person VARCHAR(100),
    notes TEXT,
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for faster lookups
CREATE INDEX IF NOT EXISTS idx_suppliers_active ON suppliers(active);
CREATE INDEX IF NOT EXISTS idx_suppliers_name ON suppliers(name);

-- ============================================
-- ITEMS TABLE (Inventory/Products)
-- ============================================
CREATE TABLE IF NOT EXISTS items (
    item_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_code VARCHAR(50) NOT NULL UNIQUE,
    barcode VARCHAR(100),
    item_name VARCHAR(200) NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    unit VARCHAR(20) NOT NULL,
    company VARCHAR(100),
    supplier_id UUID REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
    buying_price DECIMAL(10, 2) NOT NULL,
    selling_price DECIMAL(10, 2) NOT NULL,
    current_stock DECIMAL(10, 3) DEFAULT 0,
    reorder_level DECIMAL(10, 3),
    expire_date DATE,
    description TEXT,
    image_url TEXT,
    active BOOLEAN DEFAULT true,
    is_recipe_item BOOLEAN DEFAULT false,
    recipe_id UUID,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_items_active ON items(active);
CREATE INDEX IF NOT EXISTS idx_items_category ON items(category_id);
CREATE INDEX IF NOT EXISTS idx_items_supplier ON items(supplier_id);
CREATE INDEX IF NOT EXISTS idx_items_barcode ON items(barcode);
CREATE INDEX IF NOT EXISTS idx_items_expire_date ON items(expire_date);
CREATE INDEX IF NOT EXISTS idx_items_stock ON items(current_stock);

-- ============================================
-- RECIPES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS recipes (
    recipe_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_code VARCHAR(50) NOT NULL UNIQUE,
    recipe_name VARCHAR(200) NOT NULL,
    description TEXT,
    total_cost DECIMAL(10, 2) DEFAULT 0,
    selling_price DECIMAL(10, 2),
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    unit VARCHAR(20),
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- RECIPE INGREDIENTS TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS recipe_ingredients (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    recipe_id UUID REFERENCES recipes(recipe_id) ON DELETE CASCADE,
    item_id UUID REFERENCES items(item_id) ON DELETE CASCADE,
    quantity DECIMAL(10, 3) NOT NULL,
    unit VARCHAR(20) NOT NULL,
    cost_per_unit DECIMAL(10, 2),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe ON recipe_ingredients(recipe_id);
CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_item ON recipe_ingredients(item_id);

-- ============================================
-- TRANSACTIONS TABLE (All sales, purchases, expenses)
-- ============================================
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL UNIQUE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('Selling', 'Buying', 'Expense')),
    payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('Cash', 'Card', 'QR', 'Cheque', 'Credit', 'Bank Transfer')),
    date_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    amount DECIMAL(12, 2) NOT NULL,
    supplier_id UUID REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
    customer_name VARCHAR(200),
    customer_phone VARCHAR(20),
    card_txn_no VARCHAR(100),
    qr_ref VARCHAR(100),
    notes TEXT,
    invoice_discount_type VARCHAR(10),
    invoice_discount_value DECIMAL(10, 2),
    created_by VARCHAR(100),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);
CREATE INDEX IF NOT EXISTS idx_transactions_payment_method ON transactions(payment_method);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date_time);
CREATE INDEX IF NOT EXISTS idx_transactions_code ON transactions(code);
CREATE INDEX IF NOT EXISTS idx_transactions_supplier ON transactions(supplier_id);

-- ============================================
-- TRANSACTION ITEMS TABLE (Line items)
-- ============================================
CREATE TABLE IF NOT EXISTS transaction_items (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
    item_id UUID REFERENCES items(item_id) ON DELETE SET NULL,
    item_code VARCHAR(50),
    item_name VARCHAR(200) NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    unit_price_or_cost DECIMAL(10, 2) NOT NULL,
    quantity DECIMAL(10, 3) NOT NULL,
    unit VARCHAR(20),
    line_total DECIMAL(12, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transaction_items_txn ON transaction_items(transaction_id);
CREATE INDEX IF NOT EXISTS idx_transaction_items_item ON transaction_items(item_id);
CREATE INDEX IF NOT EXISTS idx_transaction_items_category ON transaction_items(category_id);

-- ============================================
-- CHEQUES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS cheques (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cheque_no VARCHAR(50) NOT NULL,
    bank VARCHAR(100) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Pending', 'Cleared', 'Bounced', 'Cancelled')),
    type VARCHAR(20) NOT NULL CHECK (type IN ('Received', 'Issued')),
    party_name VARCHAR(200),
    transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    notes TEXT,
    cleared_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_cheques_status ON cheques(status);
CREATE INDEX IF NOT EXISTS idx_cheques_type ON cheques(type);
CREATE INDEX IF NOT EXISTS idx_cheques_due_date ON cheques(due_date);
CREATE INDEX IF NOT EXISTS idx_cheques_transaction ON cheques(transaction_id);

-- ============================================
-- CREDIT PURCHASES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS credit_purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
    customer_name VARCHAR(200) NOT NULL,
    customer_phone VARCHAR(20),
    due_date DATE NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    paid_amount DECIMAL(12, 2) DEFAULT 0,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Pending', 'PartialPaid', 'FullyPaid', 'Overdue')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_credit_purchases_status ON credit_purchases(status);
CREATE INDEX IF NOT EXISTS idx_credit_purchases_due_date ON credit_purchases(due_date);
CREATE INDEX IF NOT EXISTS idx_credit_purchases_transaction ON credit_purchases(transaction_id);

-- ============================================
-- EXPENSES TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_date DATE NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    description VARCHAR(500) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('Cash', 'Card', 'QR', 'Cheque', 'Credit', 'Bank Transfer')),
    status VARCHAR(20) NOT NULL CHECK (status IN ('Paid', 'Pending')),
    paid_to VARCHAR(200),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_date ON expenses(expense_date);
CREATE INDEX IF NOT EXISTS idx_expenses_category ON expenses(category_id);
CREATE INDEX IF NOT EXISTS idx_expenses_status ON expenses(status);

-- ============================================
-- STAFF TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS staff (
    staff_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_code VARCHAR(50) NOT NULL UNIQUE,
    full_name VARCHAR(200) NOT NULL,
    nic VARCHAR(20),
    phone VARCHAR(20),
    email VARCHAR(100),
    address TEXT,
    position VARCHAR(100),
    department VARCHAR(100),
    hire_date DATE NOT NULL,
    salary DECIMAL(10, 2),
    payment_frequency VARCHAR(20) CHECK (payment_frequency IN ('Monthly', 'Weekly', 'Daily')),
    active BOOLEAN DEFAULT true,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_staff_active ON staff(active);
CREATE INDEX IF NOT EXISTS idx_staff_code ON staff(staff_code);

-- ============================================
-- PAYROLL TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS payroll (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_id UUID REFERENCES staff(staff_id) ON DELETE CASCADE,
    pay_period_start DATE NOT NULL,
    pay_period_end DATE NOT NULL,
    base_salary DECIMAL(10, 2) NOT NULL,
    allowances DECIMAL(10, 2) DEFAULT 0,
    deductions DECIMAL(10, 2) DEFAULT 0,
    net_pay DECIMAL(10, 2) NOT NULL,
    payment_date DATE,
    payment_method VARCHAR(20),
    status VARCHAR(20) NOT NULL CHECK (status IN ('Pending', 'Paid')),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payroll_staff ON payroll(staff_id);
CREATE INDEX IF NOT EXISTS idx_payroll_period ON payroll(pay_period_start, pay_period_end);
CREATE INDEX IF NOT EXISTS idx_payroll_status ON payroll(status);

-- ============================================
-- STOCK MOVEMENTS TABLE (for tracking stock changes)
-- ============================================
CREATE TABLE IF NOT EXISTS stock_movements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    item_id UUID REFERENCES items(item_id) ON DELETE CASCADE,
    transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
    movement_type VARCHAR(20) NOT NULL CHECK (movement_type IN ('IN', 'OUT', 'ADJUSTMENT', 'RETURN')),
    quantity DECIMAL(10, 3) NOT NULL,
    previous_stock DECIMAL(10, 3),
    new_stock DECIMAL(10, 3),
    reference VARCHAR(100),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_item ON stock_movements(item_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_transaction ON stock_movements(transaction_id);
CREATE INDEX IF NOT EXISTS idx_stock_movements_date ON stock_movements(created_at);

-- ============================================
-- POWER CONSUMPTION TABLE
-- ============================================
CREATE TABLE IF NOT EXISTS power_consumption (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reading_date DATE NOT NULL,
    meter_reading DECIMAL(10, 2) NOT NULL,
    units_consumed DECIMAL(10, 2),
    cost DECIMAL(10, 2),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_power_consumption_date ON power_consumption(reading_date);

-- ============================================
-- USERS TABLE (for authentication)
-- ============================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    email VARCHAR(100),
    full_name VARCHAR(200),
    role VARCHAR(20) NOT NULL CHECK (role IN ('admin', 'manager', 'cashier', 'staff')),
    active BOOLEAN DEFAULT true,
    locked BOOLEAN DEFAULT false,
    company_id UUID,
    is_super_admin BOOLEAN DEFAULT false,
    last_login TIMESTAMP WITH TIME ZONE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_username ON users(username);
CREATE INDEX IF NOT EXISTS idx_users_active ON users(active);
CREATE INDEX IF NOT EXISTS idx_users_company ON users(company_id);

-- ============================================
-- COMPANIES TABLE (for multi-tenancy)
-- ============================================
CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    phone VARCHAR(50),
    company_initials VARCHAR(10),
    avatar_color VARCHAR(50) DEFAULT 'bg-orange-500',
    subscription_plan VARCHAR(50) DEFAULT 'starter',
    subscription_status VARCHAR(50) DEFAULT 'active',
    monthly_fee DECIMAL(10,2) DEFAULT 49.00,
    next_payment_date DATE,
    storage_limit_gb INTEGER DEFAULT 10,
    max_users INTEGER DEFAULT 5,
    is_locked BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ============================================
-- FUNCTIONS AND TRIGGERS
-- ============================================

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply updated_at trigger to all relevant tables (DROP IF EXISTS for safety)
DROP TRIGGER IF EXISTS update_categories_updated_at ON categories;
CREATE TRIGGER update_categories_updated_at BEFORE UPDATE ON categories FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_suppliers_updated_at ON suppliers;
CREATE TRIGGER update_suppliers_updated_at BEFORE UPDATE ON suppliers FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_items_updated_at ON items;
CREATE TRIGGER update_items_updated_at BEFORE UPDATE ON items FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_recipes_updated_at ON recipes;
CREATE TRIGGER update_recipes_updated_at BEFORE UPDATE ON recipes FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_transactions_updated_at ON transactions;
CREATE TRIGGER update_transactions_updated_at BEFORE UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_cheques_updated_at ON cheques;
CREATE TRIGGER update_cheques_updated_at BEFORE UPDATE ON cheques FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_credit_purchases_updated_at ON credit_purchases;
CREATE TRIGGER update_credit_purchases_updated_at BEFORE UPDATE ON credit_purchases FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_expenses_updated_at ON expenses;
CREATE TRIGGER update_expenses_updated_at BEFORE UPDATE ON expenses FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_staff_updated_at ON staff;
CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON staff FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_payroll_updated_at ON payroll;
CREATE TRIGGER update_payroll_updated_at BEFORE UPDATE ON payroll FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

DROP TRIGGER IF EXISTS update_users_updated_at ON users;
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================
-- INITIAL DATA (Default Categories) - Only insert if empty
-- ============================================
INSERT INTO categories (name, type, is_default) 
SELECT name, type, is_default FROM (
    VALUES 
        ('Ice Cream', 'product', true),
        ('Bubble Tea', 'product', true),
        ('Coffee', 'product', true),
        ('Fruit Juice', 'product', true),
        ('Short Eats', 'product', true),
        ('Retail', 'product', true),
        ('Fruit', 'product', true),
        ('Dairy', 'product', true),
        ('Other Products', 'product', true),
        ('Salaries', 'expense', true),
        ('Utilities', 'expense', true),
        ('Rent', 'expense', true),
        ('Supplies', 'expense', true),
        ('Maintenance', 'expense', true),
        ('Other Expenses', 'expense', true)
) AS defaults(name, type, is_default)
WHERE NOT EXISTS (SELECT 1 FROM categories LIMIT 1);

-- ============================================
-- VIEWS FOR COMMON QUERIES
-- ============================================

-- View for items with category names
CREATE OR REPLACE VIEW v_items_with_categories AS
SELECT 
    i.item_id,
    i.item_code,
    i.barcode,
    i.item_name,
    c.name as category_name,
    c.id as category_id,
    i.unit,
    i.company,
    i.supplier_id,
    s.name as supplier_name,
    i.buying_price,
    i.selling_price,
    i.current_stock,
    i.reorder_level,
    i.expire_date,
    i.description,
    i.image_url,
    i.active,
    i.is_recipe_item,
    i.recipe_id,
    i.created_at,
    i.updated_at
FROM items i
LEFT JOIN categories c ON i.category_id = c.id
LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id;

-- View for transactions with details
CREATE OR REPLACE VIEW v_transactions_summary AS
SELECT 
    t.id,
    t.code,
    t.type,
    t.payment_method,
    t.date_time,
    t.amount,
    t.supplier_id,
    s.name as supplier_name,
    t.customer_name,
    t.customer_phone,
    t.notes,
    t.created_at
FROM transactions t
LEFT JOIN suppliers s ON t.supplier_id = s.supplier_id;

-- View for low stock items
CREATE OR REPLACE VIEW v_low_stock_items AS
SELECT 
    i.item_id,
    i.item_code,
    i.item_name,
    c.name as category_name,
    i.current_stock,
    i.reorder_level,
    i.unit,
    s.name as supplier_name,
    s.phone as supplier_phone
FROM items i
LEFT JOIN categories c ON i.category_id = c.id
LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
WHERE i.active = true 
  AND i.reorder_level IS NOT NULL 
  AND i.current_stock <= i.reorder_level
ORDER BY i.current_stock ASC;

-- View for expiring items
CREATE OR REPLACE VIEW v_expiring_items AS
SELECT 
    i.item_id,
    i.item_code,
    i.item_name,
    c.name as category_name,
    i.current_stock,
    i.expire_date,
    i.unit,
    CASE 
        WHEN i.expire_date < CURRENT_DATE THEN 'expired'
        WHEN i.expire_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'warning'
        ELSE 'ok'
    END as status
FROM items i
LEFT JOIN categories c ON i.category_id = c.id
WHERE i.active = true 
  AND i.expire_date IS NOT NULL
  AND i.current_stock > 0
  AND i.expire_date <= CURRENT_DATE + INTERVAL '30 days'
ORDER BY i.expire_date ASC;

-- View for pending liabilities (cheques + credit purchases)
CREATE OR REPLACE VIEW v_pending_liabilities AS
SELECT 
    'cheque' as type,
    id,
    cheque_no as reference,
    amount,
    due_date,
    party_name,
    bank as details,
    status
FROM cheques
WHERE status IN ('Pending', 'Bounced')
UNION ALL
SELECT 
    'credit' as type,
    id,
    customer_name as reference,
    amount - paid_amount as amount,
    due_date,
    customer_name as party_name,
    customer_phone as details,
    status
FROM credit_purchases
WHERE status IN ('Pending', 'PartialPaid', 'Overdue')
ORDER BY due_date;
