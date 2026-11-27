import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { toSriLankanDateTimeString } from '../utils/timezone';

const router = express.Router();
router.use(authenticate);

// GET /api/cash-register/status
// Check if the current user has an open shift (Isolated by tenant AND user)
router.get('/status', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        // 1. Check for OPEN session
        const result = await db.query(`
            SELECT * FROM cash_registers 
            WHERE tenant_id = $1 AND user_id = $2 AND status = 'open'
            ORDER BY created_at DESC 
            LIMIT 1
        `, [user.tenant_id, user.id]);

        // 2. Fetch LAST CLOSED session for context (always useful)
        const lastClosedResult = await db.query(`
            SELECT closing_balance, closing_time, difference
            FROM cash_registers
            WHERE tenant_id = $1 AND user_id = $2 AND status = 'closed'
            ORDER BY closing_time DESC
            LIMIT 1
        `, [user.tenant_id, user.id]);

        const lastClosed = lastClosedResult.rows.length > 0 ? {
            closingBalance: parseFloat(lastClosedResult.rows[0].closing_balance),
            closingTime: lastClosedResult.rows[0].closing_time,
            difference: parseFloat(lastClosedResult.rows[0].difference)
        } : null;

        if (result.rows.length === 0) {
            // No open session, but return last closed info
            return successResponse(res, {
                status: 'closed',
                lastClosed
            });
        }

        const session = result.rows[0];

        const statsResult = await db.query(`
            SELECT 
                COALESCE(SUM(CASE WHEN type = 'Selling' THEN amount ELSE 0 END), 0) as cash_sales,
                COALESCE(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 0) as cash_expenses,
                COALESCE(SUM(CASE WHEN type = 'BankDeposit' THEN amount ELSE 0 END), 0) as bank_deposits,
                COALESCE(SUM(CASE WHEN type = 'Buying' THEN amount ELSE 0 END), 0) as cash_buyings
            FROM transactions 
            WHERE 
                tenant_id = $1 
                AND created_by = $2 
                AND payment_method = 'Cash'
                AND date_time >= DATE_TRUNC('second', $3::timestamptz)
                AND is_deleted = false
                AND code NOT LIKE 'LOSS-%'
                AND (notes IS NULL OR notes NOT ILIKE 'Inventory Loss:%')
        `, [user.tenant_id, user.id, session.opening_time]);

        const stats = statsResult.rows[0];

        // Format for frontend
        return successResponse(res, {
            id: session.id,
            date: new Date(session.opening_time).toISOString().split('T')[0],
            openingBalance: parseFloat(session.opening_balance),
            openingCounts: session.opening_counts,
            openingTime: session.opening_time,
            status: session.status,
            userId: session.user_id,
            username: user.username,
            notes: session.notes,
            // Dynamic calculated values
            cashSales: parseFloat(stats.cash_sales),
            cashExpenses: parseFloat(stats.cash_expenses),
            bankDeposits: parseFloat(stats.bank_deposits), // New field
            cashBuyings: parseFloat(stats.cash_buyings),
            lastClosed // Include here too just in case
        });

    } catch (error: any) {
        console.error('Error fetching cash register status:', error);
        return errorResponse(res, 'Failed to fetch status', 500, error.message);
    }
});

