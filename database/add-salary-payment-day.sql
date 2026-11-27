-- Add salary_payment_day column to staff table
-- This allows each employee to have a custom salary payment day (1-31)
-- Default is 1 (first day of month)

ALTER TABLE staff 
ADD COLUMN IF NOT EXISTS salary_payment_day INTEGER DEFAULT 1 
CHECK (salary_payment_day >= 1 AND salary_payment_day <= 31);

COMMENT ON COLUMN staff.salary_payment_day IS 'Day of the month when salary is paid (1-31). Default is 1st of the month.';

-- Update existing staff to have default payment day of 1
UPDATE staff 
SET salary_payment_day = 1 
WHERE salary_payment_day IS NULL;
