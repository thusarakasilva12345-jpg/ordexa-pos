import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { generateSequentialCode, CODE_PREFIXES } from '../utils/transactionCode';

const router = express.Router();
router.use(authenticate);

// GET /api/credit-purchases - List credit purchases with filters
router.get('/', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        // Get query parameters
        const status = req.query.status as string;
        const type = req.query.type as string;

        // Build query with filters
        let query = `
      SELECT 
        cp.id,
        cp.transaction_id as "transactionId",
        cp.customer_name as "supplierName",
        cp.customer_phone as "supplierPhone",
        cp.due_date as "dueDate",
        cp.amount,
        cp.paid_amount as "paidAmount",
        cp.status,
        cp.notes,
        cp.created_at as "createdAt",
        cp.updated_at as "updatedAt",
        t.code as "invoiceNo",
        t.date_time as "issueDate",
        CASE 
          WHEN t.type = 'Buying' THEN 'Payable'
          WHEN t.type = 'Selling' THEN 'Receivable'
          ELSE 'Payable'
        END as "type"
      FROM credit_purchases cp
      JOIN transactions t ON cp.transaction_id = t.id
      WHERE t.tenant_id = $1
    `;

        const params: any[] = [user.tenant_id];
        let paramCount = 1;

        // Add filters
        if (status && status !== 'all') {
            paramCount++;
            query += ` AND cp.status = $${paramCount}`;
            params.push(status);
        }

        if (type && type !== 'all') {
            paramCount++;
            if (type === 'Payable') {
                query += ` AND t.type = $${paramCount}`;
                params.push('Buying');
            } else if (type === 'Receivable') {
                query += ` AND t.type = $${paramCount}`;
                params.push('Selling');
            }
        }

        query += ' ORDER BY cp.due_date ASC, cp.created_at DESC';

        const result = await db.query(query, params);

        // Calculate balance amounts
        const creditPurchases = result.rows.map((row: any) => ({
            id: row.id,
            transactionId: row.transactionId,
            supplierName: row.supplierName,
            supplierPhone: row.supplierPhone,
            invoiceNo: row.invoiceNo || 'N/A',
            amount: parseFloat(row.amount || '0'),
            paidAmount: parseFloat(row.paidAmount || '0'),
            balanceAmount: parseFloat(row.amount || '0') - parseFloat(row.paidAmount || '0'),
            issueDateISO: row.issueDate || row.createdAt,
            dueDateISO: row.dueDate,
            status: row.status,
            type: row.type,
            notes: row.notes
        }));

        console.log(`Retrieved ${creditPurchases.length} credit purchases`);

        return successResponse(res, {
            creditPurchases,
            count: creditPurchases.length
        });
    } catch (error: any) {
        console.error('Error listing credit purchases:', error);
        return errorResponse(res, 'Failed to fetch credit purchases', 500, error.message);
    }
});

