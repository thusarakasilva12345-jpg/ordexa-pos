import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/bank-accounts - List all bank accounts (global, not tenant-specific)
router.get('/', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        const result = await db.query(
            `SELECT account_id, account_holder_name, account_number, bank_name, branch, 
              account_type, current_balance, ifsc_code, swift_code, notes, 
              is_card_machine_linked, card_commission_percentage,
              created_at, updated_at
       FROM bank_accounts
       ORDER BY account_holder_name ASC`
        );

        return successResponse(res, {
            accounts: result.rows,
            count: result.rows.length
        });
    } catch (error: any) {
        console.error('Error fetching bank accounts:', error);
        return errorResponse(res, 'Failed to fetch bank accounts', 500, error.message);
    }
});

// GET /api/bank-accounts/:id - Get a single bank account (global)
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const accountId = req.params.id;
        const db = getDatabase();

        if (!accountId) {
            return validationError(res, 'Account ID is required');
        }

        const result = await db.query(
            `SELECT account_id, account_holder_name, account_number, bank_name, branch, 
              account_type, current_balance, ifsc_code, swift_code, notes, 
              is_card_machine_linked, card_commission_percentage,
              created_at, updated_at
       FROM bank_accounts
       WHERE account_id = $1`,
            [accountId]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Bank account not found');
        }

        return successResponse(res, result.rows[0]);
    } catch (error: any) {
        console.error('Error fetching bank account:', error);
        return errorResponse(res, 'Failed to fetch bank account', 500, error.message);
    }
});

// POST /api/bank-accounts - Create a new bank account (global, not tenant-specific)
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const {
            account_holder_name,
            account_number,
            bank_name,
            branch,
            account_type,
            current_balance,
            is_card_machine_linked,
            card_commission_percentage,
            ifsc_code,
            swift_code,
            notes
        } = req.body;

        if (!account_holder_name || !account_number || !bank_name) {
            return validationError(res, 'Account holder name, account number, and bank name are required');
        }

        const result = await client.query(
            `INSERT INTO bank_accounts 
       (account_holder_name, account_number, bank_name, branch, account_type, current_balance, 
        is_card_machine_linked, card_commission_percentage, ifsc_code, swift_code, notes, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())
       RETURNING account_id, account_holder_name, account_number, bank_name, branch, account_type, 
                 current_balance, ifsc_code, swift_code, notes, is_card_machine_linked, card_commission_percentage, created_at, updated_at`,
            [
                account_holder_name,
                account_number,
                bank_name,
                branch || '',
                account_type || 'Savings',
                current_balance || 0,
                is_card_machine_linked || false,
                card_commission_percentage || 0,
                ifsc_code || null,
                swift_code || null,
                notes || null
            ]
        );

        return successResponse(res, result.rows[0], 201);
    } catch (error: any) {
        console.error('Error creating bank account:', error);
        return errorResponse(res, 'Failed to create bank account', 500, error.message);
    } finally {
        client.release();
    }
});

// PUT /api/bank-accounts/:id - Update a bank account (global)
router.put('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const accountId = req.params.id;

        if (!accountId) {
            return validationError(res, 'Account ID is required');
        }

        const {
            account_holder_name,
            account_number,
            bank_name,
            branch,
            account_type,
            current_balance,
            is_card_machine_linked,
            card_commission_percentage,
            ifsc_code,
            swift_code,
            notes
        } = req.body;

        const result = await client.query(
            `UPDATE bank_accounts 
       SET account_holder_name = COALESCE($1, account_holder_name),
           account_number = COALESCE($2, account_number),
           bank_name = COALESCE($3, bank_name),
           branch = COALESCE($4, branch),
           account_type = COALESCE($5, account_type),
           current_balance = COALESCE($6, current_balance),
           is_card_machine_linked = COALESCE($7, is_card_machine_linked),
           card_commission_percentage = COALESCE($8, card_commission_percentage),
           ifsc_code = COALESCE($9, ifsc_code),
           swift_code = COALESCE($10, swift_code),
           notes = COALESCE($11, notes),
           updated_at = NOW()
       WHERE account_id = $12
       RETURNING account_id, account_holder_name, account_number, bank_name, branch, account_type, 
                 current_balance, ifsc_code, swift_code, notes, is_card_machine_linked, card_commission_percentage, created_at, updated_at`,
            [
                account_holder_name,
                account_number,
                bank_name,
                branch,
                account_type,
                current_balance,
                is_card_machine_linked,
                card_commission_percentage,
                ifsc_code,
                swift_code,
                notes,
                accountId
            ]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Bank account not found');
        }

        return successResponse(res, result.rows[0]);
    } catch (error: any) {
        console.error('Error updating bank account:', error);
        return errorResponse(res, 'Failed to update bank account', 500, error.message);
    } finally {
        client.release();
    }
});

// DELETE /api/bank-accounts/:id - Delete a bank account (global)
router.delete('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const accountId = req.params.id;

        if (!accountId) {
            return validationError(res, 'Account ID is required');
        }

        const result = await client.query(
            `DELETE FROM bank_accounts
       WHERE account_id = $1
       RETURNING account_id`,
            [accountId]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Bank account not found');
        }

        return successResponse(res, { message: 'Bank account deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting bank account:', error);
        return errorResponse(res, 'Failed to delete bank account', 500, error.message);
    } finally {
        client.release();
    }
});

export default router;
