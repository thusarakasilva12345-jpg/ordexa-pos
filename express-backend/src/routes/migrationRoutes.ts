import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/migrate/customers - Run database migration for customers table
router.get('/customers', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        await client.query('BEGIN');

        console.log('Creating customers table...');

        // Create customers table
        await client.query(`
      CREATE TABLE IF NOT EXISTS customers (
        id SERIAL PRIMARY KEY,
        name VARCHAR(100),
        phone VARCHAR(20),
        notes TEXT,
        created_at TIMESTAMP DEFAULT NOW()
      )
    `);

        console.log('Adding customer_id to transactions table...');

        // Add customer_id to transactions table
        await client.query(`
      ALTER TABLE transactions ADD COLUMN IF NOT EXISTS customer_id INTEGER REFERENCES customers(id)
    `);

        console.log('Creating indexes...');

        // Create indexes
        await client.query(`
      CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone)
    `);

        await client.query(`
      CREATE INDEX IF NOT EXISTS idx_customers_name ON customers(name)
    `);

        await client.query('COMMIT');

        console.log('✅ Customer migration completed successfully');

        return successResponse(res, {
            message: 'Customer migration completed successfully',
            tables_created: ['customers'],
            columns_added: ['transactions.customer_id'],
            indexes_created: ['idx_customers_phone', 'idx_customers_name']
        });

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('Migration failed:', error);
        return errorResponse(res, error.message || 'Migration failed', 500);
    } finally {
        client.release();
    }
});

// GET /api/migrate/restrictions - Migration endpoint to add restriction columns
router.get('/restrictions', async (req: Request, res: Response) => {
    const db = getDatabase();
    const client = await db.connect();

    try {
        console.log('🔄 Starting migration: add restriction columns...');

        await client.query('BEGIN');

        // Add restriction columns
        await client.query(`
      ALTER TABLE items 
      ADD COLUMN IF NOT EXISTS restrict_from_buying BOOLEAN DEFAULT false,
      ADD COLUMN IF NOT EXISTS restrict_from_selling BOOLEAN DEFAULT false
    `);

        console.log('✅ Added restrict_from_buying and restrict_from_selling columns');

        // Create indexes for better performance
        await client.query(`
      CREATE INDEX IF NOT EXISTS idx_items_buying_restriction 
      ON items(restrict_from_buying) 
      WHERE restrict_from_buying = false
    `);

        console.log('✅ Created index for buying restriction');

        await client.query(`
      CREATE INDEX IF NOT EXISTS idx_items_selling_restriction 
      ON items(restrict_from_selling) 
      WHERE restrict_from_selling = false
    `);

        console.log('✅ Created index for selling restriction');

        await client.query('COMMIT');

        console.log('✅ Migration completed successfully!');

        return successResponse(res, {
            success: true,
            message: 'Migration completed successfully',
            details: {
                columns_added: ['restrict_from_buying', 'restrict_from_selling'],
                indexes_created: ['idx_items_buying_restriction', 'idx_items_selling_restriction']
            }
        });

    } catch (error: any) {
        await client.query('ROLLBACK');
        console.error('❌ Migration failed:', error);
        return errorResponse(res, 'Migration failed', 500, error.message);
    } finally {
        client.release();
    }
});

export default router;
