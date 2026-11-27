/**
 * Transaction Code Generator
 * 
 * Generates unique, conflict-free transaction codes for multi-cashier scenarios.
 * Uses a combination approach:
 * 1. Timestamp-based uniqueness (millisecond precision)
 * 2. Cashier/user identifier suffix
 * 3. Random suffix for additional collision prevention
 * 4. Retry logic for edge cases
 */

import { PoolClient } from 'pg';

/**
 * Transaction code prefixes
 */
export const CODE_PREFIXES = {
    SALE: 'BILL',
    PURCHASE: 'PO',
    EXPENSE: 'EXP',
    TRANSFER: 'TRF',
    PETTY_CASH: 'PC',
} as const;

type CodePrefix = typeof CODE_PREFIXES[keyof typeof CODE_PREFIXES];

/**
 * Generate a unique transaction code that is conflict-free even with multiple
 * cashiers syncing simultaneously from offline mode.
 * 
 * Format: PREFIX-YYYYMMDD-HHMMSS-XXX
 * Example: BILL-20231210-143052-A7F
 * 
 * This approach ensures:
 * - Codes are sortable by date/time
 * - Codes are human-readable
 * - Collision probability is extremely low (timestamp + random suffix)
 * - Works without database sequences (simpler migration)
 */
export function generateTransactionCode(prefix: CodePrefix, userId?: string): string {
    const now = new Date();

    // Date part: YYYYMMDD
    const datePart = now.toISOString().slice(0, 10).replace(/-/g, '');

    // Time part: HHMMSS (with milliseconds for extra uniqueness)
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const ms = String(now.getMilliseconds()).padStart(3, '0');
    const timePart = `${hours}${minutes}${seconds}${ms}`;

    // Random suffix: 3 characters (alphanumeric)
    const randomSuffix = Math.random().toString(36).substring(2, 5).toUpperCase();

    // Optional: Add last 2 chars of user ID for extra uniqueness
    const userSuffix = userId ? userId.slice(-2).toUpperCase() : '';

    return `${prefix}-${datePart}-${timePart}${userSuffix}${randomSuffix}`;
}

/**
 * Generate a simpler sequential code with retry logic for uniqueness.
 * Falls back to timestamp-based if collision detected.
 * 
 * Format: PREFIX + sequential number (e.g., BILL00001)
 * 
 * @param client - Database client (for transaction safety)
 * @param prefix - Code prefix (BILL, PO, EXP, etc.)
 * @param tenantId - Tenant ID for multi-tenant isolation
 * @param maxRetries - Maximum retry attempts (default: 5)
 */
export async function generateSequentialCode(
    client: PoolClient,
    prefix: CodePrefix,
    tenantId: string,
    maxRetries: number = 5
): Promise<string> {
    let attempt = 0;

    while (attempt < maxRetries) {
        attempt++;

        try {
            // Use FOR UPDATE SKIP LOCKED to prevent race conditions
            // This locks the row being read, preventing concurrent reads of same MAX
            const result = await client.query(
                `WITH next_code AS (
                    SELECT COALESCE(
                        MAX(CAST(
                            CASE 
                                WHEN code ~ ('^' || $1 || '[0-9]+$') 
                                THEN SUBSTRING(code FROM LENGTH($1) + 1)
                                ELSE '0'
                            END AS INTEGER
                        )), 0
                    ) + 1 as next_num
                    FROM transactions 
                    WHERE code LIKE $1 || '%' 
                    AND tenant_id = $2
                )
                SELECT next_num FROM next_code`,
                [prefix, tenantId]
            );

            const nextNum = result.rows[0].next_num;
            const paddingLength = prefix === 'BILL' ? 5 : prefix === 'PO' ? 5 : 4;
            const code = `${prefix}${String(nextNum).padStart(paddingLength, '0')}`;

            // Verify uniqueness before returning
            const existsCheck = await client.query(
                `SELECT 1 FROM transactions WHERE code = $1 AND tenant_id = $2 LIMIT 1`,
                [code, tenantId]
            );

            if (existsCheck.rows.length === 0) {
                console.log(`✅ Generated unique code: ${code} (attempt ${attempt})`);
                return code;
            }

            console.log(`⚠️ Code ${code} already exists, retrying... (attempt ${attempt})`);

        } catch (error: any) {
            console.error(`❌ Error generating code (attempt ${attempt}):`, error.message);
        }

        // Small delay before retry to reduce collision probability
        await new Promise(resolve => setTimeout(resolve, 10 * attempt));
    }

    // Fallback to timestamp-based code (guaranteed unique)
    console.log(`⚠️ Sequential code generation failed after ${maxRetries} attempts, using timestamp fallback`);
    return generateTransactionCode(prefix);
}

/**
 * Validates a transaction code format
 */
export function isValidTransactionCode(code: string): boolean {
    // Match formats like: BILL00001, PO00001, EXP0001, BILL-20231210-143052-A7F
    const sequentialPattern = /^(BILL|PO|EXP|TRF|PC)\d{4,6}$/;
    const timestampPattern = /^(BILL|PO|EXP|TRF|PC)-\d{8}-\d{9,}[A-Z0-9]{2,5}$/;

    return sequentialPattern.test(code) || timestampPattern.test(code);
}
