-- =====================================================
-- DEMO ACCOUNT SAMPLE DATA
-- Realistic cafe data for testing and demonstration
-- tenant_id: 'demo_account'
-- =====================================================

-- =====================================================
-- 1. CATEGORIES (Demo Account)
-- =====================================================

INSERT INTO categories (name, description, tenant_id) VALUES
('Beverages', 'Hot and cold drinks', 'demo_account'),
('Food', 'Sandwiches, pastries, and snacks', 'demo_account'),
('Ice Cream', 'Ice cream and frozen desserts', 'demo_account'),
('Bakery', 'Fresh baked goods', 'demo_account')
ON CONFLICT DO NOTHING;

-- =====================================================
-- 2. INVENTORY ITEMS (Raw Materials - Demo Account)
-- =====================================================

INSERT INTO inventory_items (name, category, unit, current_stock, reorder_level, unit_price, tenant_id) VALUES
-- Coffee & Tea
('Coffee Beans', 'Raw Materials', 'kg', 50.0, 10.0, 2500.00, 'demo_account'),
('Tea Leaves', 'Raw Materials', 'kg', 30.0, 5.0, 1500.00, 'demo_account'),
('Milk', 'Raw Materials', 'liters', 100.0, 20.0, 200.00, 'demo_account'),
('Sugar', 'Raw Materials', 'kg', 80.0, 15.0, 150.00, 'demo_account'),

-- Bakery
('Flour', 'Raw Materials', 'kg', 200.0, 30.0, 120.00, 'demo_account'),
('Butter', 'Raw Materials', 'kg', 25.0, 5.0, 800.00, 'demo_account'),
('Eggs', 'Raw Materials', 'units', 500.0, 100.0, 30.00, 'demo_account'),

-- Ice Cream
('Vanilla Extract', 'Raw Materials', 'ml', 2000.0, 500.0, 5.00, 'demo_account'),
('Chocolate Syrup', 'Raw Materials', 'ml', 3000.0, 500.0, 3.00, 'demo_account'),
('Cream', 'Raw Materials', 'liters', 50.0, 10.0, 450.00, 'demo_account'),

-- Misc
('Paper Cups', 'Packaging', 'units', 1000.0, 200.0, 10.00, 'demo_account'),
('Napkins', 'Packaging', 'units', 5000.0, 1000.0, 1.00, 'demo_account')
ON CONFLICT DO NOTHING;

-- =====================================================
-- 3. FINISHED PRODUCTS (Items - Demo Account)
-- =====================================================

INSERT INTO items (code, name, category_id, selling_price, cost_price, stock, unit, tenant_id)
SELECT 
    i.code,
    i.name,
    c.id,
    i.selling_price,
    i.cost_price,
    i.stock,
    i.unit,
    'demo_account'
FROM (VALUES
    ('BEV001', 'Espresso', 'Beverages', 350.00, 120.00, 100.0, 'cup'),
    ('BEV002', 'Cappuccino', 'Beverages', 450.00, 150.00, 100.0, 'cup'),
    ('BEV003', 'Latte', 'Beverages', 500.00, 180.00, 100.0, 'cup'),
    ('BEV004', 'Iced Coffee', 'Beverages', 400.00, 140.00, 80.0, 'cup'),
    ('BEV005', 'Green Tea', 'Beverages', 300.00, 80.00, 100.0, 'cup'),
    ('BEV006', 'Hot Chocolate', 'Beverages', 450.00, 160.00, 80.0, 'cup'),
    
    ('FOOD001', 'Croissant', 'Bakery', 280.00, 90.00, 50.0, 'piece'),
    ('FOOD002', 'Chocolate Muffin', 'Bakery', 320.00, 110.00, 40.0, 'piece'),
    ('FOOD003', 'Blueberry Muffin', 'Bakery', 320.00, 110.00, 40.0, 'piece'),
    ('FOOD004', 'Sandwich - Chicken', 'Food', 550.00, 220.00, 30.0, 'piece'),
    ('FOOD005', 'Sandwich - Veggie', 'Food', 450.00, 180.00, 30.0, 'piece'),
    
    ('ICE001', 'Vanilla Ice Cream', 'Ice Cream', 380.00, 150.00, 60.0, 'scoop'),
    ('ICE002', 'Chocolate Ice Cream', 'Ice Cream', 380.00, 150.00, 60.0, 'scoop'),
    ('ICE003', 'Strawberry Ice Cream', 'Ice Cream', 400.00, 160.00, 50.0, 'scoop'),
    ('ICE004', 'Sundae Special', 'Ice Cream', 650.00, 280.00, 40.0, 'cup')
) AS i(code, name, category_name, selling_price, cost_price, stock, unit)
LEFT JOIN categories c ON c.name = i.category_name AND c.tenant_id = 'demo_account'
ON CONFLICT DO NOTHING;

