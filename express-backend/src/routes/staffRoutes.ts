import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { consumeStockFIFO } from '../utils/batchConsumption';
import {
    successResponse,
    errorResponse,
    notFoundResponse,
    validationError
} from '../utils/response';
import { authenticate, AuthenticatedUser } from '../middleware/auth';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(authenticate);

// GET /api/staff
router.get('/', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        staff_id as "staffId",
        staff_code as "staffCode",
        full_name as name,
        phone,
        email,
        position,
        salary as "baseSalary",
        hire_date as "joinDate",
        active
      FROM staff
      WHERE active = true AND tenant_id = $1
      ORDER BY hire_date DESC`,
            [user.tenant_id]
        );

        return successResponse(res, result.rows);

    } catch (error: any) {
        console.error('Error fetching staff:', error);
        return errorResponse(res, 'Failed to fetch staff', 500, error.message);
    }
});

// GET /api/staff/:id
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        staff_id as "staffId",
        staff_code as "staffCode",
        full_name as name,
        phone,
        email,
        nic,
        address,
        position,
        department,
        salary as "baseSalary",
        payment_frequency as "paymentFrequency",
        hire_date as "joinDate",
        active,
        notes
      FROM staff
      WHERE staff_id = $1 AND tenant_id = $2`,
            [id, user.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Staff member');
        }

        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error fetching staff:', error);
        return errorResponse(res, 'Failed to fetch staff', 500, error.message);
    }
});

// POST /api/staff
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const {
            name,
            phone,
            email,
            nic,
            address,
            position,
            department,
            role = 'Member',
            baseSalary,
            salaryPaymentDay = 1,
            paymentFrequency = 'Monthly',
            joinDate,
            notes
        } = req.body;

        // Validate required fields
        if (!name) {
            return validationError(res, 'Name is required');
        }

        // Directors don't have salaries - they make capital contributions and withdrawals
        const isDirector = role && (role === 'Director' || role.includes('Director'));
        const salaryValue = isDirector ? 0 : (baseSalary || 0);

        if (!isDirector && (!baseSalary || baseSalary < 0)) {
            return validationError(res, 'Valid salary is required for non-director staff');
        }

        if (!joinDate) {
            return validationError(res, 'Join date is required');
        }

        await client.query('BEGIN');

        // Generate staff code (STAFF001, STAFF002, etc.)
        const codeResult = await client.query(
            `SELECT staff_code FROM staff 
       WHERE staff_code LIKE 'STAFF%' AND tenant_id = $1
       ORDER BY staff_code DESC 
       LIMIT 1`,
            [user.tenant_id]
        );

        let nextNumber = 1;
        if (codeResult.rows.length > 0) {
            const lastCode = codeResult.rows[0].staff_code;
            const match = lastCode.match(/STAFF(\d+)/);
            if (match) {
                nextNumber = parseInt(match[1]) + 1;
            }
        }

        const staffCode = `STAFF${String(nextNumber).padStart(3, '0')}`;

        // Insert staff member
        const result = await client.query(
            `INSERT INTO staff (
        staff_code,
        full_name,
        phone,
        email,
        nic,
        address,
        position,
        department,
        salary,
        payment_frequency,
        hire_date,
        notes,
        tenant_id,
        active
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, true)
      RETURNING 
        staff_id as "staffId",
        staff_code as "staffCode",
        full_name as name,
        phone,
        email,
        position,
        salary as "baseSalary",
        hire_date as "joinDate",
        active`,
            [
                staffCode,
                name,
                phone,
                email,
                nic,
                address,
                position || role,
                department,
                salaryValue,
                paymentFrequency,
                joinDate,
                notes,
                user.tenant_id
            ]
        );

        await client.query('COMMIT');

        return successResponse(res, result.rows[0], 201);

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating staff:', error);
        return errorResponse(res, 'Failed to create staff member', 500, error.message);
    } finally {
        client.release();
    }
});

