import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { performRecipeStockSync } from '../utils/syncRecipeStock';
import { getSriLankanDateTimeString } from '../utils/timezone';
import { getSMSService } from '../utils/sms';
import { randomBytes } from 'crypto';
import { generateSequentialCode, CODE_PREFIXES } from '../utils/transactionCode';

const router = express.Router();
router.use(authenticate);

interface SaleItem {
    item_id: string;
    item_code: string;
    item_name: string;
    category_id?: number;
    category_name?: string;
    unit?: string;
    unit_price: number;
    quantity: number;
    line_total: number;
}

interface CreateSaleRequest {
    customer_id?: number;
    customer_name?: string;
    customer_phone?: string;
    payment_method: string;
    given_amount?: number;
    card_txn_no?: string;
    qr_ref?: string;
    discount_type?: 'percent' | 'fixed';
    discount_value?: number;
    notes?: string;
    items: SaleItem[];
    // Cheque data
    cheque_no?: string;
    cheque_bank?: string;
    cheque_date?: string;
    // Voucher data
    voucher_codes?: string;
    voucher_discount?: number;
    // Offline Sync
    date_time?: string;
}

// POST /api/sales
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const user = req.user!;
        const body = req.body as CreateSaleRequest;

        // Validation
        if (!body) {
            return validationError(res, 'Request body is required');
        }

        if (!body.items || body.items.length === 0) {
            return validationError(res, 'At least one item is required');
        }

        if (!body.payment_method) {
            return validationError(res, 'Payment method is required');
        }

        const validPaymentMethods = ['Cash', 'Card', 'QR', 'Cheque', 'Credit'];
        if (!validPaymentMethods.includes(body.payment_method)) {
            return validationError(res, 'Invalid payment method');
        }

        console.log(`🛒 Starting new sale transaction...`);
        console.log(`   Payment method: ${body.payment_method}`);
        console.log(`   Items: ${body.items.length}`);

        await client.query('BEGIN');

        // Handle Date Time
        let currentDateTimeWithTZ: string;

        if (body.date_time) {
            // Use provided timestamp (from offline sync)
            console.log(`📅 Using provided timestamp: ${body.date_time}`);
            // Ensure format is ISO or compatible
            currentDateTimeWithTZ = body.date_time;
        } else {
            // Get current time - use NOW() for database server time, or construct proper timestamptz
            // Since server time may be different from Sri Lankan time, we need to explicitly set timezone
            const currentDateTime = getSriLankanDateTimeString();
            // Append timezone to make it unambiguous: this is Asia/Colombo time
            currentDateTimeWithTZ = `${currentDateTime}+05:30`;
        }

        // Calculate total amount
        const subtotal = body.items.reduce((sum, item) => sum + parseFloat(String(item.line_total || 0)), 0);
        // Bill discount (percentage or fixed)
        const billDiscountAmount = body.discount_type === 'percent'
            ? (subtotal * parseFloat(String(body.discount_value || 0))) / 100
            : parseFloat(String(body.discount_value || 0));
        // Voucher discount (already calculated on frontend)
        const voucherDiscountAmount = parseFloat(String(body.voucher_discount || 0));
        // Total discount = bill discount + voucher discount
        const totalDiscount = billDiscountAmount + voucherDiscountAmount;
        const totalAmount = Math.max(0, subtotal - totalDiscount);

        // Log voucher usage if any
        if (body.voucher_codes) {
            console.log(`🎫 Vouchers applied: ${body.voucher_codes} (-Rs. ${voucherDiscountAmount.toFixed(2)})`);
        }

        // Generate unique transaction code (conflict-free for multi-cashier)
        const txnCode = await generateSequentialCode(client, CODE_PREFIXES.SALE, user.tenant_id);

        // Insert transaction
        // Use timestamptz format with explicit timezone offset
        const txnResult = await client.query(
            `INSERT INTO transactions (
        code,
        type,
        payment_method,
        date_time,
        amount,
        customer_name,
        customer_phone,
        card_txn_no,
        qr_ref,
        notes,
        invoice_discount_type,
        invoice_discount_value,
        tenant_id,
        created_by,
        created_at
      ) VALUES ($1, $2, $3, $4::timestamptz, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15::timestamptz)
      RETURNING id, code, date_time`,
            [
                txnCode,
                'Selling',
                body.payment_method,
                currentDateTimeWithTZ,
                totalAmount,
                body.customer_name || null,
                body.customer_phone || null,
                body.card_txn_no || null,
                body.qr_ref || null,
                body.notes || null,
                body.discount_type || null,
                body.discount_value || null,
                user.tenant_id,
                user.id,
                currentDateTimeWithTZ
            ]
        );

        const transaction = txnResult.rows[0];

        // Track if any recipes were sold (for stock sync)
        let hasRecipeItems = false;

        // Collect all stock updates to perform in parallel
        const regularStockUpdates: Array<{ item_id: string; quantity: number; item_name: string }> = [];
        const recipeIngredientUpdates: Array<{ item_id: string; quantity: number }> = [];

        // OPTIMIZATION: Fetch item details (including category_id) before inserting transaction items
        const itemIds = body.items.map(item => item.item_id);
        const itemDetailsResult = await client.query(
            `SELECT item_id, category_id FROM items WHERE item_id = ANY($1::uuid[])`,
            [itemIds]
        );
        const itemDetailsMap = new Map(itemDetailsResult.rows.map(row => [row.item_id, row.category_id]));

        // OPTIMIZATION: Batch insert all transaction items at once
        const transactionItemValues = body.items.map((item, idx) => {
            const baseIdx = idx * 9;
            return `($${baseIdx + 1}, $${baseIdx + 2}, $${baseIdx + 3}, $${baseIdx + 4}, $${baseIdx + 5}, $${baseIdx + 6}, $${baseIdx + 7}, $${baseIdx + 8}, $${baseIdx + 9})`;
        }).join(', ');

        const transactionItemParams = body.items.flatMap(item => [
            transaction.id,
            item.item_id,
            item.item_code,
            item.item_name,
            itemDetailsMap.get(item.item_id) || null,  // Get category_id from database
            item.unit || 'unit',
            item.unit_price,
            item.quantity,
            item.line_total
        ]);

        await client.query(
            `INSERT INTO transaction_items (
                transaction_id, item_id, item_code, item_name, category_id, 
                unit, unit_price_or_cost, quantity, line_total
            ) VALUES ${transactionItemValues}`,
            transactionItemParams
        );
        console.log(`✅ Inserted ${body.items.length} transaction items in one batch`);

        // OPTIMIZATION: Fetch all item metadata in one query (reuse itemIds from above)
        const itemMetadata = await client.query(
            `SELECT 
                i.item_id,
                c.name as category_name,
                CASE WHEN r.recipe_id IS NOT NULL THEN true ELSE false END as is_recipe
            FROM items i
            JOIN categories c ON i.category_id = c.id
            LEFT JOIN recipes r ON i.item_id = r.recipe_id
            WHERE i.item_id = ANY($1::uuid[])`,
            [itemIds]
        );
        console.log(`✅ Fetched metadata for ${itemMetadata.rows.length} items in one batch`);

        // Create a map for quick lookup
        const itemMetaMap = new Map(itemMetadata.rows.map(row => [row.item_id, row]));

        // OPTIMIZATION: Batch fetch all recipe ingredients at once
        const recipeItemIds = body.items
            .filter(item => itemMetaMap.get(item.item_id)?.is_recipe)
            .map(item => item.item_id);

        let recipeIngredientsMap = new Map<string, any[]>();
        if (recipeItemIds.length > 0) {
            const allIngredientsResult = await client.query(
                `SELECT 
                    ri.recipe_id,
                    ri.item_id as ingredient_item_id,
                    ri.quantity,
                    i.item_name as ingredient_name,
                    i.current_stock
                FROM recipe_ingredients ri
                JOIN items i ON ri.item_id = i.item_id
                WHERE ri.recipe_id = ANY($1::uuid[])`,
                [recipeItemIds]
            );

            // Group ingredients by recipe_id
            allIngredientsResult.rows.forEach(row => {
                if (!recipeIngredientsMap.has(row.recipe_id)) {
                    recipeIngredientsMap.set(row.recipe_id, []);
                }
                recipeIngredientsMap.get(row.recipe_id)!.push(row);
            });

            console.log(`✅ Fetched ingredients for ${recipeItemIds.length} recipes in one batch`);
            hasRecipeItems = true;
        }

        // Process all items and collect stock updates
        for (const item of body.items) {
            const metadata = itemMetaMap.get(item.item_id);
            if (!metadata) continue;

            const isScopeItem = metadata.category_name === 'Scope';
            const isRecipeItem = metadata.is_recipe;

            if (isScopeItem) {
                // For Scope items: Use FIFO to consume from transferred bucket inventory
                console.log(`🍦 Scope item detected: ${item.item_name} (${item.quantity} scopes)`);

                const consumeResult = await client.query(
                    `SELECT * FROM consume_scopes_from_inventory($1, $2, $3)`,
                    [item.item_id, item.quantity, transaction.id]
                );

                if (consumeResult.rows.length === 0) {
                    throw new Error(
                        `Insufficient scope inventory for "${item.item_name}". ` +
                        `Need ${item.quantity} scopes. Please transfer more ice cream buckets first.`
                    );
                }

                const totalBuckets = consumeResult.rows.reduce((sum, row) => sum + parseInt(row.buckets_consumed || '0'), 0);
                const totalConsumed = consumeResult.rows.reduce((sum, row) => sum + parseFloat(row.scopes_consumed || '0'), 0);

                console.log(`✅ Consumed ${totalConsumed} scopes from ${totalBuckets} bucket(s) using FIFO`);
                consumeResult.rows.forEach(row => {
                    console.log(`   - ${row.buckets_consumed} bucket(s) of "${row.source_item_name}" (${row.scopes_consumed} scopes)`);
                });
            } else if (isRecipeItem) {
                // For Recipe items: Get ingredients from pre-fetched map
                console.log(`🍹 Recipe item detected: ${item.item_name} (${item.quantity} servings)`);

                const ingredients = recipeIngredientsMap.get(item.item_id) || [];

                if (ingredients.length === 0) {
                    throw new Error(`Recipe "${item.item_name}" has no ingredients configured`);
                }

                // Check if we have enough ingredients and collect for batch update
                for (const ingredient of ingredients) {
                    const totalRequired = parseFloat(ingredient.quantity) * item.quantity;
                    const currentStock = parseFloat(ingredient.current_stock || '0');

                    if (currentStock < totalRequired) {
                        console.log(`⚠️ WARNING: Insufficient stock for ingredient "${ingredient.ingredient_name}"`);
                        console.log(`   Required: ${totalRequired}, Available: ${currentStock}`);
                        console.log(`   Proceeding with sale (stock will go negative)`);
                    }

                    // Collect ingredient for batch update
                    recipeIngredientUpdates.push({
                        item_id: ingredient.ingredient_item_id,
                        quantity: totalRequired
                    });
                }
                console.log(`✅ Recipe "${item.item_name}": ${item.quantity} serving(s), ${ingredients.length} ingredients queued`);
            } else {
                // For regular items: Collect for batch update
                regularStockUpdates.push({
                    item_id: item.item_id,
                    quantity: item.quantity,
                    item_name: item.item_name
                });
            }
        }

        // Perform ALL regular stock updates in parallel using a single query
        if (regularStockUpdates.length > 0) {
            const itemIds = regularStockUpdates.map(u => u.item_id);
            const quantities = regularStockUpdates.map(u => u.quantity);

            await client.query(
                `UPDATE items 
                 SET current_stock = current_stock - data.qty,
                     updated_at = NOW()
                 FROM (SELECT unnest($1::uuid[]) as id, unnest($2::numeric[]) as qty) as data
                 WHERE item_id = data.id`,
                [itemIds, quantities]
            );

            console.log(`✅ Updated stock for ${regularStockUpdates.length} regular items in parallel`);
        }

        // Perform ALL recipe ingredient updates in parallel
        if (recipeIngredientUpdates.length > 0) {
            const itemIds = recipeIngredientUpdates.map(u => u.item_id);
            const quantities = recipeIngredientUpdates.map(u => u.quantity);

            await client.query(
                `UPDATE items 
                 SET current_stock = current_stock - data.qty,
                     updated_at = NOW()
                 FROM (SELECT unnest($1::uuid[]) as id, unnest($2::numeric[]) as qty) as data
                 WHERE item_id = data.id`,
                [itemIds, quantities]
            );

            console.log(`✅ Updated stock for ${recipeIngredientUpdates.length} recipe ingredients in parallel`);
        }

        // Handle cheque payment
        if (body.payment_method === 'Cheque' && body.cheque_no && body.cheque_bank && body.cheque_date) {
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
          tenant_id,
          notes,
          created_at,
          updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
                [
                    body.cheque_no,
                    body.cheque_bank,
                    totalAmount,
                    body.cheque_date,
                    body.cheque_date,
                    'Pending',
                    'Received',  // Cheque received from customer
                    body.customer_name || 'Customer',
                    transaction.id,
                    user.tenant_id,  // CRITICAL: tenant_id for isolation
                    `Sale: ${txnCode}`
                ]
            );
            console.log(`✅ Created received cheque #${body.cheque_no} for sale ${txnCode} (tenant: ${user.tenant_id})`);
        }

        // Handle credit payment
        if (body.payment_method === 'Credit') {
            const dueDate = new Date();
            dueDate.setDate(dueDate.getDate() + 30);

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
                    body.customer_name || 'Unknown Customer',
                    body.customer_phone || null,
                    dueDate.toISOString().split('T')[0],
                    totalAmount,
                    0,
                    'Pending',
                    `Credit sale: ${txnCode}`
                ]
            );
        }

        await client.query('COMMIT');
        console.log(`✅ Sale transaction ${txnCode} created successfully`);

        // Send SMS receipt asynchronously (don't block the response)
        if (body.customer_phone) {
            // Normalize phone number (convert 0717633601 to 94717633601)
            let normalizedPhone = body.customer_phone.trim();
            if (normalizedPhone.startsWith('0')) {
                normalizedPhone = '94' + normalizedPhone.substring(1);
            }

            // Only send SMS if phone number is valid (starts with country code)
            if (normalizedPhone.match(/^94\d{9}$/)) {
                // Don't await - let it run in background
                sendSMSReceiptAsync(
                    transaction.id,
                    txnCode,
                    normalizedPhone,
                    body.customer_name || null,
                    totalAmount
                ).catch(err => {
                    console.error('⚠️ SMS sending failed (non-blocking):', err);
                });
            } else {
                console.warn(`⚠️ Invalid phone number format: ${body.customer_phone}. SMS not sent.`);
            }
        }

        // Sync recipe stock if any recipes were sold
        if (hasRecipeItems) {
            try {
                await performRecipeStockSync();
                console.log('✅ Recipe stock synchronized after sale');
            } catch (syncError) {
                console.warn('⚠️ Failed to sync recipe stock:', syncError);
                // Don't fail the sale if sync fails
            }
        }

        return successResponse(res, {
            id: transaction.id,
            code: transaction.code,
            date_time: transaction.date_time,
            amount: totalAmount,
            items: body.items.length
        }, 201);

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating sale:', error);
        return errorResponse(res, 'Failed to create sale', 500, error.message);
    } finally {
        client.release();
    }
});

