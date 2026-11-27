import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';
import { performRecipeStockSync, performRecipeCostSync } from '../utils/syncRecipeStock';

const router = express.Router();
router.use(authenticate);

// GET /api/recipes
router.get('/', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();

        // Get all recipes
        const recipesResult = await db.query(`
      SELECT 
        r.recipe_id as id,
        r.recipe_code,
        r.recipe_name as name,
        r.description,
        r.selling_price,
        r.category_id,
        r.active as is_active,
        r.created_at,
        r.updated_at,
        c.name as category_name
      FROM recipes r
      LEFT JOIN categories c ON r.category_id = c.id
      ORDER BY r.created_at DESC
    `);

        // Get ingredients for all recipes with current stock
        const recipes = [];
        for (const recipe of recipesResult.rows) {
            const ingredientsResult = await db.query(`
        SELECT 
          ri.id,
          ri.item_id,
          ri.quantity,
          ri.unit,
          i.item_code,
          i.item_name,
          i.current_stock,
          i.unit as item_unit,
          i.buying_price as cost_per_unit
        FROM recipe_ingredients ri
        JOIN items i ON ri.item_id = i.item_id
        WHERE ri.recipe_id = $1
        ORDER BY i.item_name
      `, [recipe.id]);

            recipes.push({
                ...recipe,
                ingredients: ingredientsResult.rows,
                ingredient_count: ingredientsResult.rows.length
            });
        }

        return successResponse(res, recipes);
    } catch (error: any) {
        console.error('Error fetching recipes:', error);
        return errorResponse(res, 'Failed to fetch recipes', 500, error.message);
    }
});

// GET /api/recipes/:id
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const db = getDatabase();

        // Get recipe info
        const recipeResult = await db.query(`
      SELECT 
        r.recipe_id as id,
        r.recipe_code,
        r.recipe_name as name,
        r.description,
        r.selling_price,
        r.category_id,
        r.active as is_active,
        r.created_at,
        r.updated_at,
        c.name as category_name
      FROM recipes r
      LEFT JOIN categories c ON r.category_id = c.id
      WHERE r.recipe_id = $1
    `, [id]);

        if (recipeResult.rows.length === 0) {
            return notFoundResponse(res, 'Recipe');
        }

        // Get ingredients
        const ingredientsResult = await db.query(`
      SELECT 
        ri.*,
        i.item_code,
        i.item_name,
        i.current_stock,
        i.unit as item_unit,
        i.buying_price
      FROM recipe_ingredients ri
      JOIN items i ON ri.item_id = i.item_id
      WHERE ri.recipe_id = $1
      ORDER BY ri.created_at
    `, [id]);

        const recipe = {
            ...recipeResult.rows[0],
            ingredients: ingredientsResult.rows
        };

        return successResponse(res, recipe);
    } catch (error: any) {
        console.error('Error fetching recipe:', error);
        return errorResponse(res, 'Failed to fetch recipe', 500, error.message);
    }
});

