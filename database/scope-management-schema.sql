-- ============================================
-- Scope Management System
-- Database Schema for Ice Cream Scope Tracking
-- ============================================

-- Create Scope category if it doesn't exist
INSERT INTO categories (name, type, description, is_default)
VALUES ('Scope', 'product', 'Ice cream scope items for bucket management', false)
ON CONFLICT (name) DO NOTHING;

-- ============================================
-- SCOPE SOURCE LINKS TABLE
-- Links bulk items (ice cream sources) to scope items
-- ============================================
CREATE TABLE IF NOT EXISTS scope_source_links (
  id SERIAL PRIMARY KEY,
  scope_item_id UUID REFERENCES items(item_id) ON DELETE CASCADE,
  source_item_id UUID REFERENCES items(item_id) ON DELETE CASCADE,
  scopes_per_unit NUMERIC(10,3) DEFAULT 1,  -- How many scopes per unit of source
  active BOOLEAN DEFAULT true,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW(),
  UNIQUE(scope_item_id, source_item_id)
);

CREATE INDEX IF NOT EXISTS idx_scope_source_links_scope ON scope_source_links(scope_item_id);
CREATE INDEX IF NOT EXISTS idx_scope_source_links_source ON scope_source_links(source_item_id);
CREATE INDEX IF NOT EXISTS idx_scope_source_links_active ON scope_source_links(active);