// PATCH /api/staff/:id
router.patch('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;
        const updates = req.body;

        const allowedFields = [
            'full_name',
            'phone',
            'email',
            'nic',
            'address',
            'position',
            'department',
            'salary',
            'payment_frequency',
            'hire_date',
            'active',
            'notes'
        ];

        const setClauses: string[] = [];
        const values: any[] = [];
        let paramIndex = 1;

        Object.keys(updates).forEach(key => {
            const dbKey = key === 'name' ? 'full_name'
                : key === 'baseSalary' ? 'salary'
                    : key === 'joinDate' ? 'hire_date'
                        : key === 'paymentFrequency' ? 'payment_frequency'
                            : key;

            if (allowedFields.includes(dbKey)) {
                setClauses.push(`${dbKey} = $${paramIndex}`);
                values.push(updates[key]);
                paramIndex++;
            }
        });

        if (setClauses.length === 0) {
            return validationError(res, 'No valid fields to update');
        }

        values.push(id);
        values.push(user.tenant_id);

        const db = getDatabase();

        const result = await db.query(
            `UPDATE staff
       SET ${setClauses.join(', ')}, updated_at = NOW()
       WHERE staff_id = $${paramIndex} AND tenant_id = $${paramIndex + 1}
       RETURNING 
        staff_id as "staffId",
        staff_code as "staffCode",
        full_name as name,
        phone,
        email,
        position,
        salary as "baseSalary",
        hire_date as "joinDate",
        active`,
            values
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Staff member');
        }

        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error updating staff:', error);
        return errorResponse(res, 'Failed to update staff member', 500, error.message);
    }
});

// DELETE /api/staff/:id
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        const db = getDatabase();

        const result = await db.query(
            `UPDATE staff
       SET active = false, updated_at = NOW()
       WHERE staff_id = $1 AND tenant_id = $2
       RETURNING staff_id as "staffId"`,
            [id, user.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Staff member');
        }

        return successResponse(res, { message: 'Staff member deactivated successfully' });

    } catch (error: any) {
        console.error('Error deleting staff:', error);
        return errorResponse(res, 'Failed to delete staff member', 500, error.message);
    }
});

// GET /api/staff/:id/ledger
router.get('/:id/ledger', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const period = req.query.period as string;
        const startDate = req.query.startDate as string;
        const endDate = req.query.endDate as string;
        const db = getDatabase();

        let query = `
      SELECT 
        id,
        staff_id as "staffId",
        entry_date as "dateTimeISO",
        type,
        amount,
        notes,
        payroll_ref as "payrollRef",
        item_id as "itemId",
        item_code as "itemCode",
        item_name as "itemName",
        quantity,
        unit,
        unit_price as "unitPrice",
        price_basis as "priceBasis"
      FROM staff_ledger
      WHERE staff_id = $1
    `;

        const params: any[] = [id];
        let paramIndex = 2;

        // Priority: date range > period
        if (startDate && endDate) {
            query += ` AND entry_date >= $${paramIndex}::date AND entry_date <= $${paramIndex + 1}::date + interval '1 day' - interval '1 second'`;
            params.push(startDate, endDate);
        } else if (period) {
            query += ` AND TO_CHAR(entry_date, 'YYYY-MM') = $${paramIndex}`;
            params.push(period);
        }

        query += ` ORDER BY entry_date DESC`;

        const result = await db.query(query, params);

        // Convert numeric strings to numbers
        const rows = result.rows.map(row => ({
            ...row,
            amount: parseFloat(row.amount),
            quantity: row.quantity ? parseFloat(row.quantity) : null,
            unitPrice: row.unitPrice ? parseFloat(row.unitPrice) : null
        }));

        return successResponse(res, rows);
    } catch (error: any) {
        console.error('Error fetching staff ledger:', error);
        return errorResponse(res, 'Failed to fetch staff ledger', 500, error.message);
    }
});

