import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { authenticate } from '../middleware/auth';
import bcrypt from 'bcrypt';

const router = express.Router();
const pool = getDatabase();

// Middleware to check if user is super admin
const requireSuperAdmin = (req: any, res: Response, next: Function) => {
  if (!req.user?.is_super_admin) {
    return res.status(403).json({ error: 'Access denied. Super admin only.' });
  }
  next();
};

// Apply authentication and super admin check to all routes
router.use(authenticate);
router.use(requireSuperAdmin);

// GET /api/admin/companies - List all companies
router.get('/companies', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT 
        c.*,
        COUNT(DISTINCT u.id) as total_users,
        COUNT(DISTINCT CASE WHEN u.locked = false THEN u.id END) as active_users,
        COALESCE(SUM(CASE WHEN p.payment_status = 'completed' THEN p.amount ELSE 0 END), 0) as total_paid
      FROM companies c
      LEFT JOIN users u ON c.id = u.company_id
      LEFT JOIN company_payments p ON c.id = p.company_id
      GROUP BY c.id
      ORDER BY c.created_at DESC
    `);

    res.json(result.rows);
  } catch (error: any) {
    console.error('Error fetching companies:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/companies - Create new company
router.post('/companies', async (req: Request, res: Response) => {
  try {
    const {
      name, viewed_name, email, phone, company_initials, avatar_color,
      subscription_plan, monthly_fee, storage_limit_gb, max_users
    } = req.body;

    const result = await pool.query(`
      INSERT INTO companies (
        name, viewed_name, email, phone, company_initials, avatar_color,
        subscription_plan, subscription_status, monthly_fee, storage_limit_gb, max_users, is_locked
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING *
    `, [
      name, viewed_name || name, email, phone, company_initials || name.substring(0, 2).toUpperCase(), avatar_color || 'bg-orange-500',
      subscription_plan || 'starter', 'active', monthly_fee || 49.00, storage_limit_gb || 10,
      max_users || 5, false
    ]);

    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    console.error('Error creating company:', error);
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/companies/:id - Get company details
router.get('/companies/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const result = await pool.query('SELECT * FROM companies WHERE id = $1', [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }

    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/admin/companies/:id - Update company (partial)
router.patch('/companies/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const {
      name, viewed_name, email, phone, subscription_plan, monthly_fee,
      storage_limit_gb, max_users, next_payment_date, is_locked, subscription_status
    } = req.body;

    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (name !== undefined) { updates.push(`name = $${paramCount++}`); values.push(name); }
    if (viewed_name !== undefined) { updates.push(`viewed_name = $${paramCount++}`); values.push(viewed_name); }
    if (email !== undefined) { updates.push(`email = $${paramCount++}`); values.push(email); }
    if (phone !== undefined) { updates.push(`phone = $${paramCount++}`); values.push(phone); }
    if (subscription_plan !== undefined) { updates.push(`subscription_plan = $${paramCount++}`); values.push(subscription_plan); }
    if (monthly_fee !== undefined) { updates.push(`monthly_fee = $${paramCount++}`); values.push(monthly_fee); }
    if (storage_limit_gb !== undefined) { updates.push(`storage_limit_gb = $${paramCount++}`); values.push(storage_limit_gb); }
    if (max_users !== undefined) { updates.push(`max_users = $${paramCount++}`); values.push(max_users); }
    if (next_payment_date !== undefined) { updates.push(`next_payment_date = $${paramCount++}`); values.push(next_payment_date); }
    if (is_locked !== undefined) { updates.push(`is_locked = $${paramCount++}`); values.push(is_locked); }
    if (subscription_status !== undefined) { updates.push(`subscription_status = $${paramCount++}`); values.push(subscription_status); }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'No fields to update' });
    }

    values.push(id);
    const query = `
      UPDATE companies 
      SET ${updates.join(', ')}
      WHERE id = $${paramCount} 
      RETURNING *
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Company not found' });
    }

    res.json(result.rows[0]);
  } catch (error: any) {
    if (error.code === '23505') { // Unique violation
      return res.status(409).json({ error: 'Company with this name or email already exists' });
    }
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/companies/:id/lock - Lock company and all its users
router.post('/companies/:id/lock', async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { reason } = req.body;

    await client.query('BEGIN');

    // Lock the company
    const companyResult = await client.query(`
      UPDATE companies SET
        is_locked = true, subscription_status = 'locked'
      WHERE id = $1 RETURNING *
    `, [id]);

    if (companyResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Company not found' });
    }

    // Lock all users belonging to this company
    const usersResult = await client.query(`
      UPDATE users SET locked = true
      WHERE company_id = $1
      RETURNING id, username
    `, [id]);

    await client.query('COMMIT');

    console.log(`✅ Locked company ${companyResult.rows[0].name} and ${usersResult.rows.length} user(s)`);
    if (reason) {
      console.log(`   Reason: ${reason}`);
    }

    res.json({
      message: 'Company and all associated users locked successfully',
      company: companyResult.rows[0],
      locked_users_count: usersResult.rows.length
    });
  } catch (error: any) {
    await client.query('ROLLBACK');
    console.error('Error locking company:', error);
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

// POST /api/admin/companies/:id/unlock - Unlock company and all its users
router.post('/companies/:id/unlock', async (req: Request, res: Response) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;

    await client.query('BEGIN');

    // Unlock the company
    const companyResult = await client.query(`
      UPDATE companies SET
        is_locked = false, subscription_status = 'active'
      WHERE id = $1 RETURNING *
    `, [id]);

    if (companyResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Company not found' });
    }

    // Unlock all users belonging to this company
    const usersResult = await client.query(`
      UPDATE users SET locked = false
      WHERE company_id = $1
      RETURNING id, username
    `, [id]);

    await client.query('COMMIT');

    console.log(`✅ Unlocked company ${companyResult.rows[0].name} and ${usersResult.rows.length} user(s)`);

    res.json({
      message: 'Company and all associated users unlocked successfully',
      company: companyResult.rows[0],
      unlocked_users_count: usersResult.rows.length
    });
  } catch (error: any) {
    await client.query('ROLLBACK');
    console.error('Error unlocking company:', error);
    res.status(500).json({ error: error.message });
  } finally {
    client.release();
  }
});