// GET /api/credit-purchases/:id - Get single credit purchase
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Credit purchase ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        cp.id,
        cp.transaction_id as "transactionId",
        cp.customer_name as "supplierName",
        cp.customer_phone as "supplierPhone",
        cp.due_date as "dueDate",
        cp.amount,
        cp.paid_amount as "paidAmount",
        cp.status,
        cp.notes,
        cp.created_at as "createdAt",
        cp.updated_at as "updatedAt",
        t.code as "invoiceNo",
        t.date_time as "issueDate",
        CASE 
          WHEN t.type = 'Purchase' THEN 'Payable'
          WHEN t.type = 'Sale' THEN 'Receivable'
          ELSE 'Payable'
        END as "type"
      FROM credit_purchases cp
      LEFT JOIN transactions t ON cp.transaction_id = t.id
      WHERE cp.id = $1 AND (t.tenant_id = $2 OR t.tenant_id IS NULL)`,
            [id, user.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Credit purchase not found');
        }

        const row = result.rows[0];
        const creditPurchase = {
            id: row.id,
            transactionId: row.transactionId,
            supplierName: row.supplierName,
            supplierPhone: row.supplierPhone,
            invoiceNo: row.invoiceNo || 'N/A',
            amount: parseFloat(row.amount || '0'),
            paidAmount: parseFloat(row.paidAmount || '0'),
            balanceAmount: parseFloat(row.amount || '0') - parseFloat(row.paidAmount || '0'),
            issueDateISO: row.issueDate || row.createdAt,
            dueDateISO: row.dueDate,
            status: row.status,
            type: row.type,
            notes: row.notes
        };

        console.log(`Retrieved credit purchase ${id}`);

        return successResponse(res, creditPurchase);
    } catch (error: any) {
        console.error('Error getting credit purchase:', error);
        return errorResponse(res, 'Failed to fetch credit purchase', 500, error.message);
    }
});

// POST /api/credit-purchases/:id/pay - Make payment on credit purchase
router.post('/:id/pay', async (req: Request, res: Response) => {
    const user = req.user!;
    const db = getDatabase();
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Credit purchase ID is required');
        }

        const { amount, paymentMethod, notes } = req.body;

        // Validation
        if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
            await client.query('ROLLBACK');
            return validationError(res, 'Valid payment amount is required');
        }

        // Get credit purchase
        const cpResult = await client.query(
            `SELECT cp.* FROM credit_purchases cp
             LEFT JOIN transactions t ON cp.transaction_id = t.id
             WHERE cp.id = $1 AND (t.tenant_id = $2 OR t.tenant_id IS NULL)`,
            [id, user.tenant_id]
        );

        if (cpResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return notFoundResponse(res, 'Credit purchase not found');
        }

        const credit = cpResult.rows[0];
        const currentPaid = parseFloat(credit.paid_amount || '0');
        const totalAmount = parseFloat(credit.amount);
        const paymentAmount = parseFloat(amount);
        const newPaidAmount = currentPaid + paymentAmount;
        const balance = totalAmount - newPaidAmount;

        // Check if payment exceeds balance
        if (newPaidAmount > totalAmount) {
            await client.query('ROLLBACK');
            return validationError(res, `Payment amount exceeds balance. Balance: ${totalAmount - currentPaid}`);
        }

        // Determine new status
        let newStatus = credit.status;
        if (balance === 0) {
            newStatus = 'FullyPaid';
        } else if (newPaidAmount > 0 && balance > 0) {
            newStatus = 'PartialPaid';
        }

        // Update credit purchase
        await client.query(
            `UPDATE credit_purchases 
       SET paid_amount = $1, status = $2, updated_at = CURRENT_TIMESTAMP
       WHERE id = $3`,
            [newPaidAmount, newStatus, id]
        );

        // Get or create "Credit Payments" category
        let expenseCategoryResult = await client.query(
            `SELECT id FROM categories WHERE name = 'Credit Payments' AND type = 'expense'`
        );

        let categoryId;
        if (expenseCategoryResult.rows.length === 0) {
            const newCategory = await client.query(
                `INSERT INTO categories (name, type, is_default) VALUES ($1, $2, $3) RETURNING id`,
                ['Credit Payments', 'expense', false]
            );
            categoryId = newCategory.rows[0].id;
        } else {
            categoryId = expenseCategoryResult.rows[0].id;
        }

        // Create expense record for the payment
        await client.query(
            `INSERT INTO expenses (
        expense_date,
        amount,
        description,
        category_id,
        payment_method,
        status,
        paid_to
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
                new Date().toISOString().split('T')[0],
                paymentAmount,
                `Credit payment: ${credit.customer_name} - ${notes || 'Payment on account'}`,
                categoryId,
                paymentMethod || 'Cash',
                'Paid',
                credit.customer_name
            ]
        );

        // Generate transaction code (conflict-free for multi-user)
        const txnCode = await generateSequentialCode(client, CODE_PREFIXES.EXPENSE, user.tenant_id);

        // Create transaction record
        await client.query(
            `INSERT INTO transactions (
        code,
        type,
        payment_method,
        date_time,
        amount,
        notes
      ) VALUES ($1, $2, $3, $4, $5, $6)`,
            [
                txnCode,
                'Expense',
                paymentMethod || 'Cash',
                new Date(),
                paymentAmount,
                `Credit payment: ${credit.customer_name}`
            ]
        );

        await client.query('COMMIT');

        console.log(`Payment of ${paymentAmount} recorded for credit purchase ${id}, new balance: ${balance}`);

        return successResponse(res, {
            id: credit.id,
            paidAmount: newPaidAmount,
            balanceAmount: balance,
            status: newStatus,
            transactionCode: txnCode,
            message: 'Payment recorded successfully'
        });

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error processing payment:', error);
        return errorResponse(res, 'Failed to process payment', 500, error.message);
    } finally {
        client.release();
    }
});

// PATCH /api/credit-purchases/:id/status - Update credit purchase status
router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Credit purchase ID is required');
        }

        const { status } = req.body;

        const validStatuses = ['Pending', 'PartialPaid', 'FullyPaid', 'Overdue', 'Cancelled'];
        if (!validStatuses.includes(status)) {
            return validationError(res, 'Invalid status. Must be one of: ' + validStatuses.join(', '));
        }

        const db = getDatabase();

        const result = await db.query(
            `UPDATE credit_purchases
       SET status = $1, updated_at = CURRENT_TIMESTAMP
       WHERE id = $2
       RETURNING 
         id,
         status,
         updated_at as "updatedAt"`,
            [status, id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Credit purchase not found');
        }

        console.log(`Updated credit purchase ${id} status to ${status}`);

        return successResponse(res, {
            ...result.rows[0],
            message: 'Status updated successfully'
        });

    } catch (error: any) {
        console.error('Error updating status:', error);
        return errorResponse(res, 'Failed to update status', 500, error.message);
    }
});

// DELETE /api/credit-purchases/:id - Delete a credit purchase
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Credit purchase ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            `DELETE FROM credit_purchases cp
             WHERE cp.id = $1 
             AND cp.transaction_id IN (
               SELECT id FROM transactions WHERE tenant_id = $2 OR tenant_id IS NULL
             )
             RETURNING cp.id`,
            [id, user.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Credit purchase not found');
        }

        console.log(`Deleted credit purchase ${id}`);

        return successResponse(res, { message: 'Credit purchase deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting credit purchase:', error);
        return errorResponse(res, 'Failed to delete credit purchase', 500, error.message);
    }
});

export default router;
