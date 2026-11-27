-- Scalable PostgreSQL Schema with Partitioning and Optimization
-- Designed for handling millions of transactions and large inventory

-- ============================================
-- ENABLE REQUIRED EXTENSIONS
-- ============================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pg_trgm"; -- For fuzzy text search

-- ============================================
-- CATEGORIES TABLE (No partitioning needed - small table)
-- ============================================
CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    type VARCHAR(20) NOT NULL CHECK (type IN ('product', 'expense')),
    description TEXT,
    is_default BOOLEAN DEFAULT false,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_categories_type ON categories(type);
CREATE INDEX idx_categories_name_gin ON categories USING GIN (name gin_trgm_ops);

-- ============================================
-- SUPPLIERS TABLE
-- ============================================
CREATE TABLE suppliers (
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

CREATE INDEX idx_suppliers_active ON suppliers(active) WHERE active = true;
CREATE INDEX idx_suppliers_name_gin ON suppliers USING GIN (name gin_trgm_ops);

-- ============================================
-- ITEMS TABLE with Optimizations
-- ============================================
CREATE TABLE items (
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

-- Optimized indexes for items
CREATE INDEX idx_items_active ON items(active) WHERE active = true;
CREATE INDEX idx_items_category_active ON items(category_id, active) WHERE active = true;
CREATE INDEX idx_items_supplier ON items(supplier_id) WHERE supplier_id IS NOT NULL;
CREATE INDEX idx_items_barcode ON items(barcode) WHERE barcode IS NOT NULL;

-- BRIN index for expire_date (time-series data)
CREATE INDEX idx_items_expire_brin ON items USING BRIN (expire_date);

-- Partial index for low stock (frequently queried)
CREATE INDEX idx_items_low_stock ON items(current_stock, reorder_level) 
WHERE active = true AND reorder_level IS NOT NULL AND current_stock <= reorder_level;

-- Partial index for expiring soon
CREATE INDEX idx_items_expiring ON items(expire_date) 
WHERE active = true AND expire_date IS NOT NULL;

-- Full-text search index
CREATE INDEX idx_items_search ON items USING GIN (
    to_tsvector('english', item_name || ' ' || COALESCE(item_code, '') || ' ' || COALESCE(description, ''))
);

-- Covering index for common queries
CREATE INDEX idx_items_list_covering ON items(active, item_name) 
INCLUDE (item_code, selling_price, current_stock) 
WHERE active = true;

-- ============================================
-- PARTITIONED TRANSACTIONS TABLE
-- Main table for all sales/purchases/expenses
-- Partitioned by month for optimal performance
-- ============================================

-- Parent table (partitioned)
CREATE TABLE transactions (
    id UUID DEFAULT gen_random_uuid(),
    code VARCHAR(50) NOT NULL,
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
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    PRIMARY KEY (id, date_time)
) PARTITION BY RANGE (date_time);

-- Create partitions for current and future months
CREATE TABLE transactions_2025_10 PARTITION OF transactions
FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');

CREATE TABLE transactions_2025_11 PARTITION OF transactions
FOR VALUES FROM ('2025-11-01') TO ('2025-12-01');

CREATE TABLE transactions_2025_12 PARTITION OF transactions
FOR VALUES FROM ('2025-12-01') TO ('2026-01-01');

CREATE TABLE transactions_2026_01 PARTITION OF transactions
FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

-- Indexes on parent table (inherited by all partitions)
CREATE INDEX idx_transactions_type ON transactions(type, date_time DESC);
CREATE INDEX idx_transactions_payment ON transactions(payment_method, date_time DESC);
CREATE INDEX idx_transactions_code ON transactions(code);
CREATE INDEX idx_transactions_date_brin ON transactions USING BRIN (date_time);

-- Function to automatically create future partitions
CREATE OR REPLACE FUNCTION create_monthly_partitions()
RETURNS void AS $$
DECLARE
  start_date DATE;
  end_date DATE;
  partition_name TEXT;
BEGIN
  -- Create partitions for next 12 months
  FOR i IN 0..11 LOOP
    start_date := DATE_TRUNC('month', CURRENT_DATE) + (i || ' months')::INTERVAL;
    end_date := start_date + '1 month'::INTERVAL;
    partition_name := 'transactions_' || TO_CHAR(start_date, 'YYYY_MM');
    
    -- Check if partition already exists
    IF NOT EXISTS (
      SELECT 1 FROM pg_class WHERE relname = partition_name
    ) THEN
      EXECUTE format(
        'CREATE TABLE %I PARTITION OF transactions FOR VALUES FROM (%L) TO (%L)',
        partition_name, start_date, end_date
      );
      
      RAISE NOTICE 'Created partition: %', partition_name;
    END IF;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- Schedule to run monthly (or call manually)
-- SELECT create_monthly_partitions();

-- ============================================
-- PARTITIONED TRANSACTION ITEMS TABLE
-- ============================================
CREATE TABLE transaction_items (
    id UUID DEFAULT gen_random_uuid(),
    transaction_id UUID NOT NULL,
    item_id UUID REFERENCES items(item_id) ON DELETE SET NULL,
    item_code VARCHAR(50),
    item_name VARCHAR(200) NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    unit_price_or_cost DECIMAL(10, 2) NOT NULL,
    quantity DECIMAL(10, 3) NOT NULL,
    unit VARCHAR(20),
    line_total DECIMAL(12, 2) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    date_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (id, date_time)
) PARTITION BY RANGE (date_time);

-- Create matching partitions
CREATE TABLE transaction_items_2025_10 PARTITION OF transaction_items
FOR VALUES FROM ('2025-10-01') TO ('2025-11-01');

CREATE TABLE transaction_items_2025_11 PARTITION OF transaction_items
FOR VALUES FROM ('2025-11-01') TO ('2025-12-01');

CREATE TABLE transaction_items_2025_12 PARTITION OF transaction_items
FOR VALUES FROM ('2025-12-01') TO ('2026-01-01');

CREATE TABLE transaction_items_2026_01 PARTITION OF transaction_items
FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');

-- Indexes
CREATE INDEX idx_transaction_items_txn ON transaction_items(transaction_id, date_time);
CREATE INDEX idx_transaction_items_item ON transaction_items(item_id, date_time);
CREATE INDEX idx_transaction_items_category ON transaction_items(category_id, date_time);

-- ============================================
-- MATERIALIZED VIEWS FOR FAST REPORTING
-- ============================================

-- Daily Sales Summary (pre-aggregated)
CREATE MATERIALIZED VIEW daily_sales_summary AS
SELECT 
    date_time::date as sale_date,
    COUNT(*) as transaction_count,
    SUM(amount) as total_sales,
    AVG(amount) as avg_transaction,
    SUM(CASE WHEN payment_method = 'Cash' THEN amount ELSE 0 END) as cash_sales,
    SUM(CASE WHEN payment_method = 'Card' THEN amount ELSE 0 END) as card_sales,
    SUM(CASE WHEN payment_method = 'QR' THEN amount ELSE 0 END) as qr_sales,
    SUM(CASE WHEN payment_method = 'Credit' THEN amount ELSE 0 END) as credit_sales,
    SUM(CASE WHEN payment_method = 'Cheque' THEN amount ELSE 0 END) as cheque_sales,
    MAX(amount) as max_transaction,
    MIN(amount) as min_transaction
FROM transactions
WHERE type = 'Selling'
GROUP BY date_time::date;

CREATE UNIQUE INDEX idx_daily_sales_date ON daily_sales_summary(sale_date);

-- Top Selling Items (by quantity)
CREATE MATERIALIZED VIEW top_selling_items AS
SELECT 
    ti.item_id,
    i.item_name,
    i.item_code,
    c.name as category_name,
    SUM(ti.quantity) as total_quantity_sold,
    COUNT(DISTINCT ti.transaction_id) as times_sold,
    SUM(ti.line_total) as total_revenue,
    AVG(ti.unit_price_or_cost) as avg_selling_price
FROM transaction_items ti
LEFT JOIN items i ON ti.item_id = i.item_id
LEFT JOIN categories c ON i.category_id = c.id
JOIN transactions t ON ti.transaction_id = t.id AND ti.date_time = t.date_time
WHERE t.type = 'Selling'
AND t.date_time >= CURRENT_DATE - INTERVAL '30 days'
GROUP BY ti.item_id, i.item_name, i.item_code, c.name
ORDER BY total_quantity_sold DESC
LIMIT 100;

CREATE UNIQUE INDEX idx_top_selling_item ON top_selling_items(item_id);

-- Monthly Inventory Report
CREATE MATERIALIZED VIEW monthly_inventory_report AS
SELECT 
    DATE_TRUNC('month', CURRENT_DATE) as report_month,
    c.name as category,
    COUNT(i.item_id) as item_count,
    SUM(i.current_stock * i.buying_price) as inventory_value_cost,
    SUM(i.current_stock * i.selling_price) as inventory_value_retail,
    SUM(CASE WHEN i.current_stock <= i.reorder_level THEN 1 ELSE 0 END) as low_stock_items,
    SUM(CASE WHEN i.expire_date <= CURRENT_DATE + 30 THEN 1 ELSE 0 END) as expiring_soon
FROM items i
LEFT JOIN categories c ON i.category_id = c.id
WHERE i.active = true
GROUP BY c.name;

CREATE INDEX idx_monthly_inventory_category ON monthly_inventory_report(category);

-- ============================================
-- REGULAR TABLES (Non-partitioned)
-- ============================================

-- Cheques
CREATE TABLE cheques (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    cheque_no VARCHAR(50) NOT NULL,
    bank VARCHAR(100) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    issue_date DATE NOT NULL,
    due_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Pending', 'Cleared', 'Bounced', 'Cancelled')),
    type VARCHAR(20) NOT NULL CHECK (type IN ('Received', 'Issued')),
    party_name VARCHAR(200),
    transaction_id UUID,
    notes TEXT,
    cleared_date DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_cheques_status_due ON cheques(status, due_date) WHERE status IN ('Pending', 'Bounced');
CREATE INDEX idx_cheques_type ON cheques(type);

-- Credit Purchases
CREATE TABLE credit_purchases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_id UUID,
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

CREATE INDEX idx_credit_status_due ON credit_purchases(status, due_date) 
WHERE status IN ('Pending', 'PartialPaid', 'Overdue');

-- Expenses
CREATE TABLE expenses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    expense_date DATE NOT NULL,
    category_id UUID REFERENCES categories(id) ON DELETE SET NULL,
    description VARCHAR(500) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    payment_method VARCHAR(20) NOT NULL,
    status VARCHAR(20) NOT NULL CHECK (status IN ('Paid', 'Pending')),
    paid_to VARCHAR(200),
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_expenses_date_brin ON expenses USING BRIN (expense_date);
CREATE INDEX idx_expenses_category ON expenses(category_id);
CREATE INDEX idx_expenses_status ON expenses(status) WHERE status = 'Pending';

-- Staff, Recipes, etc. (same as before, no partitioning needed)
-- [Include other tables from original schema.sql]

-- ============================================
-- FUNCTIONS FOR AUTOMATIC PARTITION MANAGEMENT
-- ============================================

-- Function to drop old partitions (keep 2 years of data)
CREATE OR REPLACE FUNCTION drop_old_partitions()
RETURNS void AS $$
DECLARE
  partition_date DATE;
  partition_name TEXT;
BEGIN
  partition_date := DATE_TRUNC('month', CURRENT_DATE - INTERVAL '24 months');
  
  FOR partition_name IN 
    SELECT tablename 
    FROM pg_tables 
    WHERE schemaname = 'public' 
    AND tablename LIKE 'transactions_2%'
    AND tablename < 'transactions_' || TO_CHAR(partition_date, 'YYYY_MM')
  LOOP
    EXECUTE format('DROP TABLE IF EXISTS %I', partition_name);
    RAISE NOTICE 'Dropped old partition: %', partition_name;
  END LOOP;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- SCHEDULED MAINTENANCE FUNCTIONS
-- ============================================

-- Refresh all materialized views
CREATE OR REPLACE FUNCTION refresh_all_mv()
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY daily_sales_summary;
  REFRESH MATERIALIZED VIEW CONCURRENTLY top_selling_items;
  REFRESH MATERIALIZED VIEW CONCURRENTLY monthly_inventory_report;
  
  RAISE NOTICE 'All materialized views refreshed';
END;
$$ LANGUAGE plpgsql;

-- Database maintenance routine
CREATE OR REPLACE FUNCTION db_maintenance()
RETURNS void AS $$
BEGIN
  -- Vacuum and analyze
  VACUUM ANALYZE transactions;
  VACUUM ANALYZE transaction_items;
  VACUUM ANALYZE items;
  
  -- Refresh views
  PERFORM refresh_all_mv();
  
  -- Create future partitions
  PERFORM create_monthly_partitions();
  
  -- Drop old partitions (optional - keep 2 years)
  -- PERFORM drop_old_partitions();
  
  RAISE NOTICE 'Database maintenance completed';
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- INITIAL DATA & SETUP
-- ============================================

-- Insert default categories
INSERT INTO categories (name, type, is_default) VALUES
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
('Other Expenses', 'expense', true);

-- Create initial partitions
SELECT create_monthly_partitions();

-- Initial refresh of materialized views
SELECT refresh_all_mv();

-- ============================================
-- SETUP CRON JOBS (using pg_cron extension)
-- ============================================
-- Run these commands after enabling pg_cron extension

-- Daily maintenance at 2 AM
-- SELECT cron.schedule('daily-maintenance', '0 2 * * *', 'SELECT db_maintenance()');

-- Refresh materialized views hourly
-- SELECT cron.schedule('refresh-mv-hourly', '0 * * * *', 'SELECT refresh_all_mv()');

-- Create future partitions monthly
-- SELECT cron.schedule('create-partitions', '0 0 1 * *', 'SELECT create_monthly_partitions()');
