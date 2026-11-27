import { useState, useEffect, useRef, useCallback } from "react";
import { Input } from "@/components/ui/input";
import { Search, Loader2, X, WifiOff } from "lucide-react";
import { ItemCard } from "./ItemCard";
import { fetchItems, getPopularItems, trackItemClick, ItemSearchResult } from "@/lib/itemsApi";
import { toast } from "@/hooks/use-toast";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { useTheme } from "@/contexts/ThemeContext";
import { CartItem } from "./CartPanel";
import { QuantitySelectorDialog } from "./QuantitySelectorDialog";
import { useNetworkStatus } from "@/hooks/useNetworkStatus";
import {
  getCachedItems,
  searchCachedItems,
  cacheItems,
  cachedItemToSearchResult
} from "@/lib/db/itemsCache";

interface InfiniteItemGridProps {
  onItemClick: (item: ItemSearchResult, quantity?: number) => void;
  cart?: CartItem[];
  lastStockUpdate?: Record<string, number>;
}

export function InfiniteItemGrid({ onItemClick, cart = [], lastStockUpdate }: InfiniteItemGridProps) {
  const themeContext = useTheme();
  const { isOnline } = useNetworkStatus();

  const currentTheme = themeContext?.currentTheme || {
    name: 'Default',
    colors: {
      gradientCSS: 'background: #333',
      primaryDark: 'text-blue-600',
      primary: '#333',
      secondary: '#444',
      gradient: ''
    },
    value: 'default',
    label: 'Default',
    color: '#333'
  };

  console.log('📱 InfiniteItemGrid render - theme:', currentTheme?.name, 'online:', isOnline);
  const [items, setItems] = useState<ItemSearchResult[]>([]);
  const [filteredItems, setFilteredItems] = useState<ItemSearchResult[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [initialLoad, setInitialLoad] = useState(true);
  const [isOfflineMode, setIsOfflineMode] = useState(false);

  // Quantity Selector State
  const [qtyDialogOpen, setQtyDialogOpen] = useState(false);
  const [selectedItemForQty, setSelectedItemForQty] = useState<ItemSearchResult | null>(null);

  const observerTarget = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Listen for stock updates from parent
  useEffect(() => {
    if (!lastStockUpdate) return;

    const updateStockInList = (list: ItemSearchResult[]) => {
      return list.map(item => {
        if (lastStockUpdate[item.itemId] !== undefined) {
          return { ...item, currentStock: lastStockUpdate[item.itemId] };
        }
        return item;
      });
    };

    setItems(prev => updateStockInList(prev));
    setFilteredItems(prev => updateStockInList(prev));
  }, [lastStockUpdate]);

  // Load initial items
  useEffect(() => {
    loadItems(1, true);
  }, []);

  // Barcode scanner integration
  useBarcodeScanner({
    onScan: (barcode) => {
      console.log('📷 Barcode scanned:', barcode);
      setSearchQuery(barcode);
      searchInputRef.current?.focus();

      toast({
        title: "Barcode Scanned",
        description: `Searching for: ${barcode}`,
      });
    },
    enabled: true,
  });

  // Debounced search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchQuery) {
        handleSearch(searchQuery);
      } else {
        // Reset to show paginated items when search is cleared
        setFilteredItems(items);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery, items]);

  // Intersection Observer for infinite scroll
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        // Only load more if:
        // 1. Element is visible (intersecting)
        // 2. There are more items to load (hasMore)
        // 3. Not currently loading
        // 4. No active search query (search uses its own logic)
        if (entries[0].isIntersecting && hasMore && !loading && !searchQuery) {
          console.log('📜 Loading more items - Page:', page + 1);
          loadItems(page + 1, false);
        }
      },
      { threshold: 0.1, rootMargin: '100px' } // Start loading 100px before reaching the bottom
    );

    const currentTarget = observerTarget.current;
    if (currentTarget) {
      observer.observe(currentTarget);
    }

    return () => {
      if (currentTarget) {
        observer.unobserve(currentTarget);
      }
    };
  }, [hasMore, loading, page, searchQuery]);

  const loadItems = async (pageNum: number, reset: boolean) => {
    if (loading) return;

    console.log(`🔄 Loading items - Page: ${pageNum}, Reset: ${reset}`);
    setLoading(true);

    try {
      let loadedItems: ItemSearchResult[] = [];
      let moreAvailable = false;

      // ===========================================
      // CACHE-FIRST APPROACH: Always try cache first
      // ===========================================

      // Step 1: Try to load from IndexedDB cache (instant)
      const cached = await getCachedItems(pageNum, 50); // Load 50 items per page from cache
      const cachedItems = cached.items.map(cachedItemToSearchResult);

      if (cachedItems.length > 0) {
        // We have cached items - show them immediately (instant!)
        console.log(`⚡ Loaded ${cachedItems.length} items from cache (instant)`);
        loadedItems = cachedItems;
        moreAvailable = cached.hasMore;
        setIsOfflineMode(false);

        // Show items immediately from cache
        if (reset) {
          setItems(loadedItems);
          setFilteredItems(loadedItems);
          setInitialLoad(false);
        } else {
          const existingIds = new Set(items.map(i => i.itemId));
          const newItems = loadedItems.filter(i => !existingIds.has(i.itemId));
          const allItems = [...items, ...newItems];
          setItems(allItems);
          setFilteredItems(allItems);
        }

        setHasMore(moreAvailable);
        setPage(pageNum);
        setLoading(false);

        // Optional: Background refresh from API (don't await, don't block)
        if (navigator.onLine && isOnline && pageNum === 1) {
          // Only background refresh on first page to update cache
          fetchItems(1, 200, '', 'selling').then(response => {
            if (response.items.length > 0) {
              cacheItems(response.items).catch(err =>
                console.warn('Background cache update failed:', err)
              );
            }
          }).catch(err => console.warn('Background API refresh failed:', err));
        }

        return; // Done - items shown from cache
      }

      // Step 2: Cache is empty - try API (first time or cache cleared)
      console.log('📡 Cache empty, fetching from API...');

      if (!navigator.onLine || !isOnline) {
        // Offline and no cache
        toast({
          title: "📴 Offline - No Cached Data",
          description: "Connect to internet to download products.",
          variant: "destructive",
        });
        setIsOfflineMode(true);
        setLoading(false);
        setInitialLoad(false);
        return;
      }

      try {
        const response = await fetchItems(pageNum, 50, '', 'selling');
        loadedItems = response.items;
        moreAvailable = response.hasMore;

        // Cache the items for next time
        if (loadedItems.length > 0) {
          console.log(`💾 Caching ${loadedItems.length} items...`);
          cacheItems(loadedItems).catch(err =>
            console.warn('Failed to cache items:', err)
          );
        }

        setIsOfflineMode(false);
        console.log(`✅ Loaded ${loadedItems.length} items from API`);
      } catch (apiError: any) {
        console.error('❌ API failed:', apiError.message);
        toast({
          title: "Connection Error",
          description: "Could not load products. Try again.",
          variant: "destructive",
        });
        setLoading(false);
        setInitialLoad(false);
        return;
      }

      if (reset) {
        setItems(loadedItems);
        setFilteredItems(loadedItems);
        setInitialLoad(false);
      } else {
        const existingIds = new Set(items.map(i => i.itemId));
        const newItems = loadedItems.filter(i => !existingIds.has(i.itemId));
        const allItems = [...items, ...newItems];
        setItems(allItems);
        setFilteredItems(allItems);
      }

      setHasMore(moreAvailable);
      setPage(pageNum);
    } catch (error: any) {
      console.error('Error loading items:', error);
      toast({
        title: "Error Loading Items",
        description: error.message || "Failed to load items",
        variant: "destructive",
      });
      setHasMore(false);
    } finally {
      setLoading(false);
    }
  };

  const handleSearch = async (query: string) => {
    if (!query.trim()) {
      setFilteredItems(items);
      return;
    }

    setLoading(true);
    try {
      // CACHE-FIRST APPROACH: Always search IndexedDB first for instant results
      console.log('🔍 Searching cache first for:', query);
      const cachedResults = await searchCachedItems(query);

      if (cachedResults.length > 0) {
        // Show cached results immediately (ultra-fast)
        const searchResults = cachedResults.map(cachedItemToSearchResult);
        setFilteredItems(searchResults);
        console.log(`✅ Found ${cachedResults.length} items in cache (instant)`);

        // ⭐ AUTO-OPEN QUANTITY DIALOG IF EXACTLY 1 RESULT (Strict Match Only)
        if (searchResults.length === 1) {
          const item = searchResults[0];
          const cleanQuery = query.trim();
          if (item.itemCode === cleanQuery || item.barcode === cleanQuery) {
            console.log('🎯 Single EXACT result found - auto-opening quantity dialog');
            setSelectedItemForQty(item);
            setQtyDialogOpen(true);
          }
        }

        // If online, optionally refresh from API in background for freshness
        if (navigator.onLine && isOnline) {
          // Background refresh - don't await, don't block UI
          fetchItems(1, 50, query, 'selling').then(response => {
            if (response.items.length > 0) {
              // Cache the fresh results for next time
              cacheItems(response.items).catch(err =>
                console.warn('Failed to update cache:', err)
              );
            }
          }).catch(err => console.warn('Background refresh failed:', err));
        }
      } else if (navigator.onLine && isOnline) {
        // No cache results, try API
        console.log('📡 No cache results, fetching from API...');
        const response = await fetchItems(1, 50, query, 'selling');
        setFilteredItems(response.items);

        // ⭐ AUTO-OPEN QUANTITY DIALOG IF EXACTLY 1 RESULT (Strict Match Only)
        if (response.items.length === 1) {
          const item = response.items[0];
          const cleanQuery = query.trim();
          if (item.itemCode === cleanQuery || item.barcode === cleanQuery) {
            console.log('🎯 Single EXACT result found - auto-opening quantity dialog');
            setSelectedItemForQty(item);
            setQtyDialogOpen(true);
          }
        }

        // Cache the results
        if (response.items.length > 0) {
          cacheItems(response.items).catch(err =>
            console.warn('Failed to cache search results:', err)
          );
        }
      } else {
        // Offline and no cache
        console.log('📴 Offline with no cached results for:', query);
        setFilteredItems([]);
        toast({
          title: "No Results",
          description: "Item not found in offline cache. Sync when online.",
        });
      }
    } catch (error) {
      console.error('Error searching items:', error);

      // Final fallback - try cache search one more time
      try {
        const cachedResults = await searchCachedItems(query);
        if (cachedResults.length > 0) {
          const searchResults = cachedResults.map(cachedItemToSearchResult);
          setFilteredItems(searchResults);

          // ⭐ AUTO-OPEN QUANTITY DIALOG IF EXACTLY 1 RESULT (Strict Match Only)
          if (searchResults.length === 1) {
            const item = searchResults[0];
            const cleanQuery = query.trim();
            if (item.itemCode === cleanQuery || item.barcode === cleanQuery) {
              console.log('🎯 Single EXACT result found - auto-opening quantity dialog');
              setSelectedItemForQty(item);
              setQtyDialogOpen(true);
            }
          }
          return;
        }
      } catch (cacheError) {
        console.error('Cache search also failed:', cacheError);
      }

      toast({
        title: "Search Error",
        description: "Failed to search items",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const handleItemClick = useCallback((item: ItemSearchResult) => {
    trackItemClick(item.itemId);
    onItemClick(item, 1); // Default quantity 1

    // Update popularity in current list
    const updated = items.map(i =>
      i.itemId === item.itemId
        ? { ...i, clickCount: (i.clickCount || 0) + 1 }
        : i
    );
    setItems(updated);
    // Toast is handled by SellingNew.tsx handleItemClick (shows success or stock error)
  }, [items, onItemClick]);

  const handleLongPress = useCallback((item: ItemSearchResult) => {
    setSelectedItemForQty(item);
    setQtyDialogOpen(true);
  }, []);

  const handleCustomQuantityConfirm = (item: ItemSearchResult, qty: number) => {
    trackItemClick(item.itemId);
    onItemClick(item, qty);

    // Update popularity in current list
    const updated = items.map(i =>
      i.itemId === item.itemId
        ? { ...i, clickCount: (i.clickCount || 0) + 1 }
        : i
    );
    setItems(updated);

    // ⭐ CLEAR SEARCH QUERY to prevent dialog from reopening after barcode scan
    setSearchQuery("");
    // Toast is handled by SellingNew.tsx handleItemClick (shows success or stock error)
  };

  // Calculate total quantity in cart for each item
  const getCartQuantity = (itemId: string) => {
    return cart.reduce((total, cartItem) => {
      if (cartItem.item.itemId === itemId) {
        return total + cartItem.quantity;
      }
      return total;
    }, 0);
  };

  return (
    <div className="flex flex-col h-full p-4">
      {/* Search Bar */}
      <div className="flex-shrink-0 bg-background pb-4">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-muted-foreground w-5 h-5" />
          <Input
            ref={searchInputRef}
            type="text"
            placeholder="Search items..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-12 pr-10 h-12 border-0 shadow-sm focus:shadow-md rounded-lg text-lg font-medium"
          />
          {searchQuery && (
            <button
              onClick={() => {
                setSearchQuery("");
                searchInputRef.current?.focus();
              }}
              className="absolute right-0 top-0 h-full px-3 text-destructive hover:bg-destructive/10 rounded-r-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          )}

          {loading && searchQuery && (
            <Loader2 className="absolute right-10 top-1/2 transform -translate-y-1/2 w-4 h-4 animate-spin text-primary" />
          )}
        </div>

        {/* Results count */}
        <div className="flex items-center justify-between mt-2 text-sm text-muted-foreground">
          <span>
            {searchQuery
              ? `${filteredItems.length} result${filteredItems.length !== 1 ? 's' : ''} found`
              : `${filteredItems.length} items available`
            }
          </span>
        </div>
      </div>

      {/* Items Grid */}
      <div className="flex-1 overflow-y-auto pr-2 min-h-0">
        {initialLoad && loading ? (
          <div className="flex items-center justify-center h-64">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-64 text-muted-foreground">
            <Search className="w-16 h-16 mb-4 opacity-20" />
            <p className="text-lg">
              {searchQuery ? `No items found for "${searchQuery}"` : "No items available"}
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredItems.map((item) => (
                <ItemCard
                  key={`${item.itemId}-${currentTheme.value}`}
                  item={item}
                  onClick={handleItemClick}
                  onLongPress={handleLongPress}
                  cartQuantity={getCartQuantity(item.itemId)}
                />
              ))}
            </div>

            {/* Loading indicator for infinite scroll */}
            {!searchQuery && (
              <div
                ref={observerTarget}
                className="flex justify-center py-8 min-h-[60px]"
              >
                {loading && (
                  <div className="flex items-center gap-2 text-primary">
                    <Loader2 className="w-6 h-6 animate-spin" />
                    <span>Loading more items...</span>
                  </div>
                )}
                {!loading && !hasMore && filteredItems.length > 0 && (
                  <p className="text-sm text-muted-foreground">
                    All items loaded ({filteredItems.length} total)
                  </p>
                )}
                {!loading && hasMore && (
                  <p className="text-sm text-muted-foreground">
                    Scroll for more...
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>

      <QuantitySelectorDialog
        isOpen={qtyDialogOpen}
        onClose={() => setQtyDialogOpen(false)}
        onConfirm={handleCustomQuantityConfirm}
        item={selectedItemForQty}
      />
    </div>
  );
}
