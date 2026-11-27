
-- Add cash_buyings column to cash_registers table
ALTER TABLE cash_registers ADD COLUMN IF NOT EXISTS cash_buyings DECIMAL(15,2) DEFAULT 0;
