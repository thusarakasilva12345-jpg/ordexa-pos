-- ========================================
-- ICE CREAM PARLOUR SYSTEM - DATABASE MIGRATION
-- ========================================
-- Created: October 18, 2025
-- Purpose: Add columns to support ice cream parlour transfer system
--
-- System Overview:
-- 1. Raw Bulk Items (buyable, not sellable, not in reports)
-- 2. Sellable Items (created via transfer, can sell by scoop or container)
--
-- ========================================

-- Add new columns to items table
ALTER TABLE items ADD COLUMN IF NOT EXISTS item_type VARCHAR(20) DEFAULT 'sellable';
  -- Values: 'raw_bulk' = must transfer first, 'sellable' = can sell directly

ALTER TABLE items ADD COLUMN IF NOT EXISTS is_transfer_source BOOLEAN DEFAULT false;
  -- TRUE if this item can be transferred to create another item

ALTER TABLE items ADD COLUMN IF NOT EXISTS is_transfer_created BOOLEAN DEFAULT false;
  -- TRUE if this item can only be created via transfer (cannot buy directly)

ALTER TABLE items ADD COLUMN IF NOT EXISTS linked_item_id UUID REFERENCES items(item_id);
  -- For raw_bulk: Points to the sellable item it converts to
  -- For sellable: Points back to the raw_bulk item it comes from (optional)

ALTER TABLE items ADD COLUMN IF NOT EXISTS conversion_ratio NUMERIC;
  -- How many units of sellable item does 1 unit of raw create?
  -- Example: 1 liter → 10 scoops, so conversion_ratio = 10

ALTER TABLE items ADD COLUMN IF NOT EXISTS can_sell_by_scoop BOOLEAN DEFAULT false;
  -- TRUE if this item can be sold by individual scoops

ALTER TABLE items ADD COLUMN IF NOT EXISTS can_sell_direct BOOLEAN DEFAULT false;
  -- TRUE if this item can be sold as whole container

ALTER TABLE items ADD COLUMN IF NOT EXISTS scoop_price NUMERIC;
  -- Price per scoop (when selling by scoop)

ALTER TABLE items ADD COLUMN IF NOT EXISTS container_price NUMERIC;
  -- Price per whole container (when selling as container)

ALTER TABLE items ADD COLUMN IF NOT EXISTS container_size NUMERIC;
  -- How many scoops in one container?
  -- Example: 500ml cup = 5 scoops

-- Add comments for clarity
COMMENT ON COLUMN items.item_type IS 'raw_bulk = must transfer first, sellable = can sell directly';
COMMENT ON COLUMN items.is_transfer_source IS 'Can this item be transferred to create another item?';
COMMENT ON COLUMN items.is_transfer_created IS 'Can this item only be created via transfer?';
COMMENT ON COLUMN items.linked_item_id IS 'Links raw_bulk items to their sellable counterparts';
COMMENT ON COLUMN items.conversion_ratio IS 'How many sellable units from 1 raw unit (e.g., 1L = 10 scoops)';
COMMENT ON COLUMN items.can_sell_by_scoop IS 'Can sell individual scoops?';
COMMENT ON COLUMN items.can_sell_direct IS 'Can sell whole container?';
COMMENT ON COLUMN items.scoop_price IS 'Price per scoop';
COMMENT ON COLUMN items.container_price IS 'Price per whole container (marked price)';
COMMENT ON COLUMN items.container_size IS 'How many scoops per container?';

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_items_type ON items(item_type);
CREATE INDEX IF NOT EXISTS idx_items_transfer_source ON items(is_transfer_source) WHERE is_transfer_source = true;
CREATE INDEX IF NOT EXISTS idx_items_transfer_created ON items(is_transfer_created) WHERE is_transfer_created = true;
CREATE INDEX IF NOT EXISTS idx_items_linked ON items(linked_item_id) WHERE linked_item_id IS NOT NULL;

-- Add Transfer to transaction types
ALTER TABLE transactions DROP CONSTRAINT IF EXISTS check_transaction_type;
ALTER TABLE transactions ADD CONSTRAINT check_transaction_type 
  CHECK (transaction_type IN ('Selling', 'Buying', 'Transfer', 'Returns', 'Loss', 'Adjustment'));