// GET /api/cash-register/history
// Get shift history for the current user
router.get('/history', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();
        const limit = parseInt(req.query.limit as string) || 20;
        const offset = parseInt(req.query.offset as string) || 0;

        let query = `
            SELECT cr.*, u.username as user_name 
            FROM cash_registers cr
            LEFT JOIN users u ON cr.user_id = u.id
            WHERE cr.tenant_id = $1 AND cr.status = 'closed'
        `;
        let countQuery = `
            SELECT COUNT(*) FROM cash_registers 
            WHERE tenant_id = $1 AND status = 'closed'
        `;

        const params: any[] = [user.tenant_id];

        // If not super_admin/moderator/admin/manager, limit to own history
        if (!['super_admin', 'moderator', 'admin', 'manager'].includes(user.role)) {
            query += ` AND cr.user_id = $${params.length + 1}`;
            countQuery += ` AND user_id = $${params.length + 1}`;
            params.push(user.id);
        }

        query += ` ORDER BY cr.closing_time DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
        params.push(limit, offset);

        const result = await db.query(query, params);

        const history = result.rows.map(session => ({
            id: session.id,
            date: new Date(session.opening_time).toISOString().split('T')[0],
            openingBalance: parseFloat(session.opening_balance),
            closingBalance: parseFloat(session.closing_balance),
            difference: parseFloat(session.difference),
            openingTime: session.opening_time,
            closingTime: session.closing_time,
            status: session.status,
            notes: session.notes,
            bankDeposit: parseFloat(session.bank_deposit || 0),
            cashSales: parseFloat(session.cash_sales || 0),
            cashExpenses: parseFloat(session.petty_cash || 0),
            cashBuyings: parseFloat(session.cash_buyings || 0),
            username: session.user_name || 'Unknown' // Return username too
        }));

        const countResult = await db.query(countQuery, params.slice(0, params.length - 2)); // Remove limit/offset for count

        return successResponse(res, {
            items: history,
            total: parseInt(countResult.rows[0].count),
            limit,
            offset
        });

    } catch (error: any) {
        console.error('Error fetching cash register history:', error);
        return errorResponse(res, 'Failed to fetch history', 500, error.message);
    }
});

// GET /api/cash-register/active
// Get all currently open shifts for the tenant (for managers/admins)
router.get('/active', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        // Allow admin, manager, super_admin, and moderator to see all active shifts
        if (!['super_admin', 'moderator', 'admin', 'manager'].includes(user.role)) {
            return errorResponse(res, 'Not authorized to view all shifts', 403);
        }

        // Fetch active sessions
        const sessionsResult = await db.query(`
            SELECT 
                cr.id,
                cr.user_id,
                u.username,
                u.full_name,
                cr.opening_balance,
                cr.opening_time,
                cr.opening_counts,
                cr.status,
                cr.notes
            FROM cash_registers cr
            LEFT JOIN users u ON cr.user_id = u.id
            WHERE cr.tenant_id = $1 AND cr.status = 'open'
            ORDER BY cr.opening_time DESC
        `, [user.tenant_id]);

        const sessions = sessionsResult.rows;

        // Calculate stats for EACH session
        // This is a bit N+1 but acceptable for small number of active registers (usually < 10)
        const activeShiftsWithStats = await Promise.all(sessions.map(async (session) => {
            const statsResult = await db.query(`
                SELECT 
                    COALESCE(SUM(CASE WHEN type = 'Selling' THEN amount ELSE 0 END), 0) as cash_sales,
                    COALESCE(SUM(CASE WHEN type = 'Expense' THEN amount ELSE 0 END), 0) as cash_expenses,
                    COALESCE(SUM(CASE WHEN type = 'BankDeposit' THEN amount ELSE 0 END), 0) as bank_deposits,
                    COALESCE(SUM(CASE WHEN type = 'Buying' THEN amount ELSE 0 END), 0) as cash_buyings
                FROM transactions 
                WHERE 
                    tenant_id = $1 
                    AND created_by = $2 
                    AND payment_method = 'Cash'
                    AND date_time >= DATE_TRUNC('second', $3::timestamptz)
                    AND is_deleted = false
                    AND code NOT LIKE 'LOSS-%'
                    AND (notes IS NULL OR notes NOT ILIKE 'Inventory Loss:%')
            `, [user.tenant_id, session.user_id, session.opening_time]);

            const stats = statsResult.rows[0];
            const cashSales = parseFloat(stats.cash_sales);
            const cashExpenses = parseFloat(stats.cash_expenses);
            const bankDeposits = parseFloat(stats.bank_deposits);
            const cashBuyings = parseFloat(stats.cash_buyings);
            // Assuming bank deposits are not tracked per session in valid transactions yet or need similar query if they are transactions
            // For now relying on standard cash flow formula

            const openingBalance = parseFloat(session.opening_balance);
            const expectedInDrawer = openingBalance + cashSales - cashExpenses - cashBuyings - bankDeposits;

            return {
                id: session.id,
                userId: session.user_id,
                username: session.username,
                fullName: session.full_name || session.username,
                openingBalance: openingBalance,
                openingTime: session.opening_time,
                openingCounts: session.opening_counts,
                status: session.status,
                notes: session.notes,
                // Stats
                cashSales,
                cashExpenses,
                bankDeposits,
                cashBuyings,
                expectedInDrawer
            };
        }));

        return successResponse(res, activeShiftsWithStats);

    } catch (error: any) {
        console.error('Error fetching active shifts:', error);
        return errorResponse(res, 'Failed to fetch active shifts', 500, error.message);
    }
});

// POST /api/cash-register/open
// Open a new shift
router.post('/open', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const { openingBalance, openingCounts, notes } = req.body;

        if (openingBalance === undefined || openingBalance === null) {
            return validationError(res, 'Opening balance is required');
        }

        const db = getDatabase();

        // Check if already open
        const existingOpen = await db.query(`
            SELECT id FROM cash_registers 
            WHERE tenant_id = $1 AND user_id = $2 AND status = 'open'
        `, [user.tenant_id, user.id]);

        if (existingOpen.rows.length > 0) {
            return validationError(res, 'You already have an open shift. Please close it first.');
        }

        const result = await db.query(`
            INSERT INTO cash_registers (
                tenant_id, user_id, opening_balance, opening_counts, notes, status, opening_time, opening_bank_deposit, opening_deposit_type
            ) VALUES ($1, $2, $3, $4, $5, 'open', NOW(), $6, $7)
            RETURNING *
        `, [
            user.tenant_id,
            user.id,
            openingBalance,
            JSON.stringify(openingCounts || {}),
            notes,
            req.body.openingBankDeposit || 0,
            req.body.openingDepositType || 'business'
        ]);

        const session = result.rows[0];

        return successResponse(res, {
            id: session.id,
            date: new Date(session.opening_time).toISOString().split('T')[0],
            openingBalance: parseFloat(session.opening_balance),
            openingCounts: session.opening_counts,
            openingTime: session.opening_time,
            status: session.status,
            userId: session.user_id,
            username: user.username
        });

    } catch (error: any) {
        console.error('Error opening cash register:', error);
        return errorResponse(res, 'Failed to open register', 500, error.message);
    }
});

// POST /api/cash-register/close
// Close the current shift
router.post('/close', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const {
            sessionId,
            closingBalance,
            closingCounts,
            cashSales,
            pettyCash,
            cashBuyings,
            notes,
            bankDeposit
        } = req.body;

        const db = getDatabase();

        // 1. Fetch the session to get opening balance
        const sessionResult = await db.query(
            `SELECT * FROM cash_registers WHERE id = $1 AND tenant_id = $2 AND status = 'open'`,
            [sessionId, user.tenant_id]
        );

        if (sessionResult.rows.length === 0) {
            return notFoundResponse(res, 'Open shift not found for the provided session ID.');
        }

        const session = sessionResult.rows[0];
        const openingBalance = parseFloat(session.opening_balance);

        // Recalculate Expected
        // Expected = Opening + Sales - Expenses(Petty) - Buyings - BankDeposit
        const safeSales = parseFloat(cashSales) || 0;
        const safeExpenses = parseFloat(pettyCash) || 0;
        const safeBuyings = parseFloat(cashBuyings) || 0;
        const safeDeposit = parseFloat(bankDeposit) || 0; // NEW

        const expectedClosing = openingBalance + safeSales - safeExpenses - safeBuyings - safeDeposit;
        const difference = (parseFloat(closingBalance) || 0) - expectedClosing;

        // 2. Update
        const result = await db.query(`
            UPDATE cash_registers
            SET
                closing_balance = $1,
                closing_counts = $2,
                cash_sales = $3,
                petty_cash = $4,
                cash_buyings = $5,
                expected_closing = $6,
                difference = $7,
                notes = $8,
                bank_deposit = $9,
                status = 'closed',
                closing_time = NOW(),
                updated_at = NOW()
            WHERE id = $10 AND tenant_id = $11
            RETURNING *
        `, [
            closingBalance,
            JSON.stringify(closingCounts || {}),
            safeSales,
            safeExpenses,
            safeBuyings,
            expectedClosing,
            difference,
            notes,
            safeDeposit, // NEW: bank_deposit value
            sessionId,
            user.tenant_id
        ]);

        const closedSession = result.rows[0];

        return successResponse(res, {
            id: closedSession.id,
            status: 'closed',
            closingBalance: parseFloat(closedSession.closing_balance),
            closingTime: closedSession.closing_time,
            difference: parseFloat(closedSession.difference),
            notes: closedSession.notes,
            cashSales: parseFloat(closedSession.cash_sales),
            pettyCash: parseFloat(closedSession.petty_cash),
            bankDeposit: parseFloat(closedSession.bank_deposit || 0)
        });

    } catch (error: any) {
        console.error('Error closing cash register:', error);
        return errorResponse(res, 'Failed to close register', 500, error.message);
    }
});

export default router;
