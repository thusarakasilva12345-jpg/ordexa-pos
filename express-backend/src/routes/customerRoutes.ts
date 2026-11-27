import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError } from '../utils/response';
import { v4 as uuidv4 } from 'uuid';

const router = express.Router();

router.post('/create-or-find', async (req: Request, res: Response) => {
    try {
        const { name, phone = null, notes = null } = req.body; // Default phone/notes to null

        // Basic validation
        if (!name && !phone) {
            return validationError(res, "Name or phone required");
        }

        const db = getDatabase();

        // 1. Try to find existing customer
        // We use a more robust query that handles nulls properly
        let queryStr = "SELECT *, customer_id as id FROM customers WHERE ";
        const queryParams: any[] = [];

        if (phone && name) {
            queryStr += "phone = $1 OR name = $2";
            queryParams.push(phone, name);
        } else if (phone) {
            queryStr += "phone = $1";
            queryParams.push(phone);
        } else {
            queryStr += "name = $1";
            queryParams.push(name);
        }

        // Safety limit
        queryStr += " LIMIT 1";

        let result = await db.query(queryStr, queryParams);
        let customer = result.rows[0];

        if (!customer) {
            // 2. Create new customer with explicit UUID
            const newCustomerId = uuidv4();

            console.log(`[Customer] Creating new customer: ${name}, Phone: ${phone}, ID: ${newCustomerId}`);

            try {
                // Using explicit columns based on schema knowledge
                result = await db.query(
                    `INSERT INTO customers (
                        customer_id, 
                        name, 
                        phone, 
                        notes, 
                        created_at, 
                        updated_at
                    ) VALUES ($1, $2, $3, $4, NOW(), NOW()) RETURNING customer_id as id, *`,
                    [newCustomerId, name, phone, notes]
                );
                customer = result.rows[0];
            } catch (insertError: any) {
                console.error('[Customer] INSERT Error details:', insertError);
                // Fallback: maybe DB doesn't support the specific columns we thought?
                // But we saw the schema. If verification fails, we throw.
                throw new Error(`Insert failed: ${insertError.message}`);
            }
        }

        return successResponse(res, customer);
    } catch (error: any) {
        console.error('[Customer] Error creating/finding customer:', error);
        return errorResponse(res, 'Failed to create/find customer', 500, error.message);
    }
});

