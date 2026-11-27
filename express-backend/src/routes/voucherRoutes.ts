import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// Generate unique voucher code
function generateVoucherCode(prefix: string = 'VCH'): string {
    const timestamp = Date.now().toString(36).toUpperCase();
    const random = Math.random().toString(36).substring(2, 6).toUpperCase();
    return `${prefix}-${timestamp}-${random}`;
}

// GET /api/vouchers - List all vouchers with filters
router.get('/', async (req: Request, res: Response) => {
    const db = getDatabase();

    try {
        const user = req.user!;
        const tenantId = user.company_id;

        console.log('🔍 List vouchers - User:', user.username, 'company_id:', user.company_id, 'tenant_id:', user.tenant_id);

        if (!tenantId) {
            console.log('❌ No company_id found for user:', user.username);
            return errorResponse(res, 'User is not assigned to a company');
        }

        const { status, search, page = '1', limit = '50' } = req.query;
        const pageNum = parseInt(page as string) || 1;
        const limitNum = Math.min(parseInt(limit as string) || 50, 100);
        const offset = (pageNum - 1) * limitNum;

        // Self-healing: Fix any vouchers that have reached usage limit but still show as active
        await db.query(`
            UPDATE vouchers 
            SET status = 'fully_redeemed', updated_at = NOW()
            WHERE tenant_id = $1 
              AND usage_limit IS NOT NULL 
              AND times_used >= usage_limit 
              AND status = 'active'
        `, [tenantId]);

        let whereClause = 'WHERE tenant_id = $1';
        const params: any[] = [tenantId];
        let paramIndex = 2;

        if (status && status !== 'all') {
            whereClause += ` AND status = $${paramIndex}`;
            params.push(status);
            paramIndex++;
        }

        if (search) {
            whereClause += ` AND (voucher_code ILIKE $${paramIndex} OR issuer_name ILIKE $${paramIndex} OR description ILIKE $${paramIndex})`;
            params.push(`%${search}%`);
            paramIndex++;
        }

        // Get total count
        const countResult = await db.query(
            `SELECT COUNT(*) FROM vouchers ${whereClause}`,
            params
        );
        const total = parseInt(countResult.rows[0].count);

        // Get vouchers with pagination
        const result = await db.query(
            `SELECT * FROM vouchers ${whereClause} 
             ORDER BY created_at DESC 
             LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
            [...params, limitNum, offset]
        );

        // Auto-update expired vouchers
        await db.query(
            `UPDATE vouchers 
             SET status = 'expired' 
             WHERE tenant_id = $1 
               AND status = 'active' 
               AND valid_until < CURRENT_DATE`,
            [tenantId]
        );

        return res.json({
            vouchers: result.rows,
            pagination: {
                page: pageNum,
                limit: limitNum,
                total,
                totalPages: Math.ceil(total / limitNum)
            }
        });
    } catch (error: any) {
        console.error('Error listing vouchers:', error);
        return errorResponse(res, `Failed to list vouchers: ${error.message}`);
    }
});

// GET /api/vouchers/stats - Get voucher statistics
router.get('/stats', async (req: Request, res: Response) => {
    const db = getDatabase();

    try {
        const user = req.user!;
        const tenantId = user.company_id;

        if (!tenantId) {
            return errorResponse(res, 'User is not assigned to a company');
        }

        const statsResult = await db.query(`
            SELECT 
                COUNT(*) as total_vouchers,
                COUNT(*) FILTER (WHERE status = 'active') as active_vouchers,
                COUNT(*) FILTER (WHERE status = 'expired' OR valid_until < CURRENT_DATE) as expired_vouchers,
                COALESCE(SUM(times_used), 0) as total_redemptions
            FROM vouchers 
            WHERE tenant_id = $1
        `, [tenantId]);

        const discountResult = await db.query(`
            SELECT COALESCE(SUM(discount_amount), 0) as total_discount_given
            FROM voucher_redemptions
            WHERE tenant_id = $1
        `, [tenantId]);

        return res.json({
            total_vouchers: parseInt(statsResult.rows[0].total_vouchers) || 0,
            active_vouchers: parseInt(statsResult.rows[0].active_vouchers) || 0,
            expired_vouchers: parseInt(statsResult.rows[0].expired_vouchers) || 0,
            total_redemptions: parseInt(statsResult.rows[0].total_redemptions) || 0,
            total_discount_given: parseFloat(discountResult.rows[0]?.total_discount_given) || 0
        });
    } catch (error: any) {
        console.error('Error getting voucher stats:', error);
        return errorResponse(res, `Failed to get stats: ${error.message}`);
    }
});

// GET /api/vouchers/:id - Get single voucher
router.get('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();

    try {
        const user = req.user!;
        const tenantId = user.company_id;
        const { id } = req.params;

        if (!tenantId) {
            return errorResponse(res, 'User is not assigned to a company');
        }

        const result = await db.query(
            'SELECT * FROM vouchers WHERE id = $1 AND tenant_id = $2',
            [id, tenantId]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Voucher not found');
        }

        return res.json(result.rows[0]);
    } catch (error: any) {
        console.error('Error getting voucher:', error);
        return errorResponse(res, `Failed to get voucher: ${error.message}`);
    }
});

// POST /api/vouchers - Create new voucher
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const tenantId = user.company_id;

        console.log('📝 Creating voucher for tenant:', tenantId, 'user:', user.id);

        if (!tenantId) {
            client.release();
            return errorResponse(res, 'User is not assigned to a company');
        }

        const {
            voucher_code,
            voucher_type,
            value,
            min_purchase_amount,
            max_discount_amount,
            description,
            issuer_name,
            issuer_contact,
            valid_from,
            valid_until,
            usage_limit,
            notes
        } = req.body;

        // Validation
        if (!issuer_name) {
            return validationError(res, 'Issuer name is required');
        }
        if (!voucher_type || !['percentage', 'fixed_amount'].includes(voucher_type)) {
            return validationError(res, 'Invalid voucher type');
        }
        if (!value || value <= 0) {
            return validationError(res, 'Value must be greater than 0');
        }
        if (voucher_type === 'percentage' && value > 100) {
            return validationError(res, 'Percentage value cannot exceed 100');
        }
        if (!valid_until) {
            return validationError(res, 'Valid until date is required');
        }

        await client.query('BEGIN');

        // Generate voucher code if not provided
        const finalCode = voucher_code || generateVoucherCode('VCH');

        // Check for duplicate code
        const existingCode = await client.query(
            'SELECT id FROM vouchers WHERE voucher_code = $1 AND tenant_id = $2',
            [finalCode, tenantId]
        );
        if (existingCode.rows.length > 0) {
            await client.query('ROLLBACK');
            return validationError(res, 'Voucher code already exists');
        }

        const result = await client.query(`
            INSERT INTO vouchers (
                tenant_id,
                voucher_code,
                voucher_type,
                value,
                min_purchase_amount,
                max_discount_amount,
                description,
                issuer_name,
                issuer_contact,
                valid_from,
                valid_until,
                usage_limit,
                times_used,
                status,
                notes,
                created_by,
                created_at,
                updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 0, 'active', $13, $14, NOW(), NOW())
            RETURNING *
        `, [
            tenantId,
            finalCode,
            voucher_type,
            value,
            min_purchase_amount || null,
            max_discount_amount || null,
            description || null,
            issuer_name,
            issuer_contact || null,
            valid_from || new Date().toISOString().split('T')[0],
            valid_until,
            usage_limit || null,
            notes || null,
            user.id
        ]);

        await client.query('COMMIT');

        return res.status(201).json(result.rows[0]);
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('❌ Error creating voucher:', error.message);
        console.error('❌ Stack:', error.stack);
        return errorResponse(res, `Failed to create voucher: ${error.message}`);
    } finally {
        client.release();
    }
});

// PATCH /api/vouchers/:id - Update voucher
router.patch('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();

    try {
        const user = req.user!;
        const tenantId = user.company_id;
        const { id } = req.params;

        if (!tenantId) {
            return errorResponse(res, 'User is not assigned to a company');
        }

        const {
            voucher_type,
            value,
            min_purchase_amount,
            max_discount_amount,
            description,
            issuer_name,
            issuer_contact,
            valid_from,
            valid_until,
            usage_limit,
            status,
            notes
        } = req.body;

        // Check if voucher exists
        const existing = await db.query(
            'SELECT * FROM vouchers WHERE id = $1 AND tenant_id = $2',
            [id, tenantId]
        );
        if (existing.rows.length === 0) {
            return notFoundResponse(res, 'Voucher not found');
        }

        // Build update query dynamically
        const updates: string[] = [];
        const params: any[] = [];
        let paramIndex = 1;

        if (voucher_type !== undefined) {
            updates.push(`voucher_type = $${paramIndex++}`);
            params.push(voucher_type);
        }
        if (value !== undefined) {
            updates.push(`value = $${paramIndex++}`);
            params.push(value);
        }
        if (min_purchase_amount !== undefined) {
            updates.push(`min_purchase_amount = $${paramIndex++}`);
            params.push(min_purchase_amount || null);
        }
        if (max_discount_amount !== undefined) {
            updates.push(`max_discount_amount = $${paramIndex++}`);
            params.push(max_discount_amount || null);
        }
        if (description !== undefined) {
            updates.push(`description = $${paramIndex++}`);
            params.push(description || null);
        }
        if (issuer_name !== undefined) {
            updates.push(`issuer_name = $${paramIndex++}`);
            params.push(issuer_name);
        }
        if (issuer_contact !== undefined) {
            updates.push(`issuer_contact = $${paramIndex++}`);
            params.push(issuer_contact || null);
        }
        if (valid_from !== undefined) {
            updates.push(`valid_from = $${paramIndex++}`);
            params.push(valid_from);
        }
        if (valid_until !== undefined) {
            updates.push(`valid_until = $${paramIndex++}`);
            params.push(valid_until);
        }
        if (usage_limit !== undefined) {
            updates.push(`usage_limit = $${paramIndex++}`);
            params.push(usage_limit || null);
        }
        if (status !== undefined) {
            updates.push(`status = $${paramIndex++}`);
            params.push(status);
        }
        if (notes !== undefined) {
            updates.push(`notes = $${paramIndex++}`);
            params.push(notes || null);
        }

        updates.push(`updated_at = NOW()`);

        if (updates.length === 1) {
            return res.json(existing.rows[0]);
        }

        params.push(id, tenantId);

        const result = await db.query(`
            UPDATE vouchers 
            SET ${updates.join(', ')}
            WHERE id = $${paramIndex++} AND tenant_id = $${paramIndex}
            RETURNING *
        `, params);

        return res.json(result.rows[0]);
    } catch (error: any) {
        console.error('Error updating voucher:', error);
        return errorResponse(res, `Failed to update voucher: ${error.message}`);
    }
});

// DELETE /api/vouchers/:id - Delete voucher
router.delete('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();

    try {
        const user = req.user!;
        const tenantId = user.company_id;
        const { id } = req.params;

        if (!tenantId) {
            return errorResponse(res, 'User is not assigned to a company');
        }

        const result = await db.query(
            'DELETE FROM vouchers WHERE id = $1 AND tenant_id = $2 RETURNING id',
            [id, tenantId]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Voucher not found');
        }

        return successResponse(res, { message: 'Voucher deleted successfully' });
    } catch (error: any) {
        console.error('Error deleting voucher:', error);
        return errorResponse(res, `Failed to delete voucher: ${error.message}`);
    }
});

// POST /api/vouchers/validate - Validate a voucher code
router.post('/validate', async (req: Request, res: Response) => {
    const db = getDatabase();

    try {
        const user = req.user!;
        const tenantId = user.company_id;
        const { voucher_code, purchase_amount } = req.body;

        if (!tenantId) {
            return res.json({ valid: false, message: 'User is not assigned to a company' });
        }

        if (!voucher_code) {
            return res.json({ valid: false, message: 'Voucher code is required' });
        }

        const result = await db.query(
            `SELECT * FROM vouchers 
             WHERE voucher_code = $1 AND tenant_id = $2`,
            [voucher_code.toUpperCase(), tenantId]
        );

        if (result.rows.length === 0) {
            return res.json({ valid: false, message: 'Voucher not found' });
        }

        const voucher = result.rows[0];
        const now = new Date();
        const validFrom = new Date(voucher.valid_from);
        const validUntil = new Date(voucher.valid_until);

        // Check status
        if (voucher.status !== 'active') {
            return res.json({ valid: false, message: `Voucher is ${voucher.status}` });
        }

        // Check dates
        if (now < validFrom) {
            return res.json({ valid: false, message: 'Voucher is not yet valid' });
        }
        if (now > validUntil) {
            return res.json({ valid: false, message: 'Voucher has expired' });
        }

        // Check usage limit
        if (voucher.usage_limit && voucher.times_used >= voucher.usage_limit) {
            return res.json({ valid: false, message: 'Voucher usage limit reached' });
        }

        // Check minimum purchase
        if (voucher.min_purchase_amount && purchase_amount < voucher.min_purchase_amount) {
            return res.json({
                valid: false,
                message: `Minimum purchase of Rs. ${voucher.min_purchase_amount} required`
            });
        }

        // Calculate discount
        let discountAmount = 0;
        if (voucher.voucher_type === 'percentage') {
            discountAmount = (purchase_amount * voucher.value) / 100;
            if (voucher.max_discount_amount && discountAmount > voucher.max_discount_amount) {
                discountAmount = voucher.max_discount_amount;
            }
        } else {
            discountAmount = Math.min(voucher.value, purchase_amount);
        }

        return res.json({
            valid: true,
            voucher,
            discount_amount: discountAmount,
            message: 'Voucher is valid'
        });
    } catch (error: any) {
        console.error('Error validating voucher:', error);
        return res.json({ valid: false, message: 'Failed to validate voucher' });
    }
});

// POST /api/vouchers/redeem - Redeem a voucher
router.post('/redeem', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const tenantId = user.company_id;
        const { voucher_code, transaction_id, discount_amount } = req.body;

        if (!tenantId) {
            client.release();
            return errorResponse(res, 'User is not assigned to a company');
        }

        if (!voucher_code || !transaction_id) {
            return validationError(res, 'Voucher code and transaction ID are required');
        }

        await client.query('BEGIN');

        // Get and lock the voucher
        const voucherResult = await client.query(
            `SELECT * FROM vouchers 
             WHERE voucher_code = $1 AND tenant_id = $2
             FOR UPDATE`,
            [voucher_code.toUpperCase(), tenantId]
        );

        if (voucherResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return notFoundResponse(res, 'Voucher not found');
        }

        const voucher = voucherResult.rows[0];

        // Check if still valid
        if (voucher.status !== 'active') {
            await client.query('ROLLBACK');
            return validationError(res, `Voucher is ${voucher.status}`);
        }

        // Update usage count and status
        const currentUsage = parseInt(voucher.times_used || '0', 10);
        const usageLimit = parseInt(voucher.usage_limit || '0', 10);
        const newUsageCount = currentUsage + 1;

        // If usage_limit exists and we've reached or exceeded it, mark as fully redeemed
        const newStatus = usageLimit > 0 && newUsageCount >= usageLimit
            ? 'fully_redeemed'
            : 'active';

        console.log(`🎫 Voucher ${voucher.voucher_code}: Usage ${newUsageCount}/${usageLimit} -> Status: ${newStatus}`);

        await client.query(`
            UPDATE vouchers 
            SET times_used = times_used + 1,
                status = $1,
                updated_at = NOW()
            WHERE id = $2
        `, [newStatus, voucher.id]);

        // Record redemption
        await client.query(`
            INSERT INTO voucher_redemptions (
                tenant_id,
                voucher_id,
                transaction_id,
                discount_amount,
                redeemed_by,
                redeemed_at
            ) VALUES ($1, $2, $3, $4, $5, NOW())
        `, [tenantId, voucher.id, transaction_id, discount_amount, user.id]);

        await client.query('COMMIT');

        return successResponse(res, { message: 'Voucher redeemed successfully' });
    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error redeeming voucher:', error);
        return errorResponse(res, `Failed to redeem voucher: ${error.message}`);
    } finally {
        client.release();
    }
});

export default router;
