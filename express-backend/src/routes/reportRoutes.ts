import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/reports/rows
router.get('/rows', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        // Get query parameters
        const startISO = req.query.startISO as string;
        const endISO = req.query.endISO as string;
        const itemIds = req.query.itemIds as string; // Can be comma-separated or array
        const types = req.query.types as string; // Can be comma-separated or array
        const paymentMethods = req.query.paymentMethods as string; // Can be comma-separated or array

        console.log(`📊 Report request - Start: ${startISO}, End: ${endISO}`);
        console.log(`   Filters - Items: ${itemIds || 'ALL'}, Types: ${types || 'ALL'}, Payment: ${paymentMethods || 'ALL'}`);

        // Build base WHERE conditions for both queries
        const params: any[] = [user.tenant_id]; // First param is always tenant_id
        let paramIndex = 1;
        let whereConditions = '';

        // Date range filter
        if (startISO) {
            paramIndex++;
            whereConditions += ` AND t.date_time >= $${paramIndex}`;
            params.push(startISO);
        }

        if (endISO) {
            paramIndex++;
            whereConditions += ` AND t.date_time <= $${paramIndex}`;
            params.push(endISO);
        }

        // Item IDs filter (convert comma-separated string to array)
        let itemIdConditionTI = '';
        let itemIdConditionSM = '';
        if (itemIds) {
            const itemIdArray = Array.isArray(itemIds) ? itemIds : itemIds.split(',');
            if (itemIdArray.length > 0) {
                paramIndex++;
                itemIdConditionTI = ` AND ti.item_id = ANY($${paramIndex}::uuid[])`;
                itemIdConditionSM = ` AND sm.item_id = ANY($${paramIndex}::uuid[])`;
                params.push(itemIdArray);
            }
        }

        // Transaction types filter
        let typeCondition = '';
        if (types) {
            const typesArray = Array.isArray(types) ? types : types.split(',');
            if (typesArray.length > 0) {
                paramIndex++;
                typeCondition = ` AND t.type = ANY($${paramIndex}::varchar[])`;
                params.push(typesArray);
            }
        }

        // Payment methods filter
        let paymentCondition = '';
        if (paymentMethods) {
            const methodsArray = Array.isArray(paymentMethods) ? paymentMethods : paymentMethods.split(',');
            if (methodsArray.length > 0) {
                paramIndex++;
                paymentCondition = ` AND t.payment_method = ANY($${paramIndex}::varchar[])`;
                params.push(methodsArray);
            }
        }

        // Build UNION query: transaction_items + stock_movements (for waste/loss)
        const query = `
      -- Regular transactions (Selling, Buying, Returns)
      SELECT 
        ti.id,
        t.id as "transactionId",
        t.code,
        t.type,
        t.payment_method as "paymentMethod",
        t.date_time as "dateTimeISO",
        ti.item_id as "itemId",
        ti.item_code as "itemCode",
        ti.item_name as "itemName",
        ti.category_id as "categoryId",
        c.name as "categoryName",
        ti.unit_price_or_cost as "unitPriceOrCost",
        i.buying_price as "itemBuyingPrice",
        i.selling_price as "itemSellingPrice",
        ti.quantity as "qty",
        ti.unit,
        ti.line_total as "lineTotal",
        t.notes,
        t.customer_name as "customerName",
        t.supplier_id as "supplierId",
        t.amount as "transactionAmount",
        t.invoice_discount_value as "transactionDiscount",
        t.delivery_charge as "transactionDeliveryCharge",
        t.created_by as "userId",
        COALESCE(u.full_name, u.username) as "cashierName"
      FROM transaction_items ti
      INNER JOIN transactions t ON ti.transaction_id = t.id
      LEFT JOIN categories c ON ti.category_id = c.id
      LEFT JOIN items i ON ti.item_id = i.item_id
      LEFT JOIN users u ON t.created_by::uuid = u.id
      WHERE t.tenant_id = $1::uuid
        ${whereConditions}
        ${itemIdConditionTI}
        ${typeCondition}
        ${paymentCondition}
      
      UNION ALL
      
      -- Waste/Loss transactions from stock_movements
      SELECT 
        sm.id,
        t.id as "transactionId",
        t.code,
        t.type,
        t.payment_method as "paymentMethod",
        t.date_time as "dateTimeISO",
        sm.item_id as "itemId",
        i.item_code as "itemCode",
        i.item_name as "itemName",
        i.category_id as "categoryId",
        c.name as "categoryName",
        i.buying_price as "unitPriceOrCost",
        i.buying_price as "itemBuyingPrice",
        i.selling_price as "itemSellingPrice",
        ABS(sm.quantity) as "qty",
        i.unit,
        (ABS(sm.quantity) * COALESCE(i.buying_price, 0)) as "lineTotal",
        t.notes,
        NULL as "customerName",
        NULL as "supplierId",
        t.amount as "transactionAmount",
        t.invoice_discount_value as "transactionDiscount",
        t.delivery_charge as "transactionDeliveryCharge",
        t.created_by as "userId",
        COALESCE(u.full_name, u.username) as "cashierName"
      FROM stock_movements sm
      INNER JOIN transactions t ON sm.transaction_id = t.id
      INNER JOIN items i ON sm.item_id = i.item_id
      LEFT JOIN categories c ON i.category_id = c.id
      LEFT JOIN users u ON t.created_by::uuid = u.id
      WHERE t.type = 'Expense'
        AND sm.movement_type = 'OUT'
        AND t.tenant_id = $1::uuid
        ${whereConditions}
        ${itemIdConditionSM}
        ${typeCondition}
        ${paymentCondition}
      
      ORDER BY "dateTimeISO" DESC, id DESC
    `;

        const result = await db.query(query, params);

        // Convert numeric strings to numbers
        const rows = result.rows.map((row: any) => ({
            ...row,
            unitPriceOrCost: parseFloat(row.unitPriceOrCost || '0'),
            qty: parseFloat(row.qty || '0'),
            lineTotal: parseFloat(row.lineTotal || '0'),
            itemBuyingPrice: row.itemBuyingPrice !== undefined && row.itemBuyingPrice !== null ? parseFloat(row.itemBuyingPrice) : null,
            itemSellingPrice: row.itemSellingPrice !== undefined && row.itemSellingPrice !== null ? parseFloat(row.itemSellingPrice) : null,
        }));

        console.log(`✅ Retrieved ${rows.length} report rows`);
        if (rows.length > 0) {
            const typeCounts = rows.reduce((acc: any, row: any) => {
                acc[row.type] = (acc[row.type] || 0) + 1;
                return acc;
            }, {});
            console.log(`   Breakdown:`, typeCounts);
        }

        return successResponse(res, { rows, count: rows.length });
    } catch (error: any) {
        console.error('Error fetching report rows:', error);
        return errorResponse(res, 'Failed to fetch report data', 500, error.message);
    }
});

export default router;
