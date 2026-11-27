import { Pool, PoolClient } from 'pg';

/**
 * Consume stock using FIFO (First In, First Out) logic based on batch expiry dates
 * This function deducts stock from the oldest batches first
 */
export async function consumeStockFIFO(
    client: PoolClient | Pool,
    itemId: string,
    quantityToConsume: number,
    transactionId?: string
): Promise<{
    success: boolean;
    consumed: Array<{ batchId: number; batchCode: string; quantity: number }>;
    remainingNeeded: number;
    error?: string;
}> {
    try {
        // Check if stock_batches table exists
        const tableCheckResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'stock_batches'
      ) as table_exists
    `);

        if (!tableCheckResult.rows[0].table_exists) {
            // Table doesn't exist - skip batch consumption
            console.log('ℹ️ stock_batches table not found - skipping FIFO consumption');
            return {
                success: true,
                consumed: [],
                remainingNeeded: 0
            };
        }

        // Get active batches for this item, ordered by expiry date (FIFO)
        const batchesResult = await client.query(
            `SELECT id, batch_code, quantity_remaining, expiry_date
       FROM stock_batches
       WHERE item_id = $1 
         AND status = 'Active' 
         AND quantity_remaining > 0
       ORDER BY expiry_date ASC, created_at ASC
       FOR UPDATE`, // Lock rows for update
            [itemId]
        );

        if (batchesResult.rows.length === 0) {
            return {
                success: false,
                consumed: [],
                remainingNeeded: quantityToConsume,
                error: 'No active batches available for this item'
            };
        }

        const batches = batchesResult.rows;
        let remainingToConsume = quantityToConsume;
        const consumedBatches: Array<{ batchId: number; batchCode: string; quantity: number }> = [];

        // Consume from batches in FIFO order
        for (const batch of batches) {
            if (remainingToConsume <= 0) break;

            const availableInBatch = parseFloat(batch.quantity_remaining);
            const consumeFromThisBatch = Math.min(remainingToConsume, availableInBatch);
            const newRemaining = availableInBatch - consumeFromThisBatch;

            // Update batch quantity
            await client.query(
                `UPDATE stock_batches 
         SET quantity_remaining = $1::numeric,
             status = CASE 
               WHEN $1::numeric <= 0 THEN 'Consumed'
               ELSE status
             END,
             updated_at = NOW()
         WHERE id = $2`,
                [newRemaining, batch.id]
            );

            // Log the consumption in batch_consumption_log (if table exists)
            try {
                await client.query(
                    `INSERT INTO batch_consumption_log (
            batch_id,
            transaction_id,
            quantity_consumed,
            consumed_at
          ) VALUES ($1, $2, $3, NOW())`,
                    [batch.id, transactionId || null, consumeFromThisBatch]
                );
            } catch (logError) {
                // Table might not exist yet, that's ok - just log to console
                console.log('Batch consumption logged (no table):', {
                    batchId: batch.id,
                    quantity: consumeFromThisBatch
                });
            }

            consumedBatches.push({
                batchId: batch.id,
                batchCode: batch.batch_code,
                quantity: consumeFromThisBatch
            });

            remainingToConsume -= consumeFromThisBatch;
        }

        // Check if we consumed all requested quantity
        if (remainingToConsume > 0) {
            return {
                success: false,
                consumed: consumedBatches,
                remainingNeeded: remainingToConsume,
                error: `Insufficient stock in batches. Still need ${remainingToConsume} units.`
            };
        }

        return {
            success: true,
            consumed: consumedBatches,
            remainingNeeded: 0
        };
    } catch (error) {
        console.error('Error in consumeStockFIFO:', error);
        return {
            success: false,
            consumed: [],
            remainingNeeded: quantityToConsume,
            error: error instanceof Error ? error.message : 'Unknown error in FIFO consumption'
        };
    }
}

/**
 * Add stock to a new batch (used when purchasing)
 */
export async function addStockBatch(
    client: PoolClient | Pool,
    params: {
        itemId: string;
        quantity: number;
        expiryDate: string;
        costPrice?: number;
        supplierId?: string;
        transactionId?: string;
        batchCode?: string;
        notes?: string;
    }
): Promise<{
    success: boolean;
    batchId?: number;
    batchCode?: string;
    error?: string;
}> {
    try {
        // Check if stock_batches table exists
        const tableCheckResult = await client.query(`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_name = 'stock_batches'
      ) as table_exists
    `);

        if (!tableCheckResult.rows[0].table_exists) {
            // Table doesn't exist - silently skip batch creation
            console.log('ℹ️ stock_batches table not found - skipping batch creation');
            return {
                success: true,
                batchCode: 'NOBATCH'
            };
        }

        // Generate batch code if not provided
        let batchCode = params.batchCode;
        if (!batchCode) {
            const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
            const randomSuffix = Math.floor(Math.random() * 1000).toString().padStart(3, '0');
            batchCode = `B-${dateStr}-${randomSuffix}`;
        }

        const result = await client.query(
            `INSERT INTO stock_batches (
        item_id,
        batch_code,
        batch_number,
        quantity,
        quantity_remaining,
        expiry_date,
        unit_cost,
        status,
        supplier_id,
        transaction_id,
        notes
      ) VALUES ($1, $2, $2, $3, $4, $5, $6, $7, $8, $9, $10)
      RETURNING id, batch_code`,
            [
                params.itemId,
                batchCode,
                params.quantity,
                params.quantity,
                params.expiryDate,
                params.costPrice || null,
                'Active',
                params.supplierId || null,
                params.transactionId || null,
                params.notes || null
            ]
        );

        return {
            success: true,
            batchId: result.rows[0].id,
            batchCode: result.rows[0].batch_code
        };
    } catch (error) {
        console.error('Error adding stock batch:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error adding batch'
        };
    }
}