// POST /api/staff/:id/ledger
router.post('/:id/ledger', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const id = req.params.id;
        const {
            type,
            amount,
            notes,
            itemId,
            itemCode,
            itemName,
            quantity,
            unit,
            unitPrice,
            priceBasis
        } = req.body;

        // Validate required fields
        if (!type) {
            return validationError(res, 'Entry type is required');
        }

        if (!amount || amount < 0) {
            return validationError(res, 'Valid amount is required');
        }

        // Check if staff exists
        const staffCheck = await client.query(
            'SELECT staff_id FROM staff WHERE staff_id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );

        if (staffCheck.rows.length === 0) {
            return notFoundResponse(res, 'Staff member');
        }

        await client.query('BEGIN');

        // Get staff details for transaction description
        const staffDetails = await client.query(
            'SELECT full_name FROM staff WHERE staff_id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );
        const staffName = staffDetails.rows[0]?.full_name || 'Staff Member';

        // Insert ledger entry
        const result = await client.query(
            `INSERT INTO staff_ledger (
        staff_id, type, amount, notes,
        item_id, item_code, item_name, quantity, unit, unit_price, price_basis
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
      RETURNING 
        id,
        staff_id as "staffId",
        entry_date as "dateTimeISO",
        type,
        amount,
        notes,
        item_id as "itemId",
        item_code as "itemCode",
        item_name as "itemName",
        quantity,
        unit,
        unit_price as "unitPrice",
        price_basis as "priceBasis"`,
            [id, type, amount, notes, itemId, itemCode, itemName, quantity, unit, unitPrice, priceBasis]
        );

        // If it's an Items entry, reduce stock using FIFO batch consumption
        if (type === 'Items' && itemId && quantity) {
            console.log(`🎯 Staff ledger: Consuming ${quantity} ${unit} of ${itemName} (${itemCode}) for ${staffName}`);

            // First, reduce the item's current_stock
            await client.query(
                `UPDATE items 
         SET current_stock = current_stock - $1,
             updated_at = NOW()
         WHERE item_id = $2`,
                [quantity, itemId]
            );

            // Then, consume from batches using FIFO logic
            const fifoResult = await consumeStockFIFO(
                client,
                itemId,
                quantity,
                undefined  // No transaction_id for staff ledger entries
            );

            if (!fifoResult.success) {
                throw new Error(`Failed to consume stock from batches: ${fifoResult.error}`);
            }

            console.log(`✅ Staff ledger: Item stock and batches updated. Batches used: ${fifoResult.consumed?.length || 0}`);
        }
        // For cash takeaways (Advance, Allowance, Overtime, Maintenance, Other Deduction), create expense transaction
        else if (['Advance', 'Allowance', 'Overtime', 'Maintenance', 'Other Deduction'].includes(type)) {
            // Get or create "Staff Expenses" category
            let categoryResult = await client.query(
                `SELECT id FROM categories WHERE name = 'Staff Expenses' AND type = 'expense'`
            );

            let categoryId;
            if (categoryResult.rows.length === 0) {
                // Create the category
                const newCategory = await client.query(
                    `INSERT INTO categories (name, type, description, is_default)
           VALUES ('Staff Expenses', 'expense', 'Staff allowances, advances, overtime, and other deductions', true)
           RETURNING id`
                );
                categoryId = newCategory.rows[0].id;
            } else {
                categoryId = categoryResult.rows[0].id;
            }

            // Generate unique expense code
            let expenseCode;
            let codeExists = true;
            let nextNumber = 1;

            // Get the highest expense number
            const codeResult = await client.query(
                `SELECT code FROM transactions 
         WHERE type = 'Expense' AND code LIKE 'EXP%'
         ORDER BY code DESC 
         LIMIT 1`
            );

            if (codeResult.rows.length > 0) {
                const lastCode = codeResult.rows[0].code;
                const match = lastCode.match(/EXP0*(\d+)/);
                if (match) {
                    nextNumber = parseInt(match[1]) + 1;
                }
            }

            // Keep trying until we find a unique code (handles race conditions)
            let attempts = 0;
            while (codeExists && attempts < 10) {
                expenseCode = `EXP${String(nextNumber).padStart(5, '0')}`;

                // Check if this code already exists
                const checkResult = await client.query(
                    `SELECT code FROM transactions WHERE code = $1`,
                    [expenseCode]
                );

                if (checkResult.rows.length === 0) {
                    codeExists = false; // Found unique code
                } else {
                    nextNumber++; // Try next number
                    attempts++;
                }
            }

            if (codeExists) {
                throw new Error('Unable to generate unique expense code after 10 attempts');
            }

            console.log(`📝 Generated expense code: ${expenseCode} for ${type} to ${staffName}`);

            // Create expense transaction
            await client.query(
                `INSERT INTO transactions (
          code, type, payment_method, amount, notes, created_by
        )
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id`,
                [
                    expenseCode,
                    'Expense',
                    'Cash',
                    amount,
                    notes || `${type} for ${staffName}`,
                    staffName
                ]
            );

            console.log(`✅ Created expense transaction ${expenseCode} for ${staffName}`);

            // Also create expense record
            await client.query(
                `INSERT INTO expenses (
          expense_date, category_id, description, amount, 
          payment_method, status, paid_to, notes
        )
        VALUES (NOW(), $1, $2, $3, $4, $5, $6, $7)`,
                [
                    categoryId,
                    `${type} for ${staffName}`,
                    amount,
                    'Cash',
                    'Paid',
                    staffName,
                    notes || ''
                ]
            );
        }

        await client.query('COMMIT');

        // Convert numeric strings to numbers
        const row = result.rows[0];
        const responseData = {
            ...row,
            amount: parseFloat(row.amount),
            quantity: row.quantity ? parseFloat(row.quantity) : null,
            unitPrice: row.unitPrice ? parseFloat(row.unitPrice) : null
        };

        return successResponse(res, responseData, 201);
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error adding ledger entry:', error);
        return errorResponse(res, 'Failed to add ledger entry', 500, error.message);
    } finally {
        client.release();
    }
});

