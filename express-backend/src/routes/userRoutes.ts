import express, { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate, isAdmin, isAdminOrManager } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// Role mapping
const ROLE_MAP = {
    'Admin': 'admin',
    'Manager': 'manager',
    'Cashier': 'cashier'
};

const REVERSE_ROLE_MAP = {
    'admin': 'Admin',
    'super_admin': 'Admin',
    'manager': 'Manager',
    'cashier': 'Cashier'
};

// GET /api/users/active - List active users (for dropdowns) - Accessible to all auth users
router.get('/active', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        // Fetch only necessary fields for dropdowns
        const result = await db.query(
            `SELECT id, username, full_name, role 
             FROM users 
             WHERE company_id = $1 AND active = true AND is_super_admin = false
             ORDER BY full_name ASC`,
            [user.company_id]
        );

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Error fetching active users:', error);
        return errorResponse(res, 'Failed to fetch users', 500, error.message);
    }
});

// GET /api/users - List all users in tenant
router.get('/', async (req: Request, res: Response) => {
    console.log(`GET /users request from user ${req.user?.username} (${req.user?.company_id})`);
    try {
        const user = req.user!;

        // Only admins/managers can view users
        if (!isAdminOrManager(user)) {
            return res.status(403).json({ error: 'Access denied. Admin or Manager role required.' });
        }

        const db = getDatabase();

        // Filter by company_id for multi-tenant isolation
        // Super admins (company_id = NULL) should not appear in regular company user lists
        // Filter by company_id for multi-tenant isolation
        // Super admins (company_id = NULL) should not appear in regular company user lists
        const result = await db.query(
            `SELECT 
                u.id, 
                u.username, 
                u.full_name, 
                u.email, 
                u.role, 
                u.active, 
                u.locked,
                u.created_at
             FROM users u
             WHERE u.company_id = $1 AND u.is_super_admin = false
             ORDER BY u.created_at DESC`,
            [user.company_id]
        );

        // Fetch package details for the company
        // Using columns directly from companies table as per schema inspection
        const companyRes = await db.query(
            `SELECT subscription_plan, max_users
             FROM companies
             WHERE id = $1`,
            [user.company_id]
        );

        const companyInfo = companyRes.rows[0] || {};
        const maxUsers = companyInfo.max_users || 5; // Default to 5 from code if null
        const packageName = companyInfo.subscription_plan || 'Basic';

        // Map database roles to UI roles
        const users = result.rows.map(u => ({
            id: u.id,
            username: u.username,
            fullName: u.full_name || '',
            email: u.email || '',
            role: REVERSE_ROLE_MAP[u.role as keyof typeof REVERSE_ROLE_MAP] || (u.role === 'user' ? 'Cashier' : 'Cashier'),
            active: u.active,
            locked: u.locked || false,
            createdAt: u.created_at
        }));

        return successResponse(res, {
            users,
            maxUsers,
            packageName
        });
    } catch (error: any) {
        console.error('Error fetching users:', error);
        return errorResponse(res, 'Failed to fetch users', 500, error.message);
    }
});

