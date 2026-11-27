import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { performRecipeStockSync } from '../utils/syncRecipeStock';
import { getSriLankanDateString, getSriLankanDateTimeString } from '../utils/timezone';

const router = express.Router();

// DEBUG: Test endpoint without auth to verify discount data
router.get('/debug-discounts', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();
        const result = await db.query(`
            SELECT 
                item_name, 
                discount_percent, 
                discount_reason,
                tenant_id
            FROM items 
            WHERE discount_percent > 0
            LIMIT 10
        `);

        return res.json({
            message: 'Debug: Items with discounts',
            count: result.rows.length,
            items: result.rows
        });
    } catch (error: any) {
        return res.status(500).json({ error: error.message });
    }
});

router.use(authenticate);

// Helper function: Update recipe buying prices when ingredient costs change
async function updateRecipeCosts(itemId: string): Promise<void> {
    const db = getDatabase();

    try {
        console.log(`🔄 Checking if item ${itemId} is used in recipes...`);

        // Find all recipes that use this ingredient
        const recipesResult = await db.query(`
      SELECT DISTINCT ri.recipe_id
      FROM recipe_ingredients ri
      WHERE ri.item_id = $1
    `, [itemId]);

        if (recipesResult.rows.length === 0) {
            console.log(`✅ Item ${itemId} is not used in any recipes`);
            return;
        }

        console.log(`📋 Found ${recipesResult.rows.length} recipes using this ingredient`);

        // Update buying_price for each recipe
        for (const { recipe_id } of recipesResult.rows) {
            // Recalculate recipe cost from ingredients
            const costResult = await db.query(`
        SELECT COALESCE(SUM(ri.quantity * COALESCE(i.buying_price, 0)), 0) as total_cost
        FROM recipe_ingredients ri
        JOIN items i ON ri.item_id = i.item_id
        WHERE ri.recipe_id = $1
      `, [recipe_id]);

            const totalCost = parseFloat(costResult.rows[0]?.total_cost || '0');
            const costPerUnit = isNaN(totalCost) ? 0 : totalCost;

            // Update the recipe item's buying_price
            await db.query(`
        UPDATE items 
        SET buying_price = $1, updated_at = CURRENT_TIMESTAMP
        WHERE item_id = $2
      `, [costPerUnit, recipe_id]);

            console.log(`✅ Updated recipe ${recipe_id} buying_price to ${costPerUnit}`);
        }

        console.log(`✅ Successfully updated ${recipesResult.rows.length} recipe costs`);

    } catch (error) {
        console.error('Error updating recipe costs:', error);
        throw error;
    }
}

// GET /api/inventory/low-stock - Get items below reorder level
router.get('/low-stock', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const db = getDatabase();

        const result = await db.query(`
            SELECT 
                i.item_id,
                i.item_code,
                i.barcode,
                i.item_name,
                i.category_id,
                c.name as category_name,
                i.unit,
                i.company,
                i.supplier_id,
                s.name as supplier_name,
                i.buying_price,
                i.selling_price,
                i.current_stock,
                i.reorder_level,
                i.expire_date,
                i.description,
                i.active,
                i.restrict_from_buying,
                i.restrict_from_selling,
                i.created_at,
                i.updated_at
            FROM items i
            LEFT JOIN categories c ON i.category_id = c.id
            LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
            WHERE i.tenant_id = $1
                AND i.active = true
                AND i.current_stock <= COALESCE(i.reorder_level, 0)
                AND i.reorder_level IS NOT NULL
                AND i.reorder_level > 0
            ORDER BY (i.reorder_level - i.current_stock) DESC, i.item_name ASC
        `, [user.tenant_id]);

        return res.json(result.rows);
    } catch (error: any) {
        console.error('Error fetching low stock items:', error);
        return errorResponse(res, 'Failed to fetch low stock items', 500, error.message);
    }
});

