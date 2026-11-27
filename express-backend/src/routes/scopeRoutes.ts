import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/scope-items - Get all scope items (alias for backward compatibility)
router.get('/scope-items', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        const result = await db.query(`
      SELECT 
        i.item_id as id,
        i.item_name as name,
        i.unit,
        i.current_stock,
        i.item_code,
        i.description
      FROM items i
      JOIN categories c ON i.category_id = c.id
      WHERE LOWER(c.name) = 'scope ice cream' AND i.active = true
      ORDER BY i.item_name
    `);

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Get scope items error:', error);
        return errorResponse(res, 'Failed to fetch scope items', 500, error.message);
    }
});

// POST /api/scope-items - Create a new scope item
router.post('/scope-items', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const { name, unit, conversionRatio, parentItems } = req.body;

        if (!name || !unit) {
            return validationError(res, 'Name and unit are required');
        }

        if (!parentItems || !Array.isArray(parentItems) || parentItems.length === 0) {
            return validationError(res, 'At least one parent item is required');
        }

        try {
            await client.query('BEGIN');

            const user = req.user!;

            // Get the "scope ice cream" category ID
            const categoryResult = await client.query(
                "SELECT id FROM categories WHERE tenant_id = $1 AND LOWER(name) = 'scope ice cream' LIMIT 1",
                [user.tenant_id]
            );

            if (categoryResult.rows.length === 0) {
                await client.query('ROLLBACK');
                return errorResponse(res, 'scope ice cream category not found. Please create it first.');
            }

            const categoryId = categoryResult.rows[0].id;

            // Generate unique item code
            const codeResult = await client.query(
                "SELECT item_code FROM items WHERE tenant_id = $1 AND item_code LIKE 'SCOPE%' ORDER BY created_at DESC LIMIT 1",
                [user.tenant_id]
            );

            let newCode = 'SCOPE0001';
            if (codeResult.rows.length > 0) {
                const lastCode = codeResult.rows[0].item_code;
                // Extract the numeric part from codes like SCOPE0001 or SCOPE-123456
                const match = lastCode.match(/SCOPE[\-]?(\d+)/);
                if (match) {
                    const lastNumber = parseInt(match[1]);
                    newCode = `SCOPE${String(lastNumber + 1).padStart(4, '0')}`;
                }
            }

            // Create the scope item with conversion ratio
            const ratio = conversionRatio || 10; // Default to 10 if not provided
            const result = await client.query(`
        INSERT INTO items (
          item_code, item_name, category_id, unit,
          package_size, buying_price, selling_price, current_stock, active, tenant_id
        ) VALUES ($1, $2, $3, $4, $5, 0, 0, 0, true, $6)
        RETURNING item_id as id, item_name as name, unit, current_stock, package_size as conversion_ratio
      `, [newCode, name, categoryId, unit, ratio, req.user!.tenant_id]);

            const newItem = result.rows[0];

            // Create scope_source_links for each parent item
            for (const parentItemId of parentItems) {
                await client.query(`
          INSERT INTO scope_source_links (scope_item_id, source_item_id, scopes_per_unit, active)
          VALUES ($1, $2, $3, true)
        `, [newItem.id, parentItemId, ratio]);
            }

            await client.query('COMMIT');

            return successResponse(res, {
                ...newItem,
                parent_items_count: parentItems.length
            }, 201);
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error: any) {
        console.error('Create scope item error:', error);
        return errorResponse(res, 'Failed to create scope item', 500, error.message);
    }
});

// GET /api/scope-links/:parentItemId - Get all scope items linked to a parent bulk item
router.get('/scope-links/:parentItemId', async (req: Request, res: Response) => {
    try {
        const parentItemId = req.params.parentItemId;

        if (!parentItemId) {
            return validationError(res, 'Parent item ID is required');
        }

        const db = getDatabase();

        const result = await db.query(`
      SELECT 
        i.item_id as id,
        i.item_name as name,
        i.unit,
        i.current_stock,
        sl.scopes_per_unit,
        i.item_id as parent_item_id
      FROM scope_source_links sl
      JOIN items i ON sl.scope_item_id = i.item_id
      WHERE sl.source_item_id = $1 AND sl.active = true
      ORDER BY i.item_name
    `, [parentItemId]);

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Get scope links error:', error);
        return errorResponse(res, 'Failed to fetch scope links', 500, error.message);
    }
});

