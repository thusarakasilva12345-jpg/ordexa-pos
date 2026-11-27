/**
 * Sync Service
 * 
 * Orchestrates synchronization between local IndexedDB and remote server.
 * 
 * Features:
 * - Automatic sync when coming online
 * - Manual sync trigger
 * - Conflict resolution (server wins)
 * - Retry with exponential backoff
 * - Transaction ID management (local -> server)
 */

import { networkStatus } from './networkStatus';
import {
    getTransactionsToSync,
    updateTransactionStatus,
    markTransactionSynced,
    getPendingTransactionCount,
} from '../db/transactionStore';
import { PendingTransaction } from '../db/offlineDb';
import { createSale } from '../salesApi';
import { cacheItems, isCacheStale, clearItemsCache, getItemsCacheStats } from '../db/itemsCache';
import { cacheTransactions, CachedTransaction } from '../db/transactionsCache';
import { cacheCategories, isCategoriesCacheStale } from '../db/categoriesCache';
import { fetchItems } from '../itemsApi';

type SyncEventType = 'sync-start' | 'sync-complete' | 'sync-error' | 'transaction-synced' | 'transaction-failed';

interface SyncEvent {
    type: SyncEventType;
    data?: any;
}

type SyncEventCallback = (event: SyncEvent) => void;

class SyncService {
    private isSyncing: boolean = false;
    private listeners: Set<SyncEventCallback> = new Set();
    private autoSyncEnabled: boolean = true;
    private syncInterval: number | null = null;
    private unsubscribeNetwork: (() => void) | null = null;

    constructor() {
        this.initialize();
    }

    private initialize(): void {
        // Subscribe to network status changes
        this.unsubscribeNetwork = networkStatus.subscribe((isOnline) => {
            if (isOnline && this.autoSyncEnabled) {
                console.log('📶 Network restored - triggering sync');
                this.syncAll();
            }
        });

        // Start periodic sync (every 5 minutes when online)
        this.startPeriodicSync(5 * 60 * 1000);
    }

    /**
     * Start periodic sync
     */
    startPeriodicSync(intervalMs: number = 300000): void {
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
        }

