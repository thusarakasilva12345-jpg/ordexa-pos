-- Performance Indexes for Fast Item Search
-- Run this to speed up sales and buying search queries

-- Index for item name search (most common)
CREATE INDEX IF NOT EXISTS idx_items_name_lower ON items (LOWER(item_name));

-- Index for item code search
CREATE INDEX IF NOT EXISTS idx_items_code_lower ON items (LOWER(item_code));

-- Index for barcode search (critical for barcode scanner)
CREATE INDEX IF NOT EXISTS idx_items_barcode_lower ON items (LOWER(barcode));

-- Composite index for active items (filtered in every search)
CREATE INDEX IF NOT EXISTS idx_items_active_name ON items (active, item_name) WHERE active = true;

-- Index for category lookups
CREATE INDEX IF NOT EXISTS idx_items_category ON items (category_id);

-- GIN index for full-text search (advanced, optional)
-- This enables faster LIKE searches across multiple columns
CREATE INDEX IF NOT EXISTS idx_items_search_gin ON items 
USING gin((LOWER(item_name) || ' ' || LOWER(COALESCE(item_code, '')) || ' ' || LOWER(COALESCE(barcode, ''))) gin_trgm_ops);

-- Enable the pg_trgm extension if not already enabled (required for GIN index above)
-- CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Analyze tables to update statistics
ANALYZE items;
ANALYZE categories;

-- Check index usage (run after some usage)
-- SELECT schemaname, tablename, indexname, idx_scan 
-- FROM pg_stat_user_indexes 
-- WHERE schemaname = 'public' AND tablename = 'items'
-- ORDER BY idx_scan;
