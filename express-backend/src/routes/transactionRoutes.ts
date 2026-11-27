import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { performRecipeStockSync } from '../utils/syncRecipeStock';
import { getSriLankanDateString } from '../utils/timezone';
import { generateSequentialCode, CODE_PREFIXES } from '../utils/transactionCode';
import bcrypt from 'bcrypt';

const router = express.Router();
router.use(authenticate);

// GET /api/transactions/stats/summary
router.get('/stats/summary', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const date = req.query.date as string;
        const startDate = req.query.start_date as string;
        const endDate = req.query.end_date as string;
        const type = req.query.type as string;
        const paymentMethod = req.query.payment_method as string;
        const search = req.query.search as string;
        const createdBy = req.query.created_by as string;

        const db = getDatabase();

        // Default to today for fastest query (using Sri Lankan timezone)
        const effectiveDate = date || getSriLankanDateString();

        let dateCondition = '';
        const params: any[] = [user.tenant_id]; // First param is always tenant_id
        let paramCount = 2; // Start from 2 since tenant_id is 1

        if (date || (!startDate && !endDate)) {
            // Single day query (fastest)
            dateCondition = 'WHERE t.tenant_id = $1 AND DATE(t.date_time) = $' + paramCount;
            params.push(effectiveDate);
            paramCount++;
        } else if (startDate && endDate) {
            // Range query
            dateCondition = 'WHERE t.tenant_id = $1 AND t.date_time >= $' + paramCount + '::timestamp AND t.date_time <= $' + (paramCount + 1) + '::timestamp';
            params.push(startDate + ' 00:00:00', endDate + ' 23:59:59');
            paramCount += 2;
        } else if (startDate) {
            dateCondition = 'WHERE t.tenant_id = $1 AND t.date_time >= $' + paramCount + '::timestamp';
            params.push(startDate + ' 00:00:00');
            paramCount++;
        } else if (endDate) {
            dateCondition = 'WHERE t.tenant_id = $1 AND t.date_time <= $' + paramCount + '::timestamp';
            params.push(endDate + ' 23:59:59');
            paramCount++;
        } else {
            // No date filter, just tenant
            dateCondition = 'WHERE t.tenant_id = $1';
        }

        // Exclude deleted transactions by default
        dateCondition += ' AND t.is_deleted = false';

        // Add additional filters
        if (type && type !== 'all') {
            dateCondition += ' AND t.type = $' + paramCount;
            params.push(type);
            paramCount++;
        }

        if (paymentMethod && paymentMethod !== 'all') {
            dateCondition += ' AND t.payment_method = $' + paramCount;
            params.push(paymentMethod);
            paramCount++;
        }

        if (createdBy && createdBy !== 'all') {
            dateCondition += ' AND t.created_by::text = $' + paramCount;
            params.push(createdBy);
            paramCount++;
        }

        // 🔒 ROLE-BASED ACCESS CONTROL
        // Cashiers (role: 'user' or 'cashier') can ONLY see their own transactions
        if (user.role === 'user' || user.role === 'cashier') {
            dateCondition += ' AND (t.created_by::text = $' + paramCount + ' OR t.transfer_to_user_id::text = $' + paramCount + ')';
            params.push(user.id);
            paramCount++;
        }

        if (search) {
            if (search.length <= 20 && /^[A-Z0-9-]+$/i.test(search)) {
                dateCondition += ' AND t.code ILIKE $' + paramCount;
                params.push(`${search}%`);
            } else {
                dateCondition += ` AND (
                    t.code ILIKE $${paramCount} OR
                    t.notes ILIKE $${paramCount} OR
                    t.customer_name ILIKE $${paramCount}
                )`;
                params.push(`%${search}%`);
            }
            paramCount++;
        }

        // Single query with conditional aggregation (much faster)
        const result = await db.query(`
      SELECT 
        COALESCE(SUM(CASE WHEN t.type = 'Selling' THEN t.amount ELSE 0 END), 0) as sales,
        COALESCE(SUM(CASE WHEN t.type = 'Buying' THEN t.amount ELSE 0 END), 0) as purchases,
        COALESCE(SUM(CASE WHEN t.type = 'Expense' THEN t.amount ELSE 0 END), 0) as expenses,
        COUNT(CASE WHEN t.type = 'Selling' THEN 1 END) as sales_count,
        COUNT(CASE WHEN t.type = 'Buying' THEN 1 END) as purchases_count,
        COUNT(CASE WHEN t.type = 'Expense' THEN 1 END) as expenses_count
      FROM transactions t
      ${dateCondition}
    `, params);

        const summary = {
            sales: parseFloat(result.rows[0].sales) || 0,
            purchases: parseFloat(result.rows[0].purchases) || 0,
            expenses: parseFloat(result.rows[0].expenses) || 0,
            sales_count: parseInt(result.rows[0].sales_count) || 0,
            purchases_count: parseInt(result.rows[0].purchases_count) || 0,
            expenses_count: parseInt(result.rows[0].expenses_count) || 0
        };

        return successResponse(res, summary);

    } catch (error: any) {
        console.error('Error fetching transaction stats:', error);
        return errorResponse(res, 'Failed to fetch statistics', 500, error.message);
    }
});

