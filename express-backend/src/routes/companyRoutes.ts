import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { authenticate, isAdmin } from '../middleware/auth';
import { successResponse, errorResponse, validationError } from '../utils/response';

const router = express.Router();
router.use(authenticate);

// GET /api/company/settings - Get company settings (Accessible to all authenticated users)
router.get('/settings', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        const result = await db.query(
            'SELECT settings FROM companies WHERE id = $1',
            [user.company_id]
        );

        if (result.rows.length === 0) {
            return errorResponse(res, 'Company not found', 404);
        }
        return successResponse(res, result.rows[0].settings || {});

    } catch (error: any) {
        console.error('Error fetching company settings:', error);
        return errorResponse(res, 'Failed to fetch settings', 500, error.message);
    }
});

// PUT /api/company/settings - Update company settings (Admin Only)
router.put('/settings', async (req: Request, res: Response) => {
    try {
        const user = req.user!;

        // 🔒 SECURITY: Only admins/super_admins can update settings
        if (!isAdmin(user)) {
            return res.status(403).json({ error: 'Access denied. Admin privileges required.' });
        }

        const { settings } = req.body;

        if (!settings || typeof settings !== 'object') {
            return validationError(res, 'Invalid settings format');
        }

        const db = getDatabase();

        // Update settings column for the user's company
        const result = await db.query(
            `UPDATE companies 
             SET settings = $1 
             WHERE id = $2 
             RETURNING settings`,
            [JSON.stringify(settings), user.company_id]
        );

        if (result.rows.length === 0) {
            return errorResponse(res, 'Company not found', 404);
        }

        console.log(`✅ Company settings updated by ${user.username} (${user.company_id})`);

        return successResponse(res, result.rows[0].settings);

    } catch (error: any) {
        console.error('Error updating company settings:', error);
        return errorResponse(res, 'Failed to update settings', 500, error.message);
    }
});

// GET /api/company/profile - Get company profile details (Authenticated users)
router.get('/profile', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        const result = await db.query(
            'SELECT id, name, viewed_name, email, phone, phone_2, phone_3, phone_4, slogan, company_initials, avatar_color, created_at FROM companies WHERE id = $1',
            [user.company_id]
        );

        if (result.rows.length === 0) {
            return errorResponse(res, 'Company not found', 404);
        }
        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error fetching company profile:', error);
        return errorResponse(res, 'Failed to fetch profile', 500, error.message);
    }
});

// PATCH /api/company/profile - Update company profile (Admin Only)
router.patch('/profile', async (req: Request, res: Response) => {
    try {
        const user = req.user!;

        // 🔒 SECURITY: Only admins/super_admins can update profile
        if (!isAdmin(user)) {
            return res.status(403).json({ error: 'Access denied. Admin privileges required.' });
        }

        const { name, viewed_name, email, phone, phone_2, phone_3, phone_4, slogan } = req.body;
        const db = getDatabase();

        const updates: string[] = [];
        const values: any[] = [];
        let paramCount = 1;

        if (name !== undefined) { updates.push(`name = $${paramCount++}`); values.push(name); }
        if (viewed_name !== undefined) { updates.push(`viewed_name = $${paramCount++}`); values.push(viewed_name); }
        if (email !== undefined) { updates.push(`email = $${paramCount++}`); values.push(email); }
        if (phone !== undefined) { updates.push(`phone = $${paramCount++}`); values.push(phone); }
        if (phone_2 !== undefined) { updates.push(`phone_2 = $${paramCount++}`); values.push(phone_2); }
        if (phone_3 !== undefined) { updates.push(`phone_3 = $${paramCount++}`); values.push(phone_3); }
        if (phone_4 !== undefined) { updates.push(`phone_4 = $${paramCount++}`); values.push(phone_4); }
        if (slogan !== undefined) { updates.push(`slogan = $${paramCount++}`); values.push(slogan); }

        if (updates.length === 0) {
            return validationError(res, 'No fields to update');
        }

        values.push(user.company_id);
        const result = await db.query(
            `UPDATE companies 
             SET ${updates.join(', ')} 
             WHERE id = $${paramCount} 
             RETURNING id, name, viewed_name, email, phone, phone_2, phone_3, phone_4, slogan, company_initials, avatar_color`,
            values
        );

        if (result.rows.length === 0) {
            return errorResponse(res, 'Company not found', 404);
        }

        console.log(`✅ Company profile updated by ${user.username} (${user.company_id})`);

        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error updating company profile:', error);
        return errorResponse(res, 'Failed to update profile', 500, error.message);
    }
});

export default router;
