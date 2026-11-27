import { getDatabase } from '../config/database';

const pool = getDatabase();

export async function performRecipeCostSync(): Promise<number> {
    const client = await pool.connect();

    try {
        console.log('🔄 Syncing recipe costs...');

        await client.query('BEGIN');

        // Get all active recipes
        const recipesResult = await pool.query(`
      SELECT recipe_id, recipe_name
      FROM recipes
      WHERE active = true
    `);

        let updatedCount = 0;

        for (const recipe of recipesResult.rows) {
            // Calculate total cost from ingredients
            const costResult = await pool.query(`
        SELECT COALESCE(SUM(ri.quantity * COALESCE(i.buying_price, 0)), 0) as total_cost
        FROM recipe_ingredients ri
        JOIN items i ON ri.item_id = i.item_id
        WHERE ri.recipe_id = $1
      `, [recipe.recipe_id]);

            const totalCost = parseFloat(costResult.rows[0]?.total_cost || '0');
            const costPerUnit = isNaN(totalCost) ? 0 : totalCost;

            // Update recipe item's buying_price
            await client.query(`
        UPDATE items
        SET buying_price = $1, updated_at = NOW()
        WHERE item_id = $2
      `, [costPerUnit, recipe.recipe_id]);

            console.log(`📊 ${recipe.recipe_name}: buying_price updated to Rs. ${costPerUnit.toFixed(2)}`);
            updatedCount++;
        }

        await client.query('COMMIT');

        console.log(`✅ Successfully updated costs for ${updatedCount} recipes`);

        return updatedCount;

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error syncing recipe costs:', error);
        throw error;
    } finally {
        client.release();
    }
}

export async function performRecipeStockSync(): Promise<number> {
    const client = await pool.connect();

    try {
        console.log('🔄 Syncing recipe stock levels (optimized)...');

        await client.query('BEGIN');

        // Single query to calculate all recipe stock levels at once
        const updateResult = await client.query(`
      WITH recipe_servings AS (
        SELECT 
          r.recipe_id,
          r.recipe_name,
          COALESCE(
            MIN(
              CASE 
                WHEN ri.quantity > 0 THEN FLOOR(i.current_stock / ri.quantity)
                ELSE 0
              END
            ),
            0
          ) as available_servings
        FROM recipes r
        LEFT JOIN recipe_ingredients ri ON r.recipe_id = ri.recipe_id
        LEFT JOIN items i ON ri.item_id = i.item_id
        WHERE r.active = true
        GROUP BY r.recipe_id, r.recipe_name
      )
      UPDATE items
      SET current_stock = rs.available_servings,
          updated_at = NOW()
      FROM recipe_servings rs
      WHERE items.item_id = rs.recipe_id
      RETURNING items.item_id, rs.recipe_name, rs.available_servings
    `);

        await client.query('COMMIT');

        const updatedCount = updateResult.rowCount || 0;

        if (updatedCount > 0) {
            console.log(`✅ Successfully updated stock for ${updatedCount} recipes in single query`);
        } else {
            console.log('ℹ️ No recipes to update');
        }

        return updatedCount;

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error syncing recipe stock:', error);
        throw error;
    } finally {
        client.release();
    }
}
