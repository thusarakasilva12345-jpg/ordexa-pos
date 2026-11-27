-- Add settings JSONB column to companies table for storing company-specific settings
-- like allowSellingOverStock

ALTER TABLE companies 
ADD COLUMN IF NOT EXISTS settings JSONB DEFAULT '{}';

-- Add comment for documentation
COMMENT ON COLUMN companies.settings IS 'Company-specific settings like allowSellingOverStock stored as JSON';
