/**
 * React Hook for Sync Status
 * 
 * Provides reactive sync status and control for UI components.
 */

import { useState, useEffect, useCallback } from 'react';
import { syncService, SyncEvent } from '../lib/sync/syncService';
import { getPendingTransactionCount } from '../lib/db/transactionStore';

interface SyncStatus {
    isSyncing: boolean;
    isOnline: boolean;
    pendingCount: number;
    lastSyncResult: {
        success: boolean;
        synced: number;
        failed: number;
        errors: string[];
    } | null;
}

export function useSyncStatus() {
    const [status, setStatus] = useState<SyncStatus>({
        isSyncing: false,
        isOnline: navigator.onLine,
        pendingCount: 0,
        lastSyncResult: null,
    });

    // Load initial pending count
    useEffect(() => {
        const loadPending = async () => {
            const count = await getPendingTransactionCount();
            setStatus(prev => ({ ...prev, pendingCount: count }));
        };
        loadPending();
    }, []);

    // Subscribe to sync events
    useEffect(() => {
        const unsubscribe = syncService.subscribe((event: SyncEvent) => {
            switch (event.type) {
                case 'sync-start':
                    setStatus(prev => ({ ...prev, isSyncing: true }));
                    break;

                case 'sync-complete':
                    setStatus(prev => ({
                        ...prev,
                        isSyncing: false,
                        lastSyncResult: event.data,
                        pendingCount: Math.max(0, prev.pendingCount - (event.data?.synced || 0)),
                    }));
                    break;

                case 'sync-error':
                    setStatus(prev => ({
                        ...prev,
                        isSyncing: false,
                        lastSyncResult: {
                            success: false,
                            synced: 0,
                            failed: prev.pendingCount,
                            errors: [event.data],
                        },
                    }));
                    break;

                case 'transaction-synced':
                    setStatus(prev => ({
                        ...prev,
                        pendingCount: Math.max(0, prev.pendingCount - 1),
                    }));
                    break;
            }
        });

        return unsubscribe;
    }, []);

    // Sync function
    const sync = useCallback(async () => {
        return syncService.syncAll();
    }, []);

    // Refresh pending count
    const refreshPendingCount = useCallback(async () => {
        const count = await getPendingTransactionCount();
        setStatus(prev => ({ ...prev, pendingCount: count }));
        return count;
    }, []);

    return {
        ...status,
        sync,
        refreshPendingCount,
    };
}
