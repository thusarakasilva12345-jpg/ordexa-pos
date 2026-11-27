/**
 * Offline Database using IndexedDB
 * 
 * This provides offline-first capability for the POS system.
 * Transactions are stored locally and synced when online.
 * 
 * Database Schema:
 * - pendingTransactions: Transactions awaiting sync
 * - syncedTransactions: Successfully synced transactions (for receipts/history)
 * - itemsCache: Product catalog cache for fast retrieval
 * - customersCache: Customer data cache
 * - syncQueue: Operations queue for sync
 */

import { openDB, DBSchema, IDBPDatabase } from 'idb';

// Database version - increment when schema changes
const DB_VERSION = 1;
const DB_NAME = 'pos_offline_db';

// Transaction status
export type TransactionSyncStatus = 'pending' | 'syncing' | 'synced' | 'failed';

// Pending transaction structure
export interface PendingTransaction {
    localId: string;           // UUID generated locally - PRIMARY KEY
    serverId?: string;         // Server-assigned ID after sync
    serverCode?: string;       // Server-assigned transaction code (e.g., "TXN-12345")
    type: 'Selling' | 'Buying' | 'Expense' | 'Transfer';
    status: TransactionSyncStatus;
    createdAt: string;         // ISO timestamp
    syncedAt?: string;         // ISO timestamp when synced
    lastSyncAttempt?: string;  // ISO timestamp of last sync attempt
    syncAttempts: number;      // Number of sync attempts
    errorMessage?: string;     // Last sync error

    // Transaction data
    data: {
        customer_id?: string;
        customer_name?: string;
        customer_phone?: string;
        payment_method: string;
        given_amount?: number;
        card_txn_no?: string;
        qr_ref?: string;
        cheque_no?: string;
        cheque_bank?: string;
        cheque_date?: string;
        discount_type?: 'percent' | 'amount';
        discount_value?: number;
        notes?: string;
        items: Array<{
            item_id: string;
            item_code: string;
            item_name: string;
            category_name?: string;
            unit: string;
            unit_price: number;
            quantity: number;
            line_total: number;
        }>;
        total_amount: number;
    };
}

// Cached item structure (subset of full item for fast retrieval)
export interface CachedItem {
    itemId: string;
    itemCode: string;
    barcode?: string;
    itemName: string;
    categoryId: string;
    categoryName: string;
    unit: string;
    sellingPrice: number;
    costPrice: number;
    currentStock: number;
    reorderLevel: number;
    scoopPrice?: number;
    containerPrice?: number;
    canSellByScoop: boolean;
    canSellDirect: boolean;
    hasActiveDiscount: boolean;
    discountPercent?: number;
    discountedPrice?: number;
    discountReason?: string;
    lastUpdated: string;       // ISO timestamp
    clickCount: number;        // For popularity sorting
}

// Cached customer structure
export interface CachedCustomer {
    id: string;
    name: string;
    phone?: string;
    email?: string;
    address?: string;
    notes?: string;
    totalPurchases: number;
    lastPurchaseDate?: string;
    lastUpdated: string;
}

// Sync queue item
export interface SyncQueueItem {
    id: string;                // UUID
    operation: 'CREATE' | 'UPDATE' | 'DELETE';
    entityType: 'transaction' | 'customer' | 'item';
    entityId: string;
    createdAt: string;
    priority: number;          // 1 = highest priority (transactions), 2 = normal
    retryCount: number;
}

// IndexedDB Schema definition
interface POSDBSchema extends DBSchema {
    pendingTransactions: {
        key: string;
        value: PendingTransaction;
        indexes: {
            'by-status': TransactionSyncStatus;
            'by-createdAt': string;
            'by-type': string;
        };
    };
    syncedTransactions: {
        key: string;
        value: PendingTransaction;
        indexes: {
            'by-serverCode': string;
            'by-createdAt': string;
            'by-type': string;
        };
    };
    itemsCache: {
        key: string;
        value: CachedItem;
        indexes: {
            'by-itemCode': string;
            'by-barcode': string;
            'by-categoryId': string;
            'by-itemName': string;
            'by-clickCount': number;
        };
    };
    customersCache: {
        key: string;
        value: CachedCustomer;
        indexes: {
            'by-phone': string;
            'by-name': string;
        };
    };
    syncQueue: {
        key: string;
        value: SyncQueueItem;
        indexes: {
            'by-priority': number;
            'by-createdAt': string;
        };
    };
    metadata: {
        key: string;
        value: {
            key: string;
            value: any;
            updatedAt: string;
        };
    };
    'company-profile': {
        key: string;
        value: any;
    };
}

