-- Add restriction columns to items table
ALTER TABLE items 
ADD COLUMN IF NOT EXISTS restrict_from_buying BOOLEAN DEFAULT false,
ADD COLUMN IF NOT EXISTS restrict_from_selling BOOLEAN DEFAULT false;

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_items_buying_restriction ON items(restrict_from_buying) WHERE restrict_from_buying = false;
CREATE INDEX IF NOT EXISTS idx_items_selling_restriction ON items(restrict_from_selling) WHERE restrict_from_selling = false;

-- Add comments
COMMENT ON COLUMN items.restrict_from_buying IS 'If true, this item cannot be purchased (hidden from buying search)';
COMMENT ON COLUMN items.restrict_from_selling IS 'If true, this item cannot be sold (hidden from selling search)';