// GET /api/inventory/items
router.get('/items', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const search = req.query.search as string;
        const category = req.query.category as string;
        const lowStock = req.query.lowStock as string;
        const expiring = req.query.expiring as string;
        const active = (req.query.active as string) || 'true';
        const viewContext = req.query.context as string; // 'selling', 'buying', 'all'
        const page = parseInt((req.query.page as string) || '1');
        const limit = parseInt((req.query.limit as string) || '10');

        const db = getDatabase();

        let query = `
      SELECT 
        i.item_id,
        i.item_code,
        i.barcode,
        i.item_name,
        i.unit,
        i.company,
        i.buying_price,
        i.selling_price,
        i.current_stock,
        i.reorder_level,
        i.expire_date,
        i.description,
        i.active,
        i.item_type,
        i.is_transfer_source,
        i.is_transfer_created,
        i.linked_item_id,
        i.conversion_ratio,
        i.can_sell_by_scoop,
        i.can_sell_direct,
        i.scoop_price,
        i.container_price,
        i.container_size,
        i.package_size,
        i.restrict_from_buying,
        i.restrict_from_selling,
        COALESCE(i.discount_percent, 0) as discount_percent,
        i.discount_start_date,
        i.discount_end_date,
        i.discount_reason,
        c.name as category_name,
        c.id as category_id,
        s.name as supplier_name,
        s.supplier_id
      FROM items i
      LEFT JOIN categories c ON i.category_id = c.id
      LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
      WHERE i.tenant_id = $1
    `;

        const params: any[] = [user.tenant_id];
        let paramIndex = 2;

        // Context-based filtering for ice cream parlour system
        if (viewContext === 'selling') {
            // For selling page: Show only sellable items (hide raw_bulk items and restricted items)
            query += ` AND (i.item_type = 'sellable' OR i.item_type IS NULL)`;
            query += ` AND (i.restrict_from_selling = false OR i.restrict_from_selling IS NULL)`;
        } else if (viewContext === 'buying') {
            // For buying page: Show all items except transfer-created ones and restricted items
            query += ` AND (i.is_transfer_created = false OR i.is_transfer_created IS NULL)`;
            query += ` AND (i.restrict_from_buying = false OR i.restrict_from_buying IS NULL)`;
        }
        // For 'all' or no context: show everything (for inventory management/reports)

        // Active filter
        if (active === 'true') {
            query += ` AND i.active = true`;
        }

        // Search filter with fuzzy matching and typo tolerance
        if (search) {
            // Normalize search query: trim and collapse spaces
            const normalizedSearch = search.trim().replace(/\s+/g, ' ');
            const spaceRemovedSearch = normalizedSearch.toLowerCase().replace(/\s+/g, '');

            // Split into words for typo tolerance
            const queryWords = normalizedSearch.toLowerCase().split(' ').filter(w => w.length > 0);
            const wordPatterns = queryWords.map(word => `%${word}%`);

            // Build word-level matching conditions
            const wordMatchConditions = queryWords.length > 0
                ? queryWords.map((_, idx) => {
                    const wordParamIndex = paramIndex + 4 + idx;
                    return `i.item_name ILIKE $${wordParamIndex} OR i.item_code ILIKE $${wordParamIndex}`;
                }).join(' OR ')
                : '';

            query += ` AND (
        -- Exact matches
        LOWER(i.item_name) = LOWER($${paramIndex}) OR
        LOWER(i.item_code) = LOWER($${paramIndex}) OR
        LOWER(COALESCE(i.barcode, '')) = LOWER($${paramIndex}) OR
        
        -- Starts with query
        i.item_name ILIKE $${paramIndex + 1} OR
        i.item_code ILIKE $${paramIndex + 1} OR
        i.barcode ILIKE $${paramIndex + 1} OR
        
        -- Contains match
        i.item_name ILIKE $${paramIndex + 2} OR 
        i.item_code ILIKE $${paramIndex + 2} OR
        i.barcode ILIKE $${paramIndex + 2} OR
        
        -- Space-insensitive match (e.g., "vanilla4l" matches "vanilla 4l")
        LOWER(REPLACE(i.item_name, ' ', '')) ILIKE LOWER($${paramIndex + 3}) OR
        LOWER(REPLACE(i.item_code, ' ', '')) ILIKE LOWER($${paramIndex + 3})
        ${wordMatchConditions ? ` OR (${wordMatchConditions})` : ''}
      )`;

            params.push(
                normalizedSearch,              // $paramIndex - exact match
                `${normalizedSearch}%`,        // $paramIndex+1 - starts with
                `%${normalizedSearch}%`,       // $paramIndex+2 - contains
                `%${spaceRemovedSearch}%`,     // $paramIndex+3 - space-insensitive
                ...wordPatterns                // $paramIndex+4... - word-level matching
            );
            paramIndex += 4 + wordPatterns.length;
        }

        // Category filter
        if (category && category !== 'all') {
            query += ` AND c.name = $${paramIndex}`;
            params.push(category);
            paramIndex++;
        }

        // Low stock filter
        if (lowStock === 'true') {
            query += ` AND i.current_stock <= i.reorder_level AND i.reorder_level IS NOT NULL`;
        }

        // Expiring soon filter (next 5 days)
        if (expiring === 'true') {
            query += ` AND (
        (i.expire_date IS NOT NULL 
         AND i.expire_date <= CURRENT_DATE + INTERVAL '5 days'
         AND i.expire_date >= CURRENT_DATE)
        OR 
        EXISTS (
          SELECT 1 FROM stock_batches sb 
          WHERE sb.item_id = i.item_id 
          AND sb.status = 'Active'
          AND sb.quantity_remaining > 0
          AND sb.expiry_date <= CURRENT_DATE + INTERVAL '5 days'
        )
      )`;
        }

        // Get total count first (before pagination)
        const countQuery = `SELECT COUNT(*) as total FROM (${query}) as filtered`;
        const countResult = await db.query(countQuery, params);
        const totalItems = parseInt(countResult.rows[0].total);

        // Add smart sorting when searching
        if (search) {
            const normalizedSearch = search.toLowerCase().replace(/\s+/g, '');
            query += ` ORDER BY 
        CASE 
          -- Exact match (highest priority)
          WHEN LOWER(i.item_name) = LOWER('${search}') THEN 1
          WHEN LOWER(i.item_code) = LOWER('${search}') THEN 1
          
          -- Starts with query
          WHEN LOWER(i.item_name) ILIKE '${search.toLowerCase()}%' THEN 2
          
          -- Space-insensitive exact
          WHEN LOWER(REPLACE(i.item_name, ' ', '')) = '${normalizedSearch}' THEN 3
          
          -- Contains query
          WHEN LOWER(i.item_name) ILIKE '%${search.toLowerCase()}%' THEN 4
          
          ELSE 5
        END,
        i.item_name ASC`;
        } else {
            query += ` ORDER BY i.item_name ASC`;
        }

        // Add pagination
        const offset = (page - 1) * limit;
        query += ` LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`;
        params.push(limit, offset);

        const result = await db.query(query, params);

        // DEBUG: Log items with discounts
        const itemsWithDiscount = result.rows.filter((item: any) => parseFloat(item.discount_percent) > 0);
        console.log(`🔍 API: Found ${itemsWithDiscount.length} items with discount_percent > 0`);
        if (itemsWithDiscount.length > 0) {
            console.log('🔍 Sample:', itemsWithDiscount.slice(0, 3).map((i: any) => ({
                name: i.item_name,
                discount_percent: i.discount_percent,
                type: typeof i.discount_percent
            })));
        }

        // Calculate dynamic stock for Scope category items
        const itemsWithCalculatedStock = await Promise.all(result.rows.map(async (item) => {
            if (item.category_name === 'Scope') {
                // Get linked sources and calculate total scopes available
                const scopeStockResult = await db.query(`
          SELECT 
            COALESCE(SUM(
              FLOOR((i.current_stock * COALESCE(i.package_size, 1) * sl.scopes_per_unit))
            ), 0) as total_scopes
          FROM scope_source_links sl
          JOIN items i ON sl.source_item_id = i.item_id
          WHERE sl.scope_item_id = $1 AND sl.active = true
        `, [item.item_id]);

                const calculatedStock = parseInt(scopeStockResult.rows[0]?.total_scopes || '0');
                return {
                    ...item,
                    current_stock: calculatedStock,
                    is_calculated_stock: true // Flag to indicate this is calculated, not stored
                };
            }
            return item;
        }));

        // DEBUG: Log final response data
        const discountedInResponse = itemsWithCalculatedStock.filter((i: any) => parseFloat(i.discount_percent) > 0);
        console.log(`🔍 API RESPONSE: Sending ${itemsWithCalculatedStock.length} items, ${discountedInResponse.length} with discounts`);
        if (discountedInResponse.length > 0) {
            console.log('🔍 Discounted items in response:', discountedInResponse.slice(0, 3).map((i: any) => ({
                name: i.item_name,
                discount_percent: i.discount_percent
            })));
        } else {
            // Check if discount_percent field exists at all
            const sampleItem = itemsWithCalculatedStock[0];
            console.log('🔍 Sample item fields:', Object.keys(sampleItem || {}));
            console.log('🔍 Sample item discount_percent:', sampleItem?.discount_percent);
        }

        return successResponse(res, {
            items: itemsWithCalculatedStock,
            pagination: {
                page,
                limit,
                total: totalItems,
                totalPages: Math.ceil(totalItems / limit)
            }
        });

    } catch (error: any) {
        console.error('Error fetching items:', error);
        return errorResponse(res, 'Failed to fetch items', 500, error.message);
    }
});

