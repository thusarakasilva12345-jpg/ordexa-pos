-- ============================================
-- Production Testing Data Cleanup Script
-- Cleans all transactional data while keeping:
-- - Login credentials (users table)
-- - Categories (categories table)
-- ============================================

BEGIN;

-- 1. Delete all batches
DELETE FROM stock_batches;
RAISE NOTICE 'Deleted all stock batches';

-- 2. Delete all transaction items (must be before transactions due to foreign key)
DELETE FROM transaction_items;
RAISE NOTICE 'Deleted all transaction items';

-- 3. Delete all transactions
DELETE FROM transactions;
RAISE NOTICE 'Deleted all transactions';

-- 4. Delete all cheques
DELETE FROM cheques;
RAISE NOTICE 'Deleted all cheques';

-- 5. Delete all credit purchases
DELETE FROM credit_purchases;
RAISE NOTICE 'Deleted all credit purchases';

-- 6. Delete all staff ledger entries
DELETE FROM staff_ledger;
RAISE NOTICE 'Deleted all staff ledger entries';

-- 7. Delete all staff payroll entries
DELETE FROM staff_payroll;
RAISE NOTICE 'Deleted all staff payroll entries';

-- 8. Delete all staff capital entries
DELETE FROM staff_capital;
RAISE NOTICE 'Deleted all staff capital entries';

-- 9. Delete all staff members
DELETE FROM staff;
RAISE NOTICE 'Deleted all staff members';

-- 10. Delete all expenses
DELETE FROM expenses;
RAISE NOTICE 'Deleted all expenses';

-- 11. Delete all cash balance records
DELETE FROM cash_balance;
RAISE NOTICE 'Deleted all cash balance records';

-- 12. Delete all recipe ingredients (must be before recipes)
DELETE FROM recipe_ingredients;
RAISE NOTICE 'Deleted all recipe ingredients';

-- 13. Delete all recipes
DELETE FROM recipes;
RAISE NOTICE 'Deleted all recipes';

-- 14. Reset all inventory items to zero stock
UPDATE items 
SET current_stock = 0, 
    expire_date = NULL,
    updated_at = NOW();
RAISE NOTICE 'Reset all inventory items to zero stock';

-- 15. Delete all suppliers (optional - comment out if you want to keep suppliers)
DELETE FROM suppliers;
RAISE NOTICE 'Deleted all suppliers';

-- 16. Reset sequences to start from 1
-- This ensures new records start with clean IDs
ALTER SEQUENCE IF EXISTS transactions_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS transaction_items_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS stock_batches_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS cheques_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS credit_purchases_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS staff_ledger_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS staff_payroll_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS staff_capital_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS expenses_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS cash_balance_id_seq RESTART WITH 1;
ALTER SEQUENCE IF EXISTS recipe_ingredients_id_seq RESTART WITH 1;
RAISE NOTICE 'Reset all sequences';

-- Show what was kept
SELECT 'KEPT - Users:' as info, COUNT(*) as count FROM users
UNION ALL
SELECT 'KEPT - Categories:', COUNT(*) FROM categories
UNION ALL
SELECT 'KEPT - Items (with zero stock):', COUNT(*) FROM items;

COMMIT;

RAISE NOTICE '✅ Database cleaned successfully for production testing!';
RAISE NOTICE '✅ Kept: Login credentials and categories';
RAISE NOTICE '✅ Cleaned: All transactions, batches, staff, expenses, cheques, liabilities';