// Database instance
let db: IDBPDatabase<POSDBSchema> | null = null;

/**
 * Initialize the IndexedDB database
 */
export async function initDatabase(): Promise<IDBPDatabase<POSDBSchema>> {
    if (db) return db;

    console.log('🗄️ Initializing IndexedDB...');

    db = await openDB<POSDBSchema>(DB_NAME, DB_VERSION, {
        upgrade(database, oldVersion, newVersion, transaction) {
            console.log(`📦 Upgrading database from v${oldVersion} to v${newVersion}`);

            // Pending Transactions Store
            if (!database.objectStoreNames.contains('pendingTransactions')) {
                const txnStore = database.createObjectStore('pendingTransactions', {
                    keyPath: 'localId',
                });
                txnStore.createIndex('by-status', 'status');
                txnStore.createIndex('by-createdAt', 'createdAt');
                txnStore.createIndex('by-type', 'type');
            }

            // Synced Transactions Store (for local history/receipts)
            if (!database.objectStoreNames.contains('syncedTransactions')) {
                const syncedStore = database.createObjectStore('syncedTransactions', {
                    keyPath: 'localId',
                });
                syncedStore.createIndex('by-serverCode', 'serverCode');
                syncedStore.createIndex('by-createdAt', 'createdAt');
                syncedStore.createIndex('by-type', 'type');
            }

            // Items Cache Store
            if (!database.objectStoreNames.contains('itemsCache')) {
                const itemsStore = database.createObjectStore('itemsCache', {
                    keyPath: 'itemId',
                });
                itemsStore.createIndex('by-itemCode', 'itemCode', { unique: true });
                itemsStore.createIndex('by-barcode', 'barcode');
                itemsStore.createIndex('by-categoryId', 'categoryId');
                itemsStore.createIndex('by-itemName', 'itemName');
                itemsStore.createIndex('by-clickCount', 'clickCount');
            }

            // Customers Cache Store
            if (!database.objectStoreNames.contains('customersCache')) {
                const customersStore = database.createObjectStore('customersCache', {
                    keyPath: 'id',
                });
                customersStore.createIndex('by-phone', 'phone', { unique: false });
                customersStore.createIndex('by-name', 'name');
            }

            // Sync Queue Store
            if (!database.objectStoreNames.contains('syncQueue')) {
                const syncQueueStore = database.createObjectStore('syncQueue', {
                    keyPath: 'id',
                });
                syncQueueStore.createIndex('by-priority', 'priority');
                syncQueueStore.createIndex('by-createdAt', 'createdAt');
            }

            // Metadata Store (for storing last sync time, cache version, etc.)
            if (!database.objectStoreNames.contains('metadata')) {
                database.createObjectStore('metadata', {
                    keyPath: 'key',
                });
            }
        },
        blocked() {
            console.warn('⚠️ Database upgrade blocked - close other tabs');
        },
        blocking() {
            console.warn('⚠️ This tab is blocking a database upgrade');
        },
    });

    console.log('✅ IndexedDB initialized successfully');
    return db;
}

/**
 * Get the database instance (initializes if needed)
 */
export async function getDatabase(): Promise<IDBPDatabase<POSDBSchema>> {
    if (!db) {
        return initDatabase();
    }
    return db;
}

/**
 * Generate a unique local ID for transactions
 * Format: LOCAL-{timestamp}-{random}
 */
export function generateLocalId(): string {
    const timestamp = Date.now().toString(36);
    const random = Math.random().toString(36).substring(2, 10);
    return `LOCAL-${timestamp}-${random}`;
}

/**
 * Close the database connection
 */
export function closeDatabase(): void {
    if (db) {
        db.close();
        db = null;
        console.log('🔒 IndexedDB connection closed');
    }
}

// Export the database type for use in other modules
export type { IDBPDatabase, POSDBSchema };
