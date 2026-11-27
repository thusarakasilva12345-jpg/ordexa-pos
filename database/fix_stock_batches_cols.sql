-- Fix missing columns in stock_batches table
DO $$ 
BEGIN 
    -- 1. discount_percent
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'discount_percent') THEN
        ALTER TABLE stock_batches ADD COLUMN discount_percent DECIMAL(5, 2) DEFAULT 0;
    END IF;

    -- 2. discount_start_date
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'discount_start_date') THEN
        ALTER TABLE stock_batches ADD COLUMN discount_start_date TIMESTAMP WITH TIME ZONE;
    END IF;

    -- 3. discount_end_date
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'discount_end_date') THEN
        ALTER TABLE stock_batches ADD COLUMN discount_end_date TIMESTAMP WITH TIME ZONE;
    END IF;

    -- 4. discount_reason
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'discount_reason') THEN
        ALTER TABLE stock_batches ADD COLUMN discount_reason VARCHAR(255);
    END IF;

    -- 5. supplier_name (often used for quicker display without join)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'supplier_name') THEN
        ALTER TABLE stock_batches ADD COLUMN supplier_name VARCHAR(200);
    END IF;

     -- 6. unit (Ensure unit exists in batch too)
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'unit') THEN
        ALTER TABLE stock_batches ADD COLUMN unit VARCHAR(20);
    END IF;

    -- 7. batch_number (aliases to batch_code but code might expect this name based on error or logs)
    -- Wait, check_stock_batches_cols.cjs showed `batch_code`.
    -- The backend query (batchRoutes.ts) uses `sb.batch_number`.
    -- Ah! The table has `batch_code`. Backend asks `batch_number`. 
    -- Let's rename batch_code to batch_number if it exists, or just add batch_number.
    
    -- Check if `batch_code` exists and rename it? Or add Alias? 
    -- Safer to Rename if it's the intended column.
    
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'batch_code') THEN
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'batch_number') THEN
            ALTER TABLE stock_batches RENAME COLUMN batch_code TO batch_number;
       END IF;
    END IF;

   -- 8. id (Primary key alias?)
   -- Schema shows `batch_id`. Backend selects `sb.id`.
   -- Need to rename batch_id to id.
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'batch_id') THEN
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'id') THEN
            ALTER TABLE stock_batches RENAME COLUMN batch_id TO id;
       END IF;
    END IF;

    -- 9. transaction_id
    IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'transaction_id') THEN
        ALTER TABLE stock_batches ADD COLUMN transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL;
    END IF;

    -- 10. quantity (backend uses `quantity` but table has `quantity_initial`)
    -- Rename quantity_initial to quantity?
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'quantity_initial') THEN
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'quantity') THEN
            ALTER TABLE stock_batches RENAME COLUMN quantity_initial TO quantity;
       END IF;
    END IF;

    -- 11. unit_cost (backend uses `unit_cost` but table has `cost_price`)
    IF EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'cost_price') THEN
       IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'stock_batches' AND column_name = 'unit_cost') THEN
            ALTER TABLE stock_batches RENAME COLUMN cost_price TO unit_cost;
       END IF;
    END IF;


END $$;