// POST /api/transactions (for Expense/other non-sales transactions)
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const {
            type, paymentMethod, amount, notes, dateTimeISO, customer, items, approverCredentials,
            cheque_no, cheque_bank, cheque_date,  // Cheque fields from frontend
            transferToUserId // For Cash Transfers
        } = req.body;

        // Validation
        if (!type) {
            return validationError(res, 'Transaction type is required');
        }

        if (!['Expense', 'Buying', 'Transfer'].includes(type)) {
            return validationError(res, 'Invalid transaction type. Use /api/sales for selling transactions.');
        }

        if (!amount || amount <= 0) {
            return validationError(res, 'Valid amount is required');
        }

        if (!paymentMethod) {
            return validationError(res, 'Payment method is required');
        }

        // 🔒 APPROVAL REQUIRED: Non-admin/manager roles need approval for petty cash
        // We use a deny-by-default approach: everyone needs approval EXCEPT specific high-level roles
        const authorizedRoles = ['super_admin', 'admin', 'moderator', 'manager'];
        const requiresApproval = !authorizedRoles.includes(user.role);

        const isPettyCash = type === 'Expense' && (!items || items.length === 0);

        if (requiresApproval && isPettyCash) {
            console.log(`🔐 User ${user.username} (${user.role}) attempting petty cash withdrawal - approval required...`);

            // Cashiers MUST provide approver credentials
            if (!approverCredentials || !approverCredentials.username || !approverCredentials.password) {
                return res.status(401).json({
                    error: 'Approval required',
                    message: 'Cashiers must provide manager or admin approval for petty cash withdrawals',
                    requiresApproval: true
                });
            }

            // Verify approver credentials AND company_id (CRITICAL: prevent cross-company approval)
            const approverResult = await db.query(
                'SELECT id, username, role, password_hash, company_id FROM users WHERE username = $1 AND company_id = $2 AND active = true',
                [approverCredentials.username, user.company_id]
            );

            if (approverResult.rows.length === 0) {
                return res.status(401).json({
                    error: 'Invalid approver credentials',
                    message: 'Approver not found or from different company'
                });
            }

            const approver = approverResult.rows[0];

            // Double-check company_id matches (defense in depth)
            if (approver.company_id !== user.company_id) {
                console.log(`❌ SECURITY ALERT: Cross-company approval attempt! Cashier: ${user.username} (${user.company_id}), Approver: ${approver.username} (${approver.company_id})`);
                return res.status(401).json({
                    error: 'Security violation',
                    message: 'Approver must be from the same company'
                });
            }

            const passwordMatch = await bcrypt.compare(approverCredentials.password, approver.password_hash);

            if (!passwordMatch) {
                console.log(`❌ Failed approval attempt by ${user.username} - incorrect password for ${approver.username}`);
                return res.status(401).json({
                    error: 'Invalid approver credentials',
                    message: 'Incorrect password'
                });
            }

            // Check if approver has sufficient role (admin or moderator)
            if (!['super_admin', 'admin', 'moderator', 'manager'].includes(approver.role)) {
                console.log(`❌ Approval denied - ${approver.username} has insufficient role: ${approver.role}`);
                return res.status(401).json({
                    error: 'Insufficient approver permissions',
                    message: 'Only managers or admins can approve petty cash withdrawals'
                });
            }

            console.log(`✅ Petty cash approved by ${approver.username} (${approver.role}) for cashier ${user.username}`);
        }

        await client.query('BEGIN');

        const currentDateTime = dateTimeISO || getSriLankanDateString();

        // Generate transaction code (conflict-free for multi-cashier)
        let codePrefix: typeof CODE_PREFIXES[keyof typeof CODE_PREFIXES] = CODE_PREFIXES.EXPENSE;
        if (type === 'Buying') codePrefix = CODE_PREFIXES.PURCHASE;
        if (type === 'Transfer') codePrefix = 'TRF'; // New Prefix for Transfers

        const txnCode = await generateSequentialCode(client, codePrefix, user.tenant_id);

        // Insert transaction
        const txnResult = await client.query(
            `INSERT INTO transactions (
                code, type, payment_method, date_time, amount, 
                customer_name, notes, tenant_id, created_by, created_at, transfer_to_user_id
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, NOW(), $10)
            RETURNING id, code, type, payment_method, date_time, amount, notes, transfer_to_user_id`,
            [
                txnCode,
                type,
                paymentMethod,
                currentDateTime,
                amount,
                customer?.name || null,
                notes || null,
                user.tenant_id,
                user.id,
                transferToUserId || null
            ]
        );

        const transaction = txnResult.rows[0];

        // If buying transaction with cheque payment, create cheque record
        if (type === 'Buying' && paymentMethod === 'Cheque' && cheque_no && cheque_bank && cheque_date) {
            console.log(`💰 Creating cheque record for buying transaction ${txnCode}...`);

            // Calculate due date (30 days from cheque date if not provided)
            const issueDate = cheque_date;
            const dueDate = new Date(cheque_date);
            dueDate.setDate(dueDate.getDate() + 30);
            const dueDateStr = dueDate.toISOString().split('T')[0];

            await client.query(
                `INSERT INTO cheques (
                    cheque_no, bank, amount, issue_date, due_date,
                    status, type, party_name, transaction_id, tenant_id,
                    notes, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
                [
                    cheque_no,
                    cheque_bank,
                    amount,
                    issueDate,
                    dueDateStr,
                    'Pending',  // Initial status
                    'Issued',   // We issued this cheque to supplier
                    customer?.name || 'Supplier',  // Party name from supplier
                    transaction.id,
                    user.tenant_id,  // CRITICAL: tenant_id for isolation
                    `Cheque issued for purchase ${txnCode}`
                ]
            );

            console.log(`✅ Created cheque record #${cheque_no} for ${txnCode} with tenant_id ${user.tenant_id}`);
        }

        // Insert transaction items if provided (empty for petty cash)
        if (items && items.length > 0) {
            for (const item of items) {
                await client.query(
                    `INSERT INTO transaction_items (
                        transaction_id, item_id, item_code, item_name,
                        category_id, unit, unit_price_or_cost, quantity, line_total
                    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                    [
                        transaction.id, item.item_id, item.item_code, item.item_name,
                        item.category_id, item.unit, item.unit_price_or_cost, item.quantity, item.line_total
                    ]
                );
            }
        }

        await client.query('COMMIT');

        // Fetch complete transaction with items for response
        const completeTxn = await client.query(
            `SELECT t.*,
                    (SELECT json_agg(ti.*) FROM transaction_items ti WHERE ti.transaction_id = t.id) as items
             FROM transactions t WHERE t.id = $1`,
            [transaction.id]
        );

        res.status(201).json(completeTxn.rows[0]);

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating transaction:', error);
        return errorResponse(res, 'Failed to create transaction', 500, error.message);
    } finally {
        client.release();
    }
});

// POST /api/transactions/link
// Link child transactions (Expenses) to a parent transaction (Transfer/Float)
router.post('/link', async (req: Request, res: Response) => {
    const db = getDatabase();
    try {
        const user = req.user!;
        const { parentId, childIds } = req.body;

        if (!parentId || !childIds || !Array.isArray(childIds) || childIds.length === 0) {
            return validationError(res, 'Parent ID and list of Child IDs are required');
        }

        // 1. Verify Parent Transaction (The Float)
        // Must belong to tenant
        // Ideally should be a 'Transfer' type
        const parentRes = await db.query(
            `SELECT * FROM transactions WHERE id = $1 AND tenant_id = $2`,
            [parentId, user.tenant_id]
        );

        if (parentRes.rows.length === 0) {
            return notFoundResponse(res, 'Parent transaction not found');
        }

        const parentTxn = parentRes.rows[0];
        if (parentTxn.type !== 'Transfer') {
            return validationError(res, 'Parent transaction must be a Transfer');
        }

        // 2. Verify and Update Child Transactions
        // Must belong to tenant
        // Must be created by the CURRENT USER (Strict Ownership)
        // Must not already be linked
        const updateQuery = `
            UPDATE transactions 
            SET parent_id = $1
                WHERE
                id = ANY($2:: uuid[]) 
                AND tenant_id = $3 
                AND created_by = $4 
                AND parent_id IS NULL
            RETURNING id
                    `;

        const updateRes = await db.query(updateQuery, [parentId, childIds, user.tenant_id, user.id]);

        if (updateRes.rowCount !== childIds.length) {
            // Some transactions failed the check
            return errorResponse(res, 'Some transactions could not be linked (Ownership or Tenant mismatch)', 403);
        }

        return successResponse(res, {
            message: 'Transactions linked successfully',
            linkedCount: updateRes.rowCount,
            parentId: parentId
        });

    } catch (error: any) {
        console.error('Error linking transactions:', error);
        return errorResponse(res, 'Failed to link transactions', 500, error.message);
    }
});

// GET /api/transactions
router.get('/', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const date = req.query.date as string;
        const startDate = req.query.start_date as string;
        const endDate = req.query.end_date as string;
        const type = req.query.type as string;
        const paymentMethod = req.query.payment_method as string;
        const search = req.query.search as string;
        const createdBy = req.query.created_by as string;
        const transferToUserId = req.query.transfer_to_user_id as string;

        console.log("DEBUG: GET /transactions", {
            query: req.query,
            user: { id: user.id, role: user.role, tenant_id: user.tenant_id },
            transferToUserId
        });

        const includeDeleted = req.query.include_deleted === 'true';
        const page = parseInt((req.query.page as string) || '1');
        const limit = parseInt((req.query.limit as string) || '50');

        console.log('DEBUG: List Transactions Params:', {
            date, includeDeleted, query_include_deleted: req.query.include_deleted
        });

        const db = getDatabase();
        const params: any[] = [];
        let paramCount = 1;

        // Default to today's date if no date specified (using Sri Lankan timezone)
        const effectiveDate = date || getSriLankanDateString();
        const effectiveStartDate = startDate || effectiveDate;
        const effectiveEndDate = endDate || effectiveDate;

        // Build query with JSON aggregation for items (single query, much faster)
        // For Expense transactions (inventory loss), use stock_movements instead of transaction_items
        let query = `
                SELECT
                    t.id,
                    t.parent_id,
                    t.is_deleted,
                    t.code,
                    t.type,
                    t.payment_method,
                    t.date_time,
                    t.amount,
                    t.supplier_id,
                    s.name as supplier_name,
                    t.customer_name,
                    t.customer_phone,
                    t.card_txn_no,
                    t.qr_ref,
                    ch.bank as bank_name,
                    ch.cheque_no,
                    ch.due_date as cheque_date,
                    ch.amount as cheque_amount,
                    ch.status as cheque_status,
                    t.notes,
                    t.invoice_discount_type,
                    t.invoice_discount_value,
                    t.delivery_charge,
                    t.created_by,
                    t.created_at,
                    u.username as created_by_username,
                    u.full_name as created_by_name,
                    tu.full_name as transfer_to_user_name,
                    tu.id as transfer_to_user_id,
                    CASE
          WHEN t.type = 'Expense' THEN
                COALESCE(
                    json_agg(
                        json_build_object(
                            'detail_id', sm.id,
                            'item_id', sm.item_id,
                            'item_code', i.item_code,
                            'item_name', i.item_name,
                            'category_name', c.name,
                            'unit', i.unit,
                            'unit_price', i.buying_price,
                            'quantity', ABS(sm.quantity),
                            'line_total', ABS(sm.quantity) * COALESCE(i.buying_price, 0)
                        ) ORDER BY sm.id
                    ) FILTER(WHERE sm.id IS NOT NULL),
                    '[]':: json
                )
                ELSE
                COALESCE(
                    json_agg(
                        json_build_object(
                            'detail_id', td.id,
                            'item_id', td.item_id,
                            'item_code', td.item_code,
                            'item_name', td.item_name,
                            'category_name', tc.name,
                            'unit', td.unit,
                            'unit_price', td.unit_price_or_cost,
                            'quantity', td.quantity,
                            'line_total', td.line_total
                        ) ORDER BY td.id
                    ) FILTER(WHERE td.id IS NOT NULL),
                    '[]':: json
                )
                END as items
      FROM transactions t
      LEFT JOIN suppliers s ON t.supplier_id = s.supplier_id
      LEFT JOIN cheques ch ON t.id = ch.transaction_id
      LEFT JOIN users u ON t.created_by:: text = u.id:: text
      LEFT JOIN users tu ON t.transfer_to_user_id:: text = tu.id:: text
      LEFT JOIN transaction_items td ON t.id = td.transaction_id AND t.type != 'Expense'
      LEFT JOIN categories tc ON td.category_id = tc.id
      LEFT JOIN stock_movements sm ON t.id = sm.transaction_id AND t.type = 'Expense' AND sm.movement_type = 'OUT'
      LEFT JOIN items i ON sm.item_id = i.item_id
      LEFT JOIN categories c ON i.category_id = c.id
      WHERE t.tenant_id = $${paramCount}
                `;
        params.push(user.tenant_id);
        paramCount++;

        // Filter out deleted transactions unless requested
        if (!includeDeleted) {
            query += ' AND t.is_deleted = false';
        }

        query += ` AND t.date_time >= ($${paramCount} || ' +05:30'):: timestamptz`;
        params.push(effectiveStartDate + ' 00:00:00');
        paramCount++;

        query += ` AND t.date_time <= ($${paramCount} || ' +05:30'):: timestamptz`;
        params.push(effectiveEndDate + ' 23:59:59');
        paramCount++;

        // Type filter
        if (type && type !== 'all') {
            query += ` AND t.type = $${paramCount} `;
            params.push(type);
            paramCount++;
        }

        // Payment method filter
        if (paymentMethod && paymentMethod !== 'all') {
            query += ` AND t.payment_method = $${paramCount} `;
            params.push(paymentMethod);
            paramCount++;
        }

        // Search filter (optimized for exact code matches)
        if (search) {
            if (search.length <= 20 && /^[A-Z0-9-]+$/i.test(search)) {
                // Exact code prefix match (uses index)
                query += ` AND t.code ILIKE $${paramCount} `;
                params.push(`${search}% `);
            } else {
                // Full-text search
                query += ` AND(
                    t.code ILIKE $${paramCount} OR
          t.notes ILIKE $${paramCount} OR
          t.customer_name ILIKE $${paramCount} OR
          s.name ILIKE $${paramCount}
                )`;
                params.push(`% ${search}% `);
            }
            paramCount++;
        }



        // Filter by user (admin/manager only)
        if (createdBy) {
            query += ` AND t.created_by:: text = $${paramCount} `;
            params.push(createdBy);
            paramCount++;
        }

        // Filter by transfer recipient (for Manager Floats)
        if (transferToUserId) {
            query += ` AND t.transfer_to_user_id::text = $${paramCount} `;
            params.push(transferToUserId);
            paramCount++;
        }

        // 🔒 ROLE-BASED ACCESS CONTROL
        // Cashiers (role: 'user' or 'cashier') can ONLY see their own transactions
        if (user.role === 'user' || user.role === 'cashier') {
            query += ` AND (t.created_by:: text = $${paramCount} OR t.transfer_to_user_id:: text = $${paramCount}) `;
            params.push(user.id);
            paramCount++;
        }

        // Group by and order
        query += ` 
      GROUP BY t.id, t.is_deleted, s.name, ch.bank, ch.cheque_no, ch.due_date, ch.amount, ch.status, u.username, u.full_name, tu.full_name, tu.id
      ORDER BY t.date_time DESC
    `;

        // Pagination
        const offset = (page - 1) * limit;
        if (limit > 0) {
            query += ` LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
            params.push(limit, offset);
        }

        console.log("DEBUG: SQL Query", { query, params });
        console.log('DEBUG: Transaction List Query:', query);
        console.log('DEBUG: Transaction List Params:', params);
        console.log('DEBUG: User Role:', user.role, 'User ID:', user.id);

        const result = await db.query(query, params);

        // DEBUG: Log first transaction to check if is_deleted is in the response
        if (result.rows.length > 0) {
            console.log('DEBUG TRANSACTION RESPONSE - First row keys:', Object.keys(result.rows[0]));
            console.log('DEBUG TRANSACTION RESPONSE - is_deleted value:', result.rows[0].is_deleted);
            console.log('DEBUG TRANSACTION RESPONSE - First transaction:', JSON.stringify(result.rows[0], null, 2));
        }

        return successResponse(res, {
            debug_status: "BACKEND_UPDATED",
            transactions: result.rows,
            page,
            limit,
            hasMore: result.rows.length === limit
        });

    } catch (error: any) {
        console.error('Error fetching transactions:', error);
        return errorResponse(res, 'Failed to fetch transactions', 500, error.message);
    }
});

