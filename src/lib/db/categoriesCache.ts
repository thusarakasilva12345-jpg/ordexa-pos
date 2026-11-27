/**
 * Categories Cache Store - Handles category caching in IndexedDB
 * 
 * This enables:
 * - Fast category listing without network
 * - Offline category selection
 */

import { getDatabase } from './offlineDb';

// Cached category structure
export interface CachedCategory {
    id: string;
    name: string;
    description?: string;
    itemCount: number;
    lastUpdated: string;
}

// Store categories in the metadata store (since we don't have a dedicated categories store)
const CATEGORIES_KEY = 'cached_categories';
const CATEGORIES_LAST_SYNC_KEY = 'categories_last_sync';

/**
 * Cache categories from API response
 */
export async function cacheCategories(categories: Array<{ id: string; name: string; description?: string; item_count?: number }>): Promise<void> {
    const db = await getDatabase();
    const now = new Date().toISOString();

    const cachedCategories: CachedCategory[] = categories.map(cat => ({
        id: cat.id,
        name: cat.name,
        description: cat.description,
        itemCount: cat.item_count || 0,
        lastUpdated: now,
    }));

    await db.put('metadata', {
        key: CATEGORIES_KEY,
        value: cachedCategories,
        updatedAt: now,
    });

    await db.put('metadata', {
        key: CATEGORIES_LAST_SYNC_KEY,
        value: now,
        updatedAt: now,
    });

    console.log(`📦 Cached ${categories.length} categories`);
}

/**
 * Get all cached categories
 */
export async function getCachedCategories(): Promise<CachedCategory[]> {
    const db = await getDatabase();
    const result = await db.get('metadata', CATEGORIES_KEY);
    return result?.value || [];
}

/**
 * Get a cached category by ID
 */
export async function getCachedCategoryById(categoryId: string): Promise<CachedCategory | undefined> {
    const categories = await getCachedCategories();
    return categories.find(cat => cat.id === categoryId);
}

/**
 * Get a cached category by name
 */
export async function getCachedCategoryByName(name: string): Promise<CachedCategory | undefined> {
    const categories = await getCachedCategories();
    return categories.find(cat => cat.name.toLowerCase() === name.toLowerCase());
}

/**
 * Clear categories cache
 */
export async function clearCategoriesCache(): Promise<void> {
    const db = await getDatabase();
    await db.delete('metadata', CATEGORIES_KEY);
    await db.delete('metadata', CATEGORIES_LAST_SYNC_KEY);
    console.log('🧹 Categories cache cleared');
}

/**
 * Check if categories cache is stale
 */
export async function isCategoriesCacheStale(maxAgeMinutes: number = 60): Promise<boolean> {
    const db = await getDatabase();
    const result = await db.get('metadata', CATEGORIES_LAST_SYNC_KEY);

    if (!result?.value) return true;

    const lastSync = new Date(result.value);
    const now = new Date();
    const diffMinutes = (now.getTime() - lastSync.getTime()) / (1000 * 60);

    return diffMinutes > maxAgeMinutes;
}

/**
 * Get categories cache stats
 */
export async function getCategoriesCacheStats(): Promise<{
    totalCategories: number;
    lastUpdated: string | null;
}> {
    const db = await getDatabase();
    const categories = await getCachedCategories();
    const lastSyncResult = await db.get('metadata', CATEGORIES_LAST_SYNC_KEY);

    return {
        totalCategories: categories.length,
        lastUpdated: lastSyncResult?.value || null,
    };
}
