/**
 * Hook to initialize offline database
 * 
 * Call this at app startup to ensure IndexedDB is ready.
 * This hook handles:
 * 1. Initializing IndexedDB
 * 2. Downloading ALL products for offline use
 * 3. Setting up sync service
 */

import { useEffect, useState } from 'react';
import { initDatabase } from '../lib/db/offlineDb';
import { syncService } from '../lib/sync/syncService';
import { getItemsCacheStats } from '../lib/db/itemsCache';

interface OfflineDbStatus {
    isReady: boolean;
    isLoading: boolean;
    isSyncing: boolean;
    syncProgress: string;
    cachedItemCount: number;
    error: string | null;
}

export function useOfflineDb() {
    const [status, setStatus] = useState<OfflineDbStatus>({
        isReady: false,
        isLoading: true,
        isSyncing: false,
        syncProgress: 'Initializing...',
        cachedItemCount: 0,
        error: null,
    });

    useEffect(() => {
        const init = async () => {
            try {
                console.log('🚀 Initializing offline database...');
                setStatus(prev => ({ ...prev, syncProgress: 'Initializing database...' }));

                await initDatabase();

                // Check if we have cached items
                const stats = await getItemsCacheStats();
                setStatus(prev => ({
                    ...prev,
                    cachedItemCount: stats.totalItems,
                    syncProgress: stats.totalItems > 0
                        ? `${stats.totalItems} products cached`
                        : 'Downloading products...'
                }));

                // If no cached items, we need to download them
                if (stats.totalItems === 0) {
                    console.log('📦 No cached products - downloading all...');
                    setStatus(prev => ({ ...prev, isSyncing: true, syncProgress: 'Downloading all products...' }));

                    // Wait for sync to complete on first load
                    try {
                        await syncService.syncAll();
                        const newStats = await getItemsCacheStats();
                        setStatus(prev => ({
                            ...prev,
                            isSyncing: false,
                            cachedItemCount: newStats.totalItems,
                            syncProgress: `${newStats.totalItems} products ready`
                        }));
                    } catch (syncErr) {
                        console.warn('Initial sync failed:', syncErr);
                        setStatus(prev => ({
                            ...prev,
                            isSyncing: false,
                            syncProgress: 'Sync failed - working offline'
                        }));
                    }
                } else {
                    // We have cached items - show them immediately
                    // But trigger background sync for updates
                    console.log(`📦 Found ${stats.totalItems} cached products - ready!`);

                    // Background sync (don't await)
                    syncService.syncAll().catch(err => {
                        console.warn('Background sync failed:', err);
                    });
                }

                setStatus(prev => ({
                    ...prev,
                    isReady: true,
                    isLoading: false,
                    error: null,
                }));

                console.log('✅ Offline database ready');
            } catch (error: any) {
                console.error('❌ Failed to initialize offline database:', error);
                setStatus(prev => ({
                    ...prev,
                    isReady: false,
                    isLoading: false,
                    isSyncing: false,
                    error: error.message,
                }));
            }
        };

        init();

        // Cleanup on unmount
        return () => {
            // Note: We don't close the DB on unmount as it's shared globally
        };
    }, []);

    return status;
}
