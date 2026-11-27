/**
 * Network Status Service
 * 
 * Provides real-time online/offline detection with:
 * - Browser's navigator.onLine
 * - Actual API ping to confirm connectivity
 * - Event-based updates for reactive UI
 */

type NetworkStatusCallback = (isOnline: boolean) => void;

class NetworkStatusService {
    private isOnline: boolean = navigator.onLine;
    private listeners: Set<NetworkStatusCallback> = new Set();
    private pingInterval: number | null = null;
    private apiBaseUrl: string;

    constructor() {
        // Use VITE_API_URL or default to localhost:3000 (where Express runs)
        this.apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000';
        console.log('🔌 NetworkStatus initialized with URL:', this.apiBaseUrl);
        this.setupEventListeners();
        this.startPing();
    }

    private setupEventListeners(): void {
        window.addEventListener('online', () => this.handleOnline());
        window.addEventListener('offline', () => this.handleOffline());
    }

    private handleOnline(): void {
        console.log('🌐 Browser reports: ONLINE');
        // Verify with actual API ping
        this.checkConnectivity();
    }

    private handleOffline(): void {
        console.log('📴 Browser reports: OFFLINE');
        this.updateStatus(false);
    }

    private updateStatus(online: boolean): void {
        if (this.isOnline !== online) {
            this.isOnline = online;
            console.log(`🔄 Network status changed: ${online ? 'ONLINE' : 'OFFLINE'}`);

            // Notify all listeners
            this.listeners.forEach(callback => {
                try {
                    callback(online);
                } catch (error) {
                    console.error('Error in network status listener:', error);
                }
            });
        }
    }

    /**
     * Actually ping the API to verify connectivity
     */
    async checkConnectivity(): Promise<boolean> {
        const url = `${this.apiBaseUrl}/health`;
        console.log(`🔄 Pinging: ${url}`);

        try {
            const controller = new AbortController();
            const timeoutId = setTimeout(() => controller.abort(), 5000);

            // VITE_API_URL already includes /api, so just append /health
            const response = await fetch(url, {
                method: 'GET',
                signal: controller.signal,
                cache: 'no-store',
            });

            clearTimeout(timeoutId);

            const online = response.ok;
            console.log(`✅ Health: ${response.status} → ${online ? 'ONLINE' : 'OFFLINE'}`);
            this.updateStatus(online);

            return online;
        } catch (error: any) {
            console.log(`🔴 Ping failed: ${error.message || error}`);
            this.updateStatus(false);
            return false;
        }
    }

    /**
     * Start periodic connectivity checks
     */
    startPing(intervalMs: number = 15000): void { // Reduced from 30s to 15s
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
        }

        // Initial check
        this.checkConnectivity();

        // Periodic checks
        this.pingInterval = window.setInterval(() => {
            this.checkConnectivity();
        }, intervalMs);
    }

    /**
     * Stop periodic connectivity checks
     */
    stopPing(): void {
        if (this.pingInterval) {
            clearInterval(this.pingInterval);
            this.pingInterval = null;
        }
    }

    /**
     * Get current online status
     */
    getStatus(): boolean {
        return this.isOnline;
    }

    /**
     * Subscribe to network status changes
     */
    subscribe(callback: NetworkStatusCallback): () => void {
        this.listeners.add(callback);

        // Immediately notify with current status
        callback(this.isOnline);

        // Return unsubscribe function
        return () => {
            this.listeners.delete(callback);
        };
    }

    /**
     * Wait for online status (returns immediately if already online)
     */
    async waitForOnline(timeoutMs: number = 60000): Promise<boolean> {
        if (this.isOnline) return true;

        return new Promise((resolve) => {
            const timeout = setTimeout(() => {
                unsubscribe();
                resolve(false);
            }, timeoutMs);

            const unsubscribe = this.subscribe((online) => {
                if (online) {
                    clearTimeout(timeout);
                    unsubscribe();
                    resolve(true);
                }
            });
        });
    }
}

// Singleton instance
export const networkStatus = new NetworkStatusService();

// Export type for React hooks
export type { NetworkStatusCallback };