// POST /api/users - Create new user
router.post('/', async (req: Request, res: Response) => {
    try {
        const user = req.user!;

        // Only admins can create users
        if (!isAdmin(user)) {
            return res.status(403).json({ error: 'Access denied. Admin role required.' });
        }

        const { username, fullName, password, role, email } = req.body;

        // Validation
        if (!username || !username.trim()) {
            return validationError(res, 'Username is required');
        }

        if (!fullName || !fullName.trim()) {
            return validationError(res, 'Full name is required');
        }

        if (!password || password.length < 6) {
            return validationError(res, 'Password must be at least 6 characters');
        }

        if (!role || !['Admin', 'Manager', 'Cashier'].includes(role)) {
            return validationError(res, 'Invalid role. Must be Admin, Manager, or Cashier');
        }

        const db = getDatabase();

        // CHECK USER LIMIT
        const userCountRes = await db.query(
            'SELECT COUNT(*) as count FROM users WHERE company_id = $1 AND is_super_admin = false',
            [user.company_id]
        );
        const currentCount = parseInt(userCountRes.rows[0].count);

        const companyRes = await db.query(
            `SELECT max_users
             FROM companies
             WHERE id = $1`,
            [user.company_id]
        );
        const maxUsers = companyRes.rows[0]?.max_users || 5; // Default

        console.log(`Checking user limit: current=${currentCount}, max=${maxUsers}`); // DEBUG LOG

        if (currentCount >= maxUsers) {
            return res.status(403).json({
                error: `User limit reached. Your package allows ${maxUsers} users. Please upgrade your plan.`
            });
        }

        // Check if username already exists
        const existing = await db.query(
            'SELECT id FROM users WHERE username = $1',
            [username.trim()]
        );

        if (existing.rows.length > 0) {
            return validationError(res, 'Username already exists');
        }

        // Hash password
        const passwordHash = await bcrypt.hash(password, 10);

        // Map UI role to database role
        const dbRole = ROLE_MAP[role as keyof typeof ROLE_MAP];

        // Insert new user with company_id from logged-in user (multi-tenant)
        const result = await db.query(
            `INSERT INTO users (
                username, 
                password_hash, 
                full_name, 
                email, 
                role, 
                active,
                company_id,
                is_super_admin,
                created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())
            RETURNING id, username, full_name, email, role, active, created_at`,
            [
                username.trim(),
                passwordHash,
                fullName.trim(),
                email?.trim() || null,
                dbRole,
                true,
                user.company_id,
                false
            ]
        );

        const newUser = result.rows[0];

        console.log(`✅ User created: ${newUser.username} (${role}) by ${user.username}`);

        return successResponse(res, {
            user: {
                id: newUser.id,
                username: newUser.username,
                fullName: newUser.full_name,
                email: newUser.email,
                role: role,
                active: newUser.active,
                createdAt: newUser.created_at
            }
        });
    } catch (error: any) {
        console.error('Error creating user:', error);
        return errorResponse(res, 'Failed to create user', 500, error.message);
    }
});

// PUT /api/users/:id - Update user
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const userId = req.params.id; // Keep as string for UUID

        // Only admins can update users
        if (!isAdmin(user)) {
            return res.status(403).json({ error: 'Access denied. Admin role required.' });
        }

        const { username, fullName, password, role, email, active } = req.body;

        // Validation
        if (!username || !username.trim()) {
            return validationError(res, 'Username is required');
        }

        if (!fullName || !fullName.trim()) {
            return validationError(res, 'Full name is required');
        }

        if (role && !['Admin', 'Manager', 'Cashier'].includes(role)) {
            return validationError(res, 'Invalid role. Must be Admin, Manager, or Cashier');
        }

        const db = getDatabase();

        // Check if user exists
        const existingUser = await db.query(
            'SELECT id, username FROM users WHERE id = $1',
            [userId]
        );

        if (existingUser.rows.length === 0) {
            return notFoundResponse(res, 'User not found');
        }

        // Check if new username conflicts with another user
        if (username !== existingUser.rows[0].username) {
            const conflict = await db.query(
                'SELECT id FROM users WHERE username = $1 AND id != $2',
                [username.trim(), userId]
            );

            if (conflict.rows.length > 0) {
                return validationError(res, 'Username already exists');
            }
        }

        // Build update query
        const updates: string[] = [];
        const params: any[] = [];
        let paramCount = 1;

        updates.push(`username = $${paramCount}`);
        params.push(username.trim());
        paramCount++;

        updates.push(`full_name = $${paramCount}`);
        params.push(fullName.trim());
        paramCount++;

        if (email !== undefined) {
            updates.push(`email = $${paramCount}`);
            params.push(email?.trim() || null);
            paramCount++;
        }

        if (role) {
            const dbRole = ROLE_MAP[role as keyof typeof ROLE_MAP];
            updates.push(`role = $${paramCount}`);
            params.push(dbRole);
            paramCount++;
        }

        if (active !== undefined) {
            updates.push(`active = $${paramCount}`);
            params.push(active);
            paramCount++;
        }

        if (password && password.trim()) {
            if (password.length < 6) {
                return validationError(res, 'Password must be at least 6 characters');
            }
            const passwordHash = await bcrypt.hash(password, 10);
            updates.push(`password_hash = $${paramCount}`);
            params.push(passwordHash);
            paramCount++;
        }

        params.push(userId);

        const result = await db.query(
            `UPDATE users 
             SET ${updates.join(', ')}
             WHERE id = $${paramCount}
             RETURNING id, username, full_name, email, role, active, created_at`,
            params
        );

        const updatedUser = result.rows[0];

        console.log(`✅ User updated: ${updatedUser.username} by ${user.username}`);

        return successResponse(res, {
            user: {
                id: updatedUser.id,
                username: updatedUser.username,
                fullName: updatedUser.full_name,
                email: updatedUser.email,
                role: REVERSE_ROLE_MAP[updatedUser.role as keyof typeof REVERSE_ROLE_MAP] || 'Cashier',
                active: updatedUser.active,
                createdAt: updatedUser.created_at
            }
        });
    } catch (error: any) {
        console.error('Error updating user:', error);
        return errorResponse(res, 'Failed to update user', 500, error.message);
    }
});

