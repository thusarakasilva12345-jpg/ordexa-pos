/**
 * Items Cache Store - Handles product catalog caching in IndexedDB
 * 
 * This enables:
 * - Fast item search without network
 * - Offline item selection
 * - Quick barcode lookup
 */

import { getDatabase, CachedItem } from './offlineDb';
import { ItemSearchResult } from '../itemsApi';

/**
 * Cache items from API response
 */
export async function cacheItems(items: ItemSearchResult[]): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('itemsCache', 'readwrite');
    const store = tx.objectStore('itemsCache');

    const now = new Date().toISOString();

    for (const item of items) {
        const cachedItem: CachedItem = {
            itemId: item.itemId,
            itemCode: item.itemCode,
            barcode: item.barcode,
            itemName: item.itemName,
            categoryId: item.categoryId,
            categoryName: item.categoryName,
            unit: item.unit,
            sellingPrice: Number(item.sellingPrice),
            costPrice: Number(item.costPrice || 0),
            currentStock: Number(item.currentStock),
            reorderLevel: Number(item.reorderLevel || 0),
            scoopPrice: item.scoopPrice ? Number(item.scoopPrice) : undefined,
            containerPrice: item.containerPrice ? Number(item.containerPrice) : undefined,
            canSellByScoop: Boolean(item.canSellByScoop),
            canSellDirect: Boolean(item.canSellDirect),
            hasActiveDiscount: Boolean(item.hasActiveDiscount),
            discountPercent: item.discountPercent,
            discountedPrice: item.discountedPrice,
            discountReason: item.discountReason,
            lastUpdated: now,
            clickCount: item.clickCount || 0,
        };

        await store.put(cachedItem);
    }

    await tx.done;
    console.log(`📦 Cached ${items.length} items`);
}

/**
 * Get all cached items
 */
export async function getAllCachedItems(): Promise<CachedItem[]> {
    const db = await getDatabase();
    return db.getAll('itemsCache');
}

/**
 * Get cached items with pagination
 */
export async function getCachedItems(
    page: number = 1,
    limit: number = 20
): Promise<{ items: CachedItem[]; hasMore: boolean }> {
    const db = await getDatabase();
    const all = await db.getAllFromIndex('itemsCache', 'by-clickCount');

    // Sort by click count descending (most popular first)
    const sorted = all.sort((a, b) => (b.clickCount || 0) - (a.clickCount || 0));

    const offset = (page - 1) * limit;
    const items = sorted.slice(offset, offset + limit);

    return {
        items,
        hasMore: offset + limit < sorted.length,
    };
}

/**
 * Search cached items by name, code, or barcode
 */
export async function searchCachedItems(query: string): Promise<CachedItem[]> {
    const db = await getDatabase();
    const all = await db.getAll('itemsCache');

    const normalizedQuery = query.toLowerCase().trim();

    // Score-based search for better results
    const scored = all.map(item => {
        let score = 0;
        const name = item.itemName.toLowerCase();
        const code = item.itemCode.toLowerCase();
        const barcode = (item.barcode || '').toLowerCase();

        // Exact matches get highest score
        if (code === normalizedQuery) score += 100;
        if (barcode === normalizedQuery) score += 100;

        // Starts with gets high score
        if (name.startsWith(normalizedQuery)) score += 50;
        if (code.startsWith(normalizedQuery)) score += 50;

        // Contains gets medium score
        if (name.includes(normalizedQuery)) score += 20;
        if (code.includes(normalizedQuery)) score += 15;
        if (barcode.includes(normalizedQuery)) score += 10;

        return { item, score };
    });

    // Filter items with any match and sort by score
    return scored
        .filter(s => s.score > 0)
        .sort((a, b) => b.score - a.score)
        .map(s => s.item)
        .slice(0, 50); // Limit results
}

/**
 * Get item by barcode (fast lookup)
 */
