/**
 * Sync Status Component
 * 
 * Displays the current sync status, cached items count, and last sync time.
 * Provides a manual sync button.
 */

import { useState, useEffect } from 'react';
import { RefreshCw, Cloud, CloudOff, Database, CheckCircle, AlertCircle, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { syncService } from '@/lib/sync/syncService';
import { getItemsCacheStats } from '@/lib/db/itemsCache';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { toast } from '@/hooks/use-toast';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';

interface SyncStatusProps {
    compact?: boolean;
}

export function SyncStatus({ compact = false }: SyncStatusProps) {
    const { isOnline } = useNetworkStatus();
    const [isSyncing, setIsSyncing] = useState(false);
    const [lastSync, setLastSync] = useState<string | null>(null);
    const [cachedItemCount, setCachedItemCount] = useState(0);
    const [pendingCount, setPendingCount] = useState(0);

    // Load cache stats
    useEffect(() => {
        loadStats();

        // Subscribe to sync events
        const unsubscribe = syncService.subscribe((event) => {
            if (event.type === 'sync-start') {
                setIsSyncing(true);
            } else if (event.type === 'sync-complete' || event.type === 'sync-error') {
                setIsSyncing(false);
                loadStats();
            }
        });

        // Refresh stats periodically
        const interval = setInterval(loadStats, 30000);

        return () => {
            unsubscribe();
            clearInterval(interval);
        };
    }, []);

    const loadStats = async () => {
        try {
            const [itemStats, syncStatus] = await Promise.all([
                getItemsCacheStats(),
                syncService.getStatus(),
            ]);

            setCachedItemCount(itemStats.totalItems);
            setLastSync(itemStats.lastUpdated);
            setPendingCount(syncStatus.pendingCount);
            setIsSyncing(syncStatus.isSyncing);
        } catch (error) {
            console.error('Failed to load sync stats:', error);
        }
    };

    const handleManualSync = async () => {
        if (isSyncing) return;

        if (!isOnline) {
            toast({
                title: 'Offline',
                description: 'Cannot sync while offline',
                variant: 'destructive',
            });
            return;
        }

        setIsSyncing(true);
        try {
            const result = await syncService.syncAll();

            if (result.success) {
                toast({
                    title: '✅ Sync Complete',
                    description: `${result.synced} synced, ${cachedItemCount} items cached`,
                });
            } else {
                toast({
                    title: '⚠️ Sync Partial',
                    description: `${result.synced} synced, ${result.failed} failed`,
                    variant: 'destructive',
                });
            }
        } catch (error: any) {
            toast({
                title: 'Sync Failed',
                description: error.message,
                variant: 'destructive',
            });
        } finally {
            setIsSyncing(false);
            loadStats();
        }
    };

    // Format last sync time
    const formatLastSync = (isoString: string | null): string => {
        if (!isoString) return 'Never';

        const date = new Date(isoString);
        const now = new Date();
        const diffMs = now.getTime() - date.getTime();
        const diffMins = Math.floor(diffMs / 60000);

        if (diffMins < 1) return 'Just now';
        if (diffMins < 60) return `${diffMins}m ago`;

        const diffHours = Math.floor(diffMins / 60);
        if (diffHours < 24) return `${diffHours}h ago`;

        return date.toLocaleDateString();
    };

    // Determine status color
    const getStatusColor = () => {
        if (!isOnline) return 'text-red-500';
        if (pendingCount > 0) return 'text-yellow-500';
        return 'text-green-500';
    };

    const getStatusIcon = () => {
        if (isSyncing) return <Loader2 className="w-4 h-4 animate-spin" />;
        if (!isOnline) return <CloudOff className="w-4 h-4" />;
        if (pendingCount > 0) return <AlertCircle className="w-4 h-4" />;
        return <CheckCircle className="w-4 h-4" />;
    };

    if (compact) {
        return (
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <Button
                            variant="ghost"
                            size="sm"
                            onClick={handleManualSync}
                            disabled={isSyncing || !isOnline}
                            className={`gap-2 ${getStatusColor()}`}
                        >
                            {getStatusIcon()}
                            <Database className="w-4 h-4" />
                            <span className="text-xs">{cachedItemCount}</span>
                        </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                        <div className="text-sm">
                            <p className="font-semibold">
                                {isOnline ? '🟢 Online' : '🔴 Offline'}
                            </p>
                            <p>📦 {cachedItemCount} items cached</p>
                            <p>🕐 Last sync: {formatLastSync(lastSync)}</p>
                            {pendingCount > 0 && (
                                <p className="text-yellow-500">⏳ {pendingCount} pending</p>
                            )}
                        </div>
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        );
    }

    return (
        <div className="flex items-center gap-4 p-3 bg-muted/50 rounded-lg">
            {/* Status Icon */}
            <div className={`flex items-center gap-2 ${getStatusColor()}`}>
                {isOnline ? (
                    <Cloud className="w-5 h-5" />
                ) : (
                    <CloudOff className="w-5 h-5" />
                )}
                <span className="text-sm font-medium">
                    {isOnline ? 'Online' : 'Offline'}
                </span>
            </div>

            {/* Cache Stats */}
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                <Database className="w-4 h-4" />
                <span>{cachedItemCount} items</span>
            </div>

            {/* Last Sync */}
            <div className="text-sm text-muted-foreground">
                🕐 {formatLastSync(lastSync)}
            </div>

            {/* Pending Count */}
            {pendingCount > 0 && (
                <div className="text-sm text-yellow-500">
                    ⏳ {pendingCount} pending
                </div>
            )}

            {/* Sync Button */}
            <Button
                variant="outline"
                size="sm"
                onClick={handleManualSync}
                disabled={isSyncing || !isOnline}
                className="ml-auto gap-2"
            >
                <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
                {isSyncing ? 'Syncing...' : 'Sync Now'}
            </Button>
        </div>
    );
}
