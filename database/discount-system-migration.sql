-- ============================================
-- Item & Batch Level Discount System
-- Seasonal Offers & Promotional Discounts
-- ============================================

-- Step 1: Add discount columns to items table (item-level discounts)
ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5, 2) DEFAULT 0;
ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_start_date DATE;
ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_end_date DATE;
ALTER TABLE items ADD COLUMN IF NOT EXISTS discount_reason VARCHAR(100);

-- Step 2: Add discount columns to stock_batches table (batch-level discounts)
-- This allows different discounts per batch (e.g., near-expiry items)
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5, 2) DEFAULT 0;
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_start_date DATE;
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_end_date DATE;
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS discount_reason VARCHAR(100);
ALTER TABLE stock_batches ADD COLUMN IF NOT EXISTS cost_price DECIMAL(10, 2);

-- Step 3: Add discount tracking to transaction_items for historical records
ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS discount_percent DECIMAL(5, 2) DEFAULT 0;
ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS discount_amount DECIMAL(10, 2) DEFAULT 0;
ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS original_price DECIMAL(10, 2);
ALTER TABLE transaction_items ADD COLUMN IF NOT EXISTS batch_id INTEGER REFERENCES stock_batches(id) ON DELETE SET NULL;

-- Create indexes for discount queries
CREATE INDEX IF NOT EXISTS idx_items_discount ON items(discount_percent) WHERE discount_percent > 0;
CREATE INDEX IF NOT EXISTS idx_items_discount_dates ON items(discount_start_date, discount_end_date);
CREATE INDEX IF NOT EXISTS idx_batches_discount ON stock_batches(discount_percent) WHERE discount_percent > 0;
CREATE INDEX IF NOT EXISTS idx_batches_discount_dates ON stock_batches(discount_start_date, discount_end_date);

-- ============================================
-- VIEWS FOR DISCOUNTED ITEMS
-- ============================================

-- View for items with active discounts
CREATE OR REPLACE VIEW v_items_with_active_discounts AS
SELECT 
    i.item_id,
    i.item_code,
    i.item_name,
    c.name as category_name,
    i.selling_price as original_price,
    i.discount_percent,
    i.discount_reason,
    i.discount_start_date,
    i.discount_end_date,
    ROUND(i.selling_price * (1 - i.discount_percent / 100), 2) as discounted_price,
    ROUND(i.selling_price * i.discount_percent / 100, 2) as discount_amount,
    i.current_stock,
    i.unit,
    CASE 
        WHEN i.discount_percent > 0 
             AND (i.discount_start_date IS NULL OR i.discount_start_date <= CURRENT_DATE)
             AND (i.discount_end_date IS NULL OR i.discount_end_date >= CURRENT_DATE)
        THEN true
        ELSE false
    END as is_discount_active
FROM items i
LEFT JOIN categories c ON i.category_id = c.id
WHERE i.active = true;

-- View for batches with active discounts
CREATE OR REPLACE VIEW v_batches_with_active_discounts AS
SELECT 
    sb.id as batch_id,
    sb.batch_code,
    sb.item_id,
    i.item_code,
    i.item_name,
    i.selling_price as original_price,
    COALESCE(sb.discount_percent, i.discount_percent, 0) as discount_percent,
    COALESCE(sb.discount_reason, i.discount_reason) as discount_reason,
    sb.quantity_remaining,
    sb.expiry_date,
    sb.status,
    CASE 
        -- Batch discount takes priority if set
        WHEN sb.discount_percent > 0 
             AND (sb.discount_start_date IS NULL OR sb.discount_start_date <= CURRENT_DATE)
             AND (sb.discount_end_date IS NULL OR sb.discount_end_date >= CURRENT_DATE)
        THEN ROUND(i.selling_price * (1 - sb.discount_percent / 100), 2)
        -- Otherwise use item discount
        WHEN i.discount_percent > 0 
             AND (i.discount_start_date IS NULL OR i.discount_start_date <= CURRENT_DATE)
             AND (i.discount_end_date IS NULL OR i.discount_end_date >= CURRENT_DATE)
        THEN ROUND(i.selling_price * (1 - i.discount_percent / 100), 2)
        -- No discount
        ELSE i.selling_price
    END as effective_price
