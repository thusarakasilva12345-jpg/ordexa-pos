-- Fix missing columns in transactions table
DO $$ 
BEGIN 
    -- 1. delivery_charge
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'delivery_charge') THEN
        ALTER TABLE transactions ADD COLUMN delivery_charge DECIMAL(10, 2) DEFAULT 0;
    END IF;

    -- 2. service_charge
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'service_charge') THEN
        ALTER TABLE transactions ADD COLUMN service_charge DECIMAL(10, 2) DEFAULT 0;
    END IF;

    -- 3. tax
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'tax') THEN
        ALTER TABLE transactions ADD COLUMN tax DECIMAL(10, 2) DEFAULT 0;
    END IF;

     -- 4. subtotal
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'subtotal') THEN
        ALTER TABLE transactions ADD COLUMN subtotal DECIMAL(12, 2);
    END IF;

    -- 5. transaction_status (Pending, Completed, Cancelled)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'transaction_status') THEN
        ALTER TABLE transactions ADD COLUMN transaction_status VARCHAR(20) DEFAULT 'Completed';
    END IF;

     -- 6. is_synced (for offline sync)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'is_synced') THEN
        ALTER TABLE transactions ADD COLUMN is_synced BOOLEAN DEFAULT true;
    END IF;
    
    -- 7. shift_id (for shift management)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'shift_id') THEN
        ALTER TABLE transactions ADD COLUMN shift_id UUID;
    END IF;

     -- 8. tenant_id (Ensure it exists as we saw earlier items lacked it, probably transactions too if table was recreated)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'transactions' AND column_name = 'tenant_id') THEN
        ALTER TABLE transactions ADD COLUMN tenant_id VARCHAR(50);
    END IF;

END $$;
