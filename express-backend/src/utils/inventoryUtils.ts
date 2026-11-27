import { getDatabase } from '../config/database';

// Helper function: Update recipe buying prices when ingredient costs change
export async function updateRecipeCosts(itemId: string): Promise<void> {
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
