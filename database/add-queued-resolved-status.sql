-- Add 'Queued' and 'Resolved' to stock_batches status constraint
-- This allows expiry management to queue items for removal and mark as resolved

-- Drop the old constraint
ALTER TABLE stock_batches 
DROP CONSTRAINT IF EXISTS stock_batches_status_check;

-- Add new constraint with Queued and Resolved
ALTER TABLE stock_batches 
ADD CONSTRAINT stock_batches_status_check 
CHECK (status IN ('Active', 'Expired', 'Consumed', 'Damaged', 'Queued', 'Resolved'));

-- Verify the change
DO $$
BEGIN
  RAISE NOTICE '✅ Updated stock_batches status constraint';
  RAISE NOTICE '✅ Now supports: Active, Expired, Consumed, Damaged, Queued, Resolved';
END $$;
