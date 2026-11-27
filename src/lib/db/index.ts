/**
 * Database Module Index
 * 
 * Central export for all IndexedDB functionality.
 */

// Core database
export {
    initDatabase,
    getDatabase,
    generateLocalId,
    closeDatabase,
    type PendingTransaction,
    type CachedItem,
    type CachedCustomer,
    type SyncQueueItem,
    type TransactionSyncStatus,
} from './offlineDb';

// Transaction store
export {
    createPendingTransaction,
    getPendingTransactions,
    getTransactionsToSync,
    updateTransactionStatus,
    markTransactionSynced,
    getSyncedTransactions,
    getTransactionByLocalId,
    getTransactionByServerCode,
    getPendingTransactionCount,
    deletePendingTransaction,
    getFailedTransactions,
    retryFailedTransaction,
    getTodaysTransactions,
} from './transactionStore';

// Items cache
export {
    cacheItems,
    getAllCachedItems,
    getCachedItems,
    searchCachedItems,
    getItemByBarcode,
    getItemByCode,
    getItemById,
    getItemsByCategory,
    incrementItemClickCount,
    updateItemStock,
    clearItemsCache,
    getItemsCacheStats,
    isCacheStale,
    cachedItemToSearchResult,
} from './itemsCache';

// Transactions cache
export {
    cacheTransactions,
    getCachedTransactions,
    getCachedTransactionById,
    getCachedTransactionsByDate,
    getTodaysCachedTransactions,
    getCachedTransactionSummary,
    clearTransactionsCache,
    getTransactionCacheStats,
    type CachedTransaction,
} from './transactionsCache';

// Categories cache
export {
    cacheCategories,
    getCachedCategories,
    getCachedCategoryById,
    getCachedCategoryByName,
    clearCategoriesCache,
    isCategoriesCacheStale,
    getCategoriesCacheStats,
    type CachedCategory,
} from './categoriesCache';
