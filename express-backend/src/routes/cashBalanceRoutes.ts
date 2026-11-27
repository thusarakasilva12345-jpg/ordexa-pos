import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/cash-balance/summary - Get daily cash summary for balancing
router.get('/summary', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const date = req.query.date as string;

        if (!date) {
            return validationError(res, 'Date parameter is required (YYYY-MM-DD)');
        }

        // 1. Get yesterday's closing balance
        const prevDate = new Date(date);
        prevDate.setDate(prevDate.getDate() - 1);
        const prevDateStr = prevDate.toISOString().split('T')[0];

        const prevCloseResult = await client.query(
            'SELECT actual_cash FROM cash_closes WHERE close_date = $1',
            [prevDateStr]
        );

        const opening = prevCloseResult.rows.length > 0
            ? Number(prevCloseResult.rows[0].actual_cash)
            : 0;

        // 2. Get today's CASH sales only
        const cashSalesResult = await client.query(`
      SELECT COALESCE(SUM(amount), 0) as cash_sales
      FROM transactions
      WHERE type = 'Selling'
        AND payment_method = 'Cash'
        AND DATE(created_at AT TIME ZONE 'Asia/Colombo') = $1
    `, [date]);

        const cashSales = Number(cashSalesResult.rows[0].cash_sales);

        // 3. Get today's TOTAL expenses
        // 3a. Buying expenses (immediate payments)
        const buyingExpensesResult = await client.query(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM transactions
      WHERE type = 'Buying'
        AND payment_method IN ('Cash', 'Card', 'QR', 'Bank Transfer')
        AND DATE(date_time) = $1
    `, [date]);

        // 3b. Regular expenses
        const regularExpensesResult = await client.query(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM expenses
      WHERE status = 'Paid'
        AND DATE(expense_date) = $1
    `, [date]);

        // 3c. Cheques cleared
        const paidChequesResult = await client.query(`
      SELECT COALESCE(SUM(amount), 0) as total
      FROM cheques
      WHERE type = 'Issued'
        AND status = 'Cleared'
        AND cleared_date IS NOT NULL
        AND DATE(cleared_date) = $1
    `, [date]);

        // 3d. Credit purchase payments
        const paidCreditsResult = await client.query(`
      SELECT COALESCE(SUM(
        CASE 
          WHEN status = 'FullyPaid' AND DATE(updated_at) = $1 THEN amount
          WHEN status = 'PartialPaid' AND DATE(updated_at) = $1 THEN paid_amount
          ELSE 0
        END
      ), 0) as total
      FROM credit_purchases
      WHERE DATE(updated_at) = $1
        AND status IN ('PartialPaid', 'FullyPaid')
    `, [date]);

        const totalExpenses =
            Number(buyingExpensesResult.rows[0].total) +
            Number(regularExpensesResult.rows[0].total) +
            Number(paidChequesResult.rows[0].total) +
            Number(paidCreditsResult.rows[0].total);

        // 4. Get bank deposits
        const cashCloseResult = await client.query(
            'SELECT bank_deposit FROM cash_closes WHERE close_date = $1',
            [date]
        );

        const deposits = cashCloseResult.rows.length > 0
            ? Number(cashCloseResult.rows[0].bank_deposit)
            : 0;

        // 5. Calculate expected close
        const expectedClose = opening + cashSales - totalExpenses - deposits;

        console.log(`Cash summary for ${date}: Opening=${opening}, Sales=${cashSales}, Expenses=${totalExpenses}, Expected=${expectedClose}`);

        return successResponse(res, {
            opening,
            cashSales,
            totalExpenses,
            deposits,
            expectedClose
        });

    } catch (error: any) {
        console.error('Error fetching cash summary:', error);
        return errorResponse(res, 'Failed to fetch cash summary', 500, error.message);
    } finally {
        client.release();
    }
});

// GET /api/cash-balance/close - Get cash close record for a specific date
router.get('/close', async (req: Request, res: Response) => {
    try {
        const date = req.query.date as string;

        if (!date) {
            return validationError(res, 'Date parameter is required (YYYY-MM-DD)');
        }

        const db = getDatabase();

        const result = await db.query(
            'SELECT * FROM cash_closes WHERE close_date = $1',
            [date]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Cash close not found for this date');
        }

        const row = result.rows[0];

        console.log(`Retrieved cash close for ${date}`);

        return successResponse(res, {
            id: row.id,
            closeDate: row.close_date,
            openingBalance: Number(row.opening_balance),
            cashSales: Number(row.cash_sales),
            expensesCash: Number(row.expenses_cash),
            payoutsCash: Number(row.payouts_cash),
            bankDeposit: Number(row.bank_deposit),
            expectedClose: Number(row.expected_close),
            actualCash: Number(row.actual_cash),
            variance: Number(row.variance),
            denominations: row.denominations,
            note: row.note,
            carryForward: row.carry_forward,
            closedBy: row.closed_by,
            createdAt: row.created_at,
            updatedAt: row.updated_at
        });

    } catch (error: any) {
        console.error('Error fetching cash close:', error);
        return errorResponse(res, 'Failed to fetch cash close', 500, error.message);
    }
});

// POST /api/cash-balance/close - Save/update cash close
router.post('/close', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const body = req.body;

        const {
            closeDate,
            openingBalance,
            cashSales,
            expensesCash,
            payoutsCash,
            bankDeposit,
            expectedClose,
            actualCash,
            variance,
            denominations,
            note,
            carryForward,
            closedBy
        } = body;

        if (!closeDate) {
            return validationError(res, 'Close date is required');
        }

        // Upsert (insert or update) cash close
        const result = await client.query(`
      INSERT INTO cash_closes (
        close_date,
        opening_balance,
        cash_sales,
        expenses_cash,
        payouts_cash,
        bank_deposit,
        expected_close,
        actual_cash,
        variance,
        denominations,
        note,
        carry_forward,
        closed_by,
        updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, NOW())
      ON CONFLICT (close_date)
      DO UPDATE SET
        opening_balance = EXCLUDED.opening_balance,
        cash_sales = EXCLUDED.cash_sales,
        expenses_cash = EXCLUDED.expenses_cash,
        payouts_cash = EXCLUDED.payouts_cash,
        bank_deposit = EXCLUDED.bank_deposit,
        expected_close = EXCLUDED.expected_close,
        actual_cash = EXCLUDED.actual_cash,
        variance = EXCLUDED.variance,
        denominations = EXCLUDED.denominations,
        note = EXCLUDED.note,
        carry_forward = EXCLUDED.carry_forward,
        closed_by = EXCLUDED.closed_by,
        updated_at = NOW()
      RETURNING *
    `, [
            closeDate,
            openingBalance,
            cashSales,
            expensesCash,
            payoutsCash,
            bankDeposit,
            expectedClose,
            actualCash,
            variance,
            JSON.stringify(denominations),
            note,
            carryForward,
            closedBy
        ]);

        console.log(`Saved cash close for ${closeDate}`);

        return successResponse(res, {
            success: true,
            cashClose: result.rows[0]
        });

    } catch (error: any) {
        console.error('Error saving cash close:', error);
        return errorResponse(res, 'Failed to save cash close', 500, error.message);
    } finally {
        client.release();
    }
});

export default router;