// GET /api/staff/:id/capital
router.get('/:id/capital', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        id,
        transaction_code as "transactionCode",
        staff_id as "staffId",
        director_name as "directorName",
        amount,
        injection_date as "injectionDate",
        payment_method as "paymentMethod",
        cheque_no as "chequeNo",
        bank_details as "bankDetails",
        purpose,
        notes,
        created_at as "createdAt"
      FROM capital_injections
      WHERE staff_id = $1
      ORDER BY injection_date DESC`,
            [id]
        );

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Error fetching capital injections:', error);
        return errorResponse(res, 'Failed to fetch capital injections', 500, error.message);
    }
});

// POST /api/staff/:id/capital
router.post('/:id/capital', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const id = req.params.id;
        const {
            amount,
            paymentMethod,
            chequeNo,
            bankDetails,
            purpose,
            notes
        } = req.body;

        // Validation
        if (!amount || amount <= 0) {
            return validationError(res, 'Valid amount is required');
        }

        if (!paymentMethod) {
            return validationError(res, 'Payment method is required');
        }

        if (paymentMethod === 'Cheque' && !chequeNo) {
            return validationError(res, 'Cheque number is required for cheque payments');
        }

        // Get staff details
        const staffResult = await client.query(
            'SELECT full_name, position FROM staff WHERE staff_id = $1',
            [id]
        );

        if (staffResult.rows.length === 0) {
            return notFoundResponse(res, 'Staff member');
        }

        if (staffResult.rows[0].position !== 'Director' && !staffResult.rows[0].position.includes('Director')) {
            return validationError(res, 'Only directors can add capital injections');
        }

        await client.query('BEGIN');

        // Generate transaction code
        const codeResult = await client.query(
            `SELECT transaction_code FROM capital_injections 
       WHERE transaction_code LIKE 'CAP%' 
       ORDER BY transaction_code DESC 
       LIMIT 1`
        );

        let nextNumber = 1;
        if (codeResult.rows.length > 0) {
            const lastCode = codeResult.rows[0].transaction_code;
            const match = lastCode.match(/CAP(\d+)/);
            if (match) {
                nextNumber = parseInt(match[1]) + 1;
            }
        }

        const transactionCode = `CAP${String(nextNumber).padStart(5, '0')}`;

        // Insert capital injection
        const result = await client.query(
            `INSERT INTO capital_injections (
        transaction_code,
        staff_id,
        director_name,
        amount,
        injection_date,
        payment_method,
        cheque_no,
        bank_details,
        purpose,
        notes
      ) VALUES ($1, $2, $3, $4, NOW(), $5, $6, $7, $8, $9)
      RETURNING 
        id,
        transaction_code as "transactionCode",
        staff_id as "staffId",
        director_name as "directorName",
        amount,
        injection_date as "injectionDate",
        payment_method as "paymentMethod",
        cheque_no as "chequeNo",
        bank_details as "bankDetails",
        purpose,
        notes,
        created_at as "createdAt"`,
            [
                transactionCode,
                id,
                staffResult.rows[0].full_name,
                amount,
                paymentMethod,
                chequeNo,
                bankDetails,
                purpose,
                notes
            ]
        );

        await client.query('COMMIT');

        return successResponse(res, result.rows[0], 201);
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating capital injection:', error);
        return errorResponse(res, 'Failed to create capital injection', 500, error.message);
    } finally {
        client.release();
    }
});

// GET /api/staff/:id/withdrawals
router.get('/:id/withdrawals', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        id,
        transaction_code as "transactionCode",
        staff_id as "staffId",
        director_name as "directorName",
        amount,
        withdrawal_date as "withdrawalDate",
        payment_method as "paymentMethod",
        cheque_no as "chequeNo",
        bank_details as "bankDetails",
        purpose,
        notes,
        created_at as "createdAt"
      FROM capital_withdrawals
      WHERE staff_id = $1
      ORDER BY withdrawal_date DESC`,
            [id]
        );

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Error fetching capital withdrawals:', error);
        return errorResponse(res, 'Failed to fetch capital withdrawals', 500, error.message);
    }
});