-- =====================================================
-- 4. SUPPLIERS (Demo Account)
-- =====================================================

INSERT INTO suppliers (name, contact_person, phone, email, address, tenant_id) VALUES
('Premium Coffee Suppliers', 'John Silva', '0771234567', 'john@premiumcoffee.lk', '123 Coffee Lane, Colombo 5', 'demo_account'),
('Fresh Bakery Ingredients', 'Mary Fernando', '0777654321', 'mary@freshbakery.lk', '456 Bakery Road, Nugegoda', 'demo_account'),
('Ice Cream Supplies Co.', 'David Perera', '0769876543', 'david@icesupplies.lk', '789 Cool Street, Mount Lavinia', 'demo_account'),
('Packaging Solutions Ltd', 'Sarah De Silva', '0712345678', 'sarah@packaging.lk', '321 Industrial Zone, Ja-Ela', 'demo_account')
ON CONFLICT DO NOTHING;

-- =====================================================
-- 5. STAFF (Demo Account)
-- =====================================================

INSERT INTO staff (name, phone, email, position, basic_salary, daily_rate, hourly_rate, employment_type, hire_date, tenant_id)
VALUES
('Kasun Bandara', '0771111111', 'kasun@demo.com', 'Barista', 45000.00, NULL, NULL, 'full_time', '2024-01-15', 'demo_account'),
('Nimali Wickramasinghe', '0772222222', 'nimali@demo.com', 'Cashier', 40000.00, NULL, NULL, 'full_time', '2024-02-01', 'demo_account'),
('Chaminda Jayawardena', '0773333333', 'chaminda@demo.com', 'Kitchen Helper', NULL, 1500.00, NULL, 'part_time', '2024-03-10', 'demo_account'),
('Priyanka Fernando', '0774444444', 'priyanka@demo.com', 'Server', NULL, NULL, 500.00, 'contract', '2024-04-05', 'demo_account')
ON CONFLICT DO NOTHING;

-- =====================================================
-- 6. SAMPLE TRANSACTIONS (Demo Account - Last 7 days)
-- =====================================================

-- Sales transactions for demo purposes
WITH demo_dates AS (
    SELECT CURRENT_DATE - (n || ' days')::INTERVAL as sale_date, n as day_offset
    FROM generate_series(0, 6) n
),
demo_sales AS (
    SELECT 
        sale_date,
        day_offset,
        CASE day_offset % 3
            WHEN 0 THEN 'SAL' || LPAD((day_offset * 5 + 1)::TEXT, 5, '0')
            WHEN 1 THEN 'SAL' || LPAD((day_offset * 5 + 2)::TEXT, 5, '0')
            ELSE 'SAL' || LPAD((day_offset * 5 + 3)::TEXT, 5, '0')
        END as code,
        CASE day_offset % 3
            WHEN 0 THEN 2450.00
            WHEN 1 THEN 3200.00
            ELSE 1850.00
        END as amount,
        CASE day_offset % 3
            WHEN 0 THEN 'cash'
            WHEN 1 THEN 'card'
            ELSE 'cash'
        END as payment_method
    FROM demo_dates
)
INSERT INTO transactions (code, type, date, payment_method, amount, notes, tenant_id)
SELECT 
    code,
    'sale',
    sale_date,
    payment_method,
    amount,
    'Demo sale transaction',
    'demo_account'
FROM demo_sales
ON CONFLICT (code) DO NOTHING;

-- =====================================================
-- 7. EXPENSES (Demo Account)
-- =====================================================

