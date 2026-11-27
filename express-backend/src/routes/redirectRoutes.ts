import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';

const router = express.Router();

// GET /r/:code
router.get('/:code', async (req: Request, res: Response) => {
    try {
        const code = req.params.code;

        if (!code) {
            return res.status(400).send('Invalid receipt code');
        }

        const pool = getDatabase();

        // Get short URL details
        const result = await pool.query(`
      SELECT access_token, expires_at, is_active
      FROM short_urls
      WHERE short_code = $1
    `, [code]);

        if (result.rows.length === 0) {
            return res.status(404).send('Receipt not found');
        }

        const shortUrl = result.rows[0];

        // Check if expired
        if (new Date(shortUrl.expires_at) < new Date()) {
            return res.status(410).send('This receipt link has expired');
        }

        // Check if active
        if (!shortUrl.is_active) {
            return res.status(410).send('This receipt link is no longer active');
        }

        // Get frontend URL from environment
        const frontendUrl = process.env.FRONTEND_URL || 'https://kind-hill-05b633700.3.azurestaticapps.net';

        // Redirect to full receipt page with token
        const redirectUrl = `${frontendUrl}/receipt?code=${code}&t=${shortUrl.access_token}`;

        return res.redirect(302, redirectUrl);

    } catch (error: any) {
        console.error('Error redirecting to receipt:', error);
        return res.status(500).send('Failed to load receipt');
    }
});

export default router;
