/**
 * Transactions Cache for IndexedDB
 * 
 * Caches transaction history for offline viewing.
 * Transactions are synced from the server and stored locally.
 */

import { getDatabase, PendingTransaction } from './offlineDb';
import { IDBPDatabase } from 'idb';

// Transaction from API (for caching)
export interface CachedTransaction {
    id: string;
    code: string;
    type: 'Selling' | 'Buying' | 'Expense' | 'Transfer';
    dateTime: string;
    amount: number;
    paymentMethod: string;
    customerName?: string;
    customerPhone?: string;
    itemCount: number;
    notes?: string;
    createdBy?: string;
    // Full details for viewing
    items?: Array<{
        itemId: string;
        itemCode: string;
        itemName: string;
        categoryName?: string;
        unit: string;
        unitPrice: number;
        quantity: number;
        lineTotal: number;
    }>;
    discount?: {
        type: 'percent' | 'amount';
        value: number;
    };
    // Metadata
    cachedAt: string;
    synced: boolean;
}

/**
 * Cache transactions from API response
 */
export async function cacheTransactions(transactions: CachedTransaction[]): Promise<void> {
    const db = await getDatabase();
    const tx = db.transaction('syncedTransactions', 'readwrite');
    const store = tx.objectStore('syncedTransactions');

    const now = new Date().toISOString();

    for (const txn of transactions) {
        // Convert to PendingTransaction format for storage
        const record: PendingTransaction = {
            localId: txn.id, // Use server ID as localId for cached transactions
            serverId: txn.id,
            serverCode: txn.code,
            type: txn.type,
            status: 'synced',
            createdAt: txn.dateTime,
            syncedAt: now,
            syncAttempts: 0,
            data: {
                customer_name: txn.customerName,
                customer_phone: txn.customerPhone,
                payment_method: txn.paymentMethod,
                notes: txn.notes,
                items: txn.items?.map(item => ({
                    item_id: item.itemId,
                    item_code: item.itemCode,
                    item_name: item.itemName,
                    category_name: item.categoryName,
                    unit: item.unit,
                    unit_price: item.unitPrice,
                    quantity: item.quantity,
                    line_total: item.lineTotal,
                })) || [],
                total_amount: txn.amount,
                discount_type: txn.discount?.type,
                discount_value: txn.discount?.value,
            },
        };

        await store.put(record);
    }

    await tx.done;
    console.log(`💾 Cached ${transactions.length} transactions`);
}

/**
 * Get cached transactions with pagination
 */
export async function getCachedTransactions(
    page: number = 1,
    limit: number = 20,
    type?: 'Selling' | 'Buying' | 'Expense' | 'all'
): Promise<{ transactions: PendingTransaction[]; hasMore: boolean; total: number }> {
    const db = await getDatabase();

    // Get all transactions from syncedTransactions store
    const allTxns = await db.getAllFromIndex('syncedTransactions', 'by-createdAt');

    // Sort by date descending
    allTxns.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    // Filter by type if specified
    let filtered = allTxns;
    if (type && type !== 'all') {
        filtered = allTxns.filter(t => t.type === type);
    }

    // Paginate
    const start = (page - 1) * limit;
    const end = start + limit;
    const paginated = filtered.slice(start, end);

    return {
        transactions: paginated,
        hasMore: end < filtered.length,
        total: filtered.length,
    };
}

/**
 * Get a single cached transaction by ID
 */
export async function getCachedTransactionById(id: string): Promise<PendingTransaction | undefined> {
    const db = await getDatabase();

    // Try synced transactions first
    let txn = await db.get('syncedTransactions', id);
    if (txn) return txn;

    // Try pending transactions
    txn = await db.get('pendingTransactions', id);
    return txn;
}

/**
 * Get transactions for a specific date range
 */
export async function getCachedTransactionsByDate(
    startDate: string,
    endDate: string,
    type?: 'Selling' | 'Buying' | 'Expense' | 'all'
): Promise<PendingTransaction[]> {
    const db = await getDatabase();

    const allTxns = await db.getAllFromIndex('syncedTransactions', 'by-createdAt');

    const start = new Date(startDate);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999); // Include full end day

    let filtered = allTxns.filter(t => {
        const txnDate = new Date(t.createdAt);
        return txnDate >= start && txnDate <= end;
    });

    if (type && type !== 'all') {
        filtered = filtered.filter(t => t.type === type);
    }

    // Sort by date descending
    filtered.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    return filtered;
}

/**
 * Get today's transactions from cache
 */
export async function getTodaysCachedTransactions(
    type?: 'Selling' | 'Buying' | 'Expense' | 'all'
): Promise<PendingTransaction[]> {
    const today = new Date().toISOString().split('T')[0];
    return getCachedTransactionsByDate(today, today, type);
}

/**
 * Get transaction summary (for dashboard)
 */
export async function getCachedTransactionSummary(date?: string): Promise<{
    totalSales: number;
    totalPurchases: number;
    totalExpenses: number;
    transactionCount: number;
}> {
    const targetDate = date || new Date().toISOString().split('T')[0];
    const transactions = await getCachedTransactionsByDate(targetDate, targetDate);

    let totalSales = 0;
    let totalPurchases = 0;
    let totalExpenses = 0;

    for (const txn of transactions) {
        const amount = typeof txn.data.total_amount === 'string'
            ? parseFloat(txn.data.total_amount)
            : (txn.data.total_amount || 0);

        switch (txn.type) {
            case 'Selling':
                totalSales += amount;
                break;
            case 'Buying':
                totalPurchases += amount;
                break;
            case 'Expense':
                totalExpenses += amount;
                break;
        }
    }

    return {
        totalSales,
        totalPurchases,
        totalExpenses,
        transactionCount: transactions.length,
    };
}

/**
 * Clear all cached transactions
 */
export async function clearTransactionsCache(): Promise<void> {
    const db = await getDatabase();
    await db.clear('syncedTransactions');
    console.log('🗑️ Cleared transactions cache');
}

/**
 * Get cache stats
 */
export async function getTransactionCacheStats(): Promise<{
    count: number;
    oldestDate?: string;
    newestDate?: string;
}> {
    const db = await getDatabase();
    const count = await db.count('syncedTransactions');

    if (count === 0) {
        return { count: 0 };
    }

    const allTxns = await db.getAllFromIndex('syncedTransactions', 'by-createdAt');

    if (allTxns.length > 0) {
        return {
            count,
            oldestDate: allTxns[0].createdAt,
            newestDate: allTxns[allTxns.length - 1].createdAt,
        };
    }

    return { count };
}