// POST /api/scope-links - Link an existing scope item to a parent bulk item
router.post('/scope-links', async (req: Request, res: Response) => {
    try {
        const { parentItemId, scopeItemId, scopesPerUnit = 1 } = req.body;

        if (!parentItemId || !scopeItemId) {
            return validationError(res, 'Parent item ID and scope item ID are required');
        }

        const db = getDatabase();

        // Check if link already exists
        const existingLink = await db.query(`
      SELECT id FROM scope_source_links
      WHERE source_item_id = $1 AND scope_item_id = $2
    `, [parentItemId, scopeItemId]);

        if (existingLink.rows.length > 0) {
            return errorResponse(res, 'This scope item is already linked to this bulk item', 409);
        }

        // Create the link
        await db.query(`
      INSERT INTO scope_source_links (scope_item_id, source_item_id, scopes_per_unit, active)
      VALUES ($1, $2, $3, true)
    `, [scopeItemId, parentItemId, scopesPerUnit]);

        return successResponse(res, { message: 'Scope linked successfully' }, 201);
    } catch (error: any) {
        console.error('Create scope link error:', error);
        return errorResponse(res, 'Failed to link scope item', 500, error.message);
    }
});

// POST /api/scope-transfer - Transfer stock from bulk item to scope bucket inventory
router.post('/scope-transfer', async (req: Request, res: Response) => {
    try {
        const { scopeItemId, amount, targetBucket, performedBy } = req.body;

        if (!scopeItemId || !amount || !targetBucket) {
            return validationError(res, 'Scope item ID, amount, and target bucket are required');
        }

        if (amount <= 0) {
            return validationError(res, 'Amount must be greater than 0');
        }

        const db = getDatabase();
        const client = await db.connect();

        try {
            await client.query('BEGIN');

            // Get scope item details
            const scopeItem = await client.query(`
        SELECT item_id, item_name, unit, current_stock
        FROM items
        WHERE item_id = $1
      `, [scopeItemId]);

            if (scopeItem.rows.length === 0) {
                await client.query('ROLLBACK');
                return notFoundResponse(res, 'Scope item not found');
            }

            const scope = scopeItem.rows[0];

            // Check if there's enough stock
            if (scope.current_stock < amount) {
                await client.query('ROLLBACK');
                return errorResponse(res, `Insufficient stock. Available: ${scope.current_stock} ${scope.unit}`);
            }

            // Reduce stock from scope item
            await client.query(`
        UPDATE items
        SET current_stock = current_stock - $1
        WHERE item_id = $2
      `, [amount, scopeItemId]);

            // Add to scope inventory (bucket tracking)
            await client.query(`
        INSERT INTO scope_inventory (
          scope_item_id, bucket_name, quantity_transferred,
          buckets_remaining, status, transferred_by, transferred_at
        ) VALUES ($1, $2, $3, $3, 'Active', $4, NOW())
      `, [scopeItemId, targetBucket, amount, performedBy || 'Unknown']);

            await client.query('COMMIT');

            return successResponse(res, {
                message: 'Transfer successful',
                scope: scope.item_name,
                amount: amount,
                unit: scope.unit,
                bucket: targetBucket
            });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error: any) {
        console.error('Transfer to scope error:', error);
        return errorResponse(res, 'Failed to transfer to scope bucket', 500, error.message);
    }
});

// GET /api/items/search - Fast search for items
router.get('/items/search', async (req: Request, res: Response) => {
    try {
        const rawQuery = req.query.query as string;
        const viewContext = req.query.context as string; // 'buying' or 'selling'
        const page = parseInt((req.query.page as string) || '1', 10);
        const limit = parseInt((req.query.limit as string) || '10', 10);

        // Allow empty query to return all items (for infinite scroll)
        const query = rawQuery ? rawQuery.trim().replace(/\s+/g, ' ') : '';

        // Split query into words for typo tolerance
        const queryWords = query.toLowerCase().split(' ').filter(w => w.length > 0);
        const wordPatterns = queryWords.map(word => `%${word}%`);

        const db = getDatabase();

        // Add restriction filters based on context
        let restrictionFilter = '';
        if (viewContext === 'selling') {
            restrictionFilter = `AND (i.restrict_from_selling = false OR i.restrict_from_selling IS NULL)`;
        } else if (viewContext === 'buying') {
            restrictionFilter = `AND (i.restrict_from_buying = false OR i.restrict_from_buying IS NULL)`;
        }

        // Calculate offset for pagination
        const offset = (page - 1) * limit;

        const user = req.user!;

        // Build dynamic parameters array (only add wordPatterns if query is not empty)
        const params: any[] = queryWords.length > 0
            ? [query, ...wordPatterns, limit + 1, offset, user.tenant_id]
            : [query, limit + 1, offset, user.tenant_id];

        // Build the word-by-word matching SQL (only if there are query words)
        const wordMatchingSQL = queryWords.length > 0
            ? queryWords.map((_, idx) => `name_lower LIKE $${idx + 2} OR code_lower LIKE $${idx + 2}`).join(' OR ')
            : 'false';

        // Update parameter indices for LIMIT and OFFSET based on whether we have word patterns
        const limitParamIndex = queryWords.length > 0 ? queryWords.length + 2 : 2;
        const offsetParamIndex = limitParamIndex + 1;

        // Optimized query with fuzzy matching, smart ranking, and pagination
        const result = await db.query(`
      WITH search_items AS (
        SELECT 
          i.item_id,
          i.item_name,
          i.item_code,
          i.barcode,
          i.unit,
          i.current_stock,
          i.buying_price,
          i.selling_price,
          c.name as category_name,
          -- Discount fields
          COALESCE(i.discount_percent, 0) as discount_percent,
          i.discount_start_date,
          i.discount_end_date,
          i.discount_reason,
          LOWER(i.item_name) as name_lower,
          LOWER(i.item_code) as code_lower,
          LOWER(COALESCE(i.barcode, '')) as barcode_lower
        FROM items i
        LEFT JOIN categories c ON i.category_id = c.id
        WHERE i.tenant_id = $${offsetParamIndex + 1} AND i.active = true
        ${restrictionFilter}
      )
      SELECT 
        item_id, item_name, item_code, barcode, unit, 
        current_stock, buying_price, selling_price, category_name,
        discount_percent, discount_start_date, discount_end_date, discount_reason,
        CASE 
          -- Exact barcode match (highest priority for scanning)
          WHEN TRIM(barcode_lower) = LOWER($1) THEN 1000
          -- Exact matches
          WHEN TRIM(code_lower) = LOWER($1) THEN 900
          WHEN TRIM(name_lower) = LOWER($1) THEN 800
          -- Barcode starts with query
          WHEN barcode_lower LIKE LOWER($1) || '%' THEN 700
          -- Code/Name starts with query
          WHEN code_lower LIKE LOWER($1) || '%' THEN 600
          WHEN name_lower LIKE LOWER($1) || '%' THEN 500
          -- Contains matches (space-normalized)
          WHEN REPLACE(barcode_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' THEN 450
          WHEN REPLACE(code_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' THEN 400
          WHEN REPLACE(name_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' THEN 350
          -- Word-by-word matching for typo tolerance
          WHEN $1 != '' AND (${wordMatchingSQL}) THEN 300
          -- Partial substring matching (at least 3 chars)
          WHEN LENGTH($1) >= 3 AND (
            name_lower LIKE '%' || LOWER($1) || '%' OR
            code_lower LIKE '%' || LOWER($1) || '%'
          ) THEN 200
          ELSE 100
        END as match_score
      FROM search_items
      WHERE $1 = '' OR
        -- Exact matches
        TRIM(barcode_lower) = LOWER($1) OR
        TRIM(code_lower) = LOWER($1) OR
        TRIM(name_lower) = LOWER($1) OR
        -- Starts with matches
        barcode_lower LIKE LOWER($1) || '%' OR
        code_lower LIKE LOWER($1) || '%' OR
        name_lower LIKE LOWER($1) || '%' OR
        -- Contains matches (space-normalized)
        REPLACE(barcode_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' OR
        REPLACE(code_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' OR
        REPLACE(name_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' OR
        -- Word-by-word matching
        (${wordMatchingSQL}) OR
        -- Partial substring for short queries (min 3 chars)
        (LENGTH($1) >= 3 AND (
          name_lower LIKE '%' || LOWER($1) || '%' OR
          code_lower LIKE '%' || LOWER($1) || '%'
        ))
      ORDER BY match_score DESC, item_name
      LIMIT $${limitParamIndex} OFFSET $${offsetParamIndex}
    `, params);

        // Check if there are more results
        const hasMore = result.rows.length > limit;
        const items = hasMore ? result.rows.slice(0, limit) : result.rows;

        return successResponse(res, {
            items,
            page,
            limit,
            hasMore,
        });
    } catch (error: any) {
        console.error('Search items error:', error);
        return errorResponse(res, 'Failed to search items', 500, error.message);
    }
});

// GET /api/scopes - Get all scope items with their calculated stock
router.get('/scopes', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        const result = await db.query(`
      SELECT 
        i.item_id as id,
        i.item_name as name,
        i.item_code,
        i.barcode,
        i.unit,
        i.current_stock,
        COALESCE(i.package_size, 10) as package_size,
        COALESCE(i.package_size, 10) as conversion_ratio,
        i.description,
        i.created_at,
        COALESCE(
          (
            SELECT COUNT(DISTINCT si.id)
            FROM scope_inventory si
            WHERE si.scope_item_id = i.item_id
            AND si.status = 'Active'
          ), 0
        ) as active_buckets,
        COALESCE(
          (
            SELECT SUM(si.buckets_remaining)
            FROM scope_inventory si
            WHERE si.scope_item_id = i.item_id
            AND si.status = 'Active'
          ), 0
        ) as total_remaining
      FROM items i
      JOIN categories c ON i.category_id = c.id
      WHERE LOWER(c.name) = 'scope ice cream' AND i.active = true
      ORDER BY i.item_name
    `);

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('List scopes error:', error);
        return errorResponse(res, 'Failed to fetch scopes', 500, error.message);
    }
});

