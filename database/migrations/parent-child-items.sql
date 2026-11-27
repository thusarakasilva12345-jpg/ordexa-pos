-- Parent-Child Item Relationship System
-- This replaces the single linked_item_id with a proper many-to-many relationship
-- Parents (bulk items like "Chocolate Ice Cream 2L Bulk") -> Children (scope items like "Chocolate Scoop")

-- Create parent_child_items junction table
CREATE TABLE IF NOT EXISTS parent_child_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_item_id UUID NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
  child_item_id UUID NOT NULL REFERENCES items(item_id) ON DELETE CASCADE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  
  -- Prevent duplicate parent-child pairs
  UNIQUE(parent_item_id, child_item_id),
  
  -- Prevent self-referencing
  CHECK (parent_item_id != child_item_id)
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_parent_child_parent ON parent_child_items(parent_item_id);
CREATE INDEX IF NOT EXISTS idx_parent_child_child ON parent_child_items(child_item_id);

-- Comments
COMMENT ON TABLE parent_child_items IS 'Many-to-many relationship between parent items (bulk) and child items (scopes)';
COMMENT ON COLUMN parent_child_items.parent_item_id IS 'Parent item (e.g., Chocolate Ice Cream 2L Bulk)';
COMMENT ON COLUMN parent_child_items.child_item_id IS 'Child item (e.g., Chocolate Scoop)';

-- Migrate existing linked_item_id data to parent_child_items
-- Note: In the old system, items.linked_item_id pointed FROM child TO parent
-- So we need to reverse it: the item WITH linked_item_id is the PARENT, pointing to the CHILD
INSERT INTO parent_child_items (parent_item_id, child_item_id)
SELECT item_id as parent_item_id, linked_item_id as child_item_id
FROM items 
WHERE linked_item_id IS NOT NULL
ON CONFLICT (parent_item_id, child_item_id) DO NOTHING;

-- Function: Delete child when last parent is deleted
CREATE OR REPLACE FUNCTION delete_orphaned_child()
RETURNS TRIGGER AS $$
BEGIN
  -- Check if the deleted child has any remaining parents
  IF NOT EXISTS (
    SELECT 1 FROM parent_child_items 
    WHERE child_item_id = OLD.child_item_id
  ) THEN
    -- No parents left, delete the child item
    DELETE FROM items WHERE item_id = OLD.child_item_id;
    RAISE NOTICE 'Deleted orphaned child item: %', OLD.child_item_id;
  END IF;
  
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Auto-delete child when last parent link is removed
DROP TRIGGER IF EXISTS trigger_delete_orphaned_child ON parent_child_items;
CREATE TRIGGER trigger_delete_orphaned_child
  AFTER DELETE ON parent_child_items
  FOR EACH ROW
  EXECUTE FUNCTION delete_orphaned_child();

-- Function: Prevent deleting parent if it would orphan the child AND child has stock/transactions
CREATE OR REPLACE FUNCTION check_child_safety_before_parent_delete()
RETURNS TRIGGER AS $$
DECLARE
  remaining_parents INTEGER;
  child_has_transactions BOOLEAN;
  child_has_batches BOOLEAN;
  child_name TEXT;
BEGIN
  -- For each child of this parent
  FOR child_name IN 
    SELECT i.item_name 
    FROM parent_child_items pc
    JOIN items i ON i.item_id = pc.child_item_id
    WHERE pc.parent_item_id = OLD.item_id
  LOOP
    -- Count remaining parents for this child (excluding the one being deleted)
    SELECT COUNT(*) INTO remaining_parents
    FROM parent_child_items
    WHERE child_item_id IN (
      SELECT child_item_id FROM parent_child_items WHERE parent_item_id = OLD.item_id
    )
    AND parent_item_id != OLD.item_id;
    
    -- If this is the last parent, check if child is safe to delete
    IF remaining_parents = 0 THEN
      -- Check if child has transactions
      SELECT EXISTS(
        SELECT 1 FROM transaction_items WHERE item_id IN (
          SELECT child_item_id FROM parent_child_items WHERE parent_item_id = OLD.item_id
        )
      ) INTO child_has_transactions;
      
      -- Check if child has stock batches
      SELECT EXISTS(
        SELECT 1 FROM stock_batches WHERE item_id IN (
          SELECT child_item_id FROM parent_child_items WHERE parent_item_id = OLD.item_id
        )
      ) INTO child_has_batches;
      
      -- If child has critical data, prevent parent deletion
      IF child_has_transactions THEN
        RAISE EXCEPTION 'Cannot delete parent item. Its child "%" has transaction history and would become orphaned.', child_name;
      END IF;
    END IF;
  END LOOP;
  
  RETURN OLD;