// GET /api/transactions/:id
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Transaction ID is required');
        }

        const db = getDatabase();

        // Get transaction with supplier info
        const txnResult = await db.query(`
SELECT
t.*,
    s.name as supplier_name,
    s.phone as supplier_phone,
    u.username as created_by_username,
    u.full_name as created_by_name
      FROM transactions t
      LEFT JOIN suppliers s ON t.supplier_id = s.supplier_id
      LEFT JOIN users u ON t.created_by:: text = u.id:: text
      WHERE t.id = $1 AND t.tenant_id = $2
    `, [id, user.tenant_id]);

        if (txnResult.rows.length === 0) {
            return notFoundResponse(res, 'Transaction not found');
        }

        const transaction = txnResult.rows[0];

        // Get transaction items
        // For Expense transactions (inventory loss), get items from stock_movements
        // For other transactions (Selling/Buying), get from transaction_items
        let itemsResult;
        if (transaction.type === 'Expense') {
            itemsResult = await db.query(`
SELECT
sm.id as detail_id,
    sm.item_id,
    i.item_code,
    i.item_name,
    c.name as category_name,
    i.unit,
    i.buying_price as unit_price,
    ABS(sm.quantity) as quantity,
    ABS(sm.quantity) * COALESCE(i.buying_price, 0) as line_total
        FROM stock_movements sm
        LEFT JOIN items i ON sm.item_id = i.item_id
        LEFT JOIN categories c ON i.category_id = c.id
        WHERE sm.transaction_id = $1 AND sm.movement_type = 'OUT'
        ORDER BY sm.id
    `, [id]);
        } else {
            itemsResult = await db.query(`
SELECT
td.id as detail_id,
    td.item_id,
    td.item_code,
    td.item_name,
    c.name as category_name,
    td.unit,
    td.unit_price_or_cost as unit_price,
    td.quantity,
    td.line_total
        FROM transaction_items td
        LEFT JOIN categories c ON td.category_id = c.id
        WHERE td.transaction_id = $1
        ORDER BY td.id
      `, [id]);
        }

        transaction.items = itemsResult.rows;

        return successResponse(res, transaction);

    } catch (error: any) {
        console.error('Error fetching transaction:', error);
        return errorResponse(res, 'Failed to fetch transaction', 500, error.message);
    }
});

