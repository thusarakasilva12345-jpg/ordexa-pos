-- ============================================
-- TRANSACTION TABLE OPTIMIZATIONS
-- Critical: Transactions grow daily and need maximum performance
-- ============================================

-- 1. COMPOSITE INDEX for common filter combinations
-- Most users filter by date + type (e.g., "show me today's sales")
CREATE INDEX IF NOT EXISTS idx_transactions_date_type ON transactions(date_time DESC, type);

-- 2. INDEX for customer search (selling transactions)
-- GIN index for fast ILIKE searches on customer names
CREATE INDEX IF NOT EXISTS idx_transactions_customer_gin ON transactions 
USING GIN (customer_name gin_trgm_ops) 
WHERE type = 'Selling';

-- 3. INDEX for supplier search (buying transactions)  
-- Join optimization - supplier_id is frequently joined
CREATE INDEX IF NOT EXISTS idx_transactions_supplier ON transactions(supplier_id, date_time DESC)
WHERE supplier_id IS NOT NULL;

-- 4. PARTIAL INDEX for recent transactions
-- Most queries are for recent data (last 30 days)
-- Note: CURRENT_DATE is not IMMUTABLE, so we skip this index
-- Alternative: Create manually after each month or use fixed dates

-- ============================================
-- TRANSACTION_ITEMS TABLE OPTIMIZATIONS  
-- (Table for line items of each transaction)
-- ============================================

-- 1. Composite index for item lookups
CREATE INDEX IF NOT EXISTS idx_transaction_items_item ON transaction_items(item_id, transaction_id);

-- 2. Index for transaction lookup (already covered by FK but explicit for performance)
CREATE INDEX IF NOT EXISTS idx_transaction_items_txn ON transaction_items(transaction_id);

-- ============================================
-- ENABLE POSTGRESQL TEXT SEARCH EXTENSION
-- For faster ILIKE queries
-- ============================================
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- ============================================
-- MATERIALIZED VIEW for daily statistics
-- Pre-computed daily stats for dashboard
-- ============================================
CREATE MATERIALIZED VIEW IF NOT EXISTS daily_transaction_stats AS
SELECT 
  DATE(date_time) as transaction_date,
  type,
  payment_method,
  COUNT(*) as transaction_count,
  SUM(amount) as total_amount,
  AVG(amount) as average_amount,
  MIN(amount) as min_amount,
  MAX(amount) as max_amount
FROM transactions
GROUP BY DATE(date_time), type, payment_method
ORDER BY transaction_date DESC, type;

-- Index on materialized view for fast lookups
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_stats_date_type ON daily_transaction_stats(transaction_date DESC, type, payment_method);

-- Refresh function (call this daily via cron or manually)
CREATE OR REPLACE FUNCTION refresh_daily_stats() 
RETURNS void AS $$
BEGIN
  REFRESH MATERIALIZED VIEW CONCURRENTLY daily_transaction_stats;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- TABLE STATISTICS UPDATE
-- Ensure query planner has accurate statistics
-- ============================================
ANALYZE transactions;
ANALYZE items;
ANALYZE suppliers;

-- ============================================
-- VACUUM for performance (run periodically)
-- ============================================
VACUUM ANALYZE transactions;

-- ============================================
-- PARTITION MANAGEMENT FUNCTIONS
-- ============================================

-- Function to check partition health
CREATE OR REPLACE FUNCTION check_partition_health()
RETURNS TABLE(
  partition_name TEXT,
  row_count BIGINT,
  size_mb NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    c.relname::TEXT as partition_name,
    c.reltuples::BIGINT as row_count,
    ROUND((pg_total_relation_size(c.oid) / 1024.0 / 1024.0)::NUMERIC, 2) as size_mb
  FROM pg_class c
  JOIN pg_inherits i ON c.oid = i.inhrelid
  JOIN pg_class p ON i.inhparent = p.oid
  WHERE p.relname IN ('transactions')
  ORDER BY c.relname;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- QUERY PERFORMANCE MONITORING
-- ============================================

-- Note: Requires pg_stat_statements extension
-- Enable in postgresql.conf: shared_preload_libraries = 'pg_stat_statements'
-- Then: CREATE EXTENSION pg_stat_statements;

-- View to see slow queries (if pg_stat_statements is available)
-- SELECT query, calls, total_exec_time, mean_exec_time 
-- FROM pg_stat_statements 
-- WHERE query ILIKE '%transactions%' AND mean_exec_time > 100
-- ORDER BY mean_exec_time DESC LIMIT 20;

-- ============================================
-- RECOMMENDATIONS
-- ============================================
-- 1. Run VACUUM ANALYZE daily during off-peak hours
-- 2. Refresh materialized view daily: SELECT refresh_daily_stats();
-- 3. Create new partitions monthly: SELECT create_monthly_partitions();
-- 4. Monitor partition health weekly: SELECT * FROM check_partition_health();
-- 5. Check for slow queries: SELECT * FROM slow_transaction_queries;
-- 6. Keep only last 2 years of data, archive older transactions
-- 7. Consider connection pooling (PgBouncer) if concurrent users > 50
-- 8. Set work_mem to 16MB-32MB for better sort performance
-- 9. Enable pg_stat_statements for query monitoring
-- 10. Schedule auto-vacuum on transactions table

COMMENT ON MATERIALIZED VIEW daily_transaction_stats IS 
'Pre-computed daily transaction statistics. Refresh daily with: SELECT refresh_daily_stats();';

COMMENT ON FUNCTION check_partition_health IS 
'Monitor partition sizes and row counts to ensure balanced distribution.';
