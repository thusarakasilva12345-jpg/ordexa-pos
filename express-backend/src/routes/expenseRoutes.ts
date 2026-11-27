import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { getSriLankanDateTimeString, toSriLankanDateString } from '../utils/timezone';
import { generateSequentialCode, CODE_PREFIXES } from '../utils/transactionCode';

const router = express.Router();
router.use(authenticate);

// GET /api/expenses - List expenses with filters
router.get('/', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        // Get query parameters
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;
        const category = req.query.category as string;
        const status = req.query.status as string;

        // Build query with filters
        let query = `
      SELECT 
        e.id,
        e.expense_date,
        e.category_id,
        c.name as category_name,
        e.description,
        e.amount,
        e.payment_method,
        e.status,
        e.paid_to,
        e.notes,
        e.created_at,
        e.updated_at
      FROM expenses e
      LEFT JOIN categories c ON e.category_id = c.id
      WHERE e.tenant_id = $1
    `;

        const params: any[] = [user.tenant_id];
        let paramCount = 1;

        // Add filters
        if (startDate) {
            paramCount++;
            query += ` AND e.expense_date >= $${paramCount}`;
            params.push(startDate);
        }

        if (endDate) {
            paramCount++;
            query += ` AND e.expense_date <= $${paramCount}`;
            params.push(endDate);
        }

        if (category && category !== 'all') {
            paramCount++;
            query += ` AND c.name = $${paramCount}`;
            params.push(category);
        }

        if (status && status !== 'all') {
            paramCount++;
            query += ` AND e.status = $${paramCount}`;
            params.push(status);
        }

        query += ' ORDER BY e.expense_date DESC, e.created_at DESC';

        const result = await db.query(query, params);

        // Calculate total amount
        const total = result.rows.reduce((sum, expense) => sum + parseFloat(expense.amount || '0'), 0);

        console.log(`Retrieved ${result.rows.length} expenses, total: ${total}`);

        return successResponse(res, {
            rows: result.rows,
            total,
            count: result.rows.length
        });
    } catch (error: any) {
        console.error('Error listing expenses:', error);
        return errorResponse(res, 'Failed to fetch expenses', 500, error.message);
    }
});