// GET /api/customers
router.get('/', async (req: Request, res: Response) => {
    try {
        const rawQuery = (req.query.q as string) || "";

        // Normalize query: trim and collapse multiple spaces
        const query = rawQuery.trim().replace(/\s+/g, ' ');

        // Split query into words for typo tolerance
        const queryWords = query.toLowerCase().split(' ').filter(w => w.length > 0);
        const wordPatterns = queryWords.map(word => `%${word}%`);

        const db = getDatabase();
        let result;

        if (query) {
            // Build dynamic parameters: [query, ...wordPatterns]
            const params = [query, ...wordPatterns];

            // Build word-level matching conditions
            const wordMatchConditions = queryWords.length > 0
                ? `OR (${queryWords.map((_, idx) => `LOWER(c.name) LIKE $${idx + 2} OR c.phone LIKE $${idx + 2}`).join(' OR ')})`
                : '';

            result = await db.query(
                `SELECT 
          c.customer_id as id,
          c.*,
          COUNT(t.id) as total_purchases,
          COALESCE(SUM(t.amount), 0) as total_spent,
          MAX(t.date_time) as last_purchase,
          CASE 
            -- Exact match (phone or name)
            WHEN c.phone = $1 OR TRIM(LOWER(c.name)) = LOWER($1) THEN 1000
            -- Phone starts with query
            WHEN c.phone LIKE $1 || '%' THEN 900
            -- Name starts with query
            WHEN TRIM(LOWER(c.name)) LIKE LOWER($1) || '%' THEN 800
            -- Phone contains query
            WHEN c.phone LIKE '%' || $1 || '%' THEN 700
            -- Name contains query (space-normalized)
            WHEN LOWER(REPLACE(TRIM(c.name), ' ', '')) LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' THEN 600
            -- Word-by-word matching (typo tolerance)
            ${queryWords.length > 0 ? `WHEN (${queryWords.map((_, idx) => `LOWER(c.name) LIKE $${idx + 2}`).join(' OR ')}) THEN 500` : ''}
            -- Partial match (min 3 chars)
            WHEN LENGTH($1) >= 3 AND LOWER(c.name) LIKE '%' || LOWER($1) || '%' THEN 400
            ELSE 300
          END as match_score
         FROM customers c
         LEFT JOIN transactions t ON c.phone = t.customer_phone
         WHERE 
           -- Exact matches
           c.phone = $1 OR 
           TRIM(LOWER(c.name)) = LOWER($1) OR
           -- Starts with matches
           c.phone LIKE $1 || '%' OR 
           TRIM(LOWER(c.name)) LIKE LOWER($1) || '%' OR
           -- Contains matches
           c.phone LIKE '%' || $1 || '%' OR 
           LOWER(c.name) LIKE '%' || LOWER($1) || '%' OR
           -- Space-normalized matching
           LOWER(REPLACE(TRIM(c.name), ' ', '')) LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%'
           -- Word-level matching
           ${wordMatchConditions}
         GROUP BY c.customer_id
         ORDER BY match_score DESC, c.created_at DESC 
         LIMIT 20`,
                params
            );
        } else {
            result = await db.query(
                `SELECT 
          c.customer_id as id,
          c.*,
          COUNT(t.id) as total_purchases,
          COALESCE(SUM(t.amount), 0) as total_spent,
          MAX(t.date_time) as last_purchase
         FROM customers c
         LEFT JOIN transactions t ON c.phone = t.customer_phone
         GROUP BY c.customer_id
         ORDER BY c.created_at DESC 
         LIMIT 50`
            );
        }
        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Error listing customers:', error);
        return errorResponse(res, 'Failed to list customers', 500, error.message);
    }
});

// GET /api/customers/:id/transactions
// GET /api/customers/:id/transactions
router.get('/:id/transactions', async (req: Request, res: Response) => {
    try {
        const customerId = req.params.id;
        if (!customerId) return validationError(res, "Customer ID required");
        const db = getDatabase();

        // First, get the customer's phone number
        const customerResult = await db.query(
            'SELECT phone FROM customers WHERE customer_id = $1',
            [customerId]
        );

        if (customerResult.rows.length === 0) {
            return errorResponse(res, 'Customer not found', 404);
        }

        const customerPhone = customerResult.rows[0].phone;

        if (!customerPhone) {
            return successResponse(res, []); // No phone, no transactions linked
        }

        // Query transactions by customer_phone
        const result = await db.query(
            `SELECT 
        t.id,
        t.code,
        t.date_time,
        t.amount,
        t.payment_method,
        t.notes,
        json_agg(
          json_build_object(
            'item_id', ti.item_id,
            'item_code', ti.item_code,
            'item_name', ti.item_name,
            'category_name', cat.name,
            'quantity', ti.quantity,
            'unit_price', ti.unit_price_or_cost,
            'line_total', ti.line_total
          )
        ) FILTER (WHERE ti.id IS NOT NULL) as items
       FROM transactions t
       LEFT JOIN transaction_items ti ON t.id = ti.transaction_id
       LEFT JOIN categories cat ON ti.category_id = cat.id
       WHERE t.customer_phone = $1
       GROUP BY t.id, t.code, t.date_time, t.amount, t.payment_method, t.notes
       ORDER BY t.date_time DESC
       LIMIT 100`,
            [customerPhone]
        );
        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Error fetching customer transactions:', error);
        return errorResponse(res, 'Failed to fetch customer transactions', 500, error.message);
    }
});

export default router;
