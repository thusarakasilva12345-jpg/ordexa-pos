import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/inventory/suppliers
router.get('/', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const db = getDatabase();

    const query = 'SELECT supplier_id, name, phone, email, address, contact_person, notes, active, created_at, updated_at FROM suppliers WHERE tenant_id = $1 ORDER BY name';
    const result = await db.query(query, [user.tenant_id]);

    const suppliers = result.rows.map(row => ({
      supplierId: row.supplier_id,
      name: row.name,
      phone: row.phone || null,
      email: row.email || null,
      address: row.address || null,
      contactPerson: row.contact_person || null,
      notes: row.notes || null,
      active: row.active !== false,
      createdAt: row.created_at
    }));

    return successResponse(res, suppliers);
  } catch (error: any) {
    console.error('Error fetching suppliers:', error);
    return errorResponse(res, 'Failed to fetch suppliers', 500, error.message);
  }
});

// POST /api/inventory/suppliers
router.post('/', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const { name, phone, email, address, contact_person, notes, active = true } = req.body;

    if (!name || !name.trim()) {
      return validationError(res, 'Supplier name is required');
    }

    const db = getDatabase();
    const result = await db.query(
      `INSERT INTO suppliers (name, phone, email, address, contact_person, notes, active, tenant_id)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
             RETURNING *`,
      [name.trim(), phone || null, email || null, address || null, contact_person || null, notes || null, active, user.tenant_id]
    );

    const row = result.rows[0];
    const supplier = {
      supplierId: row.supplier_id,
      name: row.name,
      phone: row.phone || null,
      email: row.email || null,
      address: row.address || null,
      contactPerson: row.contact_person || null,
      notes: row.notes || null,
      active: row.active !== false,
      createdAt: row.created_at
    };

    return successResponse(res, supplier, 201);
  } catch (error: any) {
    console.error('Error creating supplier:', error);
    if (error.code === '23505') {
      return errorResponse(res, 'Supplier with this name already exists', 409);
    }
    return errorResponse(res, 'Failed to create supplier', 500, error.message);
  }
});

// GET /api/inventory/suppliers/:id/stats
router.get('/:id/stats', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const supplierId = req.params.id;

    if (!supplierId) {
      return validationError(res, 'Supplier ID is required');
    }

    const db = getDatabase();

    // Get supplier basic info
    const supplierResult = await db.query(
      `SELECT supplier_id, name, contact_person, phone, email, address, active
       FROM suppliers
       WHERE supplier_id = $1 AND tenant_id = $2`,
      [supplierId, user.tenant_id]
    );

    if (supplierResult.rows.length === 0) {
      return notFoundResponse(res, 'Supplier not found');
    }

    const supplier = supplierResult.rows[0];

    // Get statistics
    const statsResult = await db.query(
      `SELECT 
        COUNT(*) as total_purchases,
        COALESCE(SUM(amount), 0) as total_amount,
        COALESCE(AVG(amount), 0) as avg_purchase_amount,
        MAX(date_time) as last_purchase_date,
        COUNT(CASE WHEN date_time >= CURRENT_DATE - INTERVAL '30 days' THEN 1 END) as purchases_last_30_days
       FROM transactions
       WHERE type = 'Buying' 
         AND supplier_id = $1
         AND tenant_id = $2`,
      [supplierId, user.tenant_id]
    );

    const stats = statsResult.rows[0];

    // Get payment method breakdown
    const paymentBreakdown = await db.query(
      `SELECT 
        payment_method,
        COUNT(*) as count,
        SUM(amount) as total
       FROM transactions
       WHERE type = 'Buying' 
         AND supplier_id = $1
         AND tenant_id = $2
       GROUP BY payment_method
       ORDER BY total DESC`,
      [supplierId, user.tenant_id]
    );

    console.log(`Retrieved stats for supplier ${supplierId}`);

    return successResponse(res, {
      supplier,
      stats: {
        totalPurchases: parseInt(stats.total_purchases) || 0,
        totalAmount: parseFloat(stats.total_amount) || 0,
        avgPurchaseAmount: parseFloat(stats.avg_purchase_amount) || 0,
        lastPurchaseDate: stats.last_purchase_date,
        purchasesLast30Days: parseInt(stats.purchases_last_30_days) || 0,
        paymentBreakdown: paymentBreakdown.rows.map(row => ({
          method: row.payment_method,
          count: parseInt(row.count),
          total: parseFloat(row.total)
        }))
      }
    });
  } catch (error: any) {
    console.error('Error getting supplier stats:', error);
    return errorResponse(res, 'Failed to fetch supplier statistics', 500, error.message);
  }
});