// POST /api/inventory/loss
router.post('/loss', async (req: Request, res: Response) => {
    try {
        const { items, notes } = req.body;

        if (!items || !Array.isArray(items) || items.length === 0) {
            return validationError(res, 'Items array is required and must not be empty');
        }

        const db = getDatabase();

        // Start transaction
        await db.query('BEGIN');

        try {
            // Generate unique transaction code
            const timestamp = Date.now();
            const transactionCode = `LOSS-${timestamp}`;

            let totalLossValue = 0;
            let itemsProcessed = 0;

            // Calculate total loss value
            for (const item of items) {
                totalLossValue += item.costValue || 0;
            }

            // 1. Get or create "Inventory Loss" category
            let categoryId;
            const categoryCheck = await db.query(
                `SELECT id FROM categories WHERE name = 'Inventory Loss' LIMIT 1`
            );

            if (categoryCheck.rows.length > 0) {
                categoryId = categoryCheck.rows[0].id;
            } else {
                // Create the category if it doesn't exist
                const newCategory = await db.query(
                    `INSERT INTO categories (name, type) VALUES ('Inventory Loss', 'expense') RETURNING id`
                );
                categoryId = newCategory.rows[0].id;
            }

            // 2. Create expense record in expenses table (using Sri Lankan timezone)
            const expenseDate = getSriLankanDateString(); // YYYY-MM-DD
            console.log(`📅 Sri Lankan Date: ${expenseDate}`);
            const expenseResult = await db.query(
                `INSERT INTO expenses (
          expense_date, category_id, description, amount, 
          payment_method, status, notes, tenant_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
                [
                    expenseDate,
                    categoryId,
                    `Inventory loss - ${items.length} item(s)`,
                    totalLossValue,
                    'Cash', // Default payment method
                    'Paid',
                    notes || `Loss of ${items.length} item(s)`,
                    req.user!.tenant_id
                ]
            );

            const expenseId = expenseResult.rows[0].id;
            console.log(`✅ Created expense record: ${expenseId}`);

            // 3. Create transaction record for unified tracking (using Sri Lankan timezone)
            const currentDateTime = getSriLankanDateTimeString(); // YYYY-MM-DD HH:MM:SS
            console.log(`📅 Sri Lankan DateTime: ${currentDateTime}`);
            const transactionResult = await db.query(
                `INSERT INTO transactions (
          code, type, payment_method, date_time, amount, notes, tenant_id, created_by
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
                [
                    transactionCode,
                    'Expense',
                    'Loss', // Changed from 'Cash' to 'Loss' so it doesn't affect cash register balance
                    currentDateTime,
                    totalLossValue,
                    `Inventory Loss: ${items.length} item(s) - ${notes || 'Loss recorded'}`,
                    req.user!.tenant_id,
                    req.user!.id
                ]
            );

            const transactionId = transactionResult.rows[0].id;
            console.log(`✅ Created transaction: ${transactionCode}, ID: ${transactionId}`);

            // 4. Process each loss item
            for (const item of items) {
                const { itemId, itemName, lossQty, reason, costValue } = item;

                if (!itemId || !lossQty || lossQty <= 0) {
                    throw new Error(`Invalid item data for ${itemName || 'unknown item'}`);
                }

                // 4a. Get current stock before update
                const beforeResult = await db.query(
                    'SELECT current_stock FROM items WHERE item_id = $1',
                    [itemId]
                );

                if (beforeResult.rows.length === 0) {
                    throw new Error(`Item not found: ${itemId}`);
                }

                const previousStock = beforeResult.rows[0].current_stock;

                // 4b. Reduce stock in items table
                const updateResult = await db.query(
                    'UPDATE items SET current_stock = current_stock - $1 WHERE item_id = $2 RETURNING current_stock',
                    [lossQty, itemId]
                );

                const newStock = updateResult.rows[0].current_stock;

                // 4c. Record in stock_movements table (matching actual schema)
                await db.query(
                    `INSERT INTO stock_movements (
            item_id, transaction_id, movement_type, quantity, 
            previous_stock, new_stock, reference, notes
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
                    [
                        itemId,
                        transactionId, // FK to transactions table
                        'OUT', // Movement type from schema: 'IN', 'OUT', 'ADJUSTMENT', 'RETURN'
                        -lossQty, // Negative quantity for loss/out movement
                        previousStock,
                        newStock,
                        transactionCode, // Reference field for tracking
                        `${itemName} - ${reason || 'Loss'} - ${notes || 'Inventory loss recorded'}`
                    ]
                );

                console.log(`  ✓ ${itemName}: -${lossQty}, stock ${previousStock} → ${newStock}, value: Rs. ${costValue}`);
                itemsProcessed++;
            }

            // Commit transaction
            await db.query('COMMIT');

            console.log(`✅ Loss recorded: ${transactionCode}, ${itemsProcessed} items, Total: Rs. ${totalLossValue.toFixed(2)}`);

            return successResponse(res, {
                transactionCode,
                expenseId,
                itemsProcessed,
                totalLossValue,
                message: 'Inventory loss recorded successfully as expense'
            });

        } catch (error) {
            await db.query('ROLLBACK');
            console.error('Transaction rolled back:', error);
            throw error;
        }

    } catch (error: any) {
        console.error('Error recording loss:', error);
        return errorResponse(res, error.message || 'Failed to record inventory loss', 500);
    }
});

// GET /api/inventory/items/:id
router.get('/items/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Item ID is required');
        }

        const db = getDatabase();

        const result = await db.query(`
      SELECT 
        i.*,
        c.name as category_name,
        s.name as supplier_name
      FROM items i
      LEFT JOIN categories c ON i.category_id = c.id
      LEFT JOIN suppliers s ON i.supplier_id = s.supplier_id
      WHERE i.item_id = $1 AND i.tenant_id = $2
    `, [id, user.tenant_id]);

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Item not found');
        }

        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error fetching item:', error);
        return errorResponse(res, 'Failed to fetch item', 500, error.message);
    }
});

// POST /api/inventory/items
router.post('/items', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const {
            item_code,
            barcode,
            item_name,
            category_id,
            unit,
            company,
            supplier_id,
            buying_price,
            selling_price,
            current_stock,
            reorder_level,
            expire_date,
            description,
            package_size,
            restrict_from_buying,
            restrict_from_selling
        } = req.body;

        // Validation
        if (!item_code || !item_name || !unit) {
            return validationError(res, 'Missing required fields: item_code, item_name, unit');
        }

        // Check if this is a Scope category item (internal items don't need supplier)
        const db = getDatabase();
        let isScopeCategory = false;

        if (category_id) {
            const categoryCheck = await db.query(
                'SELECT name FROM categories WHERE id = $1',
                [category_id]
            );
            isScopeCategory = categoryCheck.rows[0]?.name === 'Scope';
        }

        // Make supplier mandatory EXCEPT for Scope category items
        // Allow empty string "" as it represents "No Supplier (Market Purchase)"
        if (supplier_id === undefined && !isScopeCategory) {
            return validationError(res, 'Supplier is required. Please select a supplier.');
        }

        // Convert empty string to null for database
        const supplierIdForDb = supplier_id === '' ? null : supplier_id;
        const expireDateForDb = expire_date === '' ? null : expire_date;
        const packageSizeForDb = package_size === '' ? null : package_size;

        // Default prices to 0 if not provided (for internal-use items)
        const buyPrice = buying_price || 0;
        const sellPrice = selling_price || 0;

        const client = await db.connect();

        try {
            await client.query('BEGIN');

            // Insert the item
            const result = await client.query(`
        INSERT INTO items (
          item_code, barcode, item_name, category_id, unit, company,
          supplier_id, buying_price, selling_price, current_stock,
          reorder_level, expire_date, description, package_size,
          restrict_from_buying, restrict_from_selling, tenant_id
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
        RETURNING *
      `, [
                item_code, barcode, item_name, category_id, unit, company,
                supplierIdForDb, buyPrice, sellPrice, current_stock || 0,
                reorder_level || 0, expireDateForDb, description, packageSizeForDb,
                restrict_from_buying || false, restrict_from_selling || false,
                user.tenant_id
            ]);

            const newItem = result.rows[0];

            // If initial stock > 0, create a batch
            if (current_stock && parseFloat(current_stock) > 0) {
                const { addStockBatch } = await import('../utils/batchConsumption');

                const batchResult = await addStockBatch(client, {
                    itemId: newItem.item_id,
                    quantity: parseFloat(current_stock),
                    expiryDate: expireDateForDb,
                    costPrice: buyPrice > 0 ? buyPrice : null,
                    supplierId: supplier_id,
                    notes: `Initial stock for ${item_name}`
                });

                if (!batchResult.success) {
                    await client.query('ROLLBACK');
                    return errorResponse(res, batchResult.error || 'Failed to create initial stock batch', 500);
                }

                console.log(`Created initial batch ${batchResult.batchCode} for item ${item_code}`);
            }

            await client.query('COMMIT');
            return successResponse(res, newItem, 201);
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }

    } catch (error: any) {
        console.error('Error creating item:', error);

        // Handle unique constraint violations
        if (error.code === '23505') {
            // Handle tenant-scoped constraints
            if (error.constraint === 'items_item_code_tenant_key') {
                const match = error.detail?.match(/\(item_code, tenant_id\)=\(([^,]+),/);
                const code = match ? match[1] : 'this code';
                return errorResponse(
                    res,
                    `Item code "${code}" already exists in your account. Please use a different item code.`,
                    409
                );
            } else if (error.constraint === 'items_barcode_tenant_key') {
                const match = error.detail?.match(/\(barcode, tenant_id\)=\(([^,]+),/);
                const barcode = match ? match[1] : 'this barcode';
                return errorResponse(
                    res,
                    `Barcode "${barcode}" already exists in your account. Please use a different barcode.`,
                    409
                );
            }
            // Handle global constraints (legacy schema)
            else if (error.constraint === 'items_item_code_key') {
                const match = error.detail?.match(/\(item_code\)=\(([^)]+)\)/);
                const code = match ? match[1] : 'this code';
                return errorResponse(
                    res,
                    `Item code "${code}" already exists. Please use a different item code.`,
                    409
                );
            }
            return errorResponse(res, 'An item with these details already exists', 409);
        }

        return errorResponse(res, 'Failed to create item', 500, error.message);
    }
});

// PATCH /api/inventory/items/:id
router.patch('/items/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Item ID is required');
        }

        const {
            item_code,
            barcode,
            item_name,
            category_id,
            unit,
            company,
            supplier_id,
            buying_price,
            selling_price,
            current_stock,
            reorder_level,
            expire_date,
            description,
            active,
            package_size,
            restrict_from_buying,
            restrict_from_selling,
            // Discount fields
            discount_percent,
            discount_start_date,
            discount_end_date,
            discount_reason
        } = req.body;

        const db = getDatabase();

        const result = await db.query(`
      UPDATE items SET
        item_code = COALESCE($1, item_code),
        barcode = COALESCE($2, barcode),
        item_name = COALESCE($3, item_name),
        category_id = COALESCE($4, category_id),
        unit = COALESCE($5, unit),
        company = COALESCE($6, company),
        supplier_id = COALESCE($7, supplier_id),
        buying_price = COALESCE($8, buying_price),
        selling_price = COALESCE($9, selling_price),
        current_stock = COALESCE($10, current_stock),
        reorder_level = COALESCE($11, reorder_level),
        expire_date = COALESCE($12, expire_date),
        description = COALESCE($13, description),
        active = COALESCE($14, active),
        package_size = COALESCE($15, package_size),
        restrict_from_buying = COALESCE($16, restrict_from_buying),
        restrict_from_selling = COALESCE($17, restrict_from_selling),
        discount_percent = COALESCE($18, discount_percent),
        discount_start_date = $19,
        discount_end_date = $20,
        discount_reason = COALESCE($21, discount_reason),
        updated_at = NOW()
      WHERE item_id = $22 AND tenant_id = $23
      RETURNING *
    `, [
            item_code, barcode, item_name, category_id, unit, company,
            supplier_id, buying_price, selling_price, current_stock,
            reorder_level, expire_date, description, active, package_size,
            restrict_from_buying, restrict_from_selling,
            discount_percent,
            discount_start_date || null,  // Allow null to clear the date
            discount_end_date || null,    // Allow null to clear the date
            discount_reason,
            id, user.tenant_id
        ]);

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Item not found');
        }

        const updatedItem = result.rows[0];

        // If buying_price was updated, recalculate costs for recipes using this ingredient
        if (buying_price !== undefined && buying_price !== null) {
            try {
                await updateRecipeCosts(id);
                console.log('✅ Recipe costs updated after ingredient price change');
            } catch (costError) {
                console.warn('⚠️ Failed to update recipe costs:', costError);
                // Don't fail the update if cost sync fails
            }
        }

        // Sync recipe stock if ingredients were updated
        try {
            await performRecipeStockSync();
            console.log('✅ Recipe stock synchronized after inventory update');
        } catch (syncError) {
            console.warn('⚠️ Failed to sync recipe stock:', syncError);
            // Don't fail the update if sync fails
        }

        return successResponse(res, updatedItem);

    } catch (error: any) {
        console.error('Error updating item:', error);
        return errorResponse(res, 'Failed to update item', 500, error.message);
    }
});

// DELETE /api/inventory/items/:id
router.delete('/items/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Item ID is required');
        }

        const db = getDatabase();
        const client = await db.connect();

        try {
            // Check if item exists BEFORE starting transaction (verify tenant ownership)
            const itemCheck = await client.query(
                'SELECT item_code, item_name, current_stock FROM items WHERE item_id = $1 AND tenant_id = $2',
                [id, user.tenant_id]
            );
            if (itemCheck.rows.length === 0) {
                return notFoundResponse(res, 'Item not found');
            }

            const item = itemCheck.rows[0];

            // Check for dependencies: batches (BEFORE transaction)
            const batchCheck = await client.query('SELECT COUNT(*) as count FROM stock_batches WHERE item_id = $1', [id]);
            const batchCount = parseInt(batchCheck.rows[0].count);

            // Check for dependencies: transaction items (BEFORE transaction)
            const transactionCheck = await client.query('SELECT COUNT(*) as count FROM transaction_items WHERE item_id = $1', [id]);
            const transactionCount = parseInt(transactionCheck.rows[0].count);

            // Check for dependencies: recipe ingredients (BEFORE transaction)
            const recipeCheck = await client.query('SELECT COUNT(*) as count FROM recipe_ingredients WHERE item_id = $1', [id]);
            const recipeCount = parseInt(recipeCheck.rows[0].count);

            // Check if this item IS a recipe (BEFORE transaction)
            const isRecipeCheck = await client.query('SELECT recipe_id FROM recipes WHERE recipe_id = $1', [id]);
            const isRecipe = isRecipeCheck.rows.length > 0;

            // Check for dependencies: parent-child relationships (BEFORE transaction) - only if table exists
            let children: any[] = [];
            try {
                const childrenCheck = await client.query(
                    `SELECT i.item_name, i.item_code 
             FROM parent_child_items pc
             JOIN items i ON i.item_id = pc.child_item_id
             WHERE pc.parent_item_id = $1`,
                    [id]
                );
                children = childrenCheck.rows;
            } catch (error: any) {
                if (error.code !== '42P01') { // Ignore "table does not exist" error
                    throw error;
                }
            }

            // Check for dependencies: scope_source_links (BEFORE transaction) - only if table exists
            let scopeSourceCount = 0;
            try {
                const scopeSourceCheck = await client.query(
                    'SELECT COUNT(*) as count FROM scope_source_links WHERE source_item_id = $1',
                    [id]
                );
                scopeSourceCount = parseInt(scopeSourceCheck.rows[0].count);
            } catch (error: any) {
                if (error.code !== '42P01') { // Ignore "table does not exist" error
                    throw error;
                }
            }

            // Check for dependencies: scope_source_links (BEFORE transaction) - only if table exists
            let scopeItemCount = 0;
            try {
                const scopeItemCheck = await client.query(
                    'SELECT COUNT(*) as count FROM scope_source_links WHERE scope_item_id = $1',
                    [id]
                );
                scopeItemCount = parseInt(scopeItemCheck.rows[0].count);
            } catch (error: any) {
                if (error.code !== '42P01') { // Ignore "table does not exist" error
                    throw error;
                }
            }

            // NOW start the transaction after all checks are done
            await client.query('BEGIN');

            // Special handling for scope items - reverse transactions and return stock to parent
            if (transactionCount > 0 && scopeItemCount > 0) {
                console.log(`🔄 Scope item "${item.item_name}" has ${transactionCount} transactions. Reversing and returning stock to parent...`);

                // Get parent item from scope_source_links
                const parentResult = await client.query(`
          SELECT source_item_id
          FROM scope_source_links 
          WHERE scope_item_id = $1
          LIMIT 1
        `, [id]);

                if (parentResult.rows.length === 0) {
                    await client.query('ROLLBACK');
                    return errorResponse(
                        res,
                        `Cannot delete scope item "${item.item_name}". No parent item found to return stock to.`,
                        409
                    );
                }

                const parentItemId = parentResult.rows[0].source_item_id;

                // Get parent's package_size (conversion ratio)
                const parentInfo = await client.query(`
          SELECT item_name, package_size FROM items WHERE item_id = $1
        `, [parentItemId]);

                if (parentInfo.rows.length === 0) {
                    await client.query('ROLLBACK');
                    return errorResponse(
                        res,
                        `Cannot delete scope item "${item.item_name}". Parent item not found.`,
                        409
                    );
                }

                const parentPackageSize = parseFloat(parentInfo.rows[0].package_size) || 10;
                const currentStock = parseFloat(item.current_stock) || 0;

                // Calculate how much to return to parent (convert scopes back to parent units)
                const stockToReturn = currentStock / parentPackageSize;

                console.log(`   Current scope stock: ${currentStock} scopes`);
                console.log(`   Converting back to parent (ratio: 1/${parentPackageSize}): ${stockToReturn} units`);

                // Return remaining stock to parent
                if (currentStock > 0) {
                    await client.query(`
            UPDATE items 
            SET current_stock = current_stock + $1,
                updated_at = NOW()
            WHERE item_id = $2
          `, [stockToReturn, parentItemId]);

                    console.log(`   ✅ Returned ${stockToReturn} units to parent "${parentInfo.rows[0].item_name}"`);
                }

                // Delete scope consumption logs - only if table exists
                try {
                    await client.query(`
              DELETE FROM scope_consumption_log 
              WHERE scope_inventory_id IN (
                SELECT id FROM scope_inventory WHERE scope_item_id = $1
              )
            `, [id]);
                    console.log(`   ✅ Deleted scope consumption logs`);
                } catch (error: any) {
                    if (error.code !== '42P01') { // Ignore "table does not exist" error
                        throw error;
                    }
                }

                // Delete scope inventory records - only if table exists
                try {
                    await client.query(`
              DELETE FROM scope_inventory WHERE scope_item_id = $1
            `, [id]);
                    console.log(`   ✅ Deleted scope inventory records`);
                } catch (error: any) {
                    if (error.code !== '42P01') { // Ignore "table does not exist" error
                        throw error;
                    }
                }

                // Delete transaction items (this will cascade to transactions if needed)
                await client.query(`
          DELETE FROM transaction_items WHERE item_id = $1
        `, [id]);

                console.log(`   ✅ Reversed ${transactionCount} transaction(s)`);

            } else if (transactionCount > 0 || recipeCount > 0) {
                // Regular items with transaction/recipe history cannot be deleted
                await client.query('ROLLBACK');
                return errorResponse(
                    res,
                    `Cannot delete item "${item.item_name}". It has transaction history (${transactionCount} transactions, ${recipeCount} recipes). This data must be preserved for audit and financial records.`,
                    409
                );
            }

            // Check if item has children - Database trigger will auto-delete orphaned children
            if (children.length > 0) {
                const childNames = children.map(c => `"${c.item_name}" (${c.item_code})`).join(', ');
                console.log(`⚠️ Deleting parent "${item.item_name}" will affect ${children.length} child item(s): ${childNames}`);
                console.log('   Child items will be auto-deleted if this is their last parent (database trigger handles this)');
            }

            // Check if item is used in scope links
            if (scopeSourceCount > 0 || scopeItemCount > 0) {
                // Auto-delete scope links instead of blocking - only if table exists
                console.log(`⚠️ Item "${item.item_name}" has ${scopeSourceCount} source link(s) and ${scopeItemCount} scope item link(s). Auto-deleting these links...`);

                try {
                    await client.query('DELETE FROM scope_source_links WHERE source_item_id = $1 OR scope_item_id = $1', [id]);
                    console.log(`✅ Deleted all scope links for item ${item.item_code}`);
                } catch (error: any) {
                    if (error.code !== '42P01') { // Ignore "table does not exist" error
                        throw error;
                    }
                }
            }

            // If item has batches but no transactions/recipes, delete the batches first
            if (batchCount > 0) {
                console.log(`Deleting ${batchCount} orphaned batches for item ${item.item_code}`);
                await client.query('DELETE FROM stock_batches WHERE item_id = $1', [id]);
            }

            // If this item is a recipe, delete the recipe first (CASCADE will delete recipe_ingredients)
            if (isRecipe) {
                console.log(`Item "${item.item_name}" is a recipe. Deleting recipe entry first...`);
                await client.query('DELETE FROM recipes WHERE recipe_id = $1', [id]);
                console.log(`✅ Recipe deleted for item ${item.item_code}`);
            }

            // Safe to delete - no critical dependencies (verify tenant ownership)
            await client.query('DELETE FROM items WHERE item_id = $1 AND tenant_id = $2', [id, user.tenant_id]);

            await client.query('COMMIT');

            const message = isRecipe
                ? `Recipe item "${item.item_name}" deleted successfully from both recipes and inventory.`
                : batchCount > 0
                    ? `Item "${item.item_name}" and ${batchCount} associated batches deleted successfully. You can now add a new item with code "${item.item_code}"`
                    : `Item "${item.item_name}" deleted successfully. You can now add a new item with code "${item.item_code}"`;

            console.log(`✅ Hard deleted item ${item.item_code} (${item.item_name}) with ${batchCount} batches${isRecipe ? ' (Recipe)' : ''}`);

            return successResponse(res, { message });

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }

    } catch (error: any) {
        console.error('Error deleting item:', error);
        return errorResponse(res, 'Failed to delete item', 500, error.message);
    }
});

export default router;
