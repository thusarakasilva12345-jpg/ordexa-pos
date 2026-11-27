import express, { Request, Response } from 'express';
import { successResponse, errorResponse } from '../utils/response';
import { checkDatabaseHealth } from '../config/database';

const router = express.Router();

// Basic health check (always returns 200 if server is running)
router.get('/', (req: Request, res: Response) => {
    return successResponse(res, {
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'cafe-flow-api',
        version: '1.0.0'
    });
});

// Deep health check (includes database)
router.get('/deep', async (req: Request, res: Response) => {
    const dbHealthy = await checkDatabaseHealth();

    if (dbHealthy) {
        return successResponse(res, {
            status: 'healthy',
            timestamp: new Date().toISOString(),
            service: 'cafe-flow-api',
            version: '1.0.0',
            database: 'connected'
        });
    } else {
        return errorResponse(res, 'Database connection failed', 503, 'DATABASE_ERROR');
    }
});

export default router;