-- ============================================
-- SCOPE INVENTORY TABLE  
-- Tracks transferred scope buckets (Active inventory ready for sale)
-- ============================================
CREATE TABLE IF NOT EXISTS scope_inventory (
  id SERIAL PRIMARY KEY,
  scope_item_id UUID REFERENCES items(item_id) ON DELETE CASCADE,
  bucket_name VARCHAR(100) NOT NULL,         -- e.g., "Bucket 1", "Bucket 2"
  quantity_transferred NUMERIC(10,3) NOT NULL, -- Amount transferred to bucket
  buckets_remaining NUMERIC(10,3) NOT NULL,  -- Current remaining amount
  status VARCHAR(20) DEFAULT 'Active' CHECK (status IN ('Active', 'Consumed', 'Expired')),
  transferred_by VARCHAR(100),
  transferred_at TIMESTAMP DEFAULT NOW(),
  consumed_at TIMESTAMP,
  notes TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scope_inventory_item ON scope_inventory(scope_item_id);
CREATE INDEX IF NOT EXISTS idx_scope_inventory_bucket ON scope_inventory(bucket_name);
CREATE INDEX IF NOT EXISTS idx_scope_inventory_status ON scope_inventory(status);
CREATE INDEX IF NOT EXISTS idx_scope_inventory_transferred ON scope_inventory(transferred_at);

-- ============================================
-- SCOPE CONSUMPTION LOG TABLE
-- Audit trail of scope consumption from sales
-- ============================================
CREATE TABLE IF NOT EXISTS scope_consumption_log (
  id SERIAL PRIMARY KEY,
  scope_inventory_id INTEGER REFERENCES scope_inventory(id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES transactions(id) ON DELETE CASCADE,
  scopes_consumed NUMERIC(10,3) NOT NULL,    -- Number of scopes sold
  buckets_consumed NUMERIC(10,3) NOT NULL,   -- Equivalent bucket amount
  consumed_by VARCHAR(100),
  consumed_at TIMESTAMP DEFAULT NOW(),
  notes TEXT
);

CREATE INDEX IF NOT EXISTS idx_scope_consumption_inventory ON scope_consumption_log(scope_inventory_id);
CREATE INDEX IF NOT EXISTS idx_scope_consumption_transaction ON scope_consumption_log(transaction_id);
CREATE INDEX IF NOT EXISTS idx_scope_consumption_date ON scope_consumption_log(consumed_at);

-- ============================================
-- FUNCTION: Consume scopes from inventory (FIFO)
-- ============================================
CREATE OR REPLACE FUNCTION consume_scopes_from_inventory(
  p_scope_item_id UUID,
  p_scopes_needed NUMERIC,
  p_transaction_id UUID
) RETURNS TABLE (
  inventory_id INTEGER,
  scopes_consumed NUMERIC,
  buckets_consumed NUMERIC
) AS $$
DECLARE
  v_remaining_needed NUMERIC := p_scopes_needed;
  v_inventory_record RECORD;
BEGIN
  -- Loop through active inventory in FIFO order (oldest first)
  FOR v_inventory_record IN
    SELECT id, buckets_remaining
    FROM scope_inventory
    WHERE scope_item_id = p_scope_item_id
      AND status = 'Active'
      AND buckets_remaining > 0
    ORDER BY transferred_at ASC
  LOOP
    -- Calculate how much we can take from this inventory
    DECLARE
      v_buckets_to_consume NUMERIC;
      v_scopes_from_this NUMERIC;
    BEGIN
      IF v_inventory_record.buckets_remaining >= v_remaining_needed THEN
        -- This inventory has enough
        v_buckets_to_consume := v_remaining_needed;
        v_scopes_from_this := v_remaining_needed;
      ELSE
        -- Take all from this inventory
        v_buckets_to_consume := v_inventory_record.buckets_remaining;
        v_scopes_from_this := v_inventory_record.buckets_remaining;
      END IF;

      -- Update inventory
      UPDATE scope_inventory
      SET 
        buckets_remaining = buckets_remaining - v_buckets_to_consume,
        status = CASE 
          WHEN buckets_remaining - v_buckets_to_consume <= 0 THEN 'Consumed'
          ELSE 'Active'
        END,
        consumed_at = CASE 
          WHEN buckets_remaining - v_buckets_to_consume <= 0 THEN NOW()
          ELSE consumed_at
        END,
        updated_at = NOW()
      WHERE id = v_inventory_record.id;

      -- Log consumption
      INSERT INTO scope_consumption_log (
        scope_inventory_id,
        transaction_id,
        scopes_consumed,
        buckets_consumed,
        consumed_at
      ) VALUES (
        v_inventory_record.id,
        p_transaction_id,
        v_scopes_from_this,
        v_buckets_to_consume,
        NOW()
      );

      -- Return this consumption record
      inventory_id := v_inventory_record.id;
      scopes_consumed := v_scopes_from_this;
      buckets_consumed := v_buckets_to_consume;
      RETURN NEXT;

      -- Reduce remaining needed
      v_remaining_needed := v_remaining_needed - v_scopes_from_this;

      -- Exit if we've fulfilled the requirement
      EXIT WHEN v_remaining_needed <= 0;
    END;
  END LOOP;

  -- Check if we fulfilled the requirement
  IF v_remaining_needed > 0 THEN
    RAISE EXCEPTION 'Insufficient scope inventory. Still need % scopes.', v_remaining_needed;
  END IF;

  RETURN;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- VIEW: Scope Inventory Summary
-- ============================================
CREATE OR REPLACE VIEW v_scope_inventory_summary AS
SELECT 
  i.item_id,
  i.item_name as scope_name,
  i.unit,
  COUNT(DISTINCT si.id) as total_buckets,
  SUM(CASE WHEN si.status = 'Active' THEN 1 ELSE 0 END) as active_buckets,
  SUM(si.quantity_transferred) as total_transferred,
  SUM(si.buckets_remaining) as total_remaining,
  SUM(CASE WHEN si.status = 'Active' THEN si.buckets_remaining ELSE 0 END) as active_remaining
FROM items i
JOIN categories c ON i.category_id = c.id
LEFT JOIN scope_inventory si ON i.item_id = si.scope_item_id
WHERE c.name = 'Scope' AND i.active = true
GROUP BY i.item_id, i.item_name, i.unit;

-- ============================================
-- SAMPLE DATA (Optional - for testing)
-- ============================================
COMMENT ON TABLE scope_source_links IS 'Links bulk items (e.g., 5L ice cream) to scope items (e.g., Vanilla Scope)';
COMMENT ON TABLE scope_inventory IS 'Tracks ice cream buckets transferred and ready for scooping';
COMMENT ON TABLE scope_consumption_log IS 'Audit trail of scope consumption from sales transactions';
COMMENT ON FUNCTION consume_scopes_from_inventory IS 'FIFO consumption of scopes from bucket inventory during sales';