FROM stock_batches sb
JOIN items i ON sb.item_id = i.item_id
WHERE sb.status = 'Active' AND sb.quantity_remaining > 0;

-- ============================================
-- HELPER FUNCTIONS
-- ============================================

-- Function to get effective discount for an item (considers both item and batch discounts)
CREATE OR REPLACE FUNCTION get_effective_discount(p_item_id UUID, p_batch_id INTEGER DEFAULT NULL)
RETURNS TABLE (
    discount_percent DECIMAL(5, 2),
    discount_reason VARCHAR(100),
    discounted_price DECIMAL(10, 2),
    original_price DECIMAL(10, 2),
    discount_source VARCHAR(20)
) AS $$
DECLARE
    v_item_discount DECIMAL(5, 2) := 0;
    v_batch_discount DECIMAL(5, 2) := 0;
    v_selling_price DECIMAL(10, 2);
    v_item_reason VARCHAR(100);
    v_batch_reason VARCHAR(100);
BEGIN
    -- Get item details
    SELECT i.selling_price, i.discount_percent, i.discount_reason
    INTO v_selling_price, v_item_discount, v_item_reason
    FROM items i
    WHERE i.item_id = p_item_id
      AND i.active = true
      AND (i.discount_start_date IS NULL OR i.discount_start_date <= CURRENT_DATE)
      AND (i.discount_end_date IS NULL OR i.discount_end_date >= CURRENT_DATE);
    
    -- Get batch discount if batch_id provided
    IF p_batch_id IS NOT NULL THEN
        SELECT sb.discount_percent, sb.discount_reason
        INTO v_batch_discount, v_batch_reason
        FROM stock_batches sb
        WHERE sb.id = p_batch_id
          AND sb.status = 'Active'
          AND (sb.discount_start_date IS NULL OR sb.discount_start_date <= CURRENT_DATE)
          AND (sb.discount_end_date IS NULL OR sb.discount_end_date >= CURRENT_DATE);
    END IF;
    
    -- Return the higher discount (batch discount takes priority if higher)
    IF COALESCE(v_batch_discount, 0) >= COALESCE(v_item_discount, 0) AND v_batch_discount > 0 THEN
        RETURN QUERY SELECT 
            v_batch_discount,
            v_batch_reason,
            ROUND(v_selling_price * (1 - v_batch_discount / 100), 2),
            v_selling_price,
            'batch'::VARCHAR(20);
    ELSIF COALESCE(v_item_discount, 0) > 0 THEN
        RETURN QUERY SELECT 
            v_item_discount,
            v_item_reason,
            ROUND(v_selling_price * (1 - v_item_discount / 100), 2),
            v_selling_price,
            'item'::VARCHAR(20);
    ELSE
        RETURN QUERY SELECT 
            0::DECIMAL(5, 2),
            NULL::VARCHAR(100),
            v_selling_price,
            v_selling_price,
            'none'::VARCHAR(20);
    END IF;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- SAMPLE DATA (Optional - for testing)
-- ============================================

-- Uncomment to add sample discounts:
-- UPDATE items SET discount_percent = 10, discount_reason = 'Christmas Sale', discount_start_date = '2024-12-01', discount_end_date = '2024-12-31' WHERE item_code = 'SAMPLE001';
-- UPDATE stock_batches SET discount_percent = 15, discount_reason = 'Near Expiry - 15% Off' WHERE batch_code = 'BATCH001';

-- ============================================
-- VERIFICATION
-- ============================================
DO $$
BEGIN
    RAISE NOTICE '✅ Discount system migration completed successfully';
    RAISE NOTICE '📦 Items table updated with discount columns';
    RAISE NOTICE '📦 stock_batches table updated with discount columns';
    RAISE NOTICE '📦 transaction_items table updated with discount tracking';
    RAISE NOTICE '📊 Views created: v_items_with_active_discounts, v_batches_with_active_discounts';
    RAISE NOTICE '🔧 Function created: get_effective_discount(item_id, batch_id)';
END $$;
