import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/batches/expiring - Get items with expiring batches
router.get('/expiring', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        // Get days parameter (default 7)
        const daysParam = (req.query.days as string) || '7';
        const days = parseInt(daysParam, 10);

        const result = await db.query(
            `SELECT 
        i.item_id as "itemId",
        i.item_name as "itemName",
        i.item_code as "itemCode",
        i.unit,
        c.name as "categoryName",
        json_agg(
          json_build_object(
            'batchId', sb.id,
            'batchCode', sb.batch_number,
            'quantityRemaining', sb.quantity_remaining,
            'costPrice', sb.unit_cost,
            'expiryDate', sb.expiry_date,
            'daysUntilExpiry', sb.expiry_date - CURRENT_DATE,
            'supplierName', sb.supplier_name,
            'status', CASE 
              WHEN sb.expiry_date < CURRENT_DATE THEN 'expired'
              WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '3 days' THEN 'critical'
              WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'warning'
              ELSE 'ok'
            END
          ) ORDER BY sb.expiry_date ASC
        ) as batches,
        SUM(sb.quantity_remaining) as "totalQuantity",
        MIN(sb.expiry_date) as "earliestExpiry",
        COUNT(CASE WHEN sb.expiry_date < CURRENT_DATE THEN 1 END) as "expiredBatches",
        COUNT(CASE WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '3 days' AND sb.expiry_date >= CURRENT_DATE THEN 1 END) as "criticalBatches"
      FROM stock_batches sb
      JOIN items i ON sb.item_id = i.item_id
      LEFT JOIN categories c ON i.category_id = c.id
      WHERE sb.status = 'Active'
        AND sb.quantity_remaining > 0
        AND sb.expiry_date <= CURRENT_DATE + ($1 || ' days')::INTERVAL
        AND i.tenant_id = $2
      GROUP BY i.item_id, i.item_name, i.item_code, i.unit, c.name
      ORDER BY MIN(sb.expiry_date) ASC`,
            [days, req.user?.tenant_id]
        );

        console.log(`Retrieved ${result.rows.length} items with expiring batches for tenant ${req.user?.tenant_id}`);

        return successResponse(res, {
            expiringItems: result.rows,
            count: result.rows.length
        });
    } catch (error: any) {
        console.error('Error getting expiring batches:', error);
        return errorResponse(res, 'Failed to fetch expiring batches', 500, error.message);
    }
});

// GET /api/batches/by-expiry - Get all batches sorted by expiry date
router.get('/by-expiry', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        // Get days parameter (default 30)
        const daysParam = (req.query.days as string) || '30';
        const days = parseInt(daysParam, 10);

        const result = await db.query(
            `SELECT 
        sb.id,
        sb.item_id as "itemId",
        sb.batch_number as "batchCode",
        sb.quantity as "quantityAdded",
        sb.quantity_remaining as "quantityRemaining",
        sb.unit_cost as "costPrice",
        sb.expiry_date as "expiryDate",
        sb.status,
        sb.supplier_id as "supplierId",
        sb.supplier_name as "supplierName",
        sb.transaction_id as "transactionId",
        sb.notes,
        sb.created_at as "createdAt",
        sb.updated_at as "updatedAt",
        i.item_name as "itemName",
        i.item_code as "itemCode",
        sb.unit,
        c.name as "categoryName",
        CASE 
          WHEN sb.expiry_date < CURRENT_DATE THEN 'expired'
          WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '3 days' THEN 'critical'
          WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'warning'
          ELSE 'ok'
        END as "expiryStatus",
        CURRENT_DATE - sb.expiry_date as "daysSinceExpiry"
      FROM stock_batches sb
      LEFT JOIN items i ON sb.item_id = i.item_id
      LEFT JOIN categories c ON i.category_id = c.id
      WHERE sb.expiry_date IS NOT NULL
        AND i.tenant_id = $2
        AND (
          sb.expiry_date <= CURRENT_DATE + ($1 || ' days')::INTERVAL
          OR sb.status IN ('Queued', 'Resolved')
        )
      ORDER BY 
        CASE 
          WHEN sb.status = 'Resolved' THEN 3
          WHEN sb.status = 'Queued' THEN 2
          ELSE 1
        END,
        sb.expiry_date ASC,
        sb.created_at ASC`,
            [days, req.user?.tenant_id]
        );

        console.log(`Retrieved ${result.rows.length} batches for expiry management for tenant ${req.user?.tenant_id}`);

        return successResponse(res, {
            batches: result.rows,
            count: result.rows.length
        });
    } catch (error: any) {
        console.error('Error getting batches by expiry:', error);
        return errorResponse(res, 'Failed to fetch batches by expiry', 500, error.message);
    }
});

