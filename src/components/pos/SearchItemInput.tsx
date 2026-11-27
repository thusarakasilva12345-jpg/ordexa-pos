import { useState, useEffect, useRef } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { searchItems, Item as DBItem } from "@/lib/inventoryApi";
import { Item } from "@/types/pos";
import { Search, Plus, Package } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";

interface SearchItemInputProps {
  onItemSelect: (item: Item, autoAdd?: boolean) => void;
  onAddNewItem?: () => void;
  mode: "selling" | "buying";
  autoFocus?: boolean;
  placeholder?: string;
  externalQuery?: string; // For barcode scanner integration
}

export const SearchItemInput = ({
  onItemSelect,
  onAddNewItem,
  mode,
  autoFocus = true,
  placeholder = "Scan barcode or search item...",
  externalQuery
}: SearchItemInputProps) => {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Item[]>([]);
  const [showResults, setShowResults] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(mode === "selling");
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const lastAutoAddedBarcode = useRef<string | null>(null); // Prevent duplicate auto-adds
  const autoAddTimer = useRef<NodeJS.Timeout | null>(null);
  const lastSearchQuery = useRef<string>(""); // Track last searched query to prevent duplicate searches
  const hasSelectedRef = useRef(false); // Prevent multiple selections of same item

  // Handle external query (barcode scanner)
  useEffect(() => {
    if (externalQuery && externalQuery.trim()) {
      // CRITICAL: Prevent processing the same barcode if already in cooldown
      if (lastAutoAddedBarcode.current === externalQuery.trim()) {
        console.log('⏱️ Barcode in cooldown period:', externalQuery.trim());
        return;
      }

      // Reset selection guard
      hasSelectedRef.current = false;

      // Set query to trigger search
      setQuery(externalQuery);
    } else if (externalQuery === "" && query !== "") {
      // Only clear query if external query was explicitly cleared
      // AND we have a query to clear (prevents clearing during normal operation)
      console.log('🧹 External query cleared - resetting search');
      setQuery("");
      lastSearchQuery.current = "";
      setShowResults(false);
    }
  }, [externalQuery]);

  useEffect(() => {
    // Clear previous timer
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    if (query.trim().length >= 1) {
      // Check if this is the same query we just searched
      if (query.trim() === lastSearchQuery.current) {
        console.log('⏭️ Skipping duplicate search for:', query.trim());
        return;
      }

      setIsLoading(true);

      // Adaptive debounce: faster for barcodes (numeric), slower for text search
      const isBarcodeSearch = /^\d+$/.test(query.trim());
      const debounceDelay = isBarcodeSearch ? 100 : 500; // 100ms for barcodes, 500ms for text

      // Debounce search
      debounceTimer.current = setTimeout(async () => {
        try {
          // Mark this query as searched
          lastSearchQuery.current = query.trim();

          const dbItems = await searchItems(query.trim(), mode);

          console.log('📦 Search results:', dbItems); // Debug log

          // Map database items to component Item format
          let items: Item[] = dbItems.map(item => ({
            itemId: item.item_id,
            itemCode: item.item_code,
            itemName: item.item_name,
            categoryName: item.category_name || 'Uncategorized',
            unit: item.unit,
            buyingPrice: Number(item.buying_price) || 0,
            sellingPrice: Number(item.selling_price) || 0,
            currentStock: Number(item.current_stock) || 0,
            barcode: item.barcode,
            // Ice cream fields
            itemType: (item as any).item_type,
            canSellByScoop: (item as any).can_sell_by_scoop,
            canSellDirect: (item as any).can_sell_direct,
            scoopPrice: (item as any).scoop_price ? Number((item as any).scoop_price) : undefined,
            containerPrice: (item as any).container_price ? Number((item as any).container_price) : undefined,
            containerSize: (item as any).container_size ? Number((item as any).container_size) : undefined,
            conversionRatio: (item as any).conversion_ratio ? Number((item as any).conversion_ratio) : undefined,
            linkedItemId: (item as any).linked_item_id
          }));

          console.log('🔄 Mapped items:', items); // Debug log

          // Filter based on stock preference (only for buying mode)
          if (inStockOnly && mode === 'buying') {
            items = items.filter(item => item.currentStock > 0);
          }

          // For selling mode, allow all items (including 0 stock) to be sold
          // The warning will be shown when adding to cart

          setResults(items.slice(0, 20));
          setShowResults(true);
          setIsLoading(false);

          // Auto-select if barcode exact match (only one result from barcode search) and in selling mode
          if (isBarcodeSearch && items.length === 1 && mode === 'selling') {
            // Use barcode if available, otherwise use itemCode for comparison
            const itemBarcode = items[0].barcode || items[0].itemCode;
            const searchedBarcode = query.trim();

            // Only auto-select if the barcode/itemCode matches what was searched
            const isExactMatch = itemBarcode === searchedBarcode || items[0].itemCode === searchedBarcode;

            if (!isExactMatch) {
              console.log('⏭️ Not an exact barcode match, skipping auto-select');
              return;
            }

            // Prevent duplicate auto-selects of the same barcode
            if (lastAutoAddedBarcode.current === searchedBarcode) {
              console.log('⏭️ Skipping duplicate barcode auto-select:', searchedBarcode);
              return;
            }

            console.log('🎯 Barcode exact match - selecting item:', searchedBarcode);

            // Set the barcode tracker and cooldown
            lastAutoAddedBarcode.current = searchedBarcode;

            // Clear the cooldown after 1 second
            if (autoAddTimer.current) {
              clearTimeout(autoAddTimer.current);
            }
            autoAddTimer.current = setTimeout(() => {
              lastAutoAddedBarcode.current = null;
              console.log('✅ Barcode cooldown reset - ready for next scan');
            }, 1000);

            // Trigger selection immediately - no setTimeout needed
            handleSelect(items[0], true); // Mark as auto-add to keep dropdown open

            // IMPORTANT: Keep dropdown visible to show item name after barcode scan
            console.log('📋 Keeping dropdown visible with results:', items.length);
            setShowResults(true);
          }
        } catch (error) {
          console.error('❌ Search error:', error);
          setResults([]);
          setShowResults(false);
          setIsLoading(false);
        }
      }, debounceDelay);
    } else {
      setResults([]);
      setShowResults(false);
      setIsLoading(false);
      lastSearchQuery.current = ""; // Reset when query is cleared
    }

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [query, inStockOnly, mode]);

  const handleSelect = (item: Item, isAutoAdd: boolean = false) => {
    // Prevent multiple selections in rapid succession
    if (hasSelectedRef.current) {
      console.log('⏭️ BLOCKED: Duplicate selection prevented for', item.itemName);
      return;
    }

    console.log('✅ SELECTING:', item.itemName, 'Auto:', isAutoAdd);
    hasSelectedRef.current = true;

    // Call the parent callback to populate fields
    onItemSelect(item, isAutoAdd);

    // Update the search query to show item name instead of barcode
    console.log('📝 Updating search field to show item name:', item.itemName);
    setQuery(item.itemName);

    // For barcode auto-selects, keep dropdown visible
    // For manual clicks, close the dropdown
    if (!isAutoAdd) {
      console.log('🚪 Closing dropdown (manual click)');
      setShowResults(false);
    } else {
      console.log('📌 Keeping dropdown open (barcode auto-select)');
    }

    // Reset the guard immediately for next operation
    setTimeout(() => {
      hasSelectedRef.current = false;
      console.log('🔓 Selection guard reset');
    }, 50);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && results.length > 0) {
      handleSelect(results[0]);
    }
    if (e.key === 'Escape') {
      setShowResults(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toFixed(2)}`;
  };

  const getStockStatusColor = (stock: number) => {
    if (stock === 0) return "text-destructive";
    if (stock < 10) return "text-warning";
    return "text-success";
  };

  // Log dropdown visibility state
  console.log('🎨 Dropdown state - showResults:', showResults, 'results:', results.length, 'query:', query);

  return (
    <div className="relative flex-1">
      <div className="flex items-center justify-between mb-2">
        <Label htmlFor="search-item">Item Search</Label>
        {mode === "buying" && (
          <div className="flex items-center gap-2">
            <Checkbox
              id="in-stock-only"
              checked={inStockOnly}
              onCheckedChange={(checked) => setInStockOnly(checked as boolean)}
            />
            <label
              htmlFor="in-stock-only"
              className="text-sm text-muted-foreground cursor-pointer"
            >
              Only items in stock
            </label>
          </div>
        )}
      </div>
      <div className="relative">
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input
          id="search-item"
          autoFocus={autoFocus}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={placeholder}
          className="pl-9 focus-visible:ring-0 focus-visible:ring-offset-0"
        />
      </div>

      {showResults && (
        <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-md shadow-lg max-h-72 overflow-auto">
          {isLoading ? (
            <div className="px-4 py-8 text-center text-muted-foreground">
              Searching...
            </div>
          ) : results.length > 0 ? (
            results.map((item) => (
              <button
                key={item.itemId}
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  console.log('🖱️ CLICKED item in dropdown:', item.itemName);
                  handleSelect(item);
                }}
                className="w-full px-4 py-3 text-left hover:bg-accent hover:text-accent-foreground border-b border-border last:border-b-0 transition-colors"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="font-medium">{item.itemName}</div>
                    <div className="text-sm text-muted-foreground mt-1">
                      {item.itemCode} • {item.categoryName}
                    </div>
                  </div>
                  <div className="text-right ml-4">
                    <div className="text-sm font-medium">
                      {mode === "selling" ? formatCurrency(item.sellingPrice) : formatCurrency(item.buyingPrice || 0)}
                    </div>
                    <div className={`text-xs mt-1 font-medium flex items-center gap-1 ${getStockStatusColor(item.currentStock)}`}>
                      <Package className="w-3 h-3" />
                      {item.currentStock} {item.unit}
                    </div>
                  </div>
                </div>
              </button>
            ))
          ) : (
            <div className="px-4 py-6 text-center">
              <div className="text-muted-foreground mb-3">No items found</div>
              {mode === "buying" && onAddNewItem && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowResults(false);
                    onAddNewItem();
                  }}
                  className="gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Add as new item
                </Button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
