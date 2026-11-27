import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { generateSequentialCode, CODE_PREFIXES } from '../utils/transactionCode';

const router = express.Router();
router.use(authenticate);

// GET /api/cheques - List cheques with filters
router.get('/', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        // Get query parameters
        const type = req.query.type as string;
        const status = req.query.status as string;
        const bank = req.query.bank as string;

        // Build query with filters
        let query = `
      SELECT 
        id,
        cheque_no as "chequeNo",
        bank,
        amount,
        issue_date as "issueDateISO",
        due_date as "dueDateISO",
        status,
        type,
        party_name as "partyName",
        transaction_id as "linkedTxnId",
        notes,
        cleared_date as "clearedDateISO"
      FROM cheques
      WHERE tenant_id = $1
    `;

        const params: any[] = [req.user?.tenant_id];
        let paramCount = 1;

        // Add filters
        if (type && type !== 'all') {
            paramCount++;
            query += ` AND type = $${paramCount}`;
            params.push(type);
        }

        if (status && status !== 'all') {
            paramCount++;
            query += ` AND status = $${paramCount}`;
            params.push(status);
        }

        if (bank && bank !== 'all') {
            paramCount++;
            query += ` AND bank = $${paramCount}`;
            params.push(bank);
        }

        query += ' ORDER BY due_date DESC, created_at DESC';

        const result = await db.query(query, params);

        console.log(`Retrieved ${result.rows.length} cheques`);

        return successResponse(res, {
            cheques: result.rows,
            count: result.rows.length
        });
    } catch (error: any) {
        console.error('Error listing cheques:', error);
        return errorResponse(res, 'Failed to fetch cheques', 500, error.message);
    }
});

