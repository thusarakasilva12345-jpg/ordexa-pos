/**
 * Transaction Store - Handles all transaction-related IndexedDB operations
 */

import {
    getDatabase,
    generateLocalId,
    PendingTransaction,
    TransactionSyncStatus
} from './offlineDb';

/**
 * Create a new pending transaction
 */
export async function createPendingTransaction(
    type: PendingTransaction['type'],
    data: PendingTransaction['data']
): Promise<PendingTransaction> {
    const db = await getDatabase();

    const transaction: PendingTransaction = {
        localId: generateLocalId(),
        type,
        status: 'pending',
        createdAt: new Date().toISOString(),
        syncAttempts: 0,
        data,
    };

    await db.add('pendingTransactions', transaction);
    console.log('💾 Created pending transaction:', transaction.localId);

    return transaction;
}

/**
 * Get all pending transactions
 */
export async function getPendingTransactions(): Promise<PendingTransaction[]> {
    const db = await getDatabase();
    return db.getAllFromIndex('pendingTransactions', 'by-status', 'pending');
}

/**
 * Get all transactions that need syncing (pending or failed with retries left)
 */
export async function getTransactionsToSync(maxRetries: number = 3): Promise<PendingTransaction[]> {
    const db = await getDatabase();
    const all = await db.getAll('pendingTransactions');

    return all.filter(txn =>
        txn.status === 'pending' ||
        (txn.status === 'failed' && txn.syncAttempts < maxRetries)
    ).sort((a, b) =>
        new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
}

/**
 * Update transaction sync status
 */
export async function updateTransactionStatus(
    localId: string,
    status: TransactionSyncStatus,
    updates?: Partial<Pick<PendingTransaction, 'serverId' | 'serverCode' | 'syncedAt' | 'errorMessage' | 'lastSyncAttempt'>>
): Promise<void> {
    const db = await getDatabase();
    const txn = await db.get('pendingTransactions', localId);

    if (!txn) {
        throw new Error(`Transaction not found: ${localId}`);
    }

    const updated: PendingTransaction = {
        ...txn,
        status,
        syncAttempts: status === 'syncing' ? txn.syncAttempts + 1 : txn.syncAttempts,
        lastSyncAttempt: status === 'syncing' ? new Date().toISOString() : txn.lastSyncAttempt,
        ...updates,
    };

    await db.put('pendingTransactions', updated);
    console.log(`📝 Updated transaction ${localId} status to ${status}`);
}

/**
 * Mark transaction as synced and move to synced store
 */
export async function markTransactionSynced(
    localId: string,
    serverId: string,
    serverCode: string
): Promise<void> {
    const db = await getDatabase();
    const txn = await db.get('pendingTransactions', localId);

    if (!txn) {
        throw new Error(`Transaction not found: ${localId}`);
    }

    const syncedTxn: PendingTransaction = {
        ...txn,
        status: 'synced',
        serverId,
        serverCode,
        syncedAt: new Date().toISOString(),
    };

    // Start a transaction to move atomically
    const tx = db.transaction(['pendingTransactions', 'syncedTransactions'], 'readwrite');

    await Promise.all([
        tx.objectStore('syncedTransactions').add(syncedTxn),
        tx.objectStore('pendingTransactions').delete(localId),
        tx.done,
    ]);

    console.log(`✅ Transaction ${localId} synced as ${serverCode}`);
}

/**
 * Get synced transactions for receipt/history
 */
export async function getSyncedTransactions(
    limit: number = 50,
    offset: number = 0
): Promise<PendingTransaction[]> {
    const db = await getDatabase();
    const all = await db.getAllFromIndex('syncedTransactions', 'by-createdAt');

    // Sort by createdAt descending (newest first)
    return all
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        .slice(offset, offset + limit);
}

/**
 * Get transaction by local ID (checks both pending and synced)
 */
export async function getTransactionByLocalId(localId: string): Promise<PendingTransaction | undefined> {
    const db = await getDatabase();

    // Check pending first
    const pending = await db.get('pendingTransactions', localId);
    if (pending) return pending;

    // Check synced
    return db.get('syncedTransactions', localId);
}

/**
 * Get transaction by server code
 */
export async function getTransactionByServerCode(serverCode: string): Promise<PendingTransaction | undefined> {
    const db = await getDatabase();
    return db.getFromIndex('syncedTransactions', 'by-serverCode', serverCode);
}

/**
 * Get count of pending transactions
 */
export async function getPendingTransactionCount(): Promise<number> {
    const db = await getDatabase();
    const pending = await db.getAllFromIndex('pendingTransactions', 'by-status', 'pending');
    return pending.length;
}

/**
 * Delete a pending transaction (e.g., if user cancels before sync)
 */
export async function deletePendingTransaction(localId: string): Promise<void> {
    const db = await getDatabase();
    await db.delete('pendingTransactions', localId);
    console.log(`🗑️ Deleted pending transaction: ${localId}`);
}

/**
 * Get all failed transactions
 */
export async function getFailedTransactions(): Promise<PendingTransaction[]> {
    const db = await getDatabase();
    return db.getAllFromIndex('pendingTransactions', 'by-status', 'failed');
}

/**
 * Retry a failed transaction
 */
export async function retryFailedTransaction(localId: string): Promise<void> {
    await updateTransactionStatus(localId, 'pending', { errorMessage: undefined });
    console.log(`🔄 Retry queued for transaction: ${localId}`);
}

/**
 * Get today's transactions (from local store)
 */
export async function getTodaysTransactions(): Promise<PendingTransaction[]> {
    const db = await getDatabase();

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayStr = today.toISOString();

    const [pending, synced] = await Promise.all([
        db.getAll('pendingTransactions'),
        db.getAll('syncedTransactions'),
    ]);

    const all = [...pending, ...synced];

    return all.filter(txn => txn.createdAt >= todayStr)
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

/**
 * Get all local transactions for a specific date (both pending and synced)
 * This is used for offline viewing in My Transactions
 */
export async function getAllLocalTransactionsByDate(date: string): Promise<PendingTransaction[]> {
    const db = await getDatabase();

    const [pending, synced] = await Promise.all([
        db.getAll('pendingTransactions'),
        db.getAll('syncedTransactions'),
    ]);

    const all = [...pending, ...synced];

    console.log(`📋 getAllLocalTransactionsByDate: checking ${all.length} total local transactions for date ${date}`);

    // Filter by date and deduplicate by localId
    const seenIds = new Set<string>();
    const filtered = all.filter(txn => {
        // Check if already seen
        if (seenIds.has(txn.localId)) return false;
        seenIds.add(txn.localId);

        // Extract date part from createdAt (YYYY-MM-DD)
        // createdAt is ISO string like "2025-12-09T18:30:00.000Z"
        // We need to convert to local date
        const txnDate = new Date(txn.createdAt);
        const txnDateStr = txnDate.toLocaleDateString('en-CA'); // 'en-CA' gives YYYY-MM-DD format

        const match = txnDateStr === date;
        if (match) {
            console.log(`  ✓ Match: ${txn.localId.slice(-8)} - ${txnDateStr} === ${date}`);
        }
        return match;
    });

    console.log(`📋 Found ${filtered.length} transactions for ${date}`);

    return filtered.sort((a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
}


