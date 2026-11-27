import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { randomBytes } from 'crypto';
import { successResponse, errorResponse, validationError } from '../utils/response';

const router = express.Router();

router.post('/short-url', async (req: Request, res: Response) => {
    try {
        const { billNumber, transactionId } = req.body;

        if (!billNumber) {
            return validationError(res, 'Bill number is required');
        }

        const pool = getDatabase();

        // Generate unique short code (6 characters)
        let shortCode = '';
        let attempts = 0;
        const maxAttempts = 10;

        while (attempts < maxAttempts) {
            shortCode = randomBytes(3).toString('base64url'); // Generates 4 URL-safe chars

            // Check if code already exists
            const existing = await pool.query(
                'SELECT id FROM short_urls WHERE short_code = $1',
                [shortCode]
            );

            if (existing.rows.length === 0) {
                break;
            }

            attempts++;
        }

        if (attempts >= maxAttempts) {
            throw new Error('Failed to generate unique short code');
        }

        // Generate secure access token (64 characters)
        const accessToken = randomBytes(32).toString('hex');

        // Insert short URL record
        const result = await pool.query(`
      INSERT INTO short_urls (
        short_code,
        bill_number,
        transaction_id,
        access_token,
        clicks,
        max_clicks,
        expires_at
      ) VALUES ($1, $2, $3, $4, 0, 10, NOW() + INTERVAL '30 days')
      RETURNING id, short_code, access_token, expires_at
    `, [shortCode, billNumber, transactionId || null, accessToken]);

        const shortUrl = result.rows[0];

        // Build the full URL
        const baseUrl = process.env.FRONTEND_URL || 'https://kind-hill-05b633700.3.azurestaticapps.net';
        const fullUrl = `${baseUrl}/receipt?code=${shortUrl.short_code}&t=${shortUrl.access_token}`;

        console.log(`✅ Created short URL: ${shortUrl.short_code} for bill ${billNumber}`);

        return successResponse(res, {
            success: true,
            data: {
                shortCode: shortUrl.short_code,
                accessToken: shortUrl.access_token,
                shortUrl: fullUrl,
                expiresAt: shortUrl.expires_at
            }
        });

    } catch (error: any) {
        console.error('Error creating short URL:', error);
        return errorResponse(res, 'Failed to create short URL', 500, error.message);
    }
});

export default router;
