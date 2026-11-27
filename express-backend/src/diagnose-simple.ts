import { Client } from 'pg';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

async function diagnoseDiscounts() {
    const output: string[] = [];
    const log = (msg: string) => {
        console.log(msg);
        output.push(msg);
    };

    const client = new Client({
        host: process.env.DB_HOST,
        port: parseInt(process.env.DB_PORT || '5432'),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false
    });

    try {
        await client.connect();
        log('=== DISCOUNT DIAGNOSTIC ===');
        log('Connected to database');

        // Check items columns
        const itemsCols = await client.query(`
            SELECT column_name FROM information_schema.columns 
            WHERE table_name = 'items' 
            AND column_name LIKE 'discount%'
        `);
        log(`Items discount columns: ${itemsCols.rows.map(r => r.column_name).join(', ') || 'NONE'}`);

        // Check batches columns
        const batchCols = await client.query(`
            SELECT column_name FROM information_schema.columns 
            WHERE table_name = 'stock_batches' 
            AND column_name LIKE 'discount%'
        `);
        log(`Batches discount columns: ${batchCols.rows.map(r => r.column_name).join(', ') || 'NONE'}`);

        // Check items with discounts
        const discItems = await client.query(`
            SELECT COUNT(*) as cnt FROM items WHERE discount_percent > 0
        `);
        log(`Items with discounts: ${discItems.rows[0].cnt}`);

        // Try to set a test discount
        const testItem = await client.query(`SELECT item_id, item_name FROM items LIMIT 1`);
        if (testItem.rows.length > 0) {
            const id = testItem.rows[0].item_id;
            log(`Testing update on: ${testItem.rows[0].item_name}`);

            await client.query(`
                UPDATE items SET discount_percent = 20, discount_reason = 'TEST' 
                WHERE item_id = $1
            `, [id]);

            const verify = await client.query(`
                SELECT discount_percent, discount_reason FROM items WHERE item_id = $1
            `, [id]);

            log(`After update - discount_percent: ${verify.rows[0].discount_percent}, reason: ${verify.rows[0].discount_reason}`);

            if (verify.rows[0].discount_percent == 20) {
                log('SUCCESS: Discount saved correctly!');
            } else {
                log('FAILED: Discount not saved!');
            }
        }

        await client.end();

        // Write results to file
        fs.writeFileSync(path.resolve(__dirname, 'discount-diagnostic-result.txt'), output.join('\n'));
        log('Results saved to discount-diagnostic-result.txt');

    } catch (err: any) {
        log(`ERROR: ${err.message}`);
        await client.end();
    }
}

diagnoseDiscounts();
