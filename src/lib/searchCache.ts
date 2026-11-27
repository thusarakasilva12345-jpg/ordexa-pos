/**
 * Client-side search cache for offline/low signal support
 * Caches search results and frequently searched items
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresIn: number; // milliseconds
}

class SearchCache {
  private cache = new Map<string, CacheEntry<any>>();
  private defaultTTL = 5 * 60 * 1000; // 5 minutes
  private recentSearchesTTL = 30 * 60 * 1000; // 30 minutes for recent items

  /**
   * Get cached data
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);

    if (!entry) {
      return null;
    }

    // Check if expired
    if (Date.now() - entry.timestamp > entry.expiresIn) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Set cached data
   */
  set<T>(key: string, data: T, ttl: number = this.defaultTTL): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now(),
      expiresIn: ttl
    });

    // Persist to localStorage for offline support
    this.persistToStorage(key, data, ttl);
  }

  /**
   * Invalidate specific keys or keys starting with a prefix
   */
  invalidate(prefix: string): void {
    const keysToDelete: string[] = [];

    // Find matching keys
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        keysToDelete.push(key);
      }
    }

    // Delete from memory cache
    keysToDelete.forEach(key => this.cache.delete(key));

    // Delete from localStorage
    try {
      const storageKeys = Object.keys(localStorage);
      storageKeys.forEach(key => {
        if (key.startsWith(`search_cache_${prefix}`)) {
          localStorage.removeItem(key);
        }
      });
    } catch (e) {
      console.warn('Failed to invalidate localStorage cache:', e);
    }
  }

  /**
   * Check if key exists and is valid
   */
  has(key: string): boolean {
    return this.get(key) !== null;
  }

  /**
   * Clear all cache
   */
  clear(): void {
    this.cache.clear();
    this.clearStorage();
  }

  /**
   * Clear expired entries
   */
  clearExpired(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now - entry.timestamp > entry.expiresIn) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Persist to localStorage for offline support
   */
  private persistToStorage(key: string, data: any, ttl: number): void {
    try {
      const storageKey = `search_cache_${key}`;
      const entry: CacheEntry<any> = {
        data,
        timestamp: Date.now(),
        expiresIn: ttl
      };
      localStorage.setItem(storageKey, JSON.stringify(entry));
    } catch (e) {
      // Silently fail if localStorage is full
      console.warn('Failed to persist cache to localStorage:', e);
    }
  }

  /**
   * Load from localStorage (for offline support)
   */
  loadFromStorage(key: string): any | null {
    try {
      const storageKey = `search_cache_${key}`;
      const stored = localStorage.getItem(storageKey);

      if (!stored) {
        return null;
      }

      const entry: CacheEntry<any> = JSON.parse(stored);

      // Check if expired
      if (Date.now() - entry.timestamp > entry.expiresIn) {
        localStorage.removeItem(storageKey);
        return null;
      }

      return entry.data;
    } catch (e) {
      return null;
    }
  }

  /**
   * Clear localStorage cache
   */
  private clearStorage(): void {
    try {
      const keys = Object.keys(localStorage);
      keys.forEach(key => {
        if (key.startsWith('search_cache_')) {
          localStorage.removeItem(key);
        }
      });
    } catch (e) {
      console.warn('Failed to clear localStorage cache:', e);
    }
  }

  /**
   * Get cache statistics
   */
  getStats(): { size: number; keys: string[] } {
    return {
      size: this.cache.size,
      keys: Array.from(this.cache.keys())
    };
  }
}

// Export singleton instance
export const searchCache = new SearchCache();

// Clear expired entries every 5 minutes
setInterval(() => {
  searchCache.clearExpired();
}, 5 * 60 * 1000);