// GET /api/items/ice-cream - Search ice cream items
router.get('/items/ice-cream', async (req: Request, res: Response) => {
    try {
        const rawQuery = (req.query.query as string) || '';
        // Normalize the query: trim, replace multiple spaces with single space
        const query = rawQuery.trim().replace(/\s+/g, ' ');

        const db = getDatabase();

        // Split query into words for individual word matching (typo tolerance)
        const queryWords = query.toLowerCase().split(' ').filter(w => w.length > 0);
        const wordPatterns = queryWords.map(word => `%${word}%`);

        const result = await db.query(`
      WITH search_items AS (
        SELECT 
          i.item_id as id,
          i.item_name as name,
          i.item_code,
          i.barcode,
          i.unit,
          i.current_stock,
          COALESCE(i.package_size, 1) as package_size,
          COALESCE(i.current_stock * COALESCE(i.package_size, 1), 0) as remaining_liters,
          c.name as category_name,
          i.selling_price,
          i.description,
          LOWER(i.item_name) as name_lower,
          LOWER(i.item_code) as code_lower,
          LOWER(COALESCE(i.barcode, '')) as barcode_lower
        FROM items i
        LEFT JOIN categories c ON i.category_id = c.id
        WHERE i.active = true
        AND LOWER(c.name) NOT IN ('scope ice cream', 'scope')
        AND (
          LOWER(c.name) LIKE '%ice cream%' OR 
          LOWER(c.name) LIKE '%parlour%'
        )
      )
      SELECT 
        id, name, item_code, barcode, unit, current_stock, 
        package_size, remaining_liters, category_name, selling_price, description,
        -- Calculate match score for better ranking
        CASE 
          -- Exact barcode match (highest priority)
          WHEN TRIM(barcode_lower) = LOWER($1) THEN 1000
          -- Exact item code match
          WHEN TRIM(code_lower) = LOWER($1) THEN 900
          -- Exact name match (case insensitive)
          WHEN TRIM(name_lower) = LOWER($1) THEN 800
          -- Barcode starts with query
          WHEN barcode_lower LIKE LOWER($1) || '%' THEN 700
          -- Item code starts with query
          WHEN code_lower LIKE LOWER($1) || '%' THEN 600
          -- Name starts with query
          WHEN name_lower LIKE LOWER($1) || '%' THEN 500
          -- Contains query (space-normalized)
          WHEN REPLACE(barcode_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' THEN 450
          WHEN REPLACE(code_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' THEN 400
          WHEN REPLACE(name_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' THEN 350
          -- Word-by-word matching for typo tolerance (e.g., "sug" matches "sugar")
          WHEN $1 != '' AND (
            ${queryWords.map((_, idx) => `name_lower LIKE $${idx + 2}`).join(' OR ')}
          ) THEN 300
          -- Partial substring matching (at least 3 chars)
          WHEN LENGTH($1) >= 3 AND (
            name_lower LIKE '%' || LOWER($1) || '%' OR
            code_lower LIKE '%' || LOWER($1) || '%'
          ) THEN 200
          ELSE 100
        END as match_score
      FROM search_items
      WHERE $1 = '' OR
        -- Exact matches
        TRIM(barcode_lower) = LOWER($1) OR
        TRIM(code_lower) = LOWER($1) OR
        TRIM(name_lower) = LOWER($1) OR
        -- Starts with matches
        barcode_lower LIKE LOWER($1) || '%' OR
        code_lower LIKE LOWER($1) || '%' OR
        name_lower LIKE LOWER($1) || '%' OR
        -- Contains matches (space-normalized)
        REPLACE(barcode_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' OR
        REPLACE(code_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' OR
        REPLACE(name_lower, ' ', '') LIKE '%' || LOWER(REPLACE($1, ' ', '')) || '%' OR
        -- Word-by-word matching (any word in query matches any word in name)
        ${queryWords.length > 0 ? `(${queryWords.map((_, idx) => `name_lower LIKE $${idx + 2}`).join(' OR ')})` : 'false'} OR
        -- Partial substring for short queries (min 3 chars)
        (LENGTH($1) >= 3 AND (
          name_lower LIKE '%' || LOWER($1) || '%' OR
          code_lower LIKE '%' || LOWER($1) || '%'
        ))
      ORDER BY match_score DESC, name
      LIMIT 50
    `, [query, ...wordPatterns]);

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Search ice cream items error:', error);
        return errorResponse(res, 'Failed to search ice cream items', 500, error.message);
    }
});

