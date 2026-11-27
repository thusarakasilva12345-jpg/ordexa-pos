import { useState, useEffect, useRef } from "react";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { Plus, Package, Search, Trash2, Eye, IceCream } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { deleteItem } from "@/lib/inventoryApi";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:7071/api";

interface Scope {
  id: string;
  name: string;
  item_code: string;
  barcode?: string;
  unit: string;
  current_stock: number;
  package_size: number; // Conversion ratio (scopes per liter)
  conversion_ratio: number; // Same as package_size
  description?: string;
  active_buckets: number;
  total_remaining: number;
  created_at: string;
}

interface IceCreamItem {
  id: string;
  name: string;
  item_code: string;
  barcode?: string;
  unit: string;
  current_stock: number;
  package_size: number;
  remaining_liters: number;
  category_name: string;
  selling_price: number;
}

interface ScopeItem {
  id: string;
  name: string;
  item_code: string;
  barcode?: string;
  unit: string;
  current_stock: number;
  package_size: number;
  remaining_liters: number;
  scopes_per_unit: number;
  category_name: string;
}

export default function InventoryScopes() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const { user } = useAuth();

  // Debounce timers for search optimization
  const bulkSearchTimer = useRef<NodeJS.Timeout | null>(null);
  const iceCreamSearchTimer = useRef<NodeJS.Timeout | null>(null);
  const createScopeSearchTimer = useRef<NodeJS.Timeout | null>(null);

  // Main States
  const [scopes, setScopes] = useState<Scope[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedScope, setSelectedScope] = useState<Scope | null>(null);

  // Bulk Item Search States  
  const [bulkSearchQuery, setBulkSearchQuery] = useState("");
  const [bulkItems, setBulkItems] = useState<IceCreamItem[]>([]);
  const [searchingBulk, setSearchingBulk] = useState(false);
  const [selectedBulkItem, setSelectedBulkItem] = useState<IceCreamItem | null>(null);
  
  // Transfer from parent to child states
  const [boundScopes, setBoundScopes] = useState<Scope[]>([]);
  const [loadingBoundScopes, setLoadingBoundScopes] = useState(false);
  const [selectedChildScope, setSelectedChildScope] = useState<Scope | null>(null);
  const [transferQuantitySimple, setTransferQuantitySimple] = useState("");
  const [transferringSimple, setTransferringSimple] = useState(false);

  // Create Scope Dialog
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState("");
  const newScopeUnit = "PCS"; // Fixed unit for scopes
  const [conversionRatio, setConversionRatio] = useState(10); // Editable conversion ratio (default 10)
  const [createScopeSearch, setCreateScopeSearch] = useState("");
  const [createScopeSearchResults, setCreateScopeSearchResults] = useState<IceCreamItem[]>([]);
  const [searchingCreateScope, setSearchingCreateScope] = useState(false);
  const [selectedParentItems, setSelectedParentItems] = useState<IceCreamItem[]>([])

  // Add Item Dialog
  const [showAddItemDialog, setShowAddItemDialog] = useState(false);
  const [iceCreamSearch, setIceCreamSearch] = useState("");
  const [iceCreamItems, setIceCreamItems] = useState<IceCreamItem[]>([]);
  const [searchingIceCream, setSearchingIceCream] = useState(false);

  // View Items Dialog
  const [showViewItemsDialog, setShowViewItemsDialog] = useState(false);
  const [scopeItems, setScopeItems] = useState<ScopeItem[]>([]);
  const [loadingScopeItems, setLoadingScopeItems] = useState(false);

  // Transfer Dialog
  const [showTransferDialog, setShowTransferDialog] = useState(false);
  const [transferScope, setTransferScope] = useState<Scope | null>(null);
  const [transferBoundItems, setTransferBoundItems] = useState<ScopeItem[]>([]);
  const [loadingBoundItems, setLoadingBoundItems] = useState(false);
  const [selectedTransferItem, setSelectedTransferItem] = useState<ScopeItem | null>(null);
  const [transferQuantity, setTransferQuantity] = useState("");
  const [transferring, setTransferring] = useState(false);

  // Load scopes on mount
  useEffect(() => {
    loadScopes();
    
    // Cleanup timers on unmount
    return () => {
      if (bulkSearchTimer.current) clearTimeout(bulkSearchTimer.current);
      if (iceCreamSearchTimer.current) clearTimeout(iceCreamSearchTimer.current);
      if (createScopeSearchTimer.current) clearTimeout(createScopeSearchTimer.current);
    };
  }, []);

  // Load all scopes
  const loadScopes = async () => {
    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/scopes`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) throw new Error("Failed to load scopes");

      const data = await response.json();
      setScopes(data);
    } catch (error) {
      console.error("Load scopes error:", error);
      toast({
        title: "Failed to Load Scopes",
        description: "Could not load scope items",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Search bulk ice cream items for create scope dialog
  const searchBulkItemsForCreate = async (query: string) => {
    if (!query.trim()) {
      setCreateScopeSearchResults([]);
      return;
    }

    setSearchingCreateScope(true);
    try {
      // Normalize query: trim and collapse multiple spaces
      const normalizedQuery = query.trim().replace(/\s+/g, ' ');
      
      const response = await fetch(
        `${API_URL}/items/ice-cream?query=${encodeURIComponent(normalizedQuery)}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to search items");

      const data = await response.json();
      setCreateScopeSearchResults(data);
    } catch (error) {
      console.error("Search error:", error);
      toast({
        title: "Search Failed",
        description: "Failed to search ice cream items",
        variant: "destructive",
      });
    } finally {
      setSearchingCreateScope(false);
    }
  };

  // Handle search input change for create scope with debouncing
  const handleCreateScopeSearchChange = (value: string) => {
    setCreateScopeSearch(value);
    
    // Clear existing timer
    if (createScopeSearchTimer.current) {
      clearTimeout(createScopeSearchTimer.current);
    }

    const trimmedValue = value.trim();
    
    // Immediate clear for empty query
    if (trimmedValue.length === 0) {
      setCreateScopeSearchResults([]);
      return;
    }

    // Check if it looks like a barcode (all digits, length > 8)
    const isBarcodeSearch = /^\d{8,}$/.test(trimmedValue);
    const debounceDelay = isBarcodeSearch ? 100 : 300; // Faster for barcodes

    // Debounce search
    createScopeSearchTimer.current = setTimeout(() => {
      searchBulkItemsForCreate(trimmedValue);
    }, debounceDelay);
  };

  // Add parent item to selected list
  const handleAddParentItem = (item: IceCreamItem) => {
    // Check if already added
    if (selectedParentItems.find((i) => i.id === item.id)) {
      toast({
        title: "Already Added",
        description: `${item.name} is already in the binding list`,
        variant: "destructive",
      });
      return;
    }

    setSelectedParentItems([...selectedParentItems, item]);
    setCreateScopeSearch("");
    setCreateScopeSearchResults([]);
    
    toast({
      title: "Parent Item Added",
      description: `${item.name} will be bound to this scope`,
    });
  };

  // Remove parent item from selected list
  const handleRemoveParentItem = (itemId: string) => {
    setSelectedParentItems(selectedParentItems.filter((i) => i.id !== itemId));
  };

  // Create new scope
  const handleCreateScope = async () => {
    if (!newScopeName.trim()) {
      toast({
        title: "Missing Information",
        description: "Please enter scope name",
        variant: "destructive",
      });
      return;
    }

    if (selectedParentItems.length === 0) {
      toast({
        title: "No Parent Items",
        description: "Please add at least one bulk ice cream item to bind with this scope",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      // Step 1: Create the scope
      const createResponse = await fetch(`${API_URL}/scope-items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          name: newScopeName,
          unit: newScopeUnit,
          conversionRatio: conversionRatio, // Always 10
          parentItems: selectedParentItems.map(item => item.id), // Send parent IDs
        }),
      });

      if (!createResponse.ok) throw new Error("Failed to create scope");

      const newScope = await createResponse.json();

      toast({
        title: "Scope Created! ✅",
        description: `Created ${newScopeName} with ${selectedParentItems.length} bound item(s)`,
      });

      // Refresh scopes list
      await loadScopes();

      // Close dialog and reset
      setShowCreateDialog(false);
      setNewScopeName("");
      setSelectedParentItems([]);
      setCreateScopeSearch("");
      setCreateScopeSearchResults([]);
    } catch (error) {
      console.error("Create scope error:", error);
      toast({
        title: "Creation Failed",
        description: "Failed to create scope item",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Delete scope (also deletes from inventory)
  const handleDeleteScope = async (scope: Scope) => {
    if (!confirm(`Are you sure you want to delete "${scope.name}"?\n\nThis will permanently delete it from inventory and remove all scope links. This action cannot be undone.`)) {
      return;
    }

    setLoading(true);
    try {
      // Step 1: Remove all scope source links first
      const linksResponse = await fetch(`${API_URL}/scope-links/${scope.id}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (linksResponse.ok) {
        const links = await linksResponse.json();
        
        // Delete each link
        for (const link of links) {
          await fetch(`${API_URL}/scope-links/${link.parent_item_id}/${link.scope_item_id}`, {
            method: "DELETE",
            headers: {
              Authorization: `Bearer ${localStorage.getItem("token")}`,
            },
          });
        }
        
        console.log(`Removed ${links.length} scope link(s) for ${scope.name}`);
      }

      // Step 2: Now delete the item from inventory
      await deleteItem(scope.id);

      toast({
        title: "Scope Deleted",
        description: `Successfully deleted ${scope.name} from inventory`,
      });

      // Refresh scopes list
      await loadScopes();
    } catch (error: any) {
      console.error("Delete scope error:", error);
      toast({
        title: "Delete Failed",
        description: error.message || "Failed to delete scope",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Select bulk item and load bound scopes
  const handleSelectBulkItem = (item: IceCreamItem) => {
    setSelectedBulkItem(item);
    loadBoundScopes(item.id);
  };

  // Load scopes that are bound to this parent item
  const loadBoundScopes = async (parentItemId: string) => {
    setLoadingBoundScopes(true);
    try {
      // Get all scopes that have this item as a parent
      const response = await fetch(`${API_URL}/scope-links/${parentItemId}`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) throw new Error("Failed to load bound scopes");

      const links = await response.json();
      
      // Extract unique scope IDs
      const scopeIds = [...new Set(links.map((link: any) => link.id))];
      
      if (scopeIds.length === 0) {
        setBoundScopes([]);
        setLoadingBoundScopes(false);
        return;
      }

      // Get all scopes and filter bound ones
      const scopesResponse = await fetch(`${API_URL}/scopes`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!scopesResponse.ok) throw new Error("Failed to load scopes");

      const allScopes = await scopesResponse.json();
      const filteredScopes = allScopes.filter((scope: Scope) =>
        scopeIds.includes(scope.id)
      );

      setBoundScopes(filteredScopes);
    } catch (error) {
      console.error("Load bound scopes error:", error);
      toast({
        title: "Failed to Load Scopes",
        description: "Could not load scopes bound to this item",
        variant: "destructive",
      });
      setBoundScopes([]);
    } finally {
      setLoadingBoundScopes(false);
    }
  };

  // Handle simple transfer from parent to child
  const handleSimpleTransfer = async () => {
    if (!selectedBulkItem || !selectedChildScope) {
      toast({
        title: "Missing Information",
        description: "Please select a scope to transfer to",
        variant: "destructive",
      });
      return;
    }

    const quantity = parseFloat(transferQuantitySimple);
    if (isNaN(quantity) || quantity <= 0) {
      toast({
        title: "Invalid Quantity",
        description: "Please enter a valid quantity greater than 0",
        variant: "destructive",
      });
      return;
    }

    if (quantity > selectedBulkItem.remaining_liters) {
      toast({
        title: "Insufficient Stock",
        description: `Only ${selectedBulkItem.remaining_liters.toFixed(2)} liters available`,
        variant: "destructive",
      });
      return;
    }

    setTransferringSimple(true);
    try {
      const scopeRatio = selectedChildScope.conversion_ratio || selectedChildScope.package_size || 10;
      
      const response = await fetch(`${API_URL}/transfers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          scopeItemId: selectedChildScope.id,
          sourceItemId: selectedBulkItem.id,
          quantity: quantity,
          conversionRatio: scopeRatio,
          performedBy: user?.username || "Unknown",
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to transfer");
      }

      const scopeUnits = quantity * scopeRatio;

      toast({
        title: "Transfer Successful! ✅",
        description: `Transferred ${quantity}L from ${selectedBulkItem.name} → ${scopeUnits} scopes added to ${selectedChildScope.name}`,
      });

      // Refresh and reset
      await loadScopes();
      searchBulkItems(bulkSearchQuery); // Refresh bulk item
      setTransferQuantitySimple("");
      setSelectedChildScope(null);
    } catch (error: any) {
      console.error("Transfer error:", error);
      toast({
        title: "Transfer Failed",
        description: error.message || "Could not complete transfer",
        variant: "destructive",
      });
    } finally {
      setTransferringSimple(false);
    }
  };

  // Search bulk ice cream items
  const searchBulkItems = async (query: string) => {
    setSearchingBulk(true);
    try {
      // Normalize query: trim and collapse multiple spaces
      const normalizedQuery = query.trim().replace(/\s+/g, ' ');
      
      const response = await fetch(
        `${API_URL}/items/ice-cream?query=${encodeURIComponent(normalizedQuery)}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to search bulk items");

      const data = await response.json();
      // Parse numeric fields from strings to numbers
      const items = data.value || data || [];
      const parsedData = items.map((item: any) => ({
        ...item,
        current_stock: parseFloat(item.current_stock) || 0,
        package_size: parseFloat(item.package_size) || 1,
        remaining_liters: parseFloat(item.remaining_liters) || 0,
        selling_price: parseFloat(item.selling_price) || 0,
      }));
      setBulkItems(parsedData);
    } catch (error) {
      console.error("Search bulk items error:", error);
      toast({
        title: "Search Failed",
        description: "Failed to search for bulk ice cream items",
        variant: "destructive",
      });
    } finally {
      setSearchingBulk(false);
    }
  };

  // Handle bulk search input change with debouncing
  const handleBulkSearchChange = (value: string) => {
    setBulkSearchQuery(value);
    
    // Clear existing timer
    if (bulkSearchTimer.current) {
      clearTimeout(bulkSearchTimer.current);
    }

    const trimmedValue = value.trim();
    
    // Immediate search for empty query or long exact barcodes
    if (trimmedValue.length === 0) {
      searchBulkItems("");
      return;
    }

    // Check if it looks like a barcode (all digits, length > 8)
    const isBarcodeSearch = /^\d{8,}$/.test(trimmedValue);
    const debounceDelay = isBarcodeSearch ? 100 : 300; // Faster for barcodes

    // Debounce search
    bulkSearchTimer.current = setTimeout(() => {
      if (trimmedValue.length >= 1) {
        searchBulkItems(trimmedValue);
      }
    }, debounceDelay);
  };

  // Search ice cream items
  const searchIceCream = async (query: string) => {
    setSearchingIceCream(true);
    try {
      // Normalize query: trim and collapse multiple spaces
      const normalizedQuery = query.trim().replace(/\s+/g, ' ');
      
      const response = await fetch(
        `${API_URL}/items/ice-cream?query=${encodeURIComponent(normalizedQuery)}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to search ice cream items");

      const data = await response.json();
      setIceCreamItems(data);
    } catch (error) {
      console.error("Search ice cream error:", error);
      toast({
        title: "Search Failed",
        description: "Failed to search for ice cream items",
        variant: "destructive",
      });
    } finally {
      setSearchingIceCream(false);
    }
  };

  // Handle search input change with debouncing
  const handleSearchChange = (value: string) => {
    setIceCreamSearch(value);
    
    // Clear existing timer
    if (iceCreamSearchTimer.current) {
      clearTimeout(iceCreamSearchTimer.current);
    }

    const trimmedValue = value.trim();
    
    // Immediate search for empty query
    if (trimmedValue.length === 0) {
      searchIceCream("");
      return;
    }

    // Check if it looks like a barcode (all digits, length > 8)
    const isBarcodeSearch = /^\d{8,}$/.test(trimmedValue);
    const debounceDelay = isBarcodeSearch ? 100 : 300; // Faster for barcodes

    // Debounce search
    iceCreamSearchTimer.current = setTimeout(() => {
      if (trimmedValue.length >= 1) {
        searchIceCream(trimmedValue);
      }
    }, debounceDelay);
  };

  // Add item to scope
  const handleAddItemToScope = async (item: IceCreamItem) => {
    if (!selectedScope) return;

    setLoading(true);
    try {
      const response = await fetch(`${API_URL}/scopes/${selectedScope.id}/items`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          itemId: item.id,
          quantity: 1,
        }),
      });

      if (!response.ok) throw new Error("Failed to add item to scope");

      toast({
        title: "Item Added! ✅",
        description: `Added ${item.name} to ${selectedScope.name}`,
      });

      // Close dialog
      setShowAddItemDialog(false);
      setIceCreamSearch("");
      setIceCreamItems([]);
    } catch (error) {
      console.error("Add item error:", error);
      toast({
        title: "Failed to Add Item",
        description: "Could not add item to scope",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Load items for a scope
  const loadScopeItems = async (scope: Scope) => {
    setSelectedScope(scope);
    setLoadingScopeItems(true);
    setShowViewItemsDialog(true);

    try {
      const response = await fetch(`${API_URL}/scopes/${scope.id}/items`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) throw new Error("Failed to load scope items");

      const data = await response.json();
      setScopeItems(data);
    } catch (error) {
      console.error("Load scope items error:", error);
      toast({
        title: "Failed to Load Items",
        description: "Could not load items for this scope",
        variant: "destructive",
      });
    } finally {
      setLoadingScopeItems(false);
    }
  };

  // Remove item from scope
  const handleRemoveItem = async (itemId: string) => {
    if (!selectedScope) return;

    setLoading(true);
    try {
      const response = await fetch(
        `${API_URL}/scopes/${selectedScope.id}/items/${itemId}`,
        {
          method: "DELETE",
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to remove item");

      toast({
        title: "Item Removed! ✅",
        description: "Item removed from scope successfully",
      });

      // Reload items
      loadScopeItems(selectedScope);
    } catch (error) {
      console.error("Remove item error:", error);
      toast({
        title: "Failed to Remove Item",
        description: "Could not remove item from scope",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Open transfer dialog and load bound items
  const openTransferDialog = async (scope: Scope) => {
    setTransferScope(scope);
    setShowTransferDialog(true);
    setTransferQuantity("");
    setSelectedTransferItem(null);
    setLoadingBoundItems(true);

    try {
      // Load items bound to this scope (parent items from scope_source_links)
      const response = await fetch(`${API_URL}/scopes/${scope.id}/items`, {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) throw new Error("Failed to load bound items");

      const data = await response.json();
      setTransferBoundItems(data);
    } catch (error) {
      console.error("Load bound items error:", error);
      toast({
        title: "Failed to Load Items",
        description: "Could not load bound items for transfer",
        variant: "destructive",
      });
    } finally {
      setLoadingBoundItems(false);
    }
  };

  // Handle transfer execution
  const handleTransfer = async () => {
    if (!transferScope || !selectedTransferItem) {
      toast({
        title: "Missing Information",
        description: "Please select an item to transfer from",
        variant: "destructive",
      });
      return;
    }

    const quantity = parseFloat(transferQuantity);
    if (isNaN(quantity) || quantity <= 0) {
      toast({
        title: "Invalid Quantity",
        description: "Please enter a valid quantity greater than 0",
        variant: "destructive",
      });
      return;
    }

    if (quantity > selectedTransferItem.remaining_liters) {
      toast({
        title: "Insufficient Stock",
        description: `Only ${selectedTransferItem.remaining_liters.toFixed(2)} liters available`,
        variant: "destructive",
      });
      return;
    }

    setTransferring(true);
    try {
      const response = await fetch(`${API_URL}/transfers`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          scopeItemId: transferScope.id,
          sourceItemId: selectedTransferItem.id,
          quantity: quantity,
          conversionRatio: 10, // Fixed ratio
          performedBy: user?.username || "Unknown",
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || "Failed to transfer");
      }

      const scopeUnits = quantity * 10;
      
      toast({
        title: "Transfer Successful! ✅",
        description: `Transferred ${quantity}L from ${selectedTransferItem.name} → ${scopeUnits} scopes added to ${transferScope.name}`,
      });

      // Refresh scopes list
      await loadScopes();

      // Close dialog
      setShowTransferDialog(false);
      setTransferQuantity("");
      setSelectedTransferItem(null);
      setTransferBoundItems([]);
    } catch (error: any) {
      console.error("Transfer error:", error);
      toast({
        title: "Transfer Failed",
        description: error.message || "Could not complete transfer",
        variant: "destructive",
      });
    } finally {
      setTransferring(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="🍦 Scope Manager" />
      
      <div className="p-6 space-y-6">
        {/* Bulk Item Search Section - PRIMARY FEATURE */}
        <Card className="border-2 border-primary shadow-lg bg-gradient-to-br from-blue-50 to-white">
          <CardHeader>
            <CardTitle className="text-2xl flex items-center gap-2">
              Search Bulk Ice Cream Items
            </CardTitle>
            <CardDescription className="text-lg">
              Search for ice cream items from Ice Cream and Ice Cream Parlour categories
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <div className="flex-1 space-y-2">
                <Label htmlFor="bulkSearch" className="text-2xl font-bold">
                  Scan Barcode or Enter Item Name
                </Label>
                <Input
                  id="bulkSearch"
                  placeholder="Search ice cream items by name or barcode..."
                  value={bulkSearchQuery}
                  onChange={(e) => handleBulkSearchChange(e.target.value)}
                  className="text-xl h-14"
                  autoFocus
                />
              </div>
              <Search className="h-14 w-14 p-3 text-muted-foreground mt-8" />
            </div>

            {/* Bulk Search Results */}
            {searchingBulk ? (
              <div className="text-center py-8 text-muted-foreground">
                <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-2"></div>
                <p>Searching...</p>
              </div>
            ) : bulkItems.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-h-96 overflow-y-auto">
                {bulkItems.map((item) => (
                  <Card
                    key={item.id}
                    className={`p-4 hover:shadow-lg transition-all cursor-pointer border-2 ${
                      selectedBulkItem?.id === item.id
                        ? "border-primary bg-primary/10"
                        : "border-gray-200"
                    }`}
                    onClick={() => handleSelectBulkItem(item)}
                  >
                    <div className="space-y-2">
                      <h4 className="font-semibold text-lg">{item.name}</h4>
                      <div className="text-sm text-muted-foreground space-y-1">
                        <p>Code: <strong>{item.item_code}</strong></p>
                        {item.barcode && <p>Barcode: <strong>{item.barcode}</strong></p>}
                        <p>Category: <strong className="text-blue-600">{item.category_name}</strong></p>
                      </div>
                      <div className="pt-2 border-t flex justify-between items-center">
                        <div>
                          <p className="text-sm">Stock: <strong>{item.current_stock}</strong> {item.unit}</p>
                          <p className="text-sm">Package: <strong>{item.package_size}</strong></p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs text-muted-foreground">Remaining</p>
                          <p className="text-xl font-bold text-primary">
                            {item.remaining_liters.toFixed(2)} L
                          </p>
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            ) : bulkSearchQuery.trim() ? (
              <div className="text-center py-8 text-muted-foreground">
                <Package className="h-12 w-12 mx-auto mb-2 opacity-50" />
                <p>No ice cream items found matching "{bulkSearchQuery}"</p>
              </div>
            ) : null}

            {/* Selected Bulk Item Display with Child Scopes */}
            {selectedBulkItem && (
              <div className="space-y-4">
                <Card className="border-2 border-green-500 bg-green-50">
                  <CardHeader>
                    <CardTitle className="text-xl text-green-700">
                      ✅ Selected Parent: {selectedBulkItem.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                      <div>
                        <p className="text-muted-foreground">Category</p>
                        <p className="font-semibold">{selectedBulkItem.category_name}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Stock</p>
                        <p className="font-semibold">{selectedBulkItem.current_stock} {selectedBulkItem.unit}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Package Size</p>
                        <p className="font-semibold">{selectedBulkItem.package_size}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Available to Transfer</p>
                        <p className="font-semibold text-primary text-lg">
                          {selectedBulkItem.remaining_liters.toFixed(2)} L
                        </p>
                      </div>
                    </div>
                  </CardContent>
                </Card>

                {/* Bound Child Scopes */}
                <Card className="border-2 border-blue-500">
                  <CardHeader>
                    <CardTitle className="text-xl text-blue-700 flex items-center gap-2">
                      <Package className="h-5 w-5" />
                      Child Scopes Bound to This Item
                    </CardTitle>
                    <CardDescription>
                      Select a scope to transfer stock to
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {loadingBoundScopes ? (
                      <div className="text-center py-8 text-muted-foreground">
                        <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-2"></div>
                        <p>Loading bound scopes...</p>
                      </div>
                    ) : boundScopes.length === 0 ? (
                      <div className="text-center py-8 text-muted-foreground bg-yellow-50 rounded-lg border border-yellow-200">
                        <Package className="h-12 w-12 mx-auto mb-2 opacity-50 text-yellow-600" />
                        <p className="font-semibold text-yellow-800">No child scopes bound</p>
                        <p className="text-sm text-yellow-700">Create a scope and bind this item as a parent</p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {boundScopes.map((scope) => (
                          <Card
                            key={scope.id}
                            className={`p-4 cursor-pointer transition-all border-2 ${
                              selectedChildScope?.id === scope.id
                                ? "border-primary bg-primary/10"
                                : "border-gray-200 hover:border-primary hover:shadow-md"
                            }`}
                            onClick={() => setSelectedChildScope(scope)}
                          >
                            <div className="flex justify-between items-center">
                              <div>
                                <h4 className="font-semibold text-lg">{scope.name}</h4>
                                <p className="text-sm text-muted-foreground">
                                  Code: {scope.item_code} | Stock: {scope.current_stock} {scope.unit}
                                </p>
                              </div>
                              {selectedChildScope?.id === scope.id && (
                                <div className="text-primary">
                                  <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                  </svg>
                                </div>
                              )}
                            </div>
                          </Card>
                        ))}
                      </div>
                    )}

                    {/* Transfer Form */}
                    {selectedChildScope && (
                      <div className="mt-6 space-y-4 border-t pt-4">
                        <h3 className="text-lg font-semibold text-primary">Transfer to {selectedChildScope.name}</h3>
                        
                        <div className="space-y-3">
                          <Label htmlFor="transferQuantity" className="text-base">
                            Enter Quantity (Liters)
                          </Label>
                          <Input
                            id="transferQuantity"
                            type="number"
                            placeholder="Enter liters to transfer..."
                            value={transferQuantitySimple}
                            onChange={(e) => setTransferQuantitySimple(e.target.value)}
                            min="0"
                            step="0.1"
                            max={selectedBulkItem.remaining_liters}
                            className="text-lg h-12"
                          />

                          {/* Transfer Preview */}
                          {transferQuantitySimple && parseFloat(transferQuantitySimple) > 0 && (
                            <Card className="bg-gradient-to-r from-green-50 to-blue-50 border-2 border-green-300">
                              <CardContent className="pt-4">
                                <p className="text-sm font-semibold text-gray-700 mb-3">Transfer Preview:</p>
                                <div className="grid grid-cols-2 gap-4">
                                  <div className="bg-white p-3 rounded-lg border">
                                    <p className="text-xs text-muted-foreground">From Parent</p>
                                    <p className="text-xl font-bold text-red-600">
                                      - {parseFloat(transferQuantitySimple).toFixed(2)} L
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      New: {(selectedBulkItem.remaining_liters - parseFloat(transferQuantitySimple)).toFixed(2)} L
                                    </p>
                                  </div>
                                  <div className="bg-white p-3 rounded-lg border">
                                    <p className="text-xs text-muted-foreground">To Child Scope</p>
                                    <p className="text-xl font-bold text-green-600">
                                      + {(parseFloat(transferQuantitySimple) * (selectedChildScope.conversion_ratio || selectedChildScope.package_size || 10)).toFixed(0)} Scopes
                                    </p>
                                    <p className="text-xs text-muted-foreground">
                                      New: {(parseFloat(selectedChildScope.current_stock.toString()) + (parseFloat(transferQuantitySimple) * (selectedChildScope.conversion_ratio || selectedChildScope.package_size || 10))).toFixed(0)} PCS
                                    </p>
                                  </div>
                                </div>
                                <div className="bg-yellow-50 p-2 rounded border border-yellow-200 text-center mt-3">
                                  <p className="text-sm font-semibold text-yellow-800">
                                    🔄 {transferQuantitySimple}L × {selectedChildScope.conversion_ratio || selectedChildScope.package_size || 10} = {(parseFloat(transferQuantitySimple) * (selectedChildScope.conversion_ratio || selectedChildScope.package_size || 10)).toFixed(0)} scopes
                                  </p>
                                </div>
                              </CardContent>
                            </Card>
                          )}

                          {/* Validation Messages */}
                          {transferQuantitySimple && parseFloat(transferQuantitySimple) > selectedBulkItem.remaining_liters && (
                            <p className="text-sm text-red-600 font-semibold">
                              ⚠️ Insufficient stock! Only {selectedBulkItem.remaining_liters.toFixed(2)} L available
                            </p>
                          )}

                          {/* Transfer Button */}
                          <Button
                            onClick={handleSimpleTransfer}
                            disabled={
                              transferringSimple ||
                              !transferQuantitySimple ||
                              parseFloat(transferQuantitySimple) <= 0 ||
                              parseFloat(transferQuantitySimple) > selectedBulkItem.remaining_liters
                            }
                            size="lg"
                            className="w-full bg-green-600 hover:bg-green-700"
                          >
                            {transferringSimple ? (
                              <>
                                <div className="animate-spin h-5 w-5 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                                Transferring...
                              </>
                            ) : (
                              <>
                                <IceCream className="h-5 w-5 mr-2" />
                                Transfer {transferQuantitySimple ? `${parseFloat(transferQuantitySimple).toFixed(1)}L` : "Stock"}
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Scope Management Section */}
        <Card className="border-2 border-primary shadow-lg">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-3xl flex items-center gap-2">
                  <Package className="h-8 w-8" />
                  Scope Management
                </CardTitle>
                <CardDescription className="text-lg mt-2">
                  Manage ice cream scopes and their inventory items
                </CardDescription>
              </div>
              <Button onClick={() => setShowCreateDialog(true)} size="lg">
                <Plus className="h-5 w-5 mr-2" />
                Create New Scope
              </Button>
            </div>
          </CardHeader>
        </Card>

        {/* Scopes List */}
        <Card>
          <CardHeader>
            <CardTitle className="text-2xl font-bold">All Scopes</CardTitle>
            <CardDescription>
              Click on a scope to view or add ice cream items
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-12 text-muted-foreground">
                <div className="animate-spin h-12 w-12 border-4 border-primary border-t-transparent rounded-full mx-auto mb-4"></div>
                <p className="text-lg">Loading scopes...</p>
              </div>
            ) : scopes.length === 0 ? (
              <div className="text-center py-12 text-muted-foreground">
                <Package className="h-16 w-16 mx-auto mb-4 opacity-50" />
                <p className="text-lg">No scopes found</p>
                <p>Create your first scope to get started</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Scope Name</TableHead>
                    <TableHead>Code</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Current Stock</TableHead>
                    <TableHead>Active Buckets</TableHead>
                    <TableHead>Total Remaining</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scopes.map((scope) => (
                    <TableRow key={scope.id}>
                      <TableCell className="font-medium">{scope.name}</TableCell>
                      <TableCell>{scope.item_code}</TableCell>
                      <TableCell>{scope.unit}</TableCell>
                      <TableCell>{scope.current_stock}</TableCell>
                      <TableCell>{scope.active_buckets}</TableCell>
                      <TableCell>{Number(scope.total_remaining).toFixed(2)}</TableCell>
                      <TableCell className="text-right">
                        <div className="flex gap-2 justify-end">
                          <Button
                            size="sm"
                            variant="default"
                            className="bg-green-600 hover:bg-green-700"
                            onClick={() => openTransferDialog(scope)}
                          >
                            <IceCream className="h-4 w-4 mr-1" />
                            Transfer
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => loadScopeItems(scope)}
                          >
                            <Eye className="h-4 w-4 mr-1" />
                            View Items
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setSelectedScope(scope);
                              setShowAddItemDialog(true);
                              handleSearchChange("");
                            }}
                          >
                            <Plus className="h-4 w-4 mr-1" />
                            Add Item
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleDeleteScope(scope)}
                          >
                            <Trash2 className="h-4 w-4 mr-1" />
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        {/* Create Scope Dialog */}
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-2xl">Create New Scope</DialogTitle>
              <DialogDescription>
                Create a new scope and bind it with bulk ice cream items
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {/* Scope Name */}
              <div className="space-y-2">
                <Label htmlFor="scopeName" className="text-lg">
                  Scope Name
                </Label>
                <Input
                  id="scopeName"
                  placeholder="e.g., Vanilla Scope, Chocolate Scope"
                  value={newScopeName}
                  onChange={(e) => setNewScopeName(e.target.value)}
                  className="text-lg h-12"
                />
              </div>

              {/* Conversion Ratio Info */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="conversionRatio" className="text-sm">Conversion Ratio</Label>
                  <Input
                    id="conversionRatio"
                    type="number"
                    min="1"
                    value={conversionRatio}
                    onChange={(e) => setConversionRatio(Number(e.target.value) || 10)}
                    className="font-semibold"
                  />
                  <p className="text-xs text-muted-foreground">
                    1 liter = {conversionRatio} scopes
                  </p>
                </div>
                <div className="space-y-2">
                  <Label className="text-sm">Unit</Label>
                  <Input
                    value="PCS (pieces)"
                    disabled
                    className="bg-gray-100 font-semibold text-gray-600"
                  />
                  <p className="text-xs text-muted-foreground">
                    Automatically set
                  </p>
                </div>
              </div>

              {/* Bind Parent Items Section */}
              <div className="space-y-3 border-t pt-4">
                <Label className="text-lg">Bind with Bulk Ice Cream Items</Label>
                <p className="text-sm text-muted-foreground">
                  Search and select bulk ice cream items that can be transferred to this scope
                </p>

                {/* Selected Parent Items */}
                {selectedParentItems.length > 0 && (
                  <div className="space-y-2">
                    <Label className="text-sm font-semibold">Selected Items ({selectedParentItems.length})</Label>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {selectedParentItems.map((item) => (
                        <Card key={item.id} className="p-3 bg-green-50 border-green-200">
                          <div className="flex justify-between items-center">
                            <div className="flex-1">
                              <p className="font-semibold">{item.name}</p>
                              <p className="text-xs text-muted-foreground">
                                Code: {item.item_code} | Stock: {parseFloat(item.current_stock.toString()).toFixed(2)} {item.unit}
                              </p>
                              <p className="text-xs text-green-700">
                                Available: {parseFloat(item.remaining_liters.toString()).toFixed(2)} liters
                              </p>
                            </div>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRemoveParentItem(item.id)}
                              className="text-red-600 hover:text-red-700 hover:bg-red-100"
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </Card>
                      ))}
                    </div>
                  </div>
                )}

                {/* Search Bulk Items */}
                <div className="space-y-2">
                  <Label htmlFor="createScopeSearch" className="text-sm">
                    Search Bulk Ice Cream Items
                  </Label>
                  <div className="flex gap-2">
                    <Input
                      id="createScopeSearch"
                      placeholder="Search by name or barcode..."
                      value={createScopeSearch}
                      onChange={(e) => handleCreateScopeSearchChange(e.target.value)}
                      className="h-10"
                    />
                    <Search className="h-10 w-10 p-2 text-muted-foreground" />
                  </div>
                </div>

                {/* Search Results */}
                {createScopeSearch && (
                  <div className="space-y-2 max-h-60 overflow-y-auto border rounded-lg p-2">
                    {searchingCreateScope ? (
                      <div className="text-center py-4 text-muted-foreground">
                        <div className="animate-spin h-6 w-6 border-4 border-primary border-t-transparent rounded-full mx-auto mb-2"></div>
                        <p className="text-sm">Searching...</p>
                      </div>
                    ) : createScopeSearchResults.length === 0 ? (
                      <div className="text-center py-4 text-muted-foreground">
                        <p className="text-sm">No ice cream items found</p>
                      </div>
                    ) : (
                      createScopeSearchResults.map((item) => (
                        <Card
                          key={item.id}
                          className="p-3 hover:shadow-md transition-shadow cursor-pointer border hover:border-primary"
                          onClick={() => handleAddParentItem(item)}
                        >
                          <div className="flex justify-between items-start">
                            <div className="flex-1">
                              <h5 className="font-semibold text-sm">{item.name}</h5>
                              <p className="text-xs text-muted-foreground">
                                Code: {item.item_code} | Category: {item.category_name}
                              </p>
                              <div className="mt-1 flex gap-3 text-xs">
                                <span>Stock: <strong>{parseFloat(item.current_stock.toString()).toFixed(2)}</strong> {item.unit}</span>
                                <span className="text-primary font-semibold">
                                  Liters: <strong>{parseFloat(item.remaining_liters.toString()).toFixed(2)}</strong>
                                </span>
                              </div>
                            </div>
                            <Button size="sm" variant="ghost" className="text-green-600">
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                        </Card>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setShowCreateDialog(false);
                setNewScopeName("");
                setConversionRatio(10); // Reset to default
                setSelectedParentItems([]);
                setCreateScopeSearch("");
                setCreateScopeSearchResults([]);
              }}>
                Cancel
              </Button>
              <Button onClick={handleCreateScope} disabled={loading || selectedParentItems.length === 0} size="lg">
                <Plus className="h-5 w-5 mr-2" />
                Create Scope {selectedParentItems.length > 0 && `(${selectedParentItems.length} items)`}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add Item to Scope Dialog */}
        <Dialog open={showAddItemDialog} onOpenChange={setShowAddItemDialog}>
          <DialogContent className="sm:max-w-[700px] max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-2xl">
                Add Ice Cream Item to {selectedScope?.name}
              </DialogTitle>
              <DialogDescription>
                Search for ice cream items by name or barcode
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="iceCreamSearch" className="text-lg">
                  Search Ice Cream Items
                </Label>
                <div className="flex gap-2">
                  <Input
                    id="iceCreamSearch"
                    placeholder="Search by name or barcode..."
                    value={iceCreamSearch}
                    onChange={(e) => handleSearchChange(e.target.value)}
                    className="text-lg h-12"
                  />
                  <Search className="h-12 w-12 p-3 text-muted-foreground" />
                </div>
              </div>

              {/* Search Results */}
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {searchingIceCream ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-2"></div>
                    <p>Searching...</p>
                  </div>
                ) : iceCreamItems.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Package className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>
                      {iceCreamSearch
                        ? "No ice cream items found"
                        : "Start typing to search for ice cream items"}
                    </p>
                  </div>
                ) : (
                  iceCreamItems.map((item) => (
                    <Card
                      key={item.id}
                      className="p-4 hover:shadow-lg transition-shadow cursor-pointer border-2"
                      onClick={() => handleAddItemToScope(item)}
                    >
                      <div className="flex justify-between items-start">
                        <div className="flex-1">
                          <h4 className="font-semibold text-lg">{item.name}</h4>
                          <p className="text-sm text-muted-foreground">
                            Code: {item.item_code}
                            {item.barcode && ` | Barcode: ${item.barcode}`}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Category: {item.category_name}
                          </p>
                          <div className="mt-2 flex gap-4">
                            <span className="text-sm">
                              Stock: <strong>{item.current_stock}</strong> {item.unit}
                            </span>
                            <span className="text-sm">
                              Package Size: <strong>{item.package_size}</strong>
                            </span>
                            <span className="text-sm text-primary font-semibold">
                              Remaining: <strong>{Number(item.remaining_liters || 0).toFixed(2)}</strong> Liters
                            </span>
                          </div>
                        </div>
                        <Button size="sm" className="ml-4">
                          <Plus className="h-4 w-4 mr-1" />
                          Add
                        </Button>
                      </div>
                    </Card>
                  ))
                )}
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowAddItemDialog(false);
                  setIceCreamSearch("");
                  setIceCreamItems([]);
                }}
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* View Scope Items Dialog */}
        <Dialog open={showViewItemsDialog} onOpenChange={setShowViewItemsDialog}>
          <DialogContent className="sm:max-w-[800px] max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-2xl">
                Items in {selectedScope?.name}
              </DialogTitle>
              <DialogDescription>
                Ice cream items linked to this scope
              </DialogDescription>
            </DialogHeader>
            <div className="py-4">
              {loadingScopeItems ? (
                <div className="text-center py-8 text-muted-foreground">
                  <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-2"></div>
                  <p>Loading items...</p>
                </div>
              ) : scopeItems.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="h-12 w-12 mx-auto mb-2 opacity-50" />
                  <p>No items found in this scope</p>
                  <p className="text-sm">Add ice cream items to get started</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Stock</TableHead>
                      <TableHead>Package Size</TableHead>
                      <TableHead>Remaining Liters</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {scopeItems.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell className="font-medium">{item.name}</TableCell>
                        <TableCell>{item.category_name}</TableCell>
                        <TableCell>
                          {item.current_stock} {item.unit}
                        </TableCell>
                        <TableCell>{item.package_size}</TableCell>
                        <TableCell className="text-primary font-semibold">
                          {Number(item.remaining_liters || 0).toFixed(2)} L
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => handleRemoveItem(item.id)}
                          >
                            <Trash2 className="h-4 w-4 mr-1" />
                            Remove
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowViewItemsDialog(false)}
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Transfer Stock Dialog */}
        <Dialog open={showTransferDialog} onOpenChange={setShowTransferDialog}>
          <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-2xl flex items-center gap-2">
                <IceCream className="h-6 w-6 text-green-600" />
                Transfer Stock to {transferScope?.name}
              </DialogTitle>
              <DialogDescription>
                Transfer stock from bulk ice cream items to scope inventory
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              {/* Scope Info */}
              <Card className="bg-blue-50 border-blue-200">
                <CardContent className="pt-4">
                  <div className="grid grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-muted-foreground">Scope Code</p>
                      <p className="font-semibold">{transferScope?.item_code}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Current Stock</p>
                      <p className="font-semibold">{transferScope?.current_stock} {transferScope?.unit}</p>
                    </div>
                    <div>
                      <p className="text-muted-foreground">Conversion Ratio</p>
                      <p className="font-semibold text-primary">1 Liter = 10 Scopes</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Bound Items Selection */}
              <div className="space-y-3">
                <Label className="text-lg font-semibold">Select Bulk Item to Transfer From</Label>
                {loadingBoundItems ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <div className="animate-spin h-8 w-8 border-4 border-primary border-t-transparent rounded-full mx-auto mb-2"></div>
                    <p>Loading bound items...</p>
                  </div>
                ) : transferBoundItems.length === 0 ? (
                  <Card className="p-6 text-center bg-yellow-50 border-yellow-200">
                    <Package className="h-12 w-12 mx-auto mb-2 opacity-50 text-yellow-600" />
                    <p className="text-yellow-800 font-semibold">No bound items found</p>
                    <p className="text-sm text-yellow-700">This scope has no bulk items bound to it yet.</p>
                  </Card>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto">
                    {transferBoundItems.map((item) => (
                      <Card
                        key={item.id}
                        className={`p-4 cursor-pointer transition-all border-2 ${
                          selectedTransferItem?.id === item.id
                            ? "border-green-500 bg-green-50"
                            : "border-gray-200 hover:border-primary hover:shadow-md"
                        }`}
                        onClick={() => setSelectedTransferItem(item)}
                      >
                        <div className="flex justify-between items-start">
                          <div className="flex-1">
                            <h4 className="font-semibold text-lg">{item.name}</h4>
                            <p className="text-sm text-muted-foreground">
                              Code: {item.item_code} | Category: {item.category_name}
                            </p>
                            <div className="mt-2 flex gap-4 text-sm">
                              <span>
                                Stock: <strong>{parseFloat(item.current_stock.toString()).toFixed(2)}</strong> {item.unit}
                              </span>
                              <span>
                                Package: <strong>{item.package_size}</strong>
                              </span>
                              <span className="text-green-600 font-semibold">
                                Available: <strong>{parseFloat(item.remaining_liters.toString()).toFixed(2)} L</strong>
                              </span>
                            </div>
                          </div>
                          {selectedTransferItem?.id === item.id && (
                            <div className="text-green-600">
                              <svg className="h-6 w-6" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                              </svg>
                            </div>
                          )}
                        </div>
                      </Card>
                    ))}
                  </div>
                )}
              </div>

              {/* Transfer Quantity Input */}
              {selectedTransferItem && (
                <div className="space-y-4 border-t pt-4">
                  <Label className="text-lg font-semibold">Transfer Quantity (Liters)</Label>
                  <div className="space-y-3">
                    <Input
                      type="number"
                      placeholder="Enter liters to transfer..."
                      value={transferQuantity}
                      onChange={(e) => setTransferQuantity(e.target.value)}
                      min="0"
                      step="0.1"
                      max={selectedTransferItem.remaining_liters}
                      className="text-lg h-12"
                    />
                    
                    {/* Transfer Preview */}
                    {transferQuantity && parseFloat(transferQuantity) > 0 && (
                      <Card className="bg-gradient-to-r from-green-50 to-blue-50 border-2 border-green-300">
                        <CardContent className="pt-4">
                          <div className="space-y-2">
                            <p className="text-sm font-semibold text-gray-700">Transfer Preview:</p>
                            <div className="grid grid-cols-2 gap-4">
                              <div className="bg-white p-3 rounded-lg border">
                                <p className="text-xs text-muted-foreground">From Bulk Item</p>
                                <p className="text-lg font-bold text-red-600">
                                  - {parseFloat(transferQuantity).toFixed(2)} L
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  New: {(selectedTransferItem.remaining_liters - parseFloat(transferQuantity)).toFixed(2)} L
                                </p>
                              </div>
                              <div className="bg-white p-3 rounded-lg border">
                                <p className="text-xs text-muted-foreground">To Scope</p>
                                <p className="text-lg font-bold text-green-600">
                                  + {(parseFloat(transferQuantity) * 10).toFixed(0)} Scopes
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  New: {(parseFloat(transferScope?.current_stock.toString() || "0") + (parseFloat(transferQuantity) * 10)).toFixed(0)} PCS
                                </p>
                              </div>
                            </div>
                            <div className="bg-yellow-50 p-2 rounded border border-yellow-200 text-center">
                              <p className="text-sm font-semibold text-yellow-800">
                                🔄 Conversion: {transferQuantity}L × 10 = {(parseFloat(transferQuantity) * 10).toFixed(0)} scopes
                              </p>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    {/* Validation Messages */}
                    {transferQuantity && parseFloat(transferQuantity) > selectedTransferItem.remaining_liters && (
                      <p className="text-sm text-red-600 font-semibold">
                        ⚠️ Insufficient stock! Only {selectedTransferItem.remaining_liters.toFixed(2)} L available
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => {
                  setShowTransferDialog(false);
                  setTransferQuantity("");
                  setSelectedTransferItem(null);
                  setTransferBoundItems([]);
                }}
              >
                Cancel
              </Button>
              <Button
                onClick={handleTransfer}
                disabled={
                  transferring ||
                  !selectedTransferItem ||
                  !transferQuantity ||
                  parseFloat(transferQuantity) <= 0 ||
                  parseFloat(transferQuantity) > selectedTransferItem.remaining_liters
                }
                size="lg"
                className="bg-green-600 hover:bg-green-700"
              >
                {transferring ? (
                  <>
                    <div className="animate-spin h-4 w-4 border-2 border-white border-t-transparent rounded-full mr-2"></div>
                    Transferring...
                  </>
                ) : (
                  <>
                    <IceCream className="h-5 w-5 mr-2" />
                    Confirm Transfer
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <Footer />
    </div>
  );
}