// PATCH /api/transactions/:id
router.patch('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Transaction ID is required');
        }

        const {
            type,
            payment_method,
            date_time,
            amount,
            customer_name,
            customer_phone,
            card_txn_no,
            qr_ref,
            bank_name,
            cheque_no,
            cheque_date,
            cheque_amount,
            notes,
            invoice_discount_type,
            invoice_discount_value
        } = req.body;

        await client.query('BEGIN');

        // Get current transaction (verify tenant ownership)
        const currentTxn = await client.query(
            'SELECT * FROM transactions WHERE id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );

        if (currentTxn.rows.length === 0) {
            await client.query('ROLLBACK');
            return notFoundResponse(res, 'Transaction not found');
        }

        const oldTransaction = currentTxn.rows[0];

        // Build dynamic update query
        const updates: string[] = [];
        const params: any[] = [];
        let paramCount = 1;

        if (type !== undefined) {
            updates.push(`type = $${paramCount} `);
            params.push(type);
            paramCount++;
        }
        if (payment_method !== undefined) {
            updates.push(`payment_method = $${paramCount} `);
            params.push(payment_method);
            paramCount++;
        }
        if (date_time !== undefined) {
            updates.push(`date_time = $${paramCount} `);
            params.push(date_time);
            paramCount++;
        }
        if (amount !== undefined) {
            updates.push(`amount = $${paramCount} `);
            params.push(amount);
            paramCount++;
        }
        if (customer_name !== undefined) {
            updates.push(`customer_name = $${paramCount} `);
            params.push(customer_name);
            paramCount++;
        }
        if (customer_phone !== undefined) {
            updates.push(`customer_phone = $${paramCount} `);
            params.push(customer_phone);
            paramCount++;
        }
        if (card_txn_no !== undefined) {
            updates.push(`card_txn_no = $${paramCount} `);
            params.push(card_txn_no);
            paramCount++;
        }
        if (qr_ref !== undefined) {
            updates.push(`qr_ref = $${paramCount} `);
            params.push(qr_ref);
            paramCount++;
        }
        if (bank_name !== undefined) {
            updates.push(`bank_name = $${paramCount} `);
            params.push(bank_name);
            paramCount++;
        }
        if (cheque_no !== undefined) {
            updates.push(`cheque_no = $${paramCount} `);
            params.push(cheque_no);
            paramCount++;
        }
        if (cheque_date !== undefined) {
            updates.push(`cheque_date = $${paramCount} `);
            params.push(cheque_date);
            paramCount++;
        }
        if (cheque_amount !== undefined) {
            updates.push(`cheque_amount = $${paramCount} `);
            params.push(cheque_amount);
            paramCount++;
        }
        if (notes !== undefined) {
            updates.push(`notes = $${paramCount} `);
            params.push(notes);
            paramCount++;
        }
        if (invoice_discount_type !== undefined) {
            updates.push(`invoice_discount_type = $${paramCount} `);
            params.push(invoice_discount_type);
            paramCount++;
        }
        if (invoice_discount_value !== undefined) {
            updates.push(`invoice_discount_value = $${paramCount} `);
            params.push(invoice_discount_value);
            paramCount++;
        }

        if (updates.length === 0) {
            await client.query('ROLLBACK');
            return validationError(res, 'No fields to update');
        }

        // Add ID and tenant_id parameters
        params.push(id);
        params.push(user.tenant_id);

        const query = `
      UPDATE transactions 
      SET ${updates.join(', ')}
      WHERE id = $${paramCount} AND tenant_id = $${paramCount + 1}
RETURNING *
    `;

        const result = await client.query(query, params);
        const updatedTransaction = result.rows[0];

        // Handle cheque table synchronization
        const oldPaymentMethod = oldTransaction.payment_method;
        const newPaymentMethod = payment_method !== undefined ? payment_method : oldPaymentMethod;

        // If payment method changed FROM Cheque to something else, delete from cheques table
        if (oldPaymentMethod === 'Cheque' && newPaymentMethod !== 'Cheque') {
            await client.query('DELETE FROM cheques WHERE transaction_id = $1', [id]);
        }

        // If payment method changed TO Cheque or it's already Cheque and details updated
        if (newPaymentMethod === 'Cheque') {
            const chequeExists = await client.query('SELECT * FROM cheques WHERE transaction_id = $1', [id]);

            const finalChequeNo = cheque_no !== undefined ? cheque_no : updatedTransaction.cheque_no;
            const finalChequeDate = cheque_date !== undefined ? cheque_date : updatedTransaction.cheque_date;
            const finalChequeAmount = cheque_amount !== undefined ? cheque_amount : (updatedTransaction.cheque_amount || updatedTransaction.amount);
            const finalBankName = bank_name !== undefined ? bank_name : updatedTransaction.bank_name;

            if (chequeExists.rows.length > 0) {
                // Update existing cheque
                await client.query(`
          UPDATE cheques
SET
cheque_no = $1,
    due_date = $2,
    amount = $3,
    bank = $4,
    status = 'pending'
          WHERE transaction_id = $5
    `, [finalChequeNo, finalChequeDate, finalChequeAmount, finalBankName, id]);
            } else {
                // Insert new cheque record
                await client.query(`
          INSERT INTO cheques(
        id,
        transaction_id,
        cheque_no,
        due_date,
        issue_date,
        amount,
        bank,
        status,
        type,
        created_at
    ) VALUES(gen_random_uuid(), $1, $2, $3, $3, $4, $5, 'pending', 'payable', CURRENT_TIMESTAMP)
        `, [id, finalChequeNo, finalChequeDate, finalChequeAmount, finalBankName]);
            }
        }

        await client.query('COMMIT');

        // Fetch complete transaction with items and cheque status
        const transaction = await db.query(`
SELECT
t.id,
    t.code,
    t.type,
    t.payment_method,
    t.date_time,
    t.amount,
    t.supplier_id,
    s.name as supplier_name,
    t.customer_name,
    t.customer_phone,
    t.card_txn_no,
    t.qr_ref,
    ch.bank as bank_name,
    ch.cheque_no,
    ch.due_date as cheque_date,
    ch.amount as cheque_amount,
    ch.status as cheque_status,
    t.notes,
    t.invoice_discount_type,
    t.invoice_discount_value,
    t.created_by,
    t.created_at,
    u.username as created_by_username,
    u.full_name as created_by_name,
    COALESCE(
        json_agg(
            json_build_object(
                'detail_id', td.id,
                'item_id', td.item_id,
                'item_code', td.item_code,
                'item_name', td.item_name,
                'category_name', c.name,
                'unit', td.unit,
                'unit_price', td.unit_price_or_cost,
                'quantity', td.quantity,
                'line_total', td.line_total
            ) ORDER BY td.id
        ) FILTER(WHERE td.id IS NOT NULL),
        '[]':: json
    ) as items
      FROM transactions t
      LEFT JOIN suppliers s ON t.supplier_id = s.supplier_id
      LEFT JOIN transaction_items td ON t.id = td.transaction_id
      LEFT JOIN categories c ON td.category_id = c.id
      LEFT JOIN cheques ch ON t.id = ch.transaction_id
      LEFT JOIN users u ON t.created_by:: text = u.id:: text
      WHERE t.id = $1
      GROUP BY t.id, s.name, ch.bank, ch.cheque_no, ch.due_date, ch.amount, ch.status, u.username, u.full_name
    `, [id]);

        return successResponse(res, transaction.rows[0]);

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error updating transaction:', error);
        return errorResponse(res, 'Failed to update transaction', 500, error.message);
    } finally {
        client.release();
    }
});