-- Create view for transfer history
CREATE OR REPLACE VIEW transfer_history AS
SELECT 
  t.transaction_id,
  t.transaction_date,
  t.notes,
  ti_source.item_id as source_item_id,
  i_source.item_name as source_item_name,
  ABS(ti_source.quantity) as source_quantity,
  ti_dest.item_id as dest_item_id,
  i_dest.item_name as dest_item_name,
  ti_dest.quantity as dest_quantity,
  t.created_by
FROM transactions t
JOIN transaction_items ti_source ON t.transaction_id = ti_source.transaction_id AND ti_source.quantity < 0
JOIN transaction_items ti_dest ON t.transaction_id = ti_dest.transaction_id AND ti_dest.quantity > 0
JOIN items i_source ON ti_source.item_id = i_source.item_id
JOIN items i_dest ON ti_dest.item_id = i_dest.item_id
WHERE t.transaction_type = 'Transfer'
ORDER BY t.transaction_date DESC;

COMMENT ON VIEW transfer_history IS 'Shows all transfer transactions from raw bulk to sellable items';

-- ========================================
-- SAMPLE DATA (Optional - for testing)
-- ========================================
-- Uncomment below to create sample ice cream items

/*
-- Get Ice Cream Parlour category ID (or create it)
INSERT INTO categories (name, description)
VALUES ('Ice Cream Parlour - Raw', 'Raw bulk ice cream for transfer only')
ON CONFLICT (name) DO NOTHING;

INSERT INTO categories (name, description)
VALUES ('Ice Cream', 'Sellable ice cream items')
ON CONFLICT (name) DO NOTHING;

-- Example: Vanilla Ice Cream
-- Step 1: Create the sellable item first (so we have its ID)
INSERT INTO items (
  item_name, category_id, item_type,
  is_transfer_created, current_stock,
  can_sell_by_scoop, can_sell_direct,
  scoop_price, container_price, container_size
) VALUES (
  'Vanilla Scoop',
  (SELECT category_id FROM categories WHERE name = 'Ice Cream' LIMIT 1),
  'sellable',
  true,  -- Can only be created via transfer
  0,     -- Initially no stock
  true,  -- Can sell by scoop
  true,  -- Can sell whole container
  80,    -- Rs. 80 per scoop
  350,   -- Rs. 350 per 500ml container
  5      -- 500ml = 5 scoops
) RETURNING item_id;
-- Save this item_id for next step

-- Step 2: Create the raw bulk item and link it
INSERT INTO items (
  item_name, category_id, item_type,
  is_transfer_source, linked_item_id, conversion_ratio,
  current_stock, cost_price
) VALUES (
  'Vanilla Ice Cream 2L Bulk',
  (SELECT category_id FROM categories WHERE name = 'Ice Cream Parlour - Raw' LIMIT 1),
  'raw_bulk',
  true,  -- Can be transferred
  '<SELLABLE_ITEM_ID_FROM_ABOVE>',  -- Replace with actual ID
  10,    -- 1 liter = 10 scoops
  0,     -- Initially no stock (will be added when buying)
  500    -- Rs. 500 per liter
);
*/

-- ========================================
-- VERIFICATION QUERIES
-- ========================================

-- Check if columns were added
SELECT column_name, data_type, column_default 
FROM information_schema.columns 
WHERE table_name = 'items' 
  AND column_name IN (
    'item_type', 'is_transfer_source', 'is_transfer_created',
    'linked_item_id', 'conversion_ratio', 'can_sell_by_scoop',
    'can_sell_direct', 'scoop_price', 'container_price', 'container_size'
  )
ORDER BY ordinal_position;

-- Check if indexes were created
SELECT indexname, indexdef 
FROM pg_indexes 
WHERE tablename = 'items' 
  AND indexname LIKE 'idx_items_%';

-- Check if view was created
SELECT schemaname, viewname, definition 
FROM pg_views 
WHERE viewname = 'transfer_history';

COMMENT ON TABLE items IS 'Updated with ice cream parlour transfer system support';
