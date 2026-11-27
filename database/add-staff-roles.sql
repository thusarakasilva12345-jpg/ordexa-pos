-- Add role column to staff table
ALTER TABLE staff 
ADD COLUMN IF NOT EXISTS role VARCHAR(20) DEFAULT 'Member' 
CHECK (role IN ('Director', 'Manager', 'Cashier', 'Member'));

-- Create capital injections table for Director cash additions
CREATE TABLE IF NOT EXISTS capital_injections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    transaction_code VARCHAR(50) NOT NULL UNIQUE,
    staff_id UUID REFERENCES staff(staff_id) ON DELETE SET NULL,
    director_name VARCHAR(200) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    injection_date TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    payment_method VARCHAR(20) NOT NULL CHECK (payment_method IN ('Cash', 'Bank Transfer', 'Cheque')),
    cheque_no VARCHAR(50),
    bank_details TEXT,
    purpose TEXT,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_capital_injections_staff ON capital_injections(staff_id);
CREATE INDEX IF NOT EXISTS idx_capital_injections_date ON capital_injections(injection_date);
CREATE INDEX IF NOT EXISTS idx_capital_injections_code ON capital_injections(transaction_code);

-- Add comment
COMMENT ON TABLE capital_injections IS 'Records capital/cash injections by directors into the business';
COMMENT ON COLUMN capital_injections.transaction_code IS 'Unique code like CAP00001, CAP00002, etc.';