// GET /api/admin/companies/:id/users - Get users of a company
router.get('/companies/:id/users', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT id, username, email, full_name, role, locked, created_at
      FROM users WHERE company_id = $1 ORDER BY created_at DESC
    `, [id]);

    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/companies/:companyId/users/:userId/lock - Lock individual user
router.post('/companies/:companyId/users/:userId/lock', async (req: Request, res: Response) => {
  try {
    const { companyId, userId } = req.params;

    const result = await pool.query(`
      UPDATE users SET locked = true
      WHERE id = $1 AND company_id = $2
      RETURNING id, username, locked
    `, [userId, companyId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    console.log(`🔒 Locked individual user: ${result.rows[0].username} (Company ID: ${companyId})`);

    res.json({ message: 'User locked successfully', user: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/companies/:companyId/users/:userId/unlock - Unlock individual user
router.post('/companies/:companyId/users/:userId/unlock', async (req: Request, res: Response) => {
  try {
    const { companyId, userId } = req.params;

    const result = await pool.query(`
      UPDATE users SET locked = false
      WHERE id = $1 AND company_id = $2
      RETURNING id, username, locked
    `, [userId, companyId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    console.log(`🔓 Unlocked individual user: ${result.rows[0].username} (Company ID: ${companyId})`);

    res.json({ message: 'User unlocked successfully', user: result.rows[0] });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/admin/companies/:companyId/users/:userId - Delete user
router.delete('/companies/:companyId/users/:userId', async (req: Request, res: Response) => {
  try {
    const { companyId, userId } = req.params;

    const result = await pool.query(`
      DELETE FROM users 
      WHERE id = $1 AND company_id = $2
      RETURNING id, username
    `, [userId, companyId]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json({ message: 'User deleted successfully' });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/companies/:id/users - Create user for company
router.post('/companies/:id/users', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { username, email, password, full_name, role } = req.body;

    const bcrypt = require('bcrypt');
    const hashedPassword = await bcrypt.hash(password, 10);

    const result = await pool.query(`
      INSERT INTO users (username, email, password_hash, full_name, role, company_id, is_super_admin, active, locked)
      VALUES ($1, $2, $3, $4, $5, $6, false, true, false)
      RETURNING id, username, email, full_name, role, company_id, created_at, locked
    `, [username, email, hashedPassword, full_name, role, id]);

    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    console.error('Error creating company user:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'Username or email already exists' });
    }
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/companies/:id/payments - Get payment history
router.get('/companies/:id/payments', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;

    const result = await pool.query(`
      SELECT * FROM company_payments
      WHERE company_id = $1 ORDER BY created_at DESC
    `, [id]);

    res.json(result.rows);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/payments - Record new payment
router.post('/payments', async (req: Request, res: Response) => {
  try {
    const {
      company_id, amount, payment_method, billing_period_start,
      billing_period_end, subscription_plan, notes
    } = req.body;

    const result = await pool.query(`
      INSERT INTO company_payments (
        company_id, amount, payment_method, billing_period_start,
        billing_period_end, subscription_plan, notes, recorded_by
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *
    `, [company_id, amount, payment_method, billing_period_start, billing_period_end, subscription_plan, notes, req.user?.id || null]);

    await pool.query('UPDATE companies SET next_payment_date = $1 WHERE id = $2', [billing_period_end, company_id]);

    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/admin/stats - Get admin dashboard statistics
router.get('/stats', async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`
      SELECT
        (SELECT COUNT(*) FROM companies) as total_companies,
        (SELECT COUNT(*) FROM companies WHERE subscription_status = 'active') as active_companies,
        (SELECT COUNT(*) FROM companies WHERE is_locked = true) as locked_companies,
        (SELECT COUNT(*) FROM users WHERE is_super_admin = false) as total_users,
        (SELECT COALESCE(SUM(amount), 0) FROM company_payments WHERE payment_status = 'completed') as total_revenue
    `);

    res.json(result.rows[0]);
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;

// GET /api/admin/packages - List all packages
router.get('/packages', async (req: Request, res: Response) => {
  try {
    const result = await pool.query('SELECT * FROM packages ORDER BY price ASC');
    res.json(result.rows);
  } catch (error: any) {
    console.error('Error fetching packages:', error);
    res.status(500).json({ error: error.message });
  }
});

// POST /api/admin/packages - Create new package
router.post('/packages', async (req: Request, res: Response) => {
  try {
    const { name, description, price, features, max_users } = req.body;

    const result = await pool.query(`
      INSERT INTO packages (name, description, price, features, active, max_users)
      VALUES ($1, $2, $3, $4, true, $5)
      RETURNING *
    `, [name, description, price, JSON.stringify(features), max_users || 5]);

    res.status(201).json(result.rows[0]);
  } catch (error: any) {
    console.error('Error creating package:', error);
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/admin/packages/:id - Update package
router.put('/packages/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    const { name, description, price, features, max_users } = req.body;

    const result = await pool.query(`
      UPDATE packages 
      SET name = $1, description = $2, price = $3, features = $4, max_users = $5, updated_at = NOW()
      WHERE id = $6
      RETURNING *
    `, [name, description, price, JSON.stringify(features), max_users, id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Package not found' });
    }

    res.json(result.rows[0]);
  } catch (error: any) {
    console.error('Error updating package:', error);
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/admin/packages/:id - Delete package
router.delete('/packages/:id', async (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM packages WHERE id = $1', [id]);
    res.json({ message: 'Package deleted successfully' });
  } catch (error: any) {
    console.error('Error deleting package:', error);
    res.status(500).json({ error: error.message });
  }
});
