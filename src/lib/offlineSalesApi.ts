/**
 * Offline-First Sales API
 * 
 * This module wraps the sales API to provide offline-first functionality:
 * 1. When ONLINE: Create sale on server immediately
 * 2. When OFFLINE: Store in IndexedDB and queue for sync
 * 
 * The caller always gets a response immediately, whether online or offline.
 */

import { networkStatus } from './sync/networkStatus';
import { createPendingTransaction } from './db/transactionStore';
import { PendingTransaction } from './db/offlineDb';
import { createSale as apiCreateSale, CreateSaleRequest, SaleResponse } from './salesApi';
import { syncService } from './sync/syncService';

export interface OfflineSaleResult {
    success: boolean;
    isOffline: boolean;
    localId?: string;        // Always present - the local reference
    serverId?: string;       // Only present if synced immediately
    serverCode?: string;     // Only present if synced immediately
    pendingSync?: boolean;   // True if queued for later sync
    error?: string;
}

/**
 * Create a sale with offline-first approach
 * 
 * @param payload - Sale data
 * @returns Result with local ID and optionally server ID
 */
export async function createSaleOfflineFirst(payload: CreateSaleRequest & { customer_id?: string; cheque_no?: string; cheque_bank?: string; cheque_date?: string }): Promise<OfflineSaleResult> {
    // Calculate total amount
    const totalAmount = payload.items.reduce((sum, item) => sum + item.line_total, 0);

    // Prepare transaction data
    const transactionData: PendingTransaction['data'] = {
        customer_id: payload.customer_id,
        customer_name: payload.customer_name,
        customer_phone: payload.customer_phone,
        payment_method: payload.payment_method,
        given_amount: payload.given_amount,
        card_txn_no: payload.card_txn_no,
        qr_ref: payload.qr_ref,
        cheque_no: payload.cheque_no,
        cheque_bank: payload.cheque_bank,
        cheque_date: payload.cheque_date,
        discount_type: payload.discount_type,
        discount_value: payload.discount_value,
        notes: payload.notes,
        items: payload.items,
        total_amount: totalAmount,
    };

    // Always create local record first
    const localTxn = await createPendingTransaction('Selling', transactionData);
    console.log('💾 Created local transaction:', localTxn.localId);

    // Check if online
    const isOnline = networkStatus.getStatus();

    if (!isOnline) {
        console.log('📴 Offline - transaction queued for sync');
        return {
            success: true,
            isOffline: true,
            localId: localTxn.localId,
            pendingSync: true,
        };
    }

    // Try to sync immediately
    try {
        console.log('📤 Online - syncing immediately...');

        const serverResult = await apiCreateSale(payload);

        // Import here to avoid circular dependency
        const { markTransactionSynced } = await import('./db/transactionStore');
        await markTransactionSynced(localTxn.localId, serverResult.id, serverResult.code);

        console.log('✅ Synced immediately:', serverResult.code);

        return {
            success: true,
            isOffline: false,
            localId: localTxn.localId,
            serverId: serverResult.id,
            serverCode: serverResult.code,
            pendingSync: false,
        };
    } catch (error: any) {
        console.error('❌ Immediate sync failed, will retry later:', error);

        // Update transaction status
        const { updateTransactionStatus } = await import('./db/transactionStore');
        await updateTransactionStatus(localTxn.localId, 'failed', {
            errorMessage: error.message,
        });

        // Still return success since we have the local record
        return {
            success: true,
            isOffline: false,
            localId: localTxn.localId,
            pendingSync: true,
            error: error.message,
        };
    }
}

/**
 * Get a transaction by local ID (from local store)
 */
export async function getLocalTransaction(localId: string): Promise<PendingTransaction | undefined> {
    const { getTransactionByLocalId } = await import('./db/transactionStore');
    return getTransactionByLocalId(localId);
}

/**
 * Get today's sales (from local store)
 * This provides fast access to recent sales even when offline
 */
export async function getTodaysSalesLocal() {
    const { getTodaysTransactions } = await import('./db/transactionStore');
    const transactions = await getTodaysTransactions();
    return transactions.filter(txn => txn.type === 'Selling');
}

/**
 * Get pending (unsynced) sales count
 */
export async function getPendingSalesCount(): Promise<number> {
    const { getPendingTransactionCount } = await import('./db/transactionStore');
    return getPendingTransactionCount();
}

/**
 * Manually trigger sync
 */
export async function syncPendingSales() {
    return syncService.syncAll();
}

/**
 * Format local ID for display (shorter version)
 */
export function formatLocalId(localId: string): string {
    // LOCAL-1a2b3c4d-5e6f -> TMP-1A2B
    if (localId.startsWith('LOCAL-')) {
        const parts = localId.split('-');
        if (parts.length >= 2) {
            return `TMP-${parts[1].substring(0, 4).toUpperCase()}`;
        }
    }
    return localId.substring(0, 10);
}
