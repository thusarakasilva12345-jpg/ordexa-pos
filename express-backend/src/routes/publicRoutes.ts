import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse } from '../utils/response';

const router = express.Router();

// GET /api/public/receipt?code=abc123&t=token
router.get('/receipt', async (req: Request, res: Response) => {
    console.log('Fetching public receipt');

    try {
        const code = req.query.code as string;
        const token = req.query.t as string;
        const ip = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || 'unknown';
        const userAgent = req.headers['user-agent'] || 'unknown';

        if (!code || !token) {
            await logAccess(code || '', token || '', ip, userAgent, false, 'Missing code or token');
            return res.status(400).json({
                success: false,
                error: 'Invalid request'
            });
        }

        const pool = getDatabase();

        // Check rate limit (10 requests per 5 minutes per IP)
        const rateLimitCheck = await pool.query(`
      SELECT request_count, window_start, is_blocked
      FROM rate_limit
      WHERE ip_address = $1 
        AND endpoint = '/api/public/receipt'
        AND window_start > NOW() - INTERVAL '5 minutes'
    `, [ip]);

        if (rateLimitCheck.rows.length > 0) {
            const rateLimit = rateLimitCheck.rows[0];

            if (rateLimit.is_blocked) {
                await logAccess(code, token, ip, userAgent, false, 'IP blocked');
                return res.status(429).json({
                    success: false,
                    error: 'Too many requests. Please try again later.'
                });
            }

            if (rateLimit.request_count >= 10) {
                // Block this IP
                await pool.query(`
          UPDATE rate_limit
          SET is_blocked = TRUE,
          blocked_until = NOW() + INTERVAL '1 hour'
          WHERE ip_address = $1 AND endpoint = '/api/public/receipt'
        `, [ip]);

                await logAccess(code, token, ip, userAgent, false, 'Rate limit exceeded');
                return res.status(429).json({
                    success: false,
                    error: 'Too many requests. Please try again in 1 hour.'
                });
            }

            // Increment request count
            await pool.query(`
        UPDATE rate_limit
        SET request_count = request_count + 1
        WHERE ip_address = $1 AND endpoint = '/api/public/receipt'
      `, [ip]);
        } else {
            // Create new rate limit entry
            await pool.query(`
        INSERT INTO rate_limit (ip_address, endpoint, request_count, window_start)
        VALUES ($1, '/api/public/receipt', 1, NOW())
      `, [ip]);
        }

        // Verify short URL and token
        const shortUrlResult = await pool.query(`
      SELECT 
        su.id,
        su.bill_number,
        su.transaction_id,
        su.clicks,
        su.max_clicks,
        su.expires_at,
        su.is_active
      FROM short_urls su
      WHERE su.short_code = $1
        AND su.access_token = $2
    `, [code, token]);

        if (shortUrlResult.rows.length === 0) {
            await logAccess(code, token, ip, userAgent, false, 'Invalid code or token');
            return res.status(404).json({
                success: false,
                error: 'Receipt not found'
            });
        }

        const shortUrl = shortUrlResult.rows[0];

        // Check if expired
        if (new Date(shortUrl.expires_at) < new Date()) {
            await logAccess(code, token, ip, userAgent, false, 'Receipt expired');
            return res.status(410).json({
                success: false,
                error: 'This receipt link has expired'
            });
        }

        // Check if max clicks reached
        if (shortUrl.max_clicks > 0 && shortUrl.clicks >= shortUrl.max_clicks) {
            await logAccess(code, token, ip, userAgent, false, 'Max views reached');
            return res.status(410).json({
                success: false,
                error: 'This receipt link has reached maximum views'
            });
        }

        // Check if active
        if (!shortUrl.is_active) {
            await logAccess(code, token, ip, userAgent, false, 'Receipt deactivated');
            return res.status(410).json({
                success: false,
                error: 'This receipt link is no longer active'
            });
        }

        // Get transaction details
        const transactionResult = await pool.query(`
      SELECT 
        t.id,
        t.code as bill_number,
        t.type as transaction_type,
        t.amount as total,
        t.payment_method,
        t.created_at,
        t.customer_name
      FROM transactions t
      WHERE t.id = $1
    `, [shortUrl.transaction_id]);

        if (transactionResult.rows.length === 0) {
            await logAccess(code, token, ip, userAgent, false, 'Transaction not found');
            return res.status(404).json({
                success: false,
                error: 'Transaction not found'
            });
        }

        const transaction = transactionResult.rows[0];

        // Get transaction items
        const itemsResult = await pool.query(`
      SELECT 
        ti.item_name,
        ti.quantity,
        ti.unit_price_or_cost as unit_price,
        ti.line_total as total
      FROM transaction_items ti
      WHERE ti.transaction_id = $1
      ORDER BY ti.id
    `, [shortUrl.transaction_id]);

        // Update click count
        await pool.query(`
      UPDATE short_urls
      SET clicks = clicks + 1,
      last_clicked = NOW()
      WHERE id = $1
    `, [shortUrl.id]);

        // Log successful access
        await logAccess(code, token, ip, userAgent, true, null);

        // Return receipt data (minimal info for security)
        return res.status(200).json({
            success: true,
            data: {
                cafeName: 'ON THE WAY CAFÉ',
                billNumber: transaction.bill_number,
                date: transaction.created_at,
                items: itemsResult.rows,
                total: parseFloat(transaction.total),
                // Don't expose: customer phone, payment method, cost prices
            }
        });

    } catch (error: any) {
        console.error('Error fetching public receipt:', error);
        return res.status(500).json({
            success: false,
            error: 'Failed to load receipt'
        });
    }
});

/**
 * Log receipt access for security monitoring
 */
async function logAccess(
    shortCode: string,
    accessToken: string,
    ip: string,
    userAgent: string,
    granted: boolean,
    reason: string | null
): Promise<void> {
    try {
        const pool = getDatabase();
        await pool.query(`
      INSERT INTO receipt_access_log (
        short_code,
        access_token,
        ip_address,
        user_agent,
        access_granted,
        failure_reason
      ) VALUES ($1, $2, $3, $4, $5, $6)
    `, [shortCode, accessToken, ip, userAgent, granted, reason]);
    } catch (error) {
        console.error('Failed to log access:', error);
    }
}

export default router;
