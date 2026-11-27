import express, { Request, Response } from 'express';
import { getDatabase } from '../config/database';
import { successResponse, errorResponse, validationError, notFoundResponse } from '../utils/response';
import { authenticate } from '../middleware/auth';

const router = express.Router();
router.use(authenticate);

// GET /api/inventory/items/:id/parents - Get all parent items for a child item
router.get('/items/:id/parents', async (req: Request, res: Response) => {
    try {
        const childId = req.params.id;

        if (!childId) {
            return validationError(res, 'Child item ID is required');
        }

        const db = getDatabase();
        const result = await db.query(
            `SELECT 
        pc.id as link_id,
        i.item_id as parent_id,
        i.item_code as parent_code,
        i.item_name as parent_name,
        i.package_size,
        i.current_stock,
        c.name as category_name,
        pc.created_at as linked_at
       FROM parent_child_items pc
       JOIN items i ON i.item_id = pc.parent_item_id
       JOIN categories c ON c.id = i.category_id
       WHERE pc.child_item_id = $1
       ORDER BY i.package_size, i.item_name`,
            [childId]
        );

        console.log(`✅ Found ${result.rows.length} parent(s) for child ${childId}`);

        return successResponse(res, {
            child_item_id: childId,
            parents: result.rows
        });

    } catch (error: any) {
        console.error('Error getting parents:', error);
        return errorResponse(res, 'Failed to get parent items', 500, error.message);
    }
});

// GET /api/inventory/items/:id/children - Get all child items for a parent item
router.get('/items/:id/children', async (req: Request, res: Response) => {
    try {
        const parentId = req.params.id;

        if (!parentId) {
            return validationError(res, 'Parent item ID is required');
        }

        const db = getDatabase();
        const result = await db.query(
            `SELECT 
        pc.id as link_id,
        i.item_id as child_id,
        i.item_code as child_code,
        i.item_name as child_name,
        i.current_stock,
        c.name as category_name,
        pc.created_at as linked_at,
        (SELECT COUNT(*) FROM parent_child_items WHERE child_item_id = i.item_id) as total_parents
       FROM parent_child_items pc
       JOIN items i ON i.item_id = pc.child_item_id
       JOIN categories c ON c.id = i.category_id
       WHERE pc.parent_item_id = $1
       ORDER BY i.item_name`,
            [parentId]
        );

        console.log(`✅ Found ${result.rows.length} child(ren) for parent ${parentId}`);

        return successResponse(res, {
            parent_item_id: parentId,
            children: result.rows
        });

    } catch (error: any) {
        console.error('Error getting children:', error);
        return errorResponse(res, 'Failed to get child items', 500, error.message);
    }
});

// POST /api/inventory/items/:parentId/link-child - Link a child item to a parent item
router.post('/items/:parentId/link-child', async (req: Request, res: Response) => {
    try {
        const parentId = req.params.parentId;
        const { child_item_id } = req.body;

        if (!parentId || !child_item_id) {
            return validationError(res, 'Parent ID and child_item_id are required');
        }

        if (parentId === child_item_id) {
            return validationError(res, 'An item cannot be its own parent');
        }

        const db = getDatabase();
        const client = await db.connect();

        try {
            await client.query('BEGIN');

            // Check if both items exist
            const parentCheck = await client.query('SELECT item_name FROM items WHERE item_id = $1', [parentId]);
            const childCheck = await client.query('SELECT item_name FROM items WHERE item_id = $1', [child_item_id]);

            if (parentCheck.rows.length === 0) {
                await client.query('ROLLBACK');
                return notFoundResponse(res, 'Parent item not found');
            }

            if (childCheck.rows.length === 0) {
                await client.query('ROLLBACK');
                return notFoundResponse(res, 'Child item not found');
            }

            // Check if link already exists
            const existingLink = await client.query(
                'SELECT id FROM parent_child_items WHERE parent_item_id = $1 AND child_item_id = $2',
                [parentId, child_item_id]
            );

            if (existingLink.rows.length > 0) {
                await client.query('ROLLBACK');
                return errorResponse(res,
                    `Link already exists between "${parentCheck.rows[0].item_name}" and "${childCheck.rows[0].item_name}"`,
                    409
                );
            }

            // Create the link
            const result = await client.query(
                `INSERT INTO parent_child_items (parent_item_id, child_item_id)
         VALUES ($1, $2)
         RETURNING id, created_at`,
                [parentId, child_item_id]
            );

            await client.query('COMMIT');

            console.log(`✅ Linked parent "${parentCheck.rows[0].item_name}" to child "${childCheck.rows[0].item_name}"`);

            return successResponse(res, {
                message: `Successfully linked "${parentCheck.rows[0].item_name}" to "${childCheck.rows[0].item_name}"`,
                link_id: result.rows[0].id,
                parent_id: parentId,
                child_id: child_item_id,
                created_at: result.rows[0].created_at
            });

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }

    } catch (error: any) {
        console.error('Error linking child:', error);
        return errorResponse(res, 'Failed to link child item', 500, error.message);
    }
});

