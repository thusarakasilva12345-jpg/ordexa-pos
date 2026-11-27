-- ============================================
-- Quick Batch Tables Verification Queries
-- Copy and paste these into Azure Data Studio or pgAdmin
-- ============================================

-- TEST 1: Check if tables exist
-- Expected: 2 rows (stock_batches, batch_consumption_log)
SELECT 
    table_name,
    table_schema
FROM information_schema.tables 
WHERE table_name IN ('stock_batches', 'batch_consumption_log')
    AND table_schema = 'public'
ORDER BY table_name;

-- TEST 2: Check stock_batches table structure
-- Expected: List of columns (id, item_id, batch_code, etc.)
SELECT 
    column_name,
    data_type,
    is_nullable,
    column_default
FROM information_schema.columns 
WHERE table_name = 'stock_batches'
    AND table_schema = 'public'
ORDER BY ordinal_position;

-- TEST 3: Count batches by status
-- Expected: Row counts for each status
SELECT 
    COUNT(*) as total_batches,
    COUNT(CASE WHEN status = 'Active' THEN 1 END) as active_batches,
    COUNT(CASE WHEN status = 'Expired' THEN 1 END) as expired_batches,
    COUNT(CASE WHEN status = 'Consumed' THEN 1 END) as consumed_batches,
    COUNT(CASE WHEN status = 'Damaged' THEN 1 END) as damaged_batches
FROM stock_batches;

-- TEST 4: View recent batches with item names
-- Expected: List of batches with details
SELECT 
    sb.id,
    sb.batch_code,
    i.item_code,
    i.item_name,
    sb.quantity_added,
    sb.quantity_remaining,
    sb.expiry_date,
    sb.status,
    CASE 
        WHEN sb.expiry_date < CURRENT_DATE THEN 'EXPIRED'
        WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '3 days' THEN 'CRITICAL'
        WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'WARNING'
        ELSE 'OK'
    END as expiry_status,
    sb.created_at
FROM stock_batches sb
LEFT JOIN items i ON sb.item_id = i.item_id
ORDER BY sb.created_at DESC
LIMIT 10;

-- TEST 5: Check batches for a specific item (replace with actual item_id)
-- Find an item_id first:
SELECT item_id, item_code, item_name 
FROM items 
LIMIT 5;

-- Then check its batches (replace 'your-item-id-here'):
SELECT 
    batch_code,
    quantity_added,
    quantity_remaining,
    expiry_date,
    status,
    created_at
FROM stock_batches
WHERE item_id = 'your-item-id-here'  -- Replace with actual UUID
ORDER BY expiry_date ASC;

-- TEST 6: Check if API endpoint would return data
-- This mimics what the /api/batches/item/:itemId endpoint does
SELECT 
    sb.id,
    sb.item_id as "itemId",
    sb.batch_code as "batchCode",
    sb.quantity_added as "quantityAdded",
    sb.quantity_remaining as "quantityRemaining",
    sb.expiry_date as "expiryDate",
    sb.status,
    sb.supplier_id as "supplierId",
    sb.transaction_id as "transactionId",
    sb.notes,
    sb.created_at as "createdAt",
    sb.updated_at as "updatedAt",
    i.item_name as "itemName",
    i.item_code as "itemCode",
    i.unit,
    c.name as "categoryName",
    CASE 
        WHEN sb.expiry_date < CURRENT_DATE THEN 'expired'
        WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '3 days' THEN 'critical'
        WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'warning'
        ELSE 'ok'
    END as "expiryStatus"
FROM stock_batches sb
LEFT JOIN items i ON sb.item_id = i.item_id
LEFT JOIN categories c ON i.category_id = c.id
WHERE sb.status = 'Active' 
    AND sb.quantity_remaining > 0
ORDER BY sb.expiry_date ASC
LIMIT 20;

-- TEST 7: Check consumption log (if table exists)
SELECT 
    bcl.id,
    sb.batch_code,
    i.item_name,
    bcl.quantity_consumed,
    t.code as transaction_code,
    bcl.consumed_at
FROM batch_consumption_log bcl
LEFT JOIN stock_batches sb ON bcl.batch_id = sb.id
LEFT JOIN items i ON sb.item_id = i.item_id
LEFT JOIN transactions t ON bcl.transaction_id = t.id
ORDER BY bcl.consumed_at DESC
LIMIT 10;

-- ============================================
-- DIAGNOSTIC: If tables don't exist
-- ============================================

-- Check all tables in database
SELECT table_name 
FROM information_schema.tables 
WHERE table_schema = 'public' 
ORDER BY table_name;

-- Check if items table has batches-related columns
SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'items'
ORDER BY ordinal_position;

-- Check recent purchases to see if they have expiry dates
SELECT 
    t.code,
    t.date_time,
    ti.item_name,
    ti.quantity,
    ti.expiry_date  -- This column should exist
FROM transactions t
JOIN transaction_items ti ON t.id = ti.transaction_id
WHERE t.type = 'Buying'
    AND ti.expiry_date IS NOT NULL
ORDER BY t.date_time DESC
LIMIT 10;

-- ============================================
-- EXPECTED RESULTS INTERPRETATION
-- ============================================

/*
SCENARIO 1: Tables exist with data
✅ TEST 1: Shows stock_batches and batch_consumption_log
✅ TEST 2: Shows columns like id, batch_code, quantity_remaining, etc.
✅ TEST 3: Shows counts > 0
✅ TEST 4: Shows actual batch records
→ System is working! Check API/frontend connection

SCENARIO 2: Tables exist but empty
✅ TEST 1: Shows stock_batches table
✅ TEST 2: Shows column structure
❌ TEST 3: All counts are 0
❌ TEST 4: No records
→ Need to create test purchase with expiry date

SCENARIO 3: Tables don't exist
❌ TEST 1: Returns empty or no rows
❌ TEST 2: No columns found
❌ TEST 3: Error - relation does not exist
❌ TEST 4: Error - relation does not exist
→ Need to run: database/batch-management-schema.sql
*/