// POST /api/users/:id/lock - Lock user account
router.post('/:id/lock', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const userId = req.params.id; // Keep as string for UUID

        // Only admins can lock users
        if (!isAdmin(user)) {
            return res.status(403).json({ error: 'Access denied. Admin role required.' });
        }

        // Prevent locking own account
        if (userId === String(user.id)) {
            return validationError(res, 'Cannot lock your own account');
        }

        const db = getDatabase();

        // Check if user exists
        const existingUser = await db.query(
            'SELECT id, username, locked FROM users WHERE id = $1',
            [userId]
        );

        if (existingUser.rows.length === 0) {
            return notFoundResponse(res, 'User not found');
        }

        if (existingUser.rows[0].locked) {
            return validationError(res, 'User account is already locked');
        }

        // Lock the user
        await db.query(
            'UPDATE users SET locked = true WHERE id = $1',
            [userId]
        );

        console.log(`🔒 User locked: ${existingUser.rows[0].username} by ${user.username}`);

        return successResponse(res, {
            message: 'User account locked successfully'
        });
    } catch (error: any) {
        console.error('Error locking user:', error);
        return errorResponse(res, 'Failed to lock user account', 500, error.message);
    }
});

// POST /api/users/:id/unlock - Unlock user account
router.post('/:id/unlock', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const userId = req.params.id; // Keep as string for UUID

        // Only admins can unlock users
        if (!isAdmin(user)) {
            return res.status(403).json({ error: 'Access denied. Admin role required.' });
        }

        const db = getDatabase();

        // Check if user exists
        const existingUser = await db.query(
            'SELECT id, username, locked FROM users WHERE id = $1',
            [userId]
        );

        if (existingUser.rows.length === 0) {
            return notFoundResponse(res, 'User not found');
        }

        if (!existingUser.rows[0].locked) {
            return validationError(res, 'User account is not locked');
        }

        // Unlock the user
        await db.query(
            'UPDATE users SET locked = false WHERE id = $1',
            [userId]
        );

        console.log(`🔓 User unlocked: ${existingUser.rows[0].username} by ${user.username}`);

        return successResponse(res, {
            message: 'User account unlocked successfully'
        });
    } catch (error: any) {
        console.error('Error unlocking user:', error);
        return errorResponse(res, 'Failed to unlock user account', 500, error.message);
    }
});

// DELETE /api/users/:id - Delete user
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const userId = req.params.id; // Keep as string for UUID

        // Only admins can delete users
        if (!isAdmin(user)) {
            return res.status(403).json({ error: 'Access denied. Admin role required.' });
        }

        // Prevent self-deletion
        if (userId === String(user.id)) {
            return validationError(res, 'Cannot delete your own account');
        }

        const db = getDatabase();

        // Check if user exists
        const existingUser = await db.query(
            'SELECT id, username FROM users WHERE id = $1',
            [userId]
        );

        if (existingUser.rows.length === 0) {
            return notFoundResponse(res, 'User not found');
        }

        // Delete user
        await db.query(
            'DELETE FROM users WHERE id = $1',
            [userId]
        );

        console.log(`✅ User deleted: ${existingUser.rows[0].username} by ${user.username}`);

        return successResponse(res, {
            message: 'User deleted successfully'
        });
    } catch (error: any) {
        console.error('Error deleting user:', error);
        return errorResponse(res, 'Failed to delete user', 500, error.message);
    }
});

export default router;