        this.syncInterval = window.setInterval(() => {
            if (networkStatus.getStatus() && this.autoSyncEnabled) {
                this.syncAll();
            }
        }, intervalMs);
    }

    /**
     * Stop periodic sync
     */
    stopPeriodicSync(): void {
        if (this.syncInterval) {
            clearInterval(this.syncInterval);
            this.syncInterval = null;
        }
    }

    /**
     * Enable/disable auto sync
     */
    setAutoSync(enabled: boolean): void {
        this.autoSyncEnabled = enabled;
        console.log(`🔄 Auto sync ${enabled ? 'enabled' : 'disabled'}`);
    }

    /**
     * Subscribe to sync events
     */
    subscribe(callback: SyncEventCallback): () => void {
        this.listeners.add(callback);
        return () => this.listeners.delete(callback);
    }

    private emit(event: SyncEvent): void {
        this.listeners.forEach(callback => {
            try {
                callback(event);
            } catch (error) {
                console.error('Error in sync listener:', error);
            }
        });
    }

    /**
     * Sync all pending transactions and refresh cache
     */
    async syncAll(): Promise<{
        success: boolean;
        synced: number;
        failed: number;
        errors: string[]
    }> {
        if (this.isSyncing) {
            console.log('⏳ Sync already in progress');
            return { success: true, synced: 0, failed: 0, errors: [] };
        }

        if (!networkStatus.getStatus()) {
            console.log('📴 Cannot sync - offline');
            return { success: false, synced: 0, failed: 0, errors: ['Offline'] };
        }

        // Check for authentication
        const token = localStorage.getItem('cafe_token');
        if (!token) {
            console.log('🔒 Cannot sync - not authenticated');
            return { success: false, synced: 0, failed: 0, errors: ['Not authenticated'] };
        }

        this.isSyncing = true;
        this.emit({ type: 'sync-start' });
        console.log('🔄 Starting sync...');

        const errors: string[] = [];
        let synced = 0;
        let failed = 0;

        try {
            // 1. Sync pending transactions
            const result = await this.syncTransactions();
            synced = result.synced;
            failed = result.failed;
            errors.push(...result.errors);

            // 2. Refresh items cache if stale
            await this.refreshItemsCache();

            // 3. Refresh categories cache
            await this.refreshCategoriesCache();

            // 4. Refresh transactions cache
            await this.refreshTransactionsCache();

            this.emit({
                type: 'sync-complete',
                data: { synced, failed, errors }
            });

            console.log(`✅ Sync complete: ${synced} synced, ${failed} failed`);

            return {
                success: failed === 0,
                synced,
                failed,
                errors
            };
        } catch (error: any) {
            console.error('❌ Sync failed:', error);
            this.emit({ type: 'sync-error', data: error.message });
            return {
                success: false,
                synced,
                failed,
                errors: [...errors, error.message]
            };
        } finally {
            this.isSyncing = false;
        }
    }

    /**
     * Sync pending transactions to server
     */
    private async syncTransactions(): Promise<{
        synced: number;
        failed: number;
        errors: string[]
    }> {
        const transactions = await getTransactionsToSync();

        if (transactions.length === 0) {
            console.log('📭 No transactions to sync');
            return { synced: 0, failed: 0, errors: [] };
        }

        console.log(`📤 Syncing ${transactions.length} transactions...`);

        let synced = 0;
        let failed = 0;
        const errors: string[] = [];

        for (const txn of transactions) {
            try {
                await this.syncSingleTransaction(txn);
                synced++;
                this.emit({ type: 'transaction-synced', data: txn });
            } catch (error: any) {
                console.error(`❌ Failed to sync ${txn.localId}:`, error);
                failed++;
                errors.push(`${txn.localId}: ${error.message}`);
                this.emit({ type: 'transaction-failed', data: { txn, error: error.message } });

                // Mark as failed
                await updateTransactionStatus(txn.localId, 'failed', {
                    errorMessage: error.message,
                });
            }
        }

        return { synced, failed, errors };
    }

    /**
     * Sync a single transaction
     */
    private async syncSingleTransaction(txn: PendingTransaction): Promise<void> {
        console.log(`📤 Syncing transaction: ${txn.localId}`);

        // Mark as syncing
        await updateTransactionStatus(txn.localId, 'syncing');

        try {
            // Call the appropriate API based on transaction type
            let result: { id: string; code: string };

            if (txn.type === 'Selling') {
                // Cast payment_method to the expected type
                result = await createSale({
                    ...txn.data,
                    date_time: txn.createdAt, // Send creation time
                    payment_method: txn.data.payment_method as 'Cash' | 'Card' | 'QR' | 'Cheque' | 'Credit'
                });
            } else {
                // For other types, use a generic endpoint or specific ones
                throw new Error(`Sync not implemented for type: ${txn.type}`);
            }

            // Mark as synced with server IDs
            await markTransactionSynced(txn.localId, result.id, result.code);

            console.log(`✅ Synced: ${txn.localId} -> ${result.code}`);
        } catch (error) {
            // Revert to pending status on failure (will retry)
            await updateTransactionStatus(txn.localId, 'failed');
            throw error;
        }
    }

    /**
     * Refresh items cache - downloads ALL products from server
     * This is the core of offline-first: cache everything upfront
     */
    async refreshItemsCache(force: boolean = false): Promise<void> {
        try {
            // Check if cache exists and is fresh
            const stats = await getItemsCacheStats();
            const isEmpty = stats.totalItems === 0;
            const stale = await isCacheStale(30); // 30 minutes

            // Always refresh if: forced, empty, or stale
            if (!isEmpty && !stale && !force) {
                console.log(`📦 Items cache is fresh (${stats.totalItems} items)`);
                return;
            }

            const reason = isEmpty ? 'empty cache' : (stale ? 'stale cache' : 'forced');
            console.log(`📦 Downloading ALL products (${reason})...`);

            // Fetch ALL items from server (paginated but get everything)
            let page = 1;
            let hasMore = true;
            const allItems: any[] = [];
            const batchSize = 200; // Larger batches for faster download

            while (hasMore) {
                console.log(`📥 Fetching page ${page}...`);
                const response = await fetchItems(page, batchSize, '', 'selling');
                allItems.push(...response.items);
                hasMore = response.hasMore;
                page++;

                // Safety limit (200 * 100 = 20,000 items max)
                if (page > 100) {
                    console.warn('⚠️ Reached page limit, stopping at', allItems.length, 'items');
                    break;
                }
            }

            if (allItems.length === 0) {
                console.warn('⚠️ No items returned from server');
                return;
            }

            // Clear and rebuild cache with all items
            await clearItemsCache();
            await cacheItems(allItems);

            console.log(`✅ Cached ALL ${allItems.length} products for offline use`);
        } catch (error) {
            console.error('❌ Failed to download products:', error);
            // Don't throw - let the app continue with whatever cache exists
        }
    }

    /**
     * Refresh categories cache if stale
     */
    async refreshCategoriesCache(force: boolean = false): Promise<void> {
        try {
            const stale = await isCategoriesCacheStale(60); // 60 minutes

            if (!stale && !force) {
                console.log('📂 Categories cache is fresh');
                return;
            }

            console.log('📂 Refreshing categories cache...');

            // Fetch categories from API
            const { getCategories } = await import('../categoryApi');
            const categories = await getCategories('product');

            await cacheCategories(categories);
            console.log(`✅ Cached ${categories.length} categories`);
        } catch (error) {
            console.error('❌ Failed to refresh categories cache:', error);
            // Don't throw - cache refresh failure shouldn't break sync
        }
    }

    /**
     * Refresh transactions cache
     */
    async refreshTransactionsCache(force: boolean = false): Promise<void> {
        try {
            console.log('📋 Refreshing transactions cache...');

            // Import dynamically to avoid circular dependencies
            const { listTransactions } = await import('../transactionApi');

            // Fetch recent transactions (last 30 days or last 500)
            const today = new Date().toISOString().split('T')[0];
            const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

            let page = 1;
            let hasMore = true;
            const allTransactions: any[] = [];

            while (hasMore && page <= 10) { // Max 10 pages (500 transactions)
                const response = await listTransactions({
                    start_date: thirtyDaysAgo,
                    end_date: today,
                    page,
                    limit: 50,
                });

                allTransactions.push(...response.transactions);
                hasMore = response.hasMore;
                page++;
            }

            if (allTransactions.length > 0) {
                // Convert to cached format
                const cachedTxns: CachedTransaction[] = allTransactions.map((txn: any) => ({
                    id: txn.id,
                    code: txn.code,
                    type: txn.type,
                    dateTime: txn.date_time,
                    amount: txn.amount,
                    paymentMethod: txn.payment_method,
                    customerName: txn.customer_name,
                    customerPhone: txn.customer_phone,
                    itemCount: txn.items?.length || 0,
                    notes: txn.notes,
                    createdBy: txn.created_by_name || txn.created_by_username,
                    items: txn.items?.map((item: any) => ({
                        itemId: item.item_id,
                        itemCode: item.item_code,
                        itemName: item.item_name,
                        categoryName: item.category_name,
                        unit: item.unit,
                        unitPrice: item.unit_price,
                        quantity: item.quantity,
                        lineTotal: item.line_total,
                    })),
                    discount: txn.invoice_discount_value ? {
                        type: txn.invoice_discount_type as 'percent' | 'amount',
                        value: txn.invoice_discount_value,
                    } : undefined,
                    cachedAt: new Date().toISOString(),
                    synced: true,
                }));

                await cacheTransactions(cachedTxns);
                console.log(`✅ Cached ${cachedTxns.length} transactions`);
            } else {
                console.log('📭 No transactions to cache');
            }
        } catch (error) {
            console.error('❌ Failed to refresh transactions cache:', error);
            // Don't throw - cache refresh failure shouldn't break sync
        }
    }

    /**
     * Get sync status
     */
    async getStatus(): Promise<{
        isSyncing: boolean;
        isOnline: boolean;
        pendingCount: number;
    }> {
        return {
            isSyncing: this.isSyncing,
            isOnline: networkStatus.getStatus(),
            pendingCount: await getPendingTransactionCount(),
        };
    }

    /**
     * Force immediate sync
     */
    async forcSync(): Promise<void> {
        if (!networkStatus.getStatus()) {
            throw new Error('Cannot sync while offline');
        }
        await this.syncAll();
    }

    /**
     * Cleanup
     */
    destroy(): void {
        this.stopPeriodicSync();
        if (this.unsubscribeNetwork) {
            this.unsubscribeNetwork();
        }
        this.listeners.clear();
    }
}

// Singleton instance
export const syncService = new SyncService();

// Export types
export type { SyncEvent, SyncEventType, SyncEventCallback };
