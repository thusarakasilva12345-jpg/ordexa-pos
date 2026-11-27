-- Create cash_registers table for tracking shifts
-- STRICT ISOLATION: Includes tenant_id and user_id to separate sessions by company and user

CREATE TABLE IF NOT EXISTS cash_registers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    tenant_id UUID NOT NULL,  -- Links to specific company (Isolation Level 1)
    user_id UUID NOT NULL,    -- Links to specific user (Isolation Level 2)
    opening_balance DECIMAL(12, 2) NOT NULL,
    opening_time TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    opening_counts JSONB NOT NULL DEFAULT '{}'::jsonb, -- Store denomination counts {"5000": 1, "1000": 5}
    
    closing_balance DECIMAL(12, 2),
    closing_time TIMESTAMP WITH TIME ZONE,
    closing_counts JSONB, 
    
    cash_sales DECIMAL(12, 2) DEFAULT 0,
    petty_cash DECIMAL(12, 2) DEFAULT 0,
    expected_closing DECIMAL(12, 2),
    difference DECIMAL(12, 2),
    
    status VARCHAR(20) CHECK (status IN ('open', 'closed')) DEFAULT 'open',
    notes TEXT,
    
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Index for fast lookups of active sessions
CREATE INDEX IF NOT EXISTS idx_cash_registers_active 
ON cash_registers(tenant_id, user_id, status);

-- Index for reporting by date
CREATE INDEX IF NOT EXISTS idx_cash_registers_date 
ON cash_registers(opening_time);