// POST /api/scopes/:id/items - Add an item to a scope
router.post('/scopes/:id/items', async (req: Request, res: Response) => {
    try {
        const scopeId = req.params.id;
        const { itemId, quantity } = req.body;

        if (!scopeId || !itemId) {
            return validationError(res, 'Scope ID and Item ID are required');
        }

        const db = getDatabase();

        // Create or update the link between scope and item
        await db.query(`
      INSERT INTO scope_source_links (scope_item_id, source_item_id, scopes_per_unit, active)
      VALUES ($1, $2, $3, true)
      ON CONFLICT (scope_item_id, source_item_id) 
      DO UPDATE SET scopes_per_unit = $3, active = true, updated_at = NOW()
    `, [scopeId, itemId, quantity || 1]);

        return successResponse(res, { message: 'Item added to scope successfully' }, 201);
    } catch (error: any) {
        console.error('Add item to scope error:', error);
        return errorResponse(res, 'Failed to add item to scope', 500, error.message);
    }
});

// GET /api/scopes/:id/items - Get all items in a specific scope
router.get('/scopes/:id/items', async (req: Request, res: Response) => {
    try {
        const scopeId = req.params.id;

        if (!scopeId) {
            return validationError(res, 'Scope ID is required');
        }

        const db = getDatabase();

        const result = await db.query(`
      SELECT 
        i.item_id as id,
        i.item_name as name,
        i.item_code,
        i.barcode,
        i.unit,
        i.current_stock,
        COALESCE(i.package_size, 1) as package_size,
        COALESCE(i.current_stock * COALESCE(i.package_size, 1), 0) as remaining_liters,
        sl.scopes_per_unit,
        c.name as category_name
      FROM scope_source_links sl
      JOIN items i ON sl.source_item_id = i.item_id
      LEFT JOIN categories c ON i.category_id = c.id
      WHERE sl.scope_item_id = $1 AND sl.active = true
      ORDER BY i.item_name
    `, [scopeId]);

        return successResponse(res, result.rows);
    } catch (error: any) {
        console.error('Get scope items error:', error);
        return errorResponse(res, 'Failed to fetch scope items', 500, error.message);
    }
});