// GET /api/expenses/:id - Get single expense
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Expense ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        e.id,
        e.expense_date,
        e.category_id,
        c.name as category_name,
        e.description,
        e.amount,
        e.payment_method,
        e.status,
        e.paid_to,
        e.notes,
        e.created_at,
        e.updated_at
      FROM expenses e
      LEFT JOIN categories c ON e.category_id = c.id
      WHERE e.id = $1 AND e.tenant_id = $2`,
            [id, user.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Expense not found');
        }

        const expense = result.rows[0];

        // Try to find associated transaction (for inventory loss expenses)
        // Convert expense date to Sri Lankan timezone for matching
        const expenseDateStr = toSriLankanDateString(expense.expense_date);
        const expenseAmount = typeof expense.amount === 'string' ? parseFloat(expense.amount) : expense.amount;

        console.log(`Looking for transaction: date=${expenseDateStr}, amount=${expenseAmount}, desc=${expense.description}`);

        // First try: Match by description and amount (for inventory loss)
        // Use exact date match now that we're using Sri Lankan timezone consistently
        let transactionResult = await db.query(
            `SELECT t.id, t.code, t.date_time
       FROM transactions t
       WHERE t.type = 'Expense'
       AND t.notes LIKE '%Inventory Loss%'
       AND DATE(t.date_time) = $1::date
       AND ABS(t.amount - $2) < 0.01
       ORDER BY t.created_at DESC
       LIMIT 1`,
            [expenseDateStr, expenseAmount]
        );

        // If not found, try matching by amount and date without description filter
        if (transactionResult.rows.length === 0) {
            transactionResult = await db.query(
                `SELECT t.id, t.code, t.date_time
         FROM transactions t
         WHERE t.type = 'Expense'
         AND DATE(t.date_time) = $1::date
         AND ABS(t.amount - $2) < 0.01
         ORDER BY t.created_at DESC
         LIMIT 1`,
                [expenseDateStr, expenseAmount]
            );
        }

        console.log(`Found ${transactionResult.rows.length} matching transactions`);

        let items: any[] = [];
        if (transactionResult.rows.length > 0) {
            const transaction = transactionResult.rows[0];
            console.log(`Transaction found: ${transaction.code}, ID: ${transaction.id}`);

            // Get stock movements for this transaction
            const itemsResult = await db.query(
                `SELECT 
          sm.id,
          sm.item_id,
          i.item_name,
          i.item_code,
          ABS(sm.quantity) as quantity,
          i.buying_price as unit_price,
          ABS(sm.quantity) * COALESCE(i.buying_price, 0) as total_value,
          sm.notes as reason
        FROM stock_movements sm
        LEFT JOIN items i ON sm.item_id = i.item_id
        WHERE sm.transaction_id = $1
        AND sm.movement_type = 'OUT'
        ORDER BY sm.created_at`,
                [transaction.id]
            );

            console.log(`Found ${itemsResult.rows.length} stock movement items`);

            items = itemsResult.rows.map(item => ({
                id: item.id,
                itemId: item.item_id,
                itemCode: item.item_code,
                itemName: item.item_name,
                quantity: parseFloat(item.quantity),
                unitPrice: parseFloat(item.unit_price || 0),
                totalValue: parseFloat(item.total_value || 0),
                reason: item.reason
            }));

            expense.transactionCode = transaction.code;
        }

        console.log(`Retrieved expense ${id} with ${items.length} items`);

        return successResponse(res, {
            ...expense,
            items
        });
    } catch (error: any) {
        console.error('Error getting expense:', error);
        return errorResponse(res, 'Failed to fetch expense', 500, error.message);
    }
});

// POST /api/expenses - Create new expense
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const body = req.body;

        const {
            expenseDate,
            expense_date,
            category,
            description,
            amount,
            paymentMethod,
            payment_method,
            status,
            paidTo,
            paid_to,
            notes
        } = body;

        // Support both camelCase and snake_case
        const finalExpenseDate = expenseDate || expense_date;
        const finalPaymentMethod = paymentMethod || payment_method;
        const finalPaidTo = paidTo || paid_to;

        // Validation
        if (!finalExpenseDate) {
            return validationError(res, 'Expense date is required');
        }

        if (!description || !description.trim()) {
            return validationError(res, 'Description is required');
        }

        if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
            return validationError(res, 'Valid amount is required');
        }

        if (!finalPaymentMethod) {
            return validationError(res, 'Payment method is required');
        }

        const validPaymentMethods = ['Cash', 'Card', 'QR', 'Cheque', 'Credit', 'Bank Transfer'];
        if (!validPaymentMethods.includes(finalPaymentMethod)) {
            return validationError(res, 'Invalid payment method. Must be one of: ' + validPaymentMethods.join(', '));
        }

        // Get category ID from category name
        let categoryId = null;
        if (category) {
            const categoryResult = await client.query(
                'SELECT id FROM categories WHERE name = $1 AND type = $2 AND tenant_id = $3',
                [category, 'expense', user.tenant_id]
            );

            if (categoryResult.rows.length > 0) {
                categoryId = categoryResult.rows[0].id;
            }
        }

        await client.query('BEGIN');

        // Insert into expenses table
        const expenseResult = await client.query(
            `INSERT INTO expenses (
        expense_date,
        category_id,
        description,
        amount,
        payment_method,
        status,
        paid_to,
        notes,
        tenant_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING *`,
            [
                finalExpenseDate,
                categoryId,
                description.trim(),
                parseFloat(amount),
                finalPaymentMethod,
                status || 'pending',
                finalPaidTo,
                notes,
                user.tenant_id
            ]
        );

        const expense = expenseResult.rows[0];

        // Generate unique transaction code (conflict-free for multi-cashier)
        const txnCode = await generateSequentialCode(client, CODE_PREFIXES.EXPENSE, user.tenant_id);

        // Insert into transactions table for unified tracking (using Sri Lankan timezone)
        const currentDateTime = getSriLankanDateTimeString(); // YYYY-MM-DD HH:MM:SS
        // Append timezone to make it unambiguous (matches salesRoutes.ts and purchaseRoutes.ts)
        const currentDateTimeWithTZ = `${currentDateTime}+05:30`;
        await client.query(
            `INSERT INTO transactions (
        code,
        type,
        payment_method,
        date_time,
        amount,
        notes,
        tenant_id,
        created_by
      ) VALUES ($1, $2, $3, $4::timestamptz, $5, $6, $7, $8)`,
            [
                txnCode,
                'Expense',
                finalPaymentMethod,
                currentDateTimeWithTZ,
                parseFloat(amount),
                `${category || 'Expense'}: ${description.trim()}`,
                user.tenant_id,
                user.id
            ]
        );

        await client.query('COMMIT');

        console.log(`Created expense ${expense.id} with transaction ${txnCode}`);

        return successResponse(res, {
            ...expense,
            transactionCode: txnCode
        }, 201);
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating expense:', error);
        return errorResponse(res, 'Failed to create expense', 500, error.message);
    } finally {
        client.release();
    }
});

// PUT /api/expenses/:id - Update expense
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Expense ID is required');
        }

        const body = req.body;

        const {
            expenseDate,
            category,
            description,
            amount,
            paymentMethod,
            status,
            paidTo,
            notes
        } = body;

        const db = getDatabase();

        // Check if expense exists (verify tenant ownership)
        const existing = await db.query(
            'SELECT id FROM expenses WHERE id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );

        if (existing.rows.length === 0) {
            return notFoundResponse(res, 'Expense not found');
        }

        // Validation
        if (amount !== undefined && (isNaN(parseFloat(amount)) || parseFloat(amount) <= 0)) {
            return validationError(res, 'Valid amount is required');
        }

        if (paymentMethod !== undefined) {
            const validPaymentMethods = ['Cash', 'Card', 'QR', 'Cheque', 'Credit', 'Bank Transfer'];
            if (!validPaymentMethods.includes(paymentMethod)) {
                return validationError(res, 'Invalid payment method. Must be one of: ' + validPaymentMethods.join(', '));
            }
        }

        // Get category ID from category name
        let categoryId = null;
        if (category) {
            const categoryResult = await db.query(
                'SELECT id FROM categories WHERE name = $1 AND type = $2 AND tenant_id = $3',
                [category, 'expense', user.tenant_id]
            );

            if (categoryResult.rows.length > 0) {
                categoryId = categoryResult.rows[0].id;
            }
        }

        const result = await db.query(
            `UPDATE expenses 
       SET 
         expense_date = COALESCE($1, expense_date),
         category_id = COALESCE($2, category_id),
         description = COALESCE($3, description),
         amount = COALESCE($4, amount),
         payment_method = COALESCE($5, payment_method),
         status = COALESCE($6, status),
         paid_to = COALESCE($7, paid_to),
         notes = COALESCE($8, notes),
         updated_at = NOW()
       WHERE id = $9 AND tenant_id = $10
       RETURNING 
         id,
         expense_date as "expenseDate",
         category_id as "categoryId",
         description,
         amount,
         payment_method as "paymentMethod",
         status,
         paid_to as "paidTo",
         notes,
         created_at as "createdAt",
         updated_at as "updatedAt"`,
            [
                expenseDate,
                categoryId,
                description,
                amount ? parseFloat(amount) : null,
                paymentMethod,
                status,
                paidTo,
                notes,
                id,
                user.tenant_id
            ]
        );

        console.log(`Updated expense ${id}`);

        return successResponse(res, result.rows[0]);
    } catch (error: any) {
        console.error('Error updating expense:', error);
        return errorResponse(res, 'Failed to update expense', 500, error.message);
    }
});

// DELETE /api/expenses/:id - Delete expense
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Expense ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            'DELETE FROM expenses WHERE id = $1 AND tenant_id = $2 RETURNING id',
            [id, user.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Expense not found');
        }

        console.log(`Deleted expense ${id}`);

        return successResponse(res, { message: 'Expense deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting expense:', error);
        return errorResponse(res, 'Failed to delete expense', 500, error.message);
    }
});

export default router;
