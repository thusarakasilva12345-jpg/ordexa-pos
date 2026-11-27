import express, { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError } from '../utils/response';
import { authenticate, JWTPayload } from '../middleware/auth';

const router = express.Router();
const getJwtSecret = () => process.env.JWT_SECRET || 'your_super_secret_jwt_key_change_in_production';
const JWT_EXPIRES_IN = '24h';

interface LoginRequest {
    username: string;
    password: string;
}

// Helper to get allowed features for a user
async function getUserFeatures(db: any, companyId: string | null): Promise<string[]> {
    if (!companyId) return [];

    // Get company's subscription plan
    const companyResult = await db.query('SELECT subscription_plan FROM companies WHERE id = $1', [companyId]);
    if (companyResult.rows.length === 0) return [];

    const planName = companyResult.rows[0].subscription_plan;

    // Get features for this plan
    const packageResult = await db.query('SELECT features FROM packages WHERE LOWER(name) = LOWER($1)', [planName]);
    if (packageResult.rows.length === 0) {
        // Fallback for legacy plans using default features if package not found
        // Or return empty. Let's return empty for now, or maybe default basics.
        return [];
    }

    return packageResult.rows[0].features || [];
}

// Helper to get company settings
async function getCompanySettings(db: any, companyId: string | null): Promise<any> {
    if (!companyId) return {};
    const result = await db.query('SELECT settings FROM companies WHERE id = $1', [companyId]);
    return result.rows[0]?.settings || {};
}

// Helper to get company viewed name
async function getCompanyViewedName(db: any, companyId: string | null): Promise<string> {
    if (!companyId) return 'ON THE WAY';
    const result = await db.query('SELECT viewed_name, name FROM companies WHERE id = $1', [companyId]);
    return result.rows[0]?.viewed_name || result.rows[0]?.name || 'ON THE WAY';
}

// POST /api/auth/login
router.post('/login', async (req: Request, res: Response) => {
    try {
        const { username, password } = req.body as LoginRequest;

        if (!username || !password) {
            return validationError(res, 'Username and password required');
        }

        const db = getDatabase();
        const result = await db.query(
            'SELECT * FROM users WHERE username = $1 AND active = true',
            [username]
        );

        if (result.rows.length === 0) {
            return errorResponse(res, 'Invalid credentials', 401);
        }

        const user = result.rows[0];

        // Check if account is locked
        if (user.locked === true) {
            return errorResponse(res, 'Account is locked. Please contact your administrator.', 403);
        }

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) {
            return errorResponse(res, 'Invalid credentials', 401);
        }

        const token = jwt.sign(
            { userId: user.id, username: user.username, role: user.role } as JWTPayload,
            getJwtSecret(),
            { expiresIn: JWT_EXPIRES_IN }
        );

        await db.query(
            'UPDATE users SET last_login = NOW() WHERE id = $1',
            [user.id]
        );

        console.log(`User logged in: ${username} (${user.role})`);

        // Fetch features, settings, and viewed name
        const [allowedFeatures, companySettings, viewedName] = await Promise.all([
            getUserFeatures(db, user.company_id),
            getCompanySettings(db, user.company_id),
            getCompanyViewedName(db, user.company_id)
        ]);

        return successResponse(res, {
            token,
            expiresIn: JWT_EXPIRES_IN,
            user: {
                id: user.id,
                username: user.username,
                full_name: user.full_name,
                email: user.email,
                role: user.role,
                is_super_admin: user.is_super_admin || false,
                company_id: user.company_id,
                company_viewed_name: viewedName,
                allowedFeatures,
                settings: companySettings // Return settings
            }
        });
    } catch (error) {
        console.error('Login error:', error);
        return errorResponse(res, 'Login failed', 500);
    }
});

// POST /api/auth/verify-password - Verify current user's password (for sensitive actions)
router.post('/verify-password', authenticate, async (req: Request, res: Response) => {
    try {
        const { password } = req.body;
        const user = req.user!;

        if (!password) {
            return validationError(res, 'Password is required');
        }

        const db = getDatabase();
        // Fetch user with password hash (req.user from middleware might not have it or it's cleaner to fetch fresh)
        // Actually req.user from authenticate middleware does NOT have password_hash usually (decoded from JWT or fetched partial).
        // Let's fetch fresh.
        const result = await db.query('SELECT password_hash FROM users WHERE id = $1', [user.id]);

        if (result.rows.length === 0) {
            return errorResponse(res, 'User not found', 404);
        }

        const validPassword = await bcrypt.compare(password, result.rows[0].password_hash);

        if (!validPassword) {
            return errorResponse(res, 'Invalid password', 401);
        }

        return successResponse(res, { success: true });
    } catch (error: any) {
        console.error('Password verification error:', error);
        return errorResponse(res, 'Verification failed', 500, error.message);
    }
});

// ... logout ...

// POST /api/auth/logout
router.post('/logout', (req: Request, res: Response) => {
    // Since we use stateless JWTs, we just return success.
    // The client should remove the token.
    return successResponse(res, { message: 'Logged out successfully' });
});

// GET /api/auth/me
router.get('/me', authenticate, async (req: Request, res: Response) => {
    try {
        const user = req.user;
        if (!user) {
            return errorResponse(res, 'User not found', 404);
        }

        console.log(`User info requested: ${user.username}`);

        // We need to fetch company_id and features again because req.user might be from JWT which is stale
        const db = getDatabase();
        const userResult = await db.query('SELECT company_id FROM users WHERE id = $1', [user.id]);
        const companyId = userResult.rows[0]?.company_id;

        const [allowedFeatures, companySettings, viewedName] = await Promise.all([
            getUserFeatures(db, companyId),
            getCompanySettings(db, companyId),
            getCompanyViewedName(db, companyId)
        ]);

        return successResponse(res, {
            id: user.id,
            username: user.username,
            full_name: user.full_name,
            email: user.email,
            role: user.role,
            is_super_admin: user.is_super_admin || false,
            company_id: companyId, // CRITICAL: Include company_id for settings to work
            company_viewed_name: viewedName,
            allowedFeatures, // Return features
            settings: companySettings // Return settings
        });

    } catch (error) {
        console.error('Get user error:', error);
        return errorResponse(res, 'Failed to get user info', 500);
    }
});

export default router;