// POST /api/recipes
router.post('/', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const {
            name,
            description,
            selling_price,
            category_id,
            preparation_time,
            notes,
            ingredients
        } = req.body;

        console.log('📝 Creating recipe with data:', { name, selling_price, category_id, ingredients: ingredients?.length });

        // Validation
        if (!name) {
            return validationError(res, 'Recipe name is required');
        }

        if (!selling_price || selling_price <= 0) {
            return validationError(res, 'Valid selling price is required');
        }

        if (!ingredients || ingredients.length === 0) {
            return validationError(res, 'At least one ingredient is required');
        }

        await client.query('BEGIN');

        // Generate unique recipe code by finding the max existing code number
        const codeResult = await client.query(`
      SELECT COALESCE(
        MAX(CAST(SUBSTRING(recipe_code FROM 4) AS INTEGER)), 
        0
      ) as max_code 
      FROM recipes 
      WHERE recipe_code ~ '^RCP[0-9]+$'
    `);
        const recipeNumber = parseInt(codeResult.rows[0].max_code) + 1;
        const recipe_code = `RCP${String(recipeNumber).padStart(5, '0')}`;

        console.log('🔢 Generated recipe code:', recipe_code);

        // Insert recipe
        const recipeResult = await client.query(`
      INSERT INTO recipes (
        recipe_code,
        recipe_name,
        description,
        selling_price,
        category_id,
        active,
        created_at,
        updated_at
      ) VALUES ($1, $2, $3, $4, $5, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
      RETURNING *
    `, [
            recipe_code,
            name,
            description || null,
            selling_price,
            category_id || null
        ]);

        const recipe = recipeResult.rows[0];

        // Insert ingredients
        for (const ingredient of ingredients) {
            if (!ingredient.item_id || !ingredient.quantity || ingredient.quantity <= 0) {
                throw new Error('Invalid ingredient data');
            }

            await client.query(`
        INSERT INTO recipe_ingredients (
          recipe_id,
          item_id,
          quantity,
          unit,
          created_at
        ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
      `, [
                recipe.recipe_id,
                ingredient.item_id,
                ingredient.quantity,
                ingredient.unit || 'unit'
            ]);
        }

        // Calculate initial available servings
        const ingredientsData = await client.query(`
      SELECT 
        ri.quantity as quantity_required,
        i.current_stock
      FROM recipe_ingredients ri
      JOIN items i ON ri.item_id = i.item_id
      WHERE ri.recipe_id = $1
    `, [recipe.recipe_id]);

        const possibleServings = ingredientsData.rows.map((ing: any) => {
            const quantityRequired = parseFloat(ing.quantity_required || 0);
            const currentStock = parseFloat(ing.current_stock || 0);
            if (quantityRequired === 0) return 0;
            return Math.floor(currentStock / quantityRequired);
        });

        const availableServings = possibleServings.length > 0 ? Math.min(...possibleServings) : 0;

        console.log(`Creating inventory item for recipe ${recipe.recipe_id} with ${availableServings} servings`);

        // Create inventory item for this recipe using the recipe_id as item_id
        // If an item with this item_code already exists (from a deleted recipe), delete it first
        try {
            // Calculate total cost from ingredients to determine buying_price per unit
            const costResult = await client.query(`
        SELECT COALESCE(SUM(ri.quantity * COALESCE(i.buying_price, 0)), 0) as total_cost
        FROM recipe_ingredients ri
        JOIN items i ON ri.item_id = i.item_id
        WHERE ri.recipe_id = $1
      `, [recipe.recipe_id]);

            const totalCost = parseFloat(costResult.rows[0]?.total_cost || '0');
            const costPerUnit = isNaN(totalCost) ? 0 : totalCost; // outputQuantity is 1 by default

            console.log(`Recipe cost calculation - Total: ${totalCost}, Per Unit: ${costPerUnit}`);
            console.log(`Cost query result:`, costResult.rows[0]);
            console.log(`Will insert buying_price as: ${costPerUnit || 0}`);
            // First, check if an item with this recipe_code exists (from old deleted recipe)
            const existingItemResult = await client.query(
                'SELECT item_id FROM items WHERE item_code = $1 AND item_id != $2',
                [recipe_code, recipe.recipe_id]
            );

            if (existingItemResult.rows.length > 0) {
                // Delete the old item (orphaned from deleted recipe)
                await client.query('DELETE FROM items WHERE item_code = $1 AND item_id != $2',
                    [recipe_code, recipe.recipe_id]);
                console.log(`Deleted orphaned item with code ${recipe_code}`);
            }

            // Now insert or update the recipe item
            console.log(`Attempting to create inventory item with recipe_id: ${recipe.recipe_id}, code: ${recipe_code}, cost: ${costPerUnit}`);

            await client.query(`
        INSERT INTO items (
          item_id,
          item_code,
          barcode,
          item_name,
          category_id,
          unit,
          supplier_id,
          buying_price,
          selling_price,
          current_stock,
          reorder_level,
          description,
          active,
          created_at,
          updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, NULL, $7, $8, $9, $10, $11, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
        ON CONFLICT (item_id) DO UPDATE SET
          item_code = EXCLUDED.item_code,
          barcode = EXCLUDED.barcode,
          item_name = EXCLUDED.item_name,
          category_id = EXCLUDED.category_id,
          buying_price = EXCLUDED.buying_price,
          selling_price = EXCLUDED.selling_price,
          current_stock = EXCLUDED.current_stock,
          updated_at = CURRENT_TIMESTAMP
      `, [
                recipe.recipe_id,  // Use recipe_id as item_id (already UUID from database)
                recipe_code,
                recipe_code,  // 🔑 SET BARCODE TO RECIPE_CODE - This links recipe to item!
                name,
                category_id || null,
                'serving',  // Recipes are sold by serving
                costPerUnit || 0,  // buying_price (calculated from ingredients), default to 0 if null
                selling_price,
                availableServings || 0,
                0,  // reorder_level
                `Recipe: ${name}`
            ]);

            console.log(`✅ Successfully created inventory item for recipe ${name}`);
        } catch (itemError: any) {
            console.error('❌ Error creating inventory item for recipe:', itemError);
            throw new Error(`Failed to create inventory item: ${itemError.message}`);
        }

        await client.query('COMMIT');

        return successResponse(res, {
            message: 'Recipe created successfully',
            recipe
        }, 201);

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error creating recipe:', error);
        return errorResponse(res, 'Failed to create recipe', 500, error.message);
    } finally {
        client.release();
    }
});

