-- Migration: Standardize unit names to use "liters" instead of "L"
-- Date: 2025-01-20
-- Purpose: Make unit naming consistent across the database

-- Update items table
UPDATE items 
SET unit = 'liters' 
WHERE unit = 'L';

-- Update transactions table (if it has unit column)
UPDATE transactions 
SET unit = 'liters' 
WHERE unit = 'L';

-- Update buying_items table
UPDATE buying_items 
SET unit = 'liters' 
WHERE unit = 'L';

-- Verify the changes
SELECT 
    item_name, 
    unit, 
    category,
    current_stock
FROM items 
WHERE unit = 'liters'
ORDER BY item_name;

-- Show summary of units
SELECT 
    unit,
    COUNT(*) as count
FROM items
GROUP BY unit
ORDER BY count DESC;