export async function getItemByBarcode(barcode: string): Promise<CachedItem | undefined> {
    const db = await getDatabase();
    return db.getFromIndex('itemsCache', 'by-barcode', barcode);
}

/**
 * Get item by code
 */
export async function getItemByCode(itemCode: string): Promise<CachedItem | undefined> {
    const db = await getDatabase();
    return db.getFromIndex('itemsCache', 'by-itemCode', itemCode);
}

/**
 * Get item by ID
 */
export async function getItemById(itemId: string): Promise<CachedItem | undefined> {
    const db = await getDatabase();
    return db.get('itemsCache', itemId);
}

/**
 * Get items by category
 */
export async function getItemsByCategory(categoryId: string): Promise<CachedItem[]> {
    const db = await getDatabase();
    return db.getAllFromIndex('itemsCache', 'by-categoryId', categoryId);
}

/**
 * Update item click count (for popularity)
 */
export async function incrementItemClickCount(itemId: string): Promise<void> {
    const db = await getDatabase();
    const item = await db.get('itemsCache', itemId);

    if (item) {
        item.clickCount = (item.clickCount || 0) + 1;
        await db.put('itemsCache', item);
    }
}

/**
 * Update item stock locally (for cart deduction before sync)
 */
export async function updateItemStock(itemId: string, newStock: number): Promise<void> {
    const db = await getDatabase();
    const item = await db.get('itemsCache', itemId);

    if (item) {
        item.currentStock = newStock;
        item.lastUpdated = new Date().toISOString();
        await db.put('itemsCache', item);
    }
}

/**
 * Clear all cached items
 */
export async function clearItemsCache(): Promise<void> {
    const db = await getDatabase();
    await db.clear('itemsCache');
    console.log('🧹 Items cache cleared');
}

/**
 * Get cache statistics
 */
export async function getItemsCacheStats(): Promise<{
    totalItems: number;
    lastUpdated: string | null;
    categoryCounts: Record<string, number>;
}> {
    const db = await getDatabase();
    const all = await db.getAll('itemsCache');

    const categoryCounts: Record<string, number> = {};
    let lastUpdated: string | null = null;

    for (const item of all) {
        categoryCounts[item.categoryName] = (categoryCounts[item.categoryName] || 0) + 1;

        if (!lastUpdated || item.lastUpdated > lastUpdated) {
            lastUpdated = item.lastUpdated;
        }
    }

    return {
        totalItems: all.length,
        lastUpdated,
        categoryCounts,
    };
}

/**
 * Check if cache needs refresh (older than X minutes)
 */
export async function isCacheStale(maxAgeMinutes: number = 30): Promise<boolean> {
    const stats = await getItemsCacheStats();

    if (!stats.lastUpdated) return true;

    const lastUpdate = new Date(stats.lastUpdated);
    const now = new Date();
    const diffMinutes = (now.getTime() - lastUpdate.getTime()) / (1000 * 60);

    return diffMinutes > maxAgeMinutes;
}

/**
 * Convert CachedItem back to ItemSearchResult format
 * (for compatibility with existing UI components)
 */
export function cachedItemToSearchResult(item: CachedItem): ItemSearchResult {
    return {
        itemId: item.itemId,
        itemCode: item.itemCode,
        barcode: item.barcode,
        itemName: item.itemName,
        categoryId: item.categoryId,
        categoryName: item.categoryName,
        unit: item.unit,
        sellingPrice: item.sellingPrice,
        costPrice: item.costPrice,
        currentStock: item.currentStock,
        reorderLevel: item.reorderLevel,
        scoopPrice: item.scoopPrice,
        containerPrice: item.containerPrice,
        canSellByScoop: item.canSellByScoop,
        canSellDirect: item.canSellDirect,
        hasActiveDiscount: item.hasActiveDiscount,
        discountPercent: item.discountPercent,
        discountedPrice: item.discountedPrice,
        discountReason: item.discountReason,
        clickCount: item.clickCount,
    };
}
