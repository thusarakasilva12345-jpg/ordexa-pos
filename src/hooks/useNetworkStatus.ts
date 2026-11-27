/**
 * React Hook for Network Status
 * 
 * Provides reactive online/offline status for UI components.
 */

import { useState, useEffect } from 'react';
import { networkStatus } from '../lib/sync/networkStatus';

export function useNetworkStatus() {
    const [isOnline, setIsOnline] = useState(networkStatus.getStatus());

    useEffect(() => {
        const unsubscribe = networkStatus.subscribe(setIsOnline);
        return unsubscribe;
    }, []);

    return {
        isOnline,
        checkConnectivity: () => networkStatus.checkConnectivity(),
    };
}