// PATCH /api/recipes/:id
router.patch('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const id = req.params.id;
        const {
            name,
            description,
            selling_price,
            category_id,
            preparation_time,
            notes,
            is_active,
            ingredients
        } = req.body;

        await client.query('BEGIN');

        // Update recipe
        await client.query(`
      UPDATE recipes SET
        recipe_name = COALESCE($1, recipe_name),
        description = COALESCE($2, description),
        selling_price = COALESCE($3, selling_price),
        category_id = COALESCE($4, category_id),
        active = COALESCE($5, active),
        updated_at = CURRENT_TIMESTAMP
      WHERE recipe_id = $6
    `, [name, description, selling_price, category_id, is_active, id]);

        // If ingredients provided, replace them
        if (ingredients && Array.isArray(ingredients)) {
            // Delete old ingredients
            await client.query('DELETE FROM recipe_ingredients WHERE recipe_id = $1', [id]);

            // Insert new ingredients
            for (const ingredient of ingredients) {
                await client.query(`
          INSERT INTO recipe_ingredients (
            recipe_id,
            item_id,
            quantity,
            unit,
            created_at
          ) VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
        `, [
                    id,
                    ingredient.item_id,
                    ingredient.quantity,
                    ingredient.unit || 'unit'
                ]);
            }
        }

        // IMPORTANT: Recalculate cost and update the inventory item's buying_price
        // This ensures the buying price in stock matches the current recipe cost
        const costResult = await client.query(`
      SELECT COALESCE(SUM(ri.quantity * COALESCE(i.buying_price, 0)), 0) as total_cost
      FROM recipe_ingredients ri
      JOIN items i ON ri.item_id = i.item_id
      WHERE ri.recipe_id = $1
    `, [id]);

        const totalCost = parseFloat(costResult.rows[0]?.total_cost || '0');
        const costPerUnit = isNaN(totalCost) ? 0 : totalCost;

        console.log(`Recipe update - Recalculated cost: ${totalCost}, Per Unit: ${costPerUnit}`);

        // Update the inventory item's buying_price to match the new recipe cost
        await client.query(`
      UPDATE items 
      SET buying_price = $1,
          selling_price = COALESCE($2, selling_price),
          updated_at = CURRENT_TIMESTAMP
      WHERE item_id = $3
    `, [costPerUnit, selling_price, id]);

        console.log(`✅ Updated inventory item buying_price to ${costPerUnit}`);

        await client.query('COMMIT');

        return successResponse(res, { message: 'Recipe updated successfully' });

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error updating recipe:', error);
        return errorResponse(res, 'Failed to update recipe', 500, error.message);
    } finally {
        client.release();
    }
});