/**
 * Send SMS receipt asynchronously
 * This runs in the background and doesn't block the sale response
 */
async function sendSMSReceiptAsync(
    transactionId: string,
    billNumber: string,
    customerPhone: string,
    customerName: string | null,
    totalAmount: number
): Promise<void> {
    // Get a new database connection for async operation
    const db = getDatabase();
    const client = await db.connect();

    try {
        console.log(`📱 Preparing SMS receipt for ${customerPhone}...`);
        console.log(`   Environment check: TEXTLK_API_TOKEN = ${process.env.TEXTLK_API_TOKEN ? 'SET' : 'NOT SET'}`);
        console.log(`   Environment check: TEXTLK_SENDER_ID = ${process.env.TEXTLK_SENDER_ID || 'NOT SET'}`);

        // Generate short URL
        let shortCode = '';
        let attempts = 0;
        const maxAttempts = 10;

        while (attempts < maxAttempts) {
            shortCode = randomBytes(3).toString('base64url');

            const existing = await client.query(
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

        // Generate access token
        const accessToken = randomBytes(32).toString('hex');

        // Insert short URL
        await client.query(`
      INSERT INTO short_urls (
        short_code,
        bill_number,
        transaction_id,
        access_token,
        clicks,
        max_clicks,
        expires_at
      ) VALUES ($1, $2, $3, $4, 0, 10, NOW() + INTERVAL '30 days')
    `, [shortCode, billNumber, transactionId, accessToken]);

        // Build ultra-short redirect URL (saves SMS characters!)
        // Instead of: https://site.com/receipt?code=JWDP&t=f14fae1ca3c8f981...
        // Use: https://api.com/r/JWDP (redirects to full URL)
        const apiBaseUrl = process.env.API_BASE_URL || 'https://cafe-flow-api-india.azurewebsites.net';
        const shortUrl = `${apiBaseUrl}/api/r/${shortCode}`;

        console.log(`✅ Short URL created: ${shortUrl}`);

        // Send SMS
        const smsService = getSMSService();
        const smsResult = await smsService.sendReceiptSMS({
            phone: customerPhone,
            billNumber: billNumber,
            amount: totalAmount,
            receiptUrl: shortUrl,
            customerName: customerName || undefined
        });

        // Log SMS in database
        // Build the actual message that was sent
        const greeting = customerName && customerName.trim() ? `Dear ${customerName.trim()}` : 'Dear Customer';
        const actualMessage = `${greeting},\nON THE WAY CAFÉ\nBill: ${billNumber}\nTotal: Rs. ${totalAmount.toFixed(2)}\nReceipt: ${shortUrl}\nThank you!`;

        if (smsResult.status === 'success') {
            await client.query(`
        INSERT INTO sms_log (
          transaction_id,
          bill_number,
          customer_phone,
          customer_name,
          short_url,
          short_code,
          message,
          sms_uid,
          delivery_status,
          sms_count,
          cost,
          sent_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
      `, [
                transactionId,
                billNumber,
                customerPhone,
                customerName,
                shortUrl,
                shortCode,
                actualMessage,
                smsResult.data?.uid || null,
                'sent',
                smsResult.data?.sms_count || 1,
                smsResult.data?.cost || null
            ]);

            console.log(`✅ SMS sent successfully to ${customerPhone}`);
            console.log(`   UID: ${smsResult.data?.uid}`);
            console.log(`   Cost: Rs. ${smsResult.data?.cost}`);
        } else {
            // Log failed SMS
            await client.query(`
        INSERT INTO sms_log (
          transaction_id,
          bill_number,
          customer_phone,
          customer_name,
          short_url,
          short_code,
          message,
          delivery_status,
          error_message,
          sent_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'failed', $8, NOW())
      `, [
                transactionId,
                billNumber,
                customerPhone,
                customerName,
                shortUrl,
                shortCode,
                actualMessage,
                smsResult.message || 'Unknown error'
            ]);

            console.error(`❌ SMS failed: ${smsResult.message}`);
        }

    } catch (error: any) {
        console.error('❌ Error sending SMS receipt:', error);
        // Log error in database
        try {
            await client.query(`
        INSERT INTO sms_log (
          transaction_id,
          bill_number,
          customer_phone,
          customer_name,
          message,
          delivery_status,
          error_message,
          sent_at
        ) VALUES ($1, $2, $3, $4, $5, 'failed', $6, NOW())
      `, [
                transactionId,
                billNumber,
                customerPhone,
                customerName,
                'SMS receipt preparation failed',
                error.message
            ]);
        } catch (logError) {
            console.error('Failed to log SMS error:', logError);
        }
    } finally {
        // Release the database connection
        client.release();
    }
}

export default router;