// POST /api/staff/:id/withdrawals
router.post('/:id/withdrawals', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const id = req.params.id;
        const {
            amount,
            paymentMethod,
            chequeNo,
            bankDetails,
            purpose,
            notes
        } = req.body;

        // Validation
        if (!amount || amount <= 0) {
            return validationError(res, 'Valid amount is required');
        }

        if (!paymentMethod) {
            return validationError(res, 'Payment method is required');
        }

        if (paymentMethod === 'Cheque' && !chequeNo) {
            return validationError(res, 'Cheque number is required for cheque payments');
        }

        // Get staff details
        const staffResult = await client.query(
            'SELECT full_name, position FROM staff WHERE staff_id = $1',
            [id]
        );

        if (staffResult.rows.length === 0) {
            return notFoundResponse(res, 'Staff member');
        }

        if (staffResult.rows[0].position !== 'Director' && !staffResult.rows[0].position.includes('Director')) {
            return validationError(res, 'Only directors can make capital withdrawals');
        }

        await client.query('BEGIN');

        const directorName = staffResult.rows[0].full_name;

        // Generate transaction code for withdrawal
        const codeResult = await client.query(
            `SELECT transaction_code FROM capital_withdrawals 
       WHERE transaction_code LIKE 'WTH%' 
       ORDER BY transaction_code DESC 
       LIMIT 1`
        );

        let nextNumber = 1;
        if (codeResult.rows.length > 0) {
            const lastCode = codeResult.rows[0].transaction_code;
            const match = lastCode.match(/WTH(\d+)/);
            if (match) {
                nextNumber = parseInt(match[1]) + 1;
            }
        }

        const transactionCode = `WTH${String(nextNumber).padStart(5, '0')}`;

        // Insert capital withdrawal record
        const result = await client.query(
            `INSERT INTO capital_withdrawals (
        transaction_code,
        staff_id,
        director_name,
        amount,
        withdrawal_date,
        payment_method,
        cheque_no,
        bank_details,
        purpose,
        notes
      ) VALUES ($1, $2, $3, $4, NOW(), $5, $6, $7, $8, $9)
      RETURNING 
        id,
        transaction_code as "transactionCode",
        staff_id as "staffId",
        director_name as "directorName",
        amount,
        withdrawal_date as "withdrawalDate",
        payment_method as "paymentMethod",
        cheque_no as "chequeNo",
        bank_details as "bankDetails",
        purpose,
        notes,
        created_at as "createdAt"`,
            [
                transactionCode,
                id,
                directorName,
                amount,
                paymentMethod,
                chequeNo,
                bankDetails,
                purpose,
                notes
            ]
        );

        // Create expense transaction (director withdrawal is an EXPENSE)
        // Get or create "Director Withdrawals" category
        let categoryResult = await client.query(
            `SELECT id FROM categories WHERE name = 'Director Withdrawals' AND type = 'expense'`
        );

        let categoryId;
        if (categoryResult.rows.length === 0) {
            const newCategory = await client.query(
                `INSERT INTO categories (name, type, description, is_default)
         VALUES ('Director Withdrawals', 'expense', 'Capital withdrawals by directors/owners', true)
         RETURNING id`
            );
            categoryId = newCategory.rows[0].id;
        } else {
            categoryId = categoryResult.rows[0].id;
        }

        // Generate expense transaction code
        const expCodeResult = await client.query(
            `SELECT code FROM transactions 
       WHERE type = 'Expense' 
       ORDER BY created_at DESC 
       LIMIT 1`
        );

        let expNextNumber = 1;
        if (expCodeResult.rows.length > 0) {
            const lastCode = expCodeResult.rows[0].code;
            const match = lastCode.match(/EXP0*(\d+)/);
            if (match) {
                expNextNumber = parseInt(match[1]) + 1;
            }
        }
        const expenseCode = `EXP${String(expNextNumber).padStart(5, '0')}`;

        // Create expense transaction
        await client.query(
            `INSERT INTO transactions (
        code, type, payment_method, amount, notes, created_by
      )
      VALUES ($1, 'Expense', $2, $3, $4, $5)`,
            [
                expenseCode,
                paymentMethod,
                amount,
                `Capital withdrawal by ${directorName}${purpose ? ': ' + purpose : ''}`,
                directorName
            ]
        );

        // Create expense record
        await client.query(
            `INSERT INTO expenses (
        expense_date, category_id, description, amount, 
        payment_method, status, paid_to, notes
      )
      VALUES (NOW(), $1, $2, $3, $4, 'Paid', $5, $6)`,
            [
                categoryId,
                `Capital withdrawal - ${directorName}`,
                amount,
                paymentMethod,
                directorName,
                notes || purpose || ''
            ]
        );

        await client.query('COMMIT');

        return successResponse(res, result.rows[0], 201);
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating capital withdrawal:', error);
        return errorResponse(res, 'Failed to create capital withdrawal', 500, error.message);
    } finally {
        client.release();
    }
});