// DELETE /api/recipes/:id
router.delete('/:id', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        const id = req.params.id;

        await client.query('BEGIN');

        // Step 1: Get recipe info before deletion
        const recipeResult = await client.query(
            'SELECT recipe_code, recipe_name FROM recipes WHERE recipe_id = $1',
            [id]
        );

        if (recipeResult.rows.length === 0) {
            await client.query('ROLLBACK');
            return notFoundResponse(res, 'Recipe');
        }

        const recipeName = recipeResult.rows[0].recipe_name;

        // Step 2: Delete the finished product item from inventory (item_id = recipe_id)
        // This removes "avacado juice" from stock, but keeps raw ingredients (avacado, suger)
        const deleteItemsResult = await client.query(
            'DELETE FROM items WHERE item_id = $1 RETURNING item_id, item_code, item_name',
            [id]
        );

        if (deleteItemsResult.rows.length > 0) {
            console.log(`✅ Deleted finished product: ${deleteItemsResult.rows[0].item_name}`);
        }

        // Step 3: Delete recipe_ingredients links first (to avoid FK constraint issues)
        await client.query(
            'DELETE FROM recipe_ingredients WHERE recipe_id = $1',
            [id]
        );

        // Step 4: Delete the recipe itself
        await client.query(
            'DELETE FROM recipes WHERE recipe_id = $1',
            [id]
        );

        await client.query('COMMIT');

        console.log(`✅ Recipe deleted: ${recipeName}`);
        console.log(`ℹ️ Raw ingredients remain in inventory (avacado, suger, etc.)`);

        return successResponse(res, {
            message: 'Recipe deleted successfully. Raw ingredients kept in inventory.',
            recipe: recipeName,
            finishedProductDeleted: deleteItemsResult.rows.length > 0
        });

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Error deleting recipe:', error);
        return errorResponse(res, 'Failed to delete recipe', 500, error.message);
    } finally {
        client.release();
    }
});

// GET /api/recipes/:id/cost
router.get('/:id/cost', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const db = getDatabase();

        const result = await db.query(`
      SELECT 
        r.recipe_name as name,
        r.selling_price,
        SUM(ri.quantity * i.buying_price) as total_cost,
        r.selling_price - SUM(ri.quantity * i.buying_price) as profit,
        CASE 
          WHEN r.selling_price > 0 THEN
            ((r.selling_price - SUM(ri.quantity * i.buying_price)) / r.selling_price * 100)
          ELSE 0
        END as profit_margin_percent
      FROM recipes r
      JOIN recipe_ingredients ri ON r.recipe_id = ri.recipe_id
      JOIN items i ON ri.item_id = i.item_id
      WHERE r.recipe_id = $1
      GROUP BY r.recipe_id, r.recipe_name, r.selling_price
    `, [id]);

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Recipe');
        }

        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error calculating recipe cost:', error);
        return errorResponse(res, 'Failed to calculate cost', 500, error.message);
    }
});

// GET /api/recipes/:id/available-stock
router.get('/:id/available-stock', async (req: Request, res: Response) => {
    try {
        const id = req.params.id;
        const db = getDatabase();

        const result = await db.query(`
      SELECT 
        ri.item_id,
        i.item_name,
        i.current_stock as available,
        ri.quantity as needed_per_serving,
        ri.unit,
        FLOOR(i.current_stock / ri.quantity) as possible_servings
      FROM recipe_ingredients ri
      JOIN items i ON ri.item_id = i.item_id
      WHERE ri.recipe_id = $1
    `, [id]);

        if (result.rows.length === 0) {
            return successResponse(res, { available_servings: 0, ingredients: [] });
        }

        // Find minimum (bottleneck ingredient)
        const minServings = Math.min(...result.rows.map(row =>
            Math.floor(row.possible_servings)
        ));

        return successResponse(res, {
            available_servings: minServings,
            ingredients: result.rows
        });

    } catch (error: any) {
        console.error('Error calculating available stock:', error);
        return errorResponse(res, 'Failed to calculate stock', 500, error.message);
    }
});

// POST /api/recipes/sync-stock
router.post('/sync-stock', async (req: Request, res: Response) => {
    try {
        const updatedCount = await performRecipeStockSync();
        return successResponse(res, {
            message: `Successfully synchronized stock for ${updatedCount} recipes`,
            updated_count: updatedCount
        });
    } catch (error: any) {
        console.error('Error syncing recipe stock:', error);
        return errorResponse(res, 'Failed to sync recipe stock', 500, error.message);
    }
});

// POST /api/recipes/sync-costs
router.post('/sync-costs', async (req: Request, res: Response) => {
    try {
        const updatedCount = await performRecipeCostSync();
        return successResponse(res, {
            message: `Successfully synchronized costs for ${updatedCount} recipes`,
            updated_count: updatedCount
        });
    } catch (error: any) {
        console.error('Error syncing recipe costs:', error);
        return errorResponse(res, 'Failed to sync recipe costs', 500, error.message);
    }
});

export default router;