// GET /api/inventory/suppliers/:id/purchases
router.get('/:id/purchases', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const supplierId = req.params.id;

    if (!supplierId) {
      return validationError(res, 'Supplier ID is required');
    }

    // Get date filters
    const startDate = req.query.start_date as string;
    const endDate = req.query.end_date as string;

    const db = getDatabase();

    // Build query with date filters
    let query = `
      SELECT 
        t.id,
        t.code as transaction_code,
        t.date_time as transaction_date,
        t.amount as total_amount,
        t.payment_method,
        t.notes,
        t.invoice_discount_type as discount_type,
        t.invoice_discount_value as discount_value,
        t.card_txn_no,
        t.qr_ref,
        -- Get items as JSON array
        COALESCE(
          json_agg(
            json_build_object(
              'itemId', ti.item_id,
              'itemCode', ti.item_code,
              'itemName', ti.item_name,
              'categoryName', c.name,
              'unit', ti.unit,
              'quantity', ti.quantity,
              'unitCost', ti.unit_price_or_cost,
              'lineTotal', ti.line_total
            ) ORDER BY ti.item_name
          ) FILTER (WHERE ti.id IS NOT NULL),
          '[]'::json
        ) as items,
        -- Get batches created from this purchase
        COALESCE(
          (
            SELECT json_agg(
              json_build_object(
                'batchId', sb.id,
                'batchCode', sb.batch_number,
                'itemId', sb.item_id,
                'itemName', i.item_name,
                'quantityAdded', sb.quantity,
                'quantityRemaining', sb.quantity_remaining,
                'costPrice', sb.unit_cost,
                'expiryDate', sb.expiry_date,
                'status', sb.status
              ) ORDER BY sb.created_at
            )
            FROM stock_batches sb
            LEFT JOIN items i ON sb.item_id = i.item_id
            WHERE sb.transaction_id = t.id
          ),
          '[]'::json
        ) as batches,
        -- Get cheque info if payment method is Cheque
        (
          SELECT json_build_object(
            'chequeNo', ch.cheque_no,
            'bank', ch.bank,
            'dueDate', ch.due_date,
            'status', ch.status
          )
          FROM cheques ch
          WHERE ch.transaction_id = t.id
          LIMIT 1
        ) as cheque_info
      FROM transactions t
      LEFT JOIN transaction_items ti ON t.id = ti.transaction_id
      LEFT JOIN categories c ON ti.category_id = c.id
      WHERE t.type = 'Buying'
        AND t.supplier_id = $1
        AND t.tenant_id = $2
    `;

    const params: any[] = [supplierId, user.tenant_id];
    let paramCount = 2;

    if (startDate) {
      paramCount++;
      query += ` AND t.date_time >= $${paramCount}`;
      params.push(startDate);
    }

    if (endDate) {
      paramCount++;
      query += ` AND t.date_time <= $${paramCount}`;
      params.push(endDate);
    }

    query += `
      GROUP BY t.id, t.code, t.date_time, t.amount, 
               t.payment_method, t.notes, t.invoice_discount_type, t.invoice_discount_value,
               t.card_txn_no, t.qr_ref
      ORDER BY t.date_time DESC, t.created_at DESC
    `;

    const result = await db.query(query, params);

    console.log(`Retrieved ${result.rows.length} purchases for supplier ${supplierId}`);

    return successResponse(res, {
      purchases: result.rows,
      count: result.rows.length
    });
  } catch (error: any) {
    console.error('Error getting supplier purchases:', error);
    return errorResponse(res, 'Failed to fetch supplier purchases', 500, error.message);
  }
});

// GET /api/inventory/suppliers/:id
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const id = req.params.id;
    const db = getDatabase();

    const result = await db.query(
      'SELECT * FROM suppliers WHERE supplier_id = $1 AND tenant_id = $2',
      [id, user.tenant_id]
    );

    if (result.rows.length === 0) {
      return notFoundResponse(res, 'Supplier');
    }

    const row = result.rows[0];
    const supplier = {
      supplierId: row.supplier_id,
      name: row.name,
      phone: row.phone,
      email: row.email,
      address: row.address,
      contactPerson: row.contact_person,
      notes: row.notes,
      active: row.active,
      createdAt: row.created_at
    };

    return successResponse(res, supplier);
  } catch (error: any) {
    console.error('Error fetching supplier:', error);
    return errorResponse(res, 'Failed to fetch supplier', 500, error.message);
  }
});

// PATCH /api/inventory/suppliers/:id
router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const id = req.params.id;
    const { name, phone, email, address, contact_person, notes, active } = req.body;

    const updates: string[] = [];
    const values: any[] = [];
    let paramCount = 1;

    if (name !== undefined) { updates.push(`name = $${paramCount++}`); values.push(name.trim()); }
    if (phone !== undefined) { updates.push(`phone = $${paramCount++}`); values.push(phone || null); }
    if (email !== undefined) { updates.push(`email = $${paramCount++}`); values.push(email || null); }
    if (address !== undefined) { updates.push(`address = $${paramCount++}`); values.push(address || null); }
    if (contact_person !== undefined) { updates.push(`contact_person = $${paramCount++}`); values.push(contact_person || null); }
    if (notes !== undefined) { updates.push(`notes = $${paramCount++}`); values.push(notes || null); }
    if (active !== undefined) { updates.push(`active = $${paramCount++}`); values.push(active); }

    if (updates.length === 0) return validationError(res, 'No fields to update');

    updates.push(`updated_at = NOW()`);
    values.push(id);
    values.push(user.tenant_id);

    const db = getDatabase();
    const result = await db.query(
      `UPDATE suppliers SET ${updates.join(', ')} WHERE supplier_id = $${paramCount} AND tenant_id = $${paramCount + 1} RETURNING *`,
      values
    );

    if (result.rows.length === 0) return notFoundResponse(res, 'Supplier');

    return successResponse(res, result.rows[0]);
  } catch (error: any) {
    console.error('Error updating supplier:', error);
    if (error.code === '23505') return errorResponse(res, 'Supplier name already exists', 409);
    return errorResponse(res, 'Failed to update supplier', 500, error.message);
  }
});

// DELETE /api/inventory/suppliers/:id
router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const user = req.user!;
    const id = req.params.id;
    const db = getDatabase();

    const result = await db.query(
      'UPDATE suppliers SET active = false, updated_at = NOW() WHERE supplier_id = $1 AND tenant_id = $2 RETURNING *',
      [id, user.tenant_id]
    );

    if (result.rows.length === 0) return notFoundResponse(res, 'Supplier');

    return successResponse(res, { message: 'Supplier deleted successfully', supplier: result.rows[0] });
  } catch (error: any) {
    console.error('Error deleting supplier:', error);
    return errorResponse(res, 'Failed to delete supplier', 500, error.message);
  }
});

export default router;