INSERT INTO expenses (date, category, amount, description, payment_method, tenant_id) VALUES
(CURRENT_DATE - INTERVAL '5 days', 'Utilities', 8500.00, 'Electricity bill - November', 'cash', 'demo_account'),
(CURRENT_DATE - INTERVAL '4 days', 'Rent', 35000.00, 'Shop rent - November', 'bank_transfer', 'demo_account'),
(CURRENT_DATE - INTERVAL '3 days', 'Supplies', 12500.00, 'Cleaning supplies', 'cash', 'demo_account'),
(CURRENT_DATE - INTERVAL '2 days', 'Maintenance', 4500.00, 'Coffee machine service', 'cash', 'demo_account'),
(CURRENT_DATE - INTERVAL '1 day', 'Other', 2000.00, 'Office supplies', 'cash', 'demo_account')
ON CONFLICT DO NOTHING;

-- =====================================================
-- 8. BATCHES (Demo Account)
-- =====================================================

INSERT INTO batches (inventory_item_id, batch_code, quantity, buying_price, cost_price, expiry_date, supplier_id, received_date, tenant_id)
SELECT 
    ii.id,
    'BATCH' || LPAD(ROW_NUMBER() OVER()::TEXT, 4, '0'),
    b.quantity,
    b.buying_price,
    b.cost_price,
    b.expiry_date,
    s.id,
    b.received_date,
    'demo_account'
FROM (VALUES
    ('Coffee Beans', 25.0, 2400.00, 2500.00, CURRENT_DATE + INTERVAL '180 days', 'Premium Coffee Suppliers', CURRENT_DATE - INTERVAL '10 days'),
    ('Milk', 50.0, 180.00, 200.00, CURRENT_DATE + INTERVAL '7 days', 'Fresh Bakery Ingredients', CURRENT_DATE - INTERVAL '2 days'),
    ('Flour', 100.0, 110.00, 120.00, CURRENT_DATE + INTERVAL '90 days', 'Fresh Bakery Ingredients', CURRENT_DATE - INTERVAL '15 days'),
    ('Vanilla Extract', 1000.0, 4.50, 5.00, CURRENT_DATE + INTERVAL '365 days', 'Ice Cream Supplies Co.', CURRENT_DATE - INTERVAL '20 days')
) AS b(item_name, quantity, buying_price, cost_price, expiry_date, supplier_name, received_date)
LEFT JOIN inventory_items ii ON ii.name = b.item_name AND ii.tenant_id = 'demo_account'
LEFT JOIN suppliers s ON s.name = b.supplier_name AND s.tenant_id = 'demo_account'
WHERE ii.id IS NOT NULL
ON CONFLICT DO NOTHING;

-- =====================================================
-- 9. SCOPES (Demo Account)
-- =====================================================

INSERT INTO scopes (name, description, tenant_id) VALUES
('Main Counter', 'Primary sales counter', 'demo_account'),
('Outdoor Seating', 'Outdoor service area', 'demo_account')
ON CONFLICT DO NOTHING;

-- =====================================================
-- 10. CUSTOMERS (Demo Account)
-- =====================================================

INSERT INTO customers (name, phone, email, address, total_purchases, tenant_id) VALUES
('Walk-in Customer', NULL, NULL, NULL, 0.00, 'demo_account'),
('Amal Perera', '0751234567', 'amal@email.com', 'Colombo', 15000.00, 'demo_account'),
('Sanduni Wijesinghe', '0767654321', 'sanduni@email.com', 'Kandy', 8500.00, 'demo_account'),
('Rohan De Silva', '0779876543', 'rohan@email.com', 'Galle', 12300.00, 'demo_account')
ON CONFLICT DO NOTHING;

-- =====================================================
-- VERIFICATION QUERIES
-- =====================================================

-- Count demo data
SELECT 'Categories' as entity, COUNT(*) as count FROM categories WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Items', COUNT(*) FROM items WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Inventory Items', COUNT(*) FROM inventory_items WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Suppliers', COUNT(*) FROM suppliers WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Staff', COUNT(*) FROM staff WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Transactions', COUNT(*) FROM transactions WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Expenses', COUNT(*) FROM expenses WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Batches', COUNT(*) FROM batches WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Scopes', COUNT(*) FROM scopes WHERE tenant_id = 'demo_account'
UNION ALL
SELECT 'Customers', COUNT(*) FROM customers WHERE tenant_id = 'demo_account';

-- Show demo user info
SELECT username, tenant_id, is_demo_account, role, full_name FROM users WHERE username = 'demo';