// GET /api/staff/payroll
router.get('/payroll', async (req: Request, res: Response) => {
    try {
        const period = req.query.period as string;
        const staffId = req.query.staffId as string;
        const db = getDatabase();

        let query = `
      SELECT 
        p.id,
        p.staff_id as "staffId",
        s.full_name as "staffName",
        s.staff_code as "staffCode",
        s.position,
        p.pay_period_start as "periodStart",
        p.pay_period_end as "periodEnd",
        p.base_salary as "baseSalary",
        p.allowances,
        p.deductions,
        p.net_pay as "netPay",
        p.payment_date as "paymentDate",
        p.payment_method as "paymentMethod",
        p.status,
        p.notes,
        p.created_at as "createdAt"
      FROM payroll p
      JOIN staff s ON p.staff_id = s.staff_id
      WHERE 1=1
    `;

        const params: any[] = [];
        let paramIndex = 1;

        if (staffId) {
            query += ` AND p.staff_id = $${paramIndex}`;
            params.push(staffId);
            paramIndex++;
        }

        if (period) {
            query += ` AND TO_CHAR(p.pay_period_start, 'YYYY-MM') = $${paramIndex}`;
            params.push(period);
            paramIndex++;
        }

        query += ` ORDER BY p.pay_period_start DESC, s.full_name`;

        const result = await db.query(query, params);

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Error fetching payroll:', error);
        return errorResponse(res, 'Failed to fetch payroll', 500, error.message);
    }
});