// DELETE /api/transactions/:id
router.delete('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Transaction ID is required');
        }

        await client.query('BEGIN');

        // Get transaction details (verify tenant ownership)
        const txnResult = await client.query(
            'SELECT type, payment_method FROM transactions WHERE id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );

        if (txnResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return notFoundResponse(res, 'Transaction not found');
        }

        const { type, payment_method } = txnResult.rows[0];

        // Get transaction items to reverse stock changes
        const itemsResult = await client.query(
            'SELECT item_id, quantity FROM transaction_items WHERE transaction_id = $1',
            [id]
        );

        // Reverse stock changes based on transaction type
        if (type === 'Selling') {
            // SELLING: Increase stock back (customer returned/sale cancelled)
            for (const item of itemsResult.rows) {
                // Check if this is a Scope item
                const itemCategoryCheck = await client.query(
                    `SELECT c.name as category_name, i.item_name 
           FROM items i
           JOIN categories c ON i.category_id = c.id
           WHERE i.item_id = $1`,
                    [item.item_id]
                );

                const isScopeItem = itemCategoryCheck.rows[0]?.category_name === 'Scope';
                const itemName = itemCategoryCheck.rows[0]?.item_name;

                // Check if this is a Recipe item
                const recipeCheck = await client.query(
                    `SELECT recipe_id FROM recipes WHERE recipe_id = $1`,
                    [item.item_id]
                );

                const isRecipeItem = recipeCheck.rows.length > 0;

                if (isScopeItem) {
                    // For Scope items: Reverse bucket consumption by adding back to scope_inventory (LIFO)
                    console.log(`🔄 Reversing scope consumption for ${item.quantity} scopes...`);

                    // Get consumption log for this transaction (newest first - LIFO)
                    const consumptionResult = await client.query(
                        `SELECT
scl.id,
    scl.scope_inventory_id,
    scl.buckets_consumed,
    scl.scopes_consumed,
    si.source_item_id
             FROM scope_consumption_log scl
             JOIN scope_inventory si ON scl.scope_inventory_id = si.id
             WHERE scl.transaction_id = $1
             ORDER BY scl.consumed_at DESC`,
                        [id]
                    );

                    if (consumptionResult.rows.length === 0) {
                        console.warn(`⚠️ No scope consumption log found for transaction ${id}`);
                    } else {
                        // Reverse each consumption (LIFO - newest first)
                        for (const consumption of consumptionResult.rows) {
                            // Add buckets back to inventory
                            await client.query(
                                `UPDATE scope_inventory
                 SET buckets_remaining = buckets_remaining + $1,
    status = 'Active',
    updated_at = NOW()
                 WHERE id = $2`,
                                [consumption.buckets_consumed, consumption.scope_inventory_id]
                            );

                            console.log(
                                `✅ Restored ${consumption.buckets_consumed} bucket(s)` +
                                `(${consumption.scopes_consumed} scopes) to inventory ${consumption.scope_inventory_id} `
                            );
                        }

                        // Delete consumption log entries
                        await client.query(
                            'DELETE FROM scope_consumption_log WHERE transaction_id = $1',
                            [id]
                        );
                    }

                    console.log(`✅ Reversed scope consumption for ${itemName}`);
                } else if (isRecipeItem) {
                    // For Recipe items: Restore the consumed ingredients
                    console.log(`🍹 Reversing recipe ingredient consumption for "${itemName}"(${item.quantity} servings)...`);

                    // Get recipe ingredients
                    const ingredientsResult = await client.query(
                        `SELECT
ri.item_id as ingredient_item_id,
    ri.quantity,
    i.item_name as ingredient_name
             FROM recipe_ingredients ri
             JOIN items i ON ri.item_id = i.item_id
             WHERE ri.recipe_id = $1`,
                        [item.item_id]
                    );

                    if (ingredientsResult.rows.length === 0) {
                        console.warn(`⚠️ No ingredients found for recipe ${item.item_id}`);
                    } else {
                        // Restore each ingredient
                        for (const ingredient of ingredientsResult.rows) {
                            const totalRequired = parseFloat(ingredient.quantity) * item.quantity;

                            await client.query(
                                `UPDATE items 
                 SET current_stock = current_stock + $1,
    updated_at = NOW()
                 WHERE item_id = $2`,
                                [totalRequired, ingredient.ingredient_item_id]
                            );

                            console.log(`✅ Restored ${totalRequired} of "${ingredient.ingredient_name}"(reversed recipe)`);
                        }
                    }

                    console.log(`✅ Reversed recipe ingredient consumption for "${itemName}"`);
                } else {
                    // For regular items: Just increase stock
                    await client.query(
                        `UPDATE items 
             SET current_stock = current_stock + $1,
    updated_at = NOW()
             WHERE item_id = $2`,
                        [item.quantity, item.item_id]
                    );
                    console.log(`✅ Increased stock for item ${item.item_id} by ${item.quantity} (deleted sale)`);
                }
            }
        } else if (type === 'Buying') {
            // BUYING: Decrease stock and delete associated batches
            for (const item of itemsResult.rows) {
                // Decrease stock
                await client.query(
                    `UPDATE items 
           SET current_stock = current_stock - $1,
    updated_at = NOW()
           WHERE item_id = $2`,
                    [item.quantity, item.item_id]
                );

                // Delete batches created by this transaction
                const deletedBatches = await client.query(
                    `DELETE FROM stock_batches 
           WHERE transaction_id = $1 AND item_id = $2
           RETURNING batch_code, quantity`,
                    [id, item.item_id]
                );

                if (deletedBatches.rows.length > 0) {
                    deletedBatches.rows.forEach(batch => {
                        console.log(`✅ Deleted batch ${batch.batch_code} (${batch.quantity} units) for item ${item.item_id}`);
                    });
                }

                console.log(`✅ Decreased stock for item ${item.item_id} by ${item.quantity} (deleted purchase)`);
            }
        } else if (type === 'Transfer') {
            // TRANSFER: Reverse the stock changes between bulk and scope items
            console.log(`🔄 Reversing Transfer transaction ${id}...`);

            for (const item of itemsResult.rows) {
                if (item.quantity < 0) {
                    // This was the source item (bulk) - it had stock reduced, so increase it back
                    await client.query(
                        `UPDATE items 
             SET current_stock = current_stock - $1,
    updated_at = NOW()
             WHERE item_id = $2`,
                        [item.quantity, item.item_id] // quantity is negative, so subtracting adds it back
                    );
                    console.log(`✅ Restored ${Math.abs(item.quantity)} units to source item ${item.item_id} (reversed transfer)`);
                } else {
                    // This was the scope item - it had stock increased, so decrease it back
                    await client.query(
                        `UPDATE items 
             SET current_stock = current_stock - $1,
    updated_at = NOW()
             WHERE item_id = $2`,
                        [item.quantity, item.item_id]
                    );
                    console.log(`✅ Removed ${item.quantity} scopes from scope item ${item.item_id} (reversed transfer)`);
                }
            }

            console.log(`✅ Transfer reversed successfully`);
        }

        // Create soft delete record
        // Update status to 'Cancelled' for related cheques
        if (type === 'Buying' && payment_method === 'Cheque') {
            await client.query("UPDATE cheques SET status = 'cancelled' WHERE transaction_id = $1", [id]);
            console.log(`Cancelled related cheque for transaction ${id}`);
        }

        // Hard delete credit purchase for now (or could add status later)
        if (type === 'Buying' && payment_method === 'Credit') {
            await client.query('DELETE FROM credit_purchases WHERE transaction_id = $1', [id]);
            console.log(`Deleted related credit purchase for transaction ${id}`);
        }

        // Soft delete transaction (keep items for viewing history)
        // await client.query('DELETE FROM transaction_items WHERE transaction_id = $1', [id]);

        console.log(`HARD DELETE PREVENTED - SOFT DELETING TRANSACTION ${id} `);
        await client.query('UPDATE transactions SET is_deleted = true WHERE id = $1 AND tenant_id = $2', [id, user.tenant_id]);

        await client.query('COMMIT');

        // Sync recipe stock in background (don't wait for it)
        // This won't slow down the delete operation
        performRecipeStockSync()
            .then(() => console.log('✅ Recipe stock synchronized after transaction deletion'))
            .catch(error => console.warn('⚠️ Failed to sync recipe stock:', error));

        return successResponse(res, {
            message: 'Transaction deleted successfully',
            stockReversed: type === 'Selling' ? 'increased' : type === 'Buying' ? 'decreased' : 'none'
        });

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error deleting transaction:', error);
        return errorResponse(res, 'Failed to delete transaction', 500, error.message);
    } finally {
        client.release();
    }
});

export default router;
