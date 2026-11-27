/**
 * Sync Status Indicator Component
 * 
 * Shows the current sync status in the UI:
 * - Online/Offline status
 * - Pending transaction count
 * - Sync button
 */

import { useState, useEffect } from 'react';
import { Cloud, CloudOff, RefreshCw, CheckCircle, AlertCircle, Loader2, Database } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { useNetworkStatus } from '@/hooks/useNetworkStatus';
import { useSyncStatus } from '@/hooks/useSyncStatus';
import { toast } from '@/hooks/use-toast';
import { getItemsCacheStats } from '@/lib/db/itemsCache';

export function SyncStatusIndicator() {
    const { isOnline } = useNetworkStatus();
    const { isSyncing, pendingCount, lastSyncResult, sync, refreshPendingCount } = useSyncStatus();
    const [isOpen, setIsOpen] = useState(false);
    const [cachedItemCount, setCachedItemCount] = useState(0);
    const [lastCacheUpdate, setLastCacheUpdate] = useState<string | null>(null);

    // Load cache stats
    useEffect(() => {
        loadCacheStats();
        const interval = setInterval(loadCacheStats, 30000); // Refresh every 30s
        return () => clearInterval(interval);
    }, []);

    const loadCacheStats = async () => {
        try {
            const stats = await getItemsCacheStats();
            setCachedItemCount(stats.totalItems);
            setLastCacheUpdate(stats.lastUpdated);
        } catch (error) {
            console.error('Failed to load cache stats:', error);
        }
    };

    const handleSync = async () => {
        if (!isOnline) {
            toast({
                title: "Offline",
                description: "Cannot sync while offline. Transactions will sync when connection is restored.",
                variant: "destructive",
            });
            return;
        }

        try {
            const result = await sync();

            if (result.success && result.synced > 0) {
                toast({
                    title: "✅ Sync Complete",
                    description: `${result.synced} transaction(s) synced successfully`,
                });
            } else if (result.failed > 0) {
                toast({
                    title: "⚠️ Sync Partial",
                    description: `${result.synced} synced, ${result.failed} failed`,
                    variant: "destructive",
                });
            } else if (result.synced === 0 && result.failed === 0) {
                toast({
                    title: "📭 All Synced",
                    description: "No pending transactions to sync",
                });
            }
        } catch (error: any) {
            toast({
                title: "Sync Failed",
                description: error.message,
                variant: "destructive",
            });
        }
    };

    const getStatusIcon = () => {
        if (isSyncing) {
            return <Loader2 className="h-5 w-5 animate-spin text-blue-500" />;
        }
        if (!isOnline) {
            return <CloudOff className="h-5 w-5 text-yellow-500" />;
        }
        if (pendingCount > 0) {
            return <Cloud className="h-5 w-5 text-orange-500" />;
        }
        return <CheckCircle className="h-5 w-5 text-green-500" />;
    };

    const getStatusText = () => {
        if (isSyncing) return "Syncing...";
        if (!isOnline) return "Offline";
        if (pendingCount > 0) return `${pendingCount} pending`;
        return "All synced";
    };

    const getStatusColor = () => {
        if (isSyncing) return "bg-blue-100 text-blue-700 border-blue-300";
        if (!isOnline) return "bg-yellow-100 text-yellow-700 border-yellow-300";
        if (pendingCount > 0) return "bg-orange-100 text-orange-700 border-orange-300";
        return "bg-green-100 text-green-700 border-green-300";
    };

    return (
        <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    size="sm"
                    className={cn(
                        "gap-2 h-9 px-3 border",
                        getStatusColor()
                    )}
                >
                    {getStatusIcon()}
                    <span className="hidden sm:inline text-xs font-medium">
                        {getStatusText()}
                    </span>
                    {pendingCount > 0 && !isSyncing && (
                        <Badge
                            variant="secondary"
                            className="h-5 w-5 p-0 flex items-center justify-center text-xs bg-orange-500 text-white ml-1"
                        >
                            {pendingCount}
                        </Badge>
                    )}
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-80" align="end">
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h4 className="font-semibold text-lg">Sync Status</h4>
                        <div className={cn(
                            "flex items-center gap-2 px-2 py-1 rounded text-xs font-medium",
                            isOnline ? "bg-green-100 text-green-700" : "bg-yellow-100 text-yellow-700"
                        )}>
                            {isOnline ? (
                                <>
                                    <Cloud className="h-3 w-3" />
                                    Online
                                </>
                            ) : (
                                <>
                                    <CloudOff className="h-3 w-3" />
                                    Offline
                                </>
                            )}
                        </div>
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground">Pending Transactions:</span>
                            <span className="font-medium">{pendingCount}</span>
                        </div>

                        <div className="flex justify-between text-sm">
                            <span className="text-muted-foreground flex items-center gap-1">
                                <Database className="h-3 w-3" />
                                Cached Products:
                            </span>
                            <span className={cn(
                                "font-medium",
                                cachedItemCount > 0 ? "text-green-600" : "text-yellow-600"
                            )}>
                                {cachedItemCount} items
                            </span>
                        </div>

                        {lastCacheUpdate && (
                            <div className="flex justify-between text-sm">
                                <span className="text-muted-foreground">Cache Updated:</span>
                                <span className="font-medium text-xs">
                                    {new Date(lastCacheUpdate).toLocaleTimeString()}
                                </span>
                            </div>
                        )}

                        {lastSyncResult && (
                            <div className="flex justify-between text-sm">
                                <span className="text-muted-foreground">Last Sync:</span>
                                <span className={cn(
                                    "font-medium",
                                    lastSyncResult.success ? "text-green-600" : "text-red-600"
                                )}>
                                    {lastSyncResult.success ? (
                                        `${lastSyncResult.synced} synced`
                                    ) : (
                                        `${lastSyncResult.failed} failed`
                                    )}
                                </span>
                            </div>
                        )}
                    </div>

                    {lastSyncResult?.errors && lastSyncResult.errors.length > 0 && (
                        <div className="bg-red-50 border border-red-200 rounded p-2">
                            <div className="flex items-center gap-1 text-red-700 text-xs font-medium mb-1">
                                <AlertCircle className="h-3 w-3" />
                                Sync Errors
                            </div>
                            <ul className="text-xs text-red-600 space-y-1">
                                {lastSyncResult.errors.slice(0, 3).map((error, i) => (
                                    <li key={i} className="truncate">{error}</li>
                                ))}
                                {lastSyncResult.errors.length > 3 && (
                                    <li className="text-muted-foreground">
                                        +{lastSyncResult.errors.length - 3} more...
                                    </li>
                                )}
                            </ul>
                        </div>
                    )}

                    <div className="pt-2 border-t">
                        <Button
                            className="w-full"
                            onClick={handleSync}
                            disabled={isSyncing || !isOnline}
                        >
                            {isSyncing ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin mr-2" />
                                    Syncing...
                                </>
                            ) : (
                                <>
                                    <RefreshCw className="h-4 w-4 mr-2" />
                                    Sync Now
                                </>
                            )}
                        </Button>

                        {!isOnline && (
                            <p className="text-xs text-muted-foreground text-center mt-2">
                                Transactions will auto-sync when online
                            </p>
                        )}
                    </div>
                </div>
            </PopoverContent>
        </Popover>
    );
}