// DELETE /api/inventory/items/:parentId/unlink-child/:childId - Unlink a child from a parent
router.delete('/items/:parentId/unlink-child/:childId', async (req: Request, res: Response) => {
    try {
        const parentId = req.params.parentId;
        const childId = req.params.childId;

        if (!parentId || !childId) {
            return validationError(res, 'Parent ID and Child ID are required');
        }

        const db = getDatabase();
        const client = await db.connect();

        try {
            await client.query('BEGIN');

            // Check if link exists
            const linkCheck = await client.query(
                `SELECT pc.id, p.item_name as parent_name, c.item_name as child_name
         FROM parent_child_items pc
         JOIN items p ON p.item_id = pc.parent_item_id
         JOIN items c ON c.item_id = pc.child_item_id
         WHERE pc.parent_item_id = $1 AND pc.child_item_id = $2`,
                [parentId, childId]
            );

            if (linkCheck.rows.length === 0) {
                await client.query('ROLLBACK');
                return notFoundResponse(res, 'Link not found between these items');
            }

            const link = linkCheck.rows[0];

            // Check how many parents the child has
            const parentCount = await client.query(
                'SELECT COUNT(*) as count FROM parent_child_items WHERE child_item_id = $1',
                [childId]
            );
            const totalParents = parseInt(parentCount.rows[0].count);
            const isLastParent = totalParents === 1;

            // Delete the link (database trigger will auto-delete child if it's orphaned)
            await client.query(
                'DELETE FROM parent_child_items WHERE parent_item_id = $1 AND child_item_id = $2',
                [parentId, childId]
            );

            await client.query('COMMIT');

            const message = isLastParent
                ? `Unlinked "${link.parent_name}" from "${link.child_name}". Child item was automatically deleted (it was orphaned).`
                : `Unlinked "${link.parent_name}" from "${link.child_name}". Child still has ${totalParents - 1} other parent(s).`;

            console.log(`✅ ${message}`);

            return successResponse(res, {
                message,
                was_last_parent: isLastParent,
                remaining_parents: isLastParent ? 0 : totalParents - 1
            });

        } catch (error) {
            await client.query('ROLLBACK');
            throw error;
        } finally {
            client.release();
        }

    } catch (error: any) {
        console.error('Error unlinking child:', error);
        return errorResponse(res, 'Failed to unlink child item', 500, error.message);
    }
});

// GET /api/inventory/parent-child-relationships - Get all parent-child relationships
router.get('/parent-child-relationships', async (req: Request, res: Response) => {
    try {
        const db = getDatabase();
        const result = await db.query(
            `SELECT 
        pc.id as link_id,
        pc.parent_item_id,
        p.item_code as parent_code,
        p.item_name as parent_name,
        p.package_size as parent_package_size,
        pc.child_item_id,
        c.item_code as child_code,
        c.item_name as child_name,
        pc.created_at as linked_at,
        (SELECT COUNT(*) FROM parent_child_items WHERE child_item_id = c.item_id) as total_parents_for_child
       FROM parent_child_items pc
       JOIN items p ON p.item_id = pc.parent_item_id
       JOIN items c ON c.item_id = pc.child_item_id
       ORDER BY c.item_name, p.package_size`
        );

        console.log(`✅ Found ${result.rows.length} parent-child relationships`);

        return successResponse(res, {
            total: result.rows.length,
            relationships: result.rows
        });

    } catch (error: any) {
        console.error('Error getting relationships:', error);
        return errorResponse(res, 'Failed to get parent-child relationships', 500, error.message);
    }
});

export default router;