// GET /api/batches/item/:itemId - Get batches for specific item
router.get('/item/:itemId', async (req: Request, res: Response) => {
    try {
        const itemId = req.params.itemId;

        if (!itemId) {
            return validationError(res, 'Item ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        sb.id,
        sb.item_id as "itemId",
        sb.batch_number as "batchCode",
        sb.quantity as "quantityAdded",
        sb.quantity_remaining as "quantityRemaining",
        sb.unit_cost as "costPrice",
        sb.expiry_date as "expiryDate",
        sb.status,
        sb.supplier_id as "supplierId",
        sb.supplier_name as "supplierName",
        sb.transaction_id as "transactionId",
        sb.notes,
        sb.created_at as "createdAt",
        sb.updated_at as "updatedAt",
        i.item_name as "itemName",
        i.item_code as "itemCode",
        sb.unit,
        CASE 
          WHEN sb.expiry_date < CURRENT_DATE THEN 'expired'
          WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '3 days' THEN 'critical'
          WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'warning'
          ELSE 'ok'
        END as "expiryStatus",
        CURRENT_DATE - sb.expiry_date as "daysSinceExpiry"
      FROM stock_batches sb
      LEFT JOIN items i ON sb.item_id = i.item_id
      WHERE sb.item_id = $1
        AND i.tenant_id = $2
      ORDER BY sb.expiry_date ASC, sb.created_at ASC`,
            [itemId, req.user?.tenant_id]
        );

        console.log(`Retrieved ${result.rows.length} batches for item ${itemId}`);

        return successResponse(res, {
            batches: result.rows,
            count: result.rows.length
        });
    } catch (error: any) {
        console.error('Error getting item batches:', error);
        return errorResponse(res, 'Failed to fetch item batches', 500, error.message);
    }
});

// GET /api/batches - List all batches with filters
router.get('/', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        // Get query parameters
        const status = req.query.status as string;
        const itemId = req.query.item_id as string;
        const expiringSoon = req.query.expiring_soon as string;

        // Build query with filters
        let query = `
      SELECT 
        sb.id,
        sb.item_id as "itemId",
        sb.batch_number as "batchCode",
        sb.quantity as "quantityAdded",
        sb.quantity_remaining as "quantityRemaining",
        sb.unit_cost as "costPrice",
        sb.expiry_date as "expiryDate",
        sb.status,
        sb.supplier_id as "supplierId",
        sb.supplier_name as "supplierName",
        sb.transaction_id as "transactionId",
        sb.notes,
        sb.created_at as "createdAt",
        sb.updated_at as "updatedAt",
        i.item_name as "itemName",
        i.item_code as "itemCode",
        sb.unit,
        c.name as "categoryName",
        COALESCE(sb.discount_percent, 0) as "discountPercent",
        sb.discount_start_date as "discountStartDate",
        sb.discount_end_date as "discountEndDate",
        sb.discount_reason as "discountReason",
        CASE 
          WHEN sb.expiry_date < CURRENT_DATE THEN 'expired'
          WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '3 days' THEN 'critical'
          WHEN sb.expiry_date <= CURRENT_DATE + INTERVAL '7 days' THEN 'warning'
          ELSE 'ok'
        END as "expiryStatus",
        CURRENT_DATE - sb.expiry_date as "daysSinceExpiry"
      FROM stock_batches sb
      LEFT JOIN items i ON sb.item_id = i.item_id
      LEFT JOIN categories c ON i.category_id = c.id
      WHERE i.tenant_id = $1
    `;

        const params: any[] = [req.user?.tenant_id];
        let paramCount = 1;

        // Add filters
        if (status && status !== 'all') {
            paramCount++;
            query += ` AND sb.status = $${paramCount}`;
            params.push(status);
        }

        if (itemId) {
            paramCount++;
            query += ` AND sb.item_id = $${paramCount}`;
            params.push(itemId);
        }

        if (expiringSoon === 'true') {
            query += ` AND sb.expiry_date <= CURRENT_DATE + INTERVAL '7 days' AND sb.expiry_date >= CURRENT_DATE AND sb.status = 'Active'`;
        }

        query += ` ORDER BY sb.expiry_date ASC, sb.created_at ASC`;

        const result = await db.query(query, params);

        console.log(`Retrieved ${result.rows.length} batches`);

        return successResponse(res, {
            batches: result.rows,
            count: result.rows.length
        });
    } catch (error: any) {
        console.error('Error listing batches:', error);
        return errorResponse(res, 'Failed to fetch batches', 500, error.message);
    }
});

// POST /api/batches - Create new batch
router.post('/', async (req: Request, res: Response) => {
    try {
        const body = req.body;

        // Support both camelCase and snake_case
        const {
            itemId, item_id,
            batchCode, batch_code,
            quantityAdded, quantity_added,
            expiryDate, expiry_date,
            costPrice, cost_price,
            supplierId, supplier_id,
            supplierName, supplier_name,
            transactionId, transaction_id,
            unit,
            notes
        } = body;

        const finalItemId = itemId || item_id;
        let providedBatchCode = batchCode || batch_code;
        const finalQuantityAdded = quantityAdded || quantity_added;
        const finalExpiryDate = expiryDate || expiry_date || null;
        const finalCostPrice = costPrice || cost_price || null;
        const finalSupplierId = supplierId || supplier_id || null;
        const finalSupplierName = supplierName || supplier_name || null;
        const finalTransactionId = transactionId || transaction_id || null;
        const finalUnit = unit || 'PCS';

        // Validation
        if (!finalItemId) {
            return validationError(res, 'Item ID is required');
        }

        if (!finalQuantityAdded || isNaN(parseFloat(finalQuantityAdded)) || parseFloat(finalQuantityAdded) <= 0) {
            return validationError(res, 'Valid quantity is required');
        }

        // Generate batch code if not provided
        if (!providedBatchCode) {
            const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
            const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
            providedBatchCode = `BATCH-${dateStr}-${randomSuffix}`;
        }

        const db = getDatabase();

        // Verify item belongs to user's tenant
        const itemCheck = await db.query(
            'SELECT item_id FROM items WHERE item_id = $1 AND tenant_id = $2',
            [finalItemId, req.user?.tenant_id]
        );

        if (itemCheck.rows.length === 0) {
            return validationError(res, 'Item not found or access denied');
        }

        const result = await db.query(
            `INSERT INTO stock_batches (
        item_id,
        batch_number,
        quantity,
        quantity_remaining,
        expiry_date,
        unit_cost,
        unit,
        status,
        supplier_id,
        supplier_name,
        transaction_id,
        notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
      RETURNING 
        id,
        item_id as "itemId",
        batch_number as "batchCode",
        quantity as "quantityAdded",
        quantity_remaining as "quantityRemaining",
        expiry_date as "expiryDate",
        unit_cost as "costPrice",
        unit,
        status,
        supplier_id as "supplierId",
        supplier_name as "supplierName",
        transaction_id as "transactionId",
        notes,
        created_at as "createdAt",
        updated_at as "updatedAt"`,
            [
                finalItemId,
                providedBatchCode,
                parseFloat(finalQuantityAdded),
                parseFloat(finalQuantityAdded), // Initially, quantity_remaining = quantity
                finalExpiryDate,
                finalCostPrice,
                finalUnit,
                'Active',
                finalSupplierId,
                finalSupplierName,
                finalTransactionId,
                notes || null
            ]
        );

        console.log(`✅ Created batch ${providedBatchCode} for item ${finalItemId} with ${finalQuantityAdded} units`);

        return successResponse(res, result.rows[0], 201);
    } catch (error: any) {
        console.error('Error creating batch:', error);
        return errorResponse(res, 'Failed to create batch', 500, error.message);
    }
});

// PATCH /api/batches/:id - Update batch status, quantity, or discount
router.patch('/:id', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Batch ID is required');
        }

        const body = req.body;
        const {
            status,
            quantityRemaining,
            quantityAdded,
            notes,
            // Discount fields
            discount_percent,
            discount_start_date,
            discount_end_date,
            discount_reason
        } = body;

        const updates: string[] = [];
        const params: any[] = [];
        let paramCount = 0;

        // Build dynamic update query
        if (status !== undefined) {
            paramCount++;
            updates.push(`status = $${paramCount}`);
            params.push(status);
        }

        if (quantityRemaining !== undefined) {
            paramCount++;
            updates.push(`quantity_remaining = $${paramCount}`);
            params.push(parseFloat(quantityRemaining));

            // Auto-update status if quantity becomes 0
            if (parseFloat(quantityRemaining) === 0 && status !== 'Damaged') {
                updates.push(`status = 'Consumed'`);
            }
        }

        if (quantityAdded !== undefined) {
            paramCount++;
            updates.push(`quantity = $${paramCount}`);
            params.push(parseFloat(quantityAdded));
        }

        if (notes !== undefined) {
            paramCount++;
            updates.push(`notes = $${paramCount}`);
            params.push(notes);
        }

        // Discount field updates
        if (discount_percent !== undefined) {
            paramCount++;
            updates.push(`discount_percent = $${paramCount}`);
            params.push(parseFloat(discount_percent) || 0);
        }

        if (discount_start_date !== undefined) {
            paramCount++;
            updates.push(`discount_start_date = $${paramCount}`);
            params.push(discount_start_date || null);
        }

        if (discount_end_date !== undefined) {
            paramCount++;
            updates.push(`discount_end_date = $${paramCount}`);
            params.push(discount_end_date || null);
        }

        if (discount_reason !== undefined) {
            paramCount++;
            updates.push(`discount_reason = $${paramCount}`);
            params.push(discount_reason || null);
        }

        if (updates.length === 0) {
            return validationError(res, 'No fields to update');
        }

        updates.push('updated_at = NOW()');
        paramCount++;
        params.push(id);

        const db = getDatabase();

        // Verify batch belongs to user's tenant
        const batchCheck = await db.query(
            `SELECT sb.id FROM stock_batches sb
             JOIN items i ON sb.item_id = i.item_id
             WHERE sb.id = $1 AND i.tenant_id = $2`,
            [id, req.user?.tenant_id]
        );

        if (batchCheck.rows.length === 0) {
            return notFoundResponse(res, 'Batch not found or access denied');
        }

        const result = await db.query(
            `UPDATE stock_batches 
       SET ${updates.join(', ')}
       WHERE id = $${paramCount}
       RETURNING 
         id,
         item_id as "itemId",
         batch_number as "batchCode",
         quantity as "quantityAdded",
         quantity_remaining as "quantityRemaining",
         expiry_date as "expiryDate",
         unit_cost as "costPrice",
         unit,
         status,
         supplier_id as "supplierId",
         supplier_name as "supplierName",
         transaction_id as "transactionId",
         notes,
         COALESCE(discount_percent, 0) as "discountPercent",
         discount_start_date as "discountStartDate",
         discount_end_date as "discountEndDate",
         discount_reason as "discountReason",
         created_at as "createdAt",
         updated_at as "updatedAt"`,
            params
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Batch not found');
        }

        console.log(`Updated batch ${id}`);

        return successResponse(res, result.rows[0]);
    } catch (error: any) {
        console.error('Error updating batch:', error);
        return errorResponse(res, 'Failed to update batch', 500, error.message);
    }
});

// PATCH /api/batches/:id/discount - Update batch discount specifically
router.patch('/:id/discount', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Batch ID is required');
        }

        const { discount_percent, discount_start_date, discount_end_date, discount_reason } = req.body;

        const db = getDatabase();

        // Verify batch belongs to user's tenant
        const batchCheck = await db.query(
            `SELECT sb.id, sb.batch_number, i.item_name 
             FROM stock_batches sb
             JOIN items i ON sb.item_id = i.item_id
             WHERE sb.id = $1 AND i.tenant_id = $2`,
            [id, req.user?.tenant_id]
        );

        if (batchCheck.rows.length === 0) {
            return notFoundResponse(res, 'Batch not found or access denied');
        }

        const result = await db.query(
            `UPDATE stock_batches 
             SET discount_percent = $1,
                 discount_start_date = $2,
                 discount_end_date = $3,
                 discount_reason = $4,
                 updated_at = NOW()
             WHERE id = $5
             RETURNING 
               id,
               item_id as "itemId",
               batch_number as "batchCode",
               quantity as "quantityAdded",
               quantity_remaining as "quantityRemaining",
               expiry_date as "expiryDate",
               unit_cost as "costPrice",
               unit,
               status,
               COALESCE(discount_percent, 0) as "discountPercent",
               discount_start_date as "discountStartDate",
               discount_end_date as "discountEndDate",
               discount_reason as "discountReason",
               created_at as "createdAt",
               updated_at as "updatedAt"`,
            [
                parseFloat(discount_percent) || 0,
                discount_start_date || null,
                discount_end_date || null,
                discount_reason || null,
                id
            ]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Batch not found');
        }

        const batchInfo = batchCheck.rows[0];
        console.log(`✅ Updated discount for batch ${batchInfo.batch_number} (${batchInfo.item_name}): ${discount_percent}%`);

        return successResponse(res, result.rows[0]);
    } catch (error: any) {
        console.error('Error updating batch discount:', error);
        return errorResponse(res, 'Failed to update batch discount', 500, error.message);
    }
});

// DELETE /api/batches/:id - Soft delete (mark as damaged)
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Batch ID is required');
        }

        const { reason } = req.body;

        const db = getDatabase();

        // Verify batch belongs to user's tenant
        const batchCheck = await db.query(
            `SELECT sb.id FROM stock_batches sb
             JOIN items i ON sb.item_id = i.item_id
             WHERE sb.id = $1 AND i.tenant_id = $2`,
            [id, req.user?.tenant_id]
        );

        if (batchCheck.rows.length === 0) {
            return notFoundResponse(res, 'Batch not found or access denied');
        }

        const result = await db.query(
            `UPDATE stock_batches 
       SET status = 'Damaged',
           notes = CASE 
             WHEN notes IS NULL THEN $2
             ELSE notes || ' | ' || $2
           END,
           updated_at = NOW()
       WHERE id = $1
       RETURNING 
         id,
         item_id as "itemId",
         batch_number as "batchCode",
         quantity as "quantityAdded",
         quantity_remaining as "quantityRemaining",
         expiry_date as "expiryDate",
         unit_cost as "costPrice",
         unit,
         status,
         supplier_id as "supplierId",
         supplier_name as "supplierName",
         transaction_id as "transactionId",
         notes,
         created_at as "createdAt",
         updated_at as "updatedAt"`,
            [id, reason || 'Marked as damaged']
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Batch not found');
        }

        console.log(`Marked batch ${id} as damaged`);

        return successResponse(res, {
            message: 'Batch marked as damaged',
            batch: result.rows[0]
        });
    } catch (error: any) {
        console.error('Error deleting batch:', error);
        return errorResponse(res, 'Failed to delete batch', 500, error.message);
    }
});

export default router;