// GET /api/cheques/:id - Get single cheque
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Cheque ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        id,
        cheque_no as "chequeNo",
        bank,
        amount,
        issue_date as "issueDateISO",
        due_date as "dueDateISO",
        status,
        type,
        party_name as "partyName",
        transaction_id as "linkedTxnId",
        notes,
        cleared_date as "clearedDateISO"
      FROM cheques
      WHERE id = $1 AND tenant_id = $2`,
            [id, req.user?.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Cheque not found');
        }

        console.log(`Retrieved cheque ${id}`);

        return successResponse(res, result.rows[0]);
    } catch (error: any) {
        console.error('Error getting cheque:', error);
        return errorResponse(res, 'Failed to fetch cheque', 500, error.message);
    }
});

// POST /api/cheques - Create new cheque
router.post('/', async (req: Request, res: Response) => {
    try {
        const body = req.body;

        const {
            chequeNo,
            bank,
            amount,
            issueDate,
            dueDate,
            type,
            partyName,
            transactionId,
            notes
        } = body;

        // Validation
        if (!chequeNo || !chequeNo.trim()) {
            return validationError(res, 'Cheque number is required');
        }

        if (!bank || !bank.trim()) {
            return validationError(res, 'Bank is required');
        }

        if (!amount || isNaN(parseFloat(amount)) || parseFloat(amount) <= 0) {
            return validationError(res, 'Valid amount is required');
        }

        if (!issueDate) {
            return validationError(res, 'Issue date is required');
        }

        if (!dueDate) {
            return validationError(res, 'Due date is required');
        }

        if (!type) {
            return validationError(res, 'Type is required');
        }

        if (!['Issued', 'Received'].includes(type)) {
            return validationError(res, 'Type must be either "Issued" or "Received"');
        }

        const db = getDatabase();

        const result = await db.query(
            `INSERT INTO cheques (
        cheque_no,
        bank,
        amount,
        issue_date,
        due_date,
        status,
        type,
        party_name,
        transaction_id,
        notes,
        tenant_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING 
        id,
        cheque_no as "chequeNo",
        bank,
        amount,
        issue_date as "issueDate",
        due_date as "dueDate",
        status,
        type,
        party_name as "partyName",
        transaction_id as "transactionId",
        notes,
        cleared_date as "clearedDate",
        created_at as "createdAt",
        updated_at as "updatedAt"`,
            [
                chequeNo.trim(),
                bank.trim(),
                parseFloat(amount),
                issueDate,
                dueDate,
                'Pending',
                type,
                partyName?.trim() || null,
                transactionId || null,
                notes?.trim() || null,
                req.user?.tenant_id
            ]
        );

        console.log(`Created cheque ${result.rows[0].chequeNo}`);

        return successResponse(res, result.rows[0], 201);
    } catch (error: any) {
        console.error('Error creating cheque:', error);
        return errorResponse(res, 'Failed to create cheque', 500, error.message);
    }
});

// PATCH /api/cheques/:id/status - Update cheque status
router.patch('/:id/status', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Cheque ID is required');
        }

        const { status } = req.body;

        const validStatuses = ['Pending', 'Cleared', 'Bounced', 'Cancelled'];
        if (!validStatuses.includes(status)) {
            return validationError(res, 'Invalid status. Must be one of: ' + validStatuses.join(', '));
        }

        const db = getDatabase();

        // Set cleared date if status is Cleared
        const clearedDate = status === 'Cleared' ? new Date().toISOString().split('T')[0] : null;

        const result = await db.query(
            `UPDATE cheques
      SET 
        status = $1,
        cleared_date = $2,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3 AND tenant_id = $4
      RETURNING 
        id,
        cheque_no as "chequeNo",
        bank,
        amount,
        issue_date as "issueDate",
        due_date as "dueDate",
        status,
        type,
        party_name as "partyName",
        transaction_id as "transactionId",
        notes,
        cleared_date as "clearedDate",
        created_at as "createdAt",
        updated_at as "updatedAt"`,
            [status, clearedDate, id, req.user?.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Cheque not found or access denied');
        }

        console.log(`Updated cheque ${id} status to ${status}`);

        return successResponse(res, result.rows[0]);
    } catch (error: any) {
        console.error('Error updating cheque status:', error);
        return errorResponse(res, 'Failed to update cheque status', 500, error.message);
    }
});

// DELETE /api/cheques/:id/clear - Clear issued cheque (create expense and transaction)
router.delete('/:id/clear', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Cheque ID is required');
        }

        // Get the cheque
        const chequeResult = await client.query(
            'SELECT * FROM cheques WHERE id = $1 AND tenant_id = $2',
            [id, req.user?.tenant_id]
        );

        if (chequeResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return notFoundResponse(res, 'Cheque not found');
        }

        const cheque = chequeResult.rows[0];

        if (cheque.type !== 'Issued') {
            await client.query('ROLLBACK');
            return validationError(res, 'Only issued cheques can be cleared this way');
        }

        // Get or create "Cheque Payments" category
        let categoryResult = await client.query(
            `SELECT id FROM categories WHERE name = $1 AND tenant_id = $2`,
            ['Cheque Payments', req.user?.tenant_id]
        );

        let categoryId;
        if (categoryResult.rows.length === 0) {
            const newCat = await client.query(
                `INSERT INTO categories (id, name, type, is_default, tenant_id, created_at) 
         VALUES (gen_random_uuid(), $1, $2, $3, $4, CURRENT_TIMESTAMP) 
         RETURNING id`,
                ['Cheque Payments', 'expense', false, req.user?.tenant_id]
            );
            categoryId = newCat.rows[0].id;
        } else {
            categoryId = categoryResult.rows[0].id;
        }

        // Create expense record
        await client.query(
            `INSERT INTO expenses (
        id,
        expense_date,
        category_id,
        description,
        amount,
        payment_method,
        status,
        paid_to,
        tenant_id,
        created_at
      ) VALUES (gen_random_uuid(), $1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)`,
            [
                new Date().toISOString().split('T')[0],
                categoryId,
                `Cheque payment: ${cheque.cheque_no} - ${cheque.party_name || 'Unknown'}`,
                cheque.amount,
                'Cheque',
                'Paid',
                cheque.party_name || 'Unknown',
                req.user?.tenant_id
            ]
        );

        // Generate transaction code (conflict-free for multi-user)
        const txnCode = await generateSequentialCode(client, CODE_PREFIXES.EXPENSE, req.user!.tenant_id);

        // Create transaction record with cheque details
        await client.query(
            `INSERT INTO transactions (
        code,
        type,
        payment_method,
        date_time,
        amount,
        notes,
        bank_name,
        cheque_no,
        cheque_date,
        cheque_amount,
        customer_name,
        tenant_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
            [
                txnCode,
                'Expense',
                'Cheque',
                new Date(),
                cheque.amount,
                `Cheque cleared: ${cheque.cheque_no} - ${cheque.party_name || 'Unknown'}`,
                cheque.bank,
                cheque.cheque_no,
                cheque.due_date,
                cheque.amount,
                cheque.party_name,
                req.user?.tenant_id
            ]
        );

        // Update cheque status
        const updatedCheque = await client.query(
            `UPDATE cheques
      SET 
        status = $1,
        cleared_date = $2,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = $3 AND tenant_id = $4
      RETURNING 
        id,
        cheque_no as "chequeNo",
        bank,
        amount,
        issue_date as "issueDate",
        due_date as "dueDate",
        status,
        type,
        party_name as "partyName",
        transaction_id as "transactionId",
        notes,
        cleared_date as "clearedDate",
        created_at as "createdAt",
        updated_at as "updatedAt"`,
            ['Cleared', new Date().toISOString().split('T')[0], id, req.user?.tenant_id]
        );

        await client.query('COMMIT');

        console.log(`Cleared cheque ${cheque.cheque_no}, created expense and transaction ${txnCode}`);

        return successResponse(res, {
            cheque: updatedCheque.rows[0],
            transactionCode: txnCode,
            message: 'Cheque cleared successfully'
        });
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error clearing cheque:', error);
        return errorResponse(res, 'Failed to clear cheque', 500, error.message);
    } finally {
        client.release();
    }
});

// DELETE /api/cheques/:id - Delete cheque
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Cheque ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            'DELETE FROM cheques WHERE id = $1 AND tenant_id = $2 RETURNING id',
            [id, req.user?.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Cheque not found');
        }

        console.log(`Deleted cheque ${id}`);

        return successResponse(res, { message: 'Cheque deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting cheque:', error);
        return errorResponse(res, 'Failed to delete cheque', 500, error.message);
    }
});

export default router;