// DELETE /api/scopes/:scopeId/items/:itemId - Remove an item from a scope
router.delete('/scopes/:scopeId/items/:itemId', async (req: Request, res: Response) => {
    try {
        const scopeId = req.params.scopeId;
        const itemId = req.params.itemId;

        if (!scopeId || !itemId) {
            return validationError(res, 'Scope ID and Item ID are required');
        }

        const db = getDatabase();

        await db.query(`
      UPDATE scope_source_links
      SET active = false, updated_at = NOW()
      WHERE scope_item_id = $1 AND source_item_id = $2
    `, [scopeId, itemId]);

        return successResponse(res, { message: 'Item removed from scope successfully' });
    } catch (error: any) {
        console.error('Remove item from scope error:', error);
        return errorResponse(res, 'Failed to remove item from scope', 500, error.message);
    }
});

// POST /api/transfers - Transfer stock from bulk item to scope with transaction tracking
router.post('/transfers', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const { scopeItemId, sourceItemId, quantity, conversionRatio, performedBy } = req.body;

        if (!scopeItemId || !sourceItemId || !quantity) {
            return validationError(res, 'Scope item ID, source item ID, and quantity are required');
        }

        if (quantity <= 0) {
            return validationError(res, 'Quantity must be greater than 0');
        }

        const ratio = conversionRatio || 10;
        const scopeUnits = quantity * ratio;

        const db = getDatabase();
        const client = await db.connect();

        try {
            await client.query('BEGIN');

            // 1. Get source item details and check stock
            const sourceResult = await client.query(`
        SELECT item_id, item_name, item_code, unit, current_stock, package_size,
               (current_stock * COALESCE(package_size, 1)) as total_liters
        FROM items
        WHERE item_id = $1
      `, [sourceItemId]);

            if (sourceResult.rows.length === 0) {
                await client.query('ROLLBACK');
                return notFoundResponse(res, 'Source item not found');
            }

            const sourceItem = sourceResult.rows[0];
            const availableLiters = parseFloat(sourceItem.total_liters);

            if (availableLiters < quantity) {
                await client.query('ROLLBACK');
                return errorResponse(res, `Insufficient stock. Available: ${availableLiters.toFixed(2)} liters`);
            }

            // 2. Get scope item details
            const scopeResult = await client.query(`
        SELECT item_id, item_name, item_code, unit, current_stock
        FROM items
        WHERE item_id = $1
      `, [scopeItemId]);

            if (scopeResult.rows.length === 0) {
                await client.query('ROLLBACK');
                return notFoundResponse(res, 'Scope item not found');
            }

            const scopeItem = scopeResult.rows[0];

            // 3. Calculate stock changes
            // For bulk item: reduce by quantity liters (convert back to units if needed)
            const packageSize = parseFloat(sourceItem.package_size) || 1;
            const unitsToReduce = quantity / packageSize;

            // 4. Update source item stock (decrease)
            await client.query(`
        UPDATE items
        SET current_stock = current_stock - $1,
            updated_at = NOW()
        WHERE item_id = $2
      `, [unitsToReduce, sourceItemId]);

            // 5. Update scope item stock (increase by converted amount)
            await client.query(`
        UPDATE items
        SET current_stock = current_stock + $1,
            updated_at = NOW()
        WHERE item_id = $2
      `, [scopeUnits, scopeItemId]);

            // 6. Generate transaction code
            const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
            const codeResult = await client.query(`
        SELECT code FROM transactions 
        WHERE code LIKE 'TRF${dateStr}%' 
        ORDER BY code DESC LIMIT 1
      `);

            let transactionCode = `TRF${dateStr}001`;
            if (codeResult.rows.length > 0) {
                const lastCode = codeResult.rows[0].code;
                const lastNum = parseInt(lastCode.slice(-3));
                transactionCode = `TRF${dateStr}${String(lastNum + 1).padStart(3, '0')}`;
            }

            // 7. Create transaction record
            await client.query(`
        INSERT INTO transactions (
          code, type, payment_method, date_time, amount,
          notes, created_by, created_at
        ) VALUES ($1, 'Transfer', NULL, NOW(), 0, $2, $3, NOW())
      `, [
                transactionCode,
                `Transfer: ${quantity}L from ${sourceItem.item_name} (${sourceItem.item_code}) to ${scopeItem.item_name} (${scopeItem.item_code}). Converted to ${scopeUnits} ${scopeItem.unit}. Ratio: 1L = ${ratio} scopes`,
                performedBy || 'System'
            ]);

            // 8. Get transaction ID for linking
            const transactionResult = await client.query(
                `SELECT id FROM transactions WHERE code = $1 AND tenant_id = $2`,
                [transactionCode, user.tenant_id]
            );
            const transactionId = transactionResult.rows[0].id;

            // 9. Create transaction_items records for tracking
            // Negative quantity for source (outgoing)
            await client.query(`
        INSERT INTO transaction_items (
          transaction_id, item_id, item_name, item_code, quantity, unit_price_or_cost, line_total
        ) VALUES ($1, $2, $3, $4, $5, 0, 0)
      `, [transactionId, sourceItemId, sourceItem.item_name, sourceItem.item_code, -quantity]);

            // Positive quantity for scope (incoming)
            await client.query(`
        INSERT INTO transaction_items (
          transaction_id, item_id, item_name, item_code, quantity, unit_price_or_cost, line_total
        ) VALUES ($1, $2, $3, $4, $5, 0, 0)
      `, [transactionId, scopeItemId, scopeItem.item_name, scopeItem.item_code, scopeUnits]);

            await client.query('COMMIT');

            return successResponse(res, {
                message: 'Transfer completed successfully',
                transaction_code: transactionCode,
                transaction_id: transactionId,
                source: {
                    item: sourceItem.item_name,
                    quantity_transferred: quantity,
                    unit: 'liters',
                    units_reduced: unitsToReduce
                },
                destination: {
                    item: scopeItem.item_name,
                    scopes_added: scopeUnits,
                    unit: scopeItem.unit
                },
                conversion_ratio: ratio
            });
        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }
    } catch (error: any) {
        console.error('Transfer with transaction error:', error);
        return errorResponse(res, `Failed to complete transfer: ${error.message}`, 500, error.message);
    }
});

export default router;
