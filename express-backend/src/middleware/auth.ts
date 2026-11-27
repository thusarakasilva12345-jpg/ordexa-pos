import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { getDatabase } from '../config/database';

const getJwtSecret = () => process.env.JWT_SECRET || 'your_super_secret_jwt_key_change_in_production';

export interface JWTPayload {
    userId: number;
    username: string;
    role: 'super_admin' | 'admin' | 'manager' | 'moderator' | 'user' | 'cashier';
}

export interface AuthenticatedUser {
    id: number;
    username: string;
    role: 'super_admin' | 'admin' | 'manager' | 'moderator' | 'user' | 'cashier';
    full_name: string | null;
    email: string | null;
    active: boolean;
    tenant_id: string;
    is_demo_account: boolean;
    is_super_admin: boolean;
    company_id: string | null;
}

declare global {
    namespace Express {
        interface Request {
            user?: AuthenticatedUser;
        }
    }
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader) {
            return res.status(401).json({ error: 'Access token required' });
        }

        const token = authHeader.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Invalid token format' });
        }

        // Verify JWT first (this is a local operation, doesn't need database)
        let payload: JWTPayload;
        try {
            payload = jwt.verify(token, getJwtSecret()) as JWTPayload;
        } catch (jwtError: any) {
            // JWT verification failed - this IS an auth error (401)
            console.warn('JWT verification failed:', jwtError.message);
            return res.status(401).json({ error: 'Invalid or expired token' });
        }

        // Try to get user from database
        try {
            const db = getDatabase();
            const userResult = await db.query(
                'SELECT id, username, role, full_name, email, active, is_super_admin, company_id FROM users WHERE id = $1',
                [payload.userId]
            );

            if (userResult.rows.length === 0 || !userResult.rows[0].active) {
                return res.status(401).json({ error: 'User not found or inactive' });
            }

            const user = userResult.rows[0];
            req.user = {
                ...user,
                tenant_id: user.company_id || 'default',
                is_demo_account: false
            } as AuthenticatedUser;

            next();
        } catch (dbError: any) {
            // Database error - NOT an auth error, return 503 (Service Unavailable)
            console.error('Database error during authentication:', dbError.message);
            return res.status(503).json({
                error: 'Service temporarily unavailable',
                code: 'DATABASE_ERROR'
            });
        }
    } catch (error) {
        console.error('Unexpected authentication error:', error);
        return res.status(500).json({ error: 'Internal server error' });
    }
}

export function hasRole(user: AuthenticatedUser | undefined, allowedRoles: string[]): boolean {
    if (!user) return false;
    return allowedRoles.includes(user.role);
}

export function isAdmin(user: AuthenticatedUser | undefined): boolean {
    return hasRole(user, ['super_admin', 'admin']);
}

export function isSuperAdmin(user: AuthenticatedUser | undefined): boolean {
    return hasRole(user, ['super_admin']);
}

export function isAdminOrManager(user: AuthenticatedUser | undefined): boolean {
    return hasRole(user, ['super_admin', 'admin', 'manager', 'moderator']);
}
