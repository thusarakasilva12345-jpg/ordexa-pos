-- Fix missing columns in items table
DO $$ 
BEGIN 
    -- 1. package_size
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'package_size') THEN
        ALTER TABLE items ADD COLUMN package_size DECIMAL(10, 3);
    END IF;

    -- 2. tenant_id
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'tenant_id') THEN
        ALTER TABLE items ADD COLUMN tenant_id VARCHAR(50);
    END IF;

    -- 3. restrict_from_buying
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'restrict_from_buying') THEN
        ALTER TABLE items ADD COLUMN restrict_from_buying BOOLEAN DEFAULT false;
    END IF;

    -- 4. restrict_from_selling
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'restrict_from_selling') THEN
        ALTER TABLE items ADD COLUMN restrict_from_selling BOOLEAN DEFAULT false;
    END IF;

    -- 5. discount_percent
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'discount_percent') THEN
        ALTER TABLE items ADD COLUMN discount_percent DECIMAL(5, 2) DEFAULT 0;
    END IF;

    -- 6. discount_start_date
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'discount_start_date') THEN
        ALTER TABLE items ADD COLUMN discount_start_date TIMESTAMP WITH TIME ZONE;
    END IF;

    -- 7. discount_end_date
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'discount_end_date') THEN
        ALTER TABLE items ADD COLUMN discount_end_date TIMESTAMP WITH TIME ZONE;
    END IF;

    -- 8. discount_reason
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'discount_reason') THEN
        ALTER TABLE items ADD COLUMN discount_reason VARCHAR(255);
    END IF;

    -- 9. item_type
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'item_type') THEN
        ALTER TABLE items ADD COLUMN item_type VARCHAR(50) DEFAULT 'sellable';
    END IF;

    -- 10. is_transfer_source
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'is_transfer_source') THEN
        ALTER TABLE items ADD COLUMN is_transfer_source BOOLEAN DEFAULT false;
    END IF;

    -- 11. is_transfer_created
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'is_transfer_created') THEN
        ALTER TABLE items ADD COLUMN is_transfer_created BOOLEAN DEFAULT false;
    END IF;

    -- 12. linked_item_id
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'linked_item_id') THEN
        ALTER TABLE items ADD COLUMN linked_item_id UUID;
    END IF;

    -- 13. conversion_ratio
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'conversion_ratio') THEN
        ALTER TABLE items ADD COLUMN conversion_ratio DECIMAL(10, 3) DEFAULT 1;
    END IF;

    -- 14. can_sell_by_scoop
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'can_sell_by_scoop') THEN
        ALTER TABLE items ADD COLUMN can_sell_by_scoop BOOLEAN DEFAULT false;
    END IF;

    -- 15. can_sell_direct
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'can_sell_direct') THEN
        ALTER TABLE items ADD COLUMN can_sell_direct BOOLEAN DEFAULT true;
    END IF;

    -- 16. scoop_price
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'scoop_price') THEN
        ALTER TABLE items ADD COLUMN scoop_price DECIMAL(10, 2);
    END IF;

    -- 17. container_price
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'container_price') THEN
        ALTER TABLE items ADD COLUMN container_price DECIMAL(10, 2);
    END IF;

    -- 18. container_size
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'items' AND column_name = 'container_size') THEN
        ALTER TABLE items ADD COLUMN container_size DECIMAL(10, 3);
    END IF;

END $$;
