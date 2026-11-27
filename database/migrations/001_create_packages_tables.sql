CREATE TABLE IF NOT EXISTS packages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    description TEXT,
    price DECIMAL(10, 2) DEFAULT 0,
    features JSONB NOT NULL DEFAULT '[]',
    active BOOLEAN DEFAULT true,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

DROP TRIGGER IF EXISTS update_packages_updated_at ON packages;
CREATE TRIGGER update_packages_updated_at BEFORE UPDATE ON packages FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

INSERT INTO packages (name, description, price, features)
VALUES 
('Starter', 'Basic features for small businesses', 0.00, '["Dashboard", "POS", "Reports"]'),
('Pro', 'Advanced features for growing businesses', 49.00, '["Dashboard", "POS", "Reports", "Inventory", "Expenses", "Customers"]'),
('Enterprise', 'All features including multi-store support', 99.00, '["Dashboard", "POS", "Reports", "Inventory", "Expenses", "Customers", "Staff", "Suppliers", "Settings"]')
ON CONFLICT (name) DO NOTHING;