// GET /api/staff/payroll/preview/:staffId
router.get('/payroll/preview/:staffId', async (req: Request, res: Response) => {
    try {
        const staffId = req.params.staffId;
        const period = req.query.period as string;
        const db = getDatabase();

        if (!period) {
            return validationError(res, 'Period is required (format: YYYY-MM)');
        }

        // Get staff details
        const staffResult = await db.query(
            'SELECT staff_id, full_name, salary, position FROM staff WHERE staff_id = $1',
            [staffId]
        );

        if (staffResult.rows.length === 0) {
            return notFoundResponse(res, 'Staff member');
        }

        const staff = staffResult.rows[0];

        // Check if payroll already exists for this period
        const existingPayroll = await db.query(
            `SELECT * FROM payroll 
       WHERE staff_id = $1 
       AND TO_CHAR(pay_period_start, 'YYYY-MM') = $2`,
            [staffId, period]
        );

        if (existingPayroll.rows.length > 0) {
            const p = existingPayroll.rows[0];
            const baseSal = parseFloat(p.base_salary);
            const allows = parseFloat(p.allowances || 0);
            const deducts = parseFloat(p.deductions || 0);

            return successResponse(res, {
                staffId: staff.staff_id,
                staffName: staff.full_name,
                period: period,
                periodStart: p.pay_period_start,
                periodEnd: p.pay_period_end,
                base: baseSal,
                baseSalary: baseSal,
                allowances: allows,
                overtime: 0,
                advances: 0,
                goodsTaken: 0,
                otherDeductions: deducts,
                deductions: deducts,
                netPay: parseFloat(p.net_pay),
                status: p.status,
                paymentDate: p.payment_date,
                paymentMethod: p.payment_method,
                notes: p.notes
            });
        }

        // Calculate new payslip
        const baseSalary = parseFloat(staff.salary || 0);

        const allowances = 0;
        const overtime = 0;
        const advances = 0;
        const goodsTaken = 0;
        const otherDeductions = 0;
        const deductions = advances + goodsTaken + otherDeductions;
        const netPay = baseSalary + allowances + overtime - deductions;

        const [year, month] = period.split('-');
        const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();

        return successResponse(res, {
            staffId: staff.staff_id,
            staffName: staff.full_name,
            period: period,
            periodStart: `${period}-01`,
            periodEnd: `${period}-${String(lastDay).padStart(2, '0')}`,
            base: baseSalary,
            baseSalary,
            allowances,
            overtime,
            advances,
            goodsTaken,
            otherDeductions,
            deductions,
            netPay,
            status: 'Unpaid'
        });
    } catch (error: any) {
        console.error('Error previewing payslip:', error);
        return errorResponse(res, 'Failed to preview payslip', 500, error.message);
    }
});

// POST /api/staff/payroll/pay
router.post('/payroll/pay', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const {
            staffId,
            period,
            amount,
            paymentMethod,
            notes,
            chequeBank,
            chequeNo,
            chequeDate
        } = req.body;

        if (!staffId || !period || !amount) {
            return validationError(res, 'Staff ID, period, and amount are required');
        }

        await client.query('BEGIN');

        // Get staff details
        const staffResult = await client.query(
            'SELECT staff_id, full_name, salary FROM staff WHERE staff_id = $1',
            [staffId]
        );

        if (staffResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return notFoundResponse(res, 'Staff member');
        }

        const staff = staffResult.rows[0];
        const baseSalary = parseFloat(staff.salary || 0);

        // Calculate period dates
        const [year, month] = period.split('-');
        const periodStart = `${year}-${month}-01`;
        const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
        const periodEnd = `${year}-${month}-${String(lastDay).padStart(2, '0')}`;

        // Check if payroll already exists
        const existingPayroll = await client.query(
            `SELECT id FROM payroll 
       WHERE staff_id = $1 
       AND TO_CHAR(pay_period_start, 'YYYY-MM') = $2`,
            [staffId, period]
        );

        let result;

        if (existingPayroll.rows.length > 0) {
            // Update existing payroll
            result = await client.query(
                `UPDATE payroll
         SET payment_date = CURRENT_DATE,
             payment_method = $1,
             status = 'Paid',
             notes = $2,
             updated_at = NOW()
         WHERE id = $3
         RETURNING *`,
                [paymentMethod, notes, existingPayroll.rows[0].id]
            );
        } else {
            // Create new payroll record
            result = await client.query(
                `INSERT INTO payroll (
          staff_id,
          pay_period_start,
          pay_period_end,
          base_salary,
          allowances,
          deductions,
          net_pay,
          payment_date,
          payment_method,
          status,
          notes
        ) VALUES ($1, $2, $3, $4, 0, 0, $5, CURRENT_DATE, $6, 'Paid', $7)
        RETURNING *`,
                [staffId, periodStart, periodEnd, baseSalary, amount, paymentMethod, notes]
            );
        }

        await client.query('COMMIT');

        return successResponse(res, {
            message: 'Salary paid successfully',
            payroll: result.rows[0]
        }, 201);
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error paying salary:', error);
        return errorResponse(res, 'Failed to pay salary', 500, error.message);
    } finally {
        client.release();
    }
});

export default router;
