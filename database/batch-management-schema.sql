-- ============================================
-- Batch-wise Inventory Management System
-- FIFO (First-In-First-Out) Stock Tracking
-- ============================================

-- Create stock_batches table if not exists
CREATE TABLE IF NOT EXISTS stock_batches (
  id SERIAL PRIMARY KEY,
  item_id UUID REFERENCES items(item_id) ON DELETE CASCADE,
  batch_code VARCHAR(50) UNIQUE NOT NULL,
  quantity_added NUMERIC(10,3) NOT NULL DEFAULT 0,
  quantity_remaining NUMERIC(10,3) NOT NULL DEFAULT 0,
  expiry_date DATE,
  status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active', 'Expired', 'Consumed', 'Damaged')),
  supplier_id UUID REFERENCES suppliers(supplier_id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_stock_batches_item_id ON stock_batches(item_id);
CREATE INDEX IF NOT EXISTS idx_stock_batches_expiry_date ON stock_batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_stock_batches_status ON stock_batches(status);
CREATE INDEX IF NOT EXISTS idx_stock_batches_item_status ON stock_batches(item_id, status);
CREATE INDEX IF NOT EXISTS idx_stock_batches_expiry_status ON stock_batches(expiry_date, status);

-- Create batch consumption log table (optional - for audit trail)
CREATE TABLE IF NOT EXISTS batch_consumption_log (
  id SERIAL PRIMARY KEY,
  batch_id INTEGER REFERENCES stock_batches(id) ON DELETE CASCADE,
  transaction_id UUID REFERENCES transactions(id) ON DELETE SET NULL,
  quantity_consumed NUMERIC(10,3) NOT NULL,
  consumed_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_batch_consumption_batch_id ON batch_consumption_log(batch_id);
CREATE INDEX IF NOT EXISTS idx_batch_consumption_transaction_id ON batch_consumption_log(transaction_id);

-- Create trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_stock_batches_timestamp()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_update_stock_batches_timestamp ON stock_batches;
CREATE TRIGGER trg_update_stock_batches_timestamp
  BEFORE UPDATE ON stock_batches
  FOR EACH ROW
  EXECUTE FUNCTION update_stock_batches_timestamp();

-- Create function to auto-mark expired batches
CREATE OR REPLACE FUNCTION mark_expired_batches()
RETURNS INTEGER AS $$
DECLARE
  affected_count INTEGER;
BEGIN
  UPDATE stock_batches
  SET status = 'Expired',
      updated_at = NOW()
  WHERE status = 'Active'
    AND expiry_date < CURRENT_DATE
    AND quantity_remaining > 0;
  
  GET DIAGNOSTICS affected_count = ROW_COUNT;
  RETURN affected_count;
END;
$$ LANGUAGE plpgsql;

-- Sample query to check batch status
COMMENT ON TABLE stock_batches IS 'Batch-wise inventory tracking for FIFO (First-In-First-Out) stock management';
COMMENT ON COLUMN stock_batches.batch_code IS 'Unique batch identifier (e.g., B-20251018-001)';
COMMENT ON COLUMN stock_batches.quantity_added IS 'Initial quantity when batch was created';
COMMENT ON COLUMN stock_batches.quantity_remaining IS 'Current remaining quantity in this batch';
COMMENT ON COLUMN stock_batches.status IS 'Active=In use, Expired=Past expiry date, Consumed=Fully used, Damaged=Marked as loss';

-- Verify setup
DO $$
BEGIN
  RAISE NOTICE '✅ Batch management tables created successfully';
  RAISE NOTICE '📦 stock_batches table: % rows', (SELECT COUNT(*) FROM stock_batches);
  RAISE NOTICE '📝 batch_consumption_log table: % rows', (SELECT COUNT(*) FROM batch_consumption_log);
END $$;
