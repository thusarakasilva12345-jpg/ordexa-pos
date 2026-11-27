import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { addStockBatch } from '../utils/batchConsumption';
import { performRecipeStockSync } from '../utils/syncRecipeStock';
import { updateRecipeCosts } from '../utils/inventoryUtils';
import { getSriLankanDateTimeString } from '../utils/timezone';
import { generateSequentialCode, CODE_PREFIXES } from '../utils/transactionCode';

const router = express.Router();
router.use(authenticate);

interface PurchaseItem {
    item_id: string;
    item_code: string;
    item_name: string;
    category_id?: string;
    category_name?: string;
    unit: string;
    unit_cost: number;
    quantity: number;
    free_qty?: number;
    line_total: number;
    expiry_date?: string;
}

// POST /api/purchases
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const body = req.body;
        const {
            supplier_id,
            supplier_name,
            payment_method,
            card_txn_no,
            qr_ref,
            discount_type,
            discount_value,
            delivery_charge,
            notes,
            items,
            cheque_no,
            cheque_bank,
            cheque_date,
            credit_customer_name,
            credit_customer_phone,
            credit_due_date
        } = body;

        // Validation
        if (!items || items.length === 0) {
            return validationError(res, 'At least one item is required');
        }

        if (!payment_method) {
            return validationError(res, 'Payment method is required');
        }

        const validPaymentMethods = ['Cash', 'Card', 'QR', 'Cheque', 'Credit', 'Bank Transfer'];
        if (!validPaymentMethods.includes(payment_method)) {
            return validationError(res, 'Invalid payment method');
        }

        await client.query('BEGIN');

        // Get current Sri Lankan time - EXACTLY match salesRoutes.ts behavior
        const currentDateTime = getSriLankanDateTimeString();
        // Append timezone to make it unambiguous: this is Asia/Colombo time (matches salesRoutes.ts line 95)
        const currentDateTimeWithTZ = `${currentDateTime}+05:30`;

        // Get or create supplier
        let actualSupplierId = supplier_id;
        if (!actualSupplierId && supplier_name) {
            const supplierResult = await client.query(
                'SELECT supplier_id FROM suppliers WHERE LOWER(name) = LOWER($1)',
                [supplier_name.trim()]
            );

            if (supplierResult.rows.length > 0) {
                actualSupplierId = supplierResult.rows[0].supplier_id;
            } else {
                // Create new supplier
                const newSupplierResult = await client.query(
                    'INSERT INTO suppliers (name) VALUES ($1) RETURNING supplier_id',
                    [supplier_name.trim()]
                );
                actualSupplierId = newSupplierResult.rows[0].supplier_id;
            }
        }

        // Calculate total amount
        const subtotal = items.reduce((sum: number, item: PurchaseItem) => sum + parseFloat(item.line_total.toString()), 0);
        const discountAmount = discount_type === 'percent'
            ? (subtotal * parseFloat((discount_value || 0).toString())) / 100
            : parseFloat((discount_value || 0).toString());
        const deliveryChargeAmount = parseFloat((delivery_charge || 0).toString());
        const totalAmount = subtotal - discountAmount + deliveryChargeAmount;

        // Generate unique transaction code (conflict-free for multi-cashier)
        const txnCode = await generateSequentialCode(client, CODE_PREFIXES.PURCHASE, user.tenant_id);

        // Insert transaction with explicit ::timestamptz cast (matches salesRoutes.ts)
        const txnResult = await client.query(
            `INSERT INTO transactions (
        code,
        type,
        payment_method,
        date_time,
        amount,
        supplier_id,
        card_txn_no,
        qr_ref,
        notes,
        invoice_discount_type,
        invoice_discount_value,
        delivery_charge,
        tenant_id,
        created_by,
        created_at
      ) VALUES ($1, $2, $3, $4::timestamptz, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::timestamptz)
      RETURNING id, code, date_time`,
            [
                txnCode,
                'Buying',
                payment_method,
                currentDateTimeWithTZ,
                totalAmount,
                actualSupplierId,
                card_txn_no || null,
                qr_ref || null,
                notes || null,
                discount_type || null,
                discount_value ? parseFloat(discount_value.toString()) : null,
                deliveryChargeAmount,
                user.tenant_id,
                user.id,
                currentDateTimeWithTZ
            ]
        );

        const transaction = txnResult.rows[0];

        // If payment method is Cheque, create cheque record
        if (payment_method === 'Cheque' && cheque_no && cheque_bank && cheque_date) {
            console.log(`💰 Creating cheque record for purchase ${txnCode}...`);

            // Calculate due date (30 days from cheque date)
            const issueDate = cheque_date;
            const dueDate = new Date(cheque_date);
            dueDate.setDate(dueDate.getDate() + 30);
            const dueDateStr = dueDate.toISOString().split('T')[0];

            // Get supplier name for party_name
            let supplierName = 'Supplier';
            if (actualSupplierId) {
                const supplierResult = await client.query(
                    'SELECT name FROM suppliers WHERE supplier_id = $1',
                    [actualSupplierId]
                );
                if (supplierResult.rows.length > 0) {
                    supplierName = supplierResult.rows[0].name;
                }
            }

            await client.query(
                `INSERT INTO cheques (
                    cheque_no, bank, amount, issue_date, due_date,
                    status, type, party_name, transaction_id, tenant_id,
                    notes, created_at, updated_at
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
                [
                    cheque_no,
                    cheque_bank,
                    totalAmount,
                    issueDate,
                    dueDateStr,
                    'Pending',
                    'Issued',  // We issued this cheque to supplier
                    supplierName,
                    transaction.id,
                    user.tenant_id,  // CRITICAL: tenant_id for proper isolation
                    `Cheque issued for purchase ${txnCode}`
                ]
            );

            console.log(`✅ Created cheque #${cheque_no} for ${txnCode} (tenant: ${user.tenant_id})`);
        }

        // Insert transaction items and update inventory
        for (const item of items) {
            // Get category ID from item
            let categoryId = item.category_id;
            if (!categoryId && item.category_name) {
                const catResult = await client.query(
                    'SELECT id FROM categories WHERE name = $1',
                    [item.category_name]
                );
                if (catResult.rows.length > 0) {
                    categoryId = catResult.rows[0].id;
                }
            }

            const totalQty = parseFloat(item.quantity.toString()) + parseFloat((item.free_qty || 0).toString());

            // Insert transaction item
            await client.query(
                `INSERT INTO transaction_items (
          transaction_id,
          item_id,
          item_code,
          item_name,
          category_id,
          unit,
          unit_price_or_cost,
          quantity,
          line_total,
          expiry_date
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [
                    transaction.id,
                    item.item_id,
                    item.item_code,
                    item.item_name,
                    categoryId,
                    item.unit || 'unit',
                    parseFloat(item.unit_cost.toString()),
                    totalQty,
                    parseFloat(item.line_total.toString()),
                    item.expiry_date || null
                ]
            );

            // Update inventory - increase stock
            await client.query(
                `UPDATE items 
         SET current_stock = current_stock + $1,
             buying_price = $2,
             updated_at = NOW()
         WHERE item_id = $3`,
                [totalQty, parseFloat(item.unit_cost.toString()), item.item_id]
            );

            // Create batch for EVERY item (with or without expiry date)
            // This ensures proper FIFO tracking and cost price per purchase
            const batchResult = await addStockBatch(client, {
                itemId: item.item_id,
                quantity: totalQty,
                expiryDate: item.expiry_date || null,
                costPrice: parseFloat(item.unit_cost.toString()),
                supplierId: actualSupplierId,
                transactionId: transaction.id,
                notes: `Purchase: ${txnCode}`
            });

            if (batchResult.success) {
                console.log(`✅ Created batch ${batchResult.batchCode} for ${item.item_name} (${totalQty} ${item.unit}) at Rs.${item.unit_cost}/unit${item.expiry_date ? `, expires: ${item.expiry_date}` : ''}`);
            } else {
                console.error(`❌ Failed to create batch for ${item.item_name}:`, batchResult.error);
            }

            // Update recipe costs if this ingredient is used in recipes
            try {
                await updateRecipeCosts(item.item_id);
            } catch (costError) {
                console.warn(`⚠️ Failed to update recipe costs for ${item.item_name}:`, costError);
                // Don't fail the purchase if cost update fails
            }
        }

        // If payment is by cheque, create a cheque record (Issued to supplier)
        if (payment_method === 'Cheque' && cheque_no && cheque_bank && cheque_date) {
            await client.query(
                `INSERT INTO cheques (
          cheque_no,
          bank,
          amount,
          issue_date,
          due_date,
          status,
          type,
          party_name,
          transaction_id,
          notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
                [
                    cheque_no,
                    cheque_bank,
                    totalAmount,
                    cheque_date,
                    cheque_date,
                    'Pending',
                    'Issued',
                    supplier_name || 'Supplier',
                    transaction.id,
                    `Purchase: ${txnCode}`
                ]
            );
        }

        // If payment is on credit, create a credit purchase record
        if (payment_method === 'Credit') {
            // Use provided due date or default to 30 days from now
            let dueDateValue;
            if (credit_due_date) {
                dueDateValue = credit_due_date;
            } else {
                const dueDate = new Date();
                dueDate.setDate(dueDate.getDate() + 30);
                dueDateValue = dueDate.toISOString().split('T')[0];
            }

            await client.query(
                `INSERT INTO credit_purchases (
          transaction_id,
          customer_name,
          customer_phone,
          due_date,
          amount,
          paid_amount,
          status,
          notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                [
                    transaction.id,
                    credit_customer_name || supplier_name || 'Unknown Supplier',
                    credit_customer_phone || null,
                    dueDateValue,
                    totalAmount,
                    0,
                    'Pending',
                    `Credit purchase: ${txnCode}`
                ]
            );
        }

        await client.query('COMMIT');

        // Sync recipe stock after purchasing ingredients
        try {
            await performRecipeStockSync();
            console.log('✅ Recipe stock synchronized after purchase');
        } catch (syncError) {
            console.warn('⚠️ Failed to sync recipe stock:', syncError);
            // Don't fail the purchase if sync fails
        }

        return successResponse(res, {
            id: transaction.id,
            code: transaction.code,
            date_time: transaction.date_time,
            amount: totalAmount,
            items: items.length
        }, 201);

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating purchase:', error);
        return errorResponse(res, 'Failed to create purchase', 500, error.message);
    } finally {
        client.release();
    }
});

export default router;