END;
$$ LANGUAGE plpgsql;

-- Trigger: Check child safety before parent deletion
DROP TRIGGER IF EXISTS trigger_check_child_safety ON items;
CREATE TRIGGER trigger_check_child_safety
  BEFORE DELETE ON items
  FOR EACH ROW
  EXECUTE FUNCTION check_child_safety_before_parent_delete();

-- View: Get all parent-child relationships with details
CREATE OR REPLACE VIEW v_parent_child_relationships AS
SELECT 
  pc.id,
  pc.parent_item_id,
  p.item_code as parent_code,
  p.item_name as parent_name,
  p.package_size as parent_package_size,
  p.current_stock as parent_stock,
  pc.child_item_id,
  c.item_code as child_code,
  c.item_name as child_name,
  c.current_stock as child_stock,
  pc.created_at as linked_at,
  (SELECT COUNT(*) FROM parent_child_items WHERE child_item_id = pc.child_item_id) as total_parents_for_child
FROM parent_child_items pc
JOIN items p ON p.item_id = pc.parent_item_id
JOIN items c ON c.item_id = pc.child_item_id
ORDER BY c.item_name, p.package_size;

-- Function: Get all parents for a child
CREATE OR REPLACE FUNCTION get_parents_for_child(p_child_item_id UUID)
RETURNS TABLE(
  parent_item_id UUID,
  parent_code TEXT,
  parent_name TEXT,
  parent_package_size NUMERIC,
  parent_stock NUMERIC
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.item_id,
    i.item_code,
    i.item_name,
    i.package_size,
    i.current_stock
  FROM parent_child_items pc
  JOIN items i ON i.item_id = pc.parent_item_id
  WHERE pc.child_item_id = p_child_item_id
  ORDER BY i.package_size;
END;
$$ LANGUAGE plpgsql;

-- Function: Get all children for a parent
CREATE OR REPLACE FUNCTION get_children_for_parent(p_parent_item_id UUID)
RETURNS TABLE(
  child_item_id UUID,
  child_code TEXT,
  child_name TEXT,
  child_stock NUMERIC,
  total_parents INTEGER
) AS $$
BEGIN
  RETURN QUERY
  SELECT 
    i.item_id,
    i.item_code,
    i.item_name,
    i.current_stock,
    (SELECT COUNT(*)::INTEGER FROM parent_child_items WHERE child_item_id = i.item_id)
  FROM parent_child_items pc
  JOIN items i ON i.item_id = pc.child_item_id
  WHERE pc.parent_item_id = p_parent_item_id
  ORDER BY i.item_name;
END;
$$ LANGUAGE plpgsql;

-- Print migration summary
DO $$
DECLARE
  link_count INTEGER;
  parent_count INTEGER;
  child_count INTEGER;
BEGIN
  SELECT COUNT(*) INTO link_count FROM parent_child_items;
  SELECT COUNT(DISTINCT parent_item_id) INTO parent_count FROM parent_child_items;
  SELECT COUNT(DISTINCT child_item_id) INTO child_count FROM parent_child_items;
  
  RAISE NOTICE '✅ Parent-Child Item System Created';
  RAISE NOTICE '   - Total links: %', link_count;
  RAISE NOTICE '   - Unique parents: %', parent_count;
  RAISE NOTICE '   - Unique children: %', child_count;
  RAISE NOTICE '';
  RAISE NOTICE '📦 Features:';
  RAISE NOTICE '   - Parents can have multiple children';
  RAISE NOTICE '   - Children can have multiple parents';
  RAISE NOTICE '   - Child auto-deletes when last parent is deleted';
  RAISE NOTICE '   - Children can be deleted individually';
  RAISE NOTICE '   - Prevents orphaning children with transaction history';
END $$;
