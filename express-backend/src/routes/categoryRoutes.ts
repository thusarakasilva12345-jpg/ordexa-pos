import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/categories
router.get('/', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const type = req.query.type as string;

        const db = getDatabase();

        let query = `
      SELECT 
        id,
        name,
        type,
        description,
        is_default,
        created_at,
        updated_at,
        (
          SELECT COUNT(*)
          FROM items
          WHERE items.category_id = categories.id
          AND items.tenant_id = $1
        ) as item_count
      FROM categories
      WHERE tenant_id = $1
    `;

        const params: any[] = [user.tenant_id];

        if (type && ['product', 'expense', 'ledger', 'item'].includes(type)) {
            // Handle backward compatibility: 'item' is old name for 'product'
            if (type === 'product') {
                query += ` AND (type = $2 OR type = 'item')`;
                params.push(type);
            } else {
                query += ' AND type = $2';
                params.push(type);
            }
        }

        query += ' ORDER BY name ASC';

        const result = await db.query(query, params);

        return successResponse(res, result.rows);

    } catch (error: any) {
        console.error('Error fetching categories:', error);
        return errorResponse(res, 'Failed to fetch categories', 500, error.message);
    }
});

// GET /api/categories/:id
router.get('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Category ID is required');
        }

        const db = getDatabase();

        const result = await db.query(
            `SELECT 
        id,
        name,
        type,
        description,
        is_default,
        created_at,
        updated_at,
        (
          SELECT COUNT(*)
          FROM items
          WHERE items.category_id = categories.id
          AND items.tenant_id = $2
        ) as item_count
      FROM categories 
      WHERE id = $1 AND tenant_id = $2`,
            [id, user.tenant_id]
        );

        if (result.rows.length === 0) {
            return notFoundResponse(res, 'Category');
        }

        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error fetching category:', error);
        return errorResponse(res, 'Failed to fetch category', 500, error.message);
    }
});

// POST /api/categories
router.post('/', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const { name, type, description } = req.body;

        // Validation
        if (!name || !name.trim()) {
            return validationError(res, 'Category name is required');
        }

        // Accept 'item' for backward compatibility (normalize to 'product')
        if (!type || !['product', 'expense', 'item'].includes(type)) {
            return validationError(res, 'Category type must be "product", "expense", or "item"');
        }
        const normalizedType = type === 'item' ? 'product' : type;

        const db = getDatabase();

        // Check for duplicate name WITHIN THIS TENANT
        const existing = await db.query(
            'SELECT id FROM categories WHERE LOWER(name) = LOWER($1) AND tenant_id = $2',
            [name.trim(), user.tenant_id]
        );

        if (existing.rows.length > 0) {
            return errorResponse(res, 'A category with this name already exists', 400);
        }

        const result = await db.query(
            `INSERT INTO categories (name, type, description, is_default, tenant_id)
       VALUES ($1, $2, $3, false, $4)
       RETURNING id, name, type, description, is_default, created_at, updated_at`,
            [name.trim(), normalizedType, description?.trim() || null, user.tenant_id]
        );

        return successResponse(res, result.rows[0], 201);

    } catch (error: any) {
        console.error('Error creating category:', error);

        // Handle unique constraint violation
        if (error.code === '23505') {
            return errorResponse(res, 'A category with this name already exists', 400);
        }

        return errorResponse(res, 'Failed to create category', 500, error.message);
    }
});

// PUT /api/categories/:id
router.put('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Category ID is required');
        }

        const { name, description } = req.body;

        // Validation
        if (!name || !name.trim()) {
            return validationError(res, 'Category name is required');
        }

        const db = getDatabase();

        // Check if category exists AND belongs to this tenant
        const existing = await db.query(
            'SELECT id, is_default FROM categories WHERE id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );

        if (existing.rows.length === 0) {
            return notFoundResponse(res, 'Category');
        }

        // Check for duplicate name (excluding current category, within tenant)
        const duplicate = await db.query(
            'SELECT id FROM categories WHERE LOWER(name) = LOWER($1) AND id != $2 AND tenant_id = $3',
            [name.trim(), id, user.tenant_id]
        );

        if (duplicate.rows.length > 0) {
            return errorResponse(res, 'A category with this name already exists', 400);
        }

        const result = await db.query(
            `UPDATE categories 
       SET name = $1, description = $2, updated_at = NOW()
       WHERE id = $3 AND tenant_id = $4
       RETURNING id, name, type, description, is_default, created_at, updated_at`,
            [name.trim(), description?.trim() || null, id, user.tenant_id]
        );

        return successResponse(res, result.rows[0]);

    } catch (error: any) {
        console.error('Error updating category:', error);

        if (error.code === '23505') {
            return errorResponse(res, 'A category with this name already exists', 400);
        }

        return errorResponse(res, 'Failed to update category', 500, error.message);
    }
});

// DELETE /api/categories/:id
router.delete('/:id', async (req: Request, res: Response) => {
    try {
        const user = req.user!;
        const id = req.params.id;

        if (!id) {
            return validationError(res, 'Category ID is required');
        }

        const db = getDatabase();

        // Check if category exists, is not default, AND belongs to this tenant
        const category = await db.query(
            'SELECT id, name, is_default FROM categories WHERE id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );

        if (category.rows.length === 0) {
            return notFoundResponse(res, 'Category');
        }

        if (category.rows[0].is_default) {
            return errorResponse(res, 'Cannot delete default category', 400);
        }

        // Check if category has items (within this tenant)
        const itemCount = await db.query(
            'SELECT COUNT(*) as count FROM items WHERE category_id = $1 AND tenant_id = $2',
            [id, user.tenant_id]
        );

        if (parseInt(itemCount.rows[0].count) > 0) {
            return errorResponse(
                res,
                'Cannot delete category with items',
                400,
                `This category has ${itemCount.rows[0].count} item(s). Please reassign or delete them first.`
            );
        }

        await db.query('DELETE FROM categories WHERE id = $1 AND tenant_id = $2', [id, user.tenant_id]);

        return successResponse(res, { message: 'Category deleted successfully' });

    } catch (error: any) {
        console.error('Error deleting category:', error);
        return errorResponse(res, 'Failed to delete category', 500, error.message);
    }
});

export default router;
