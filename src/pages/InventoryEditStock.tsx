import { useState, useEffect } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/hooks/use-toast";
import { listItems, updateItem, deleteItem, getCategories, type Item, type Category } from "@/lib/inventoryApi";
import { Search, Edit, Trash2, Clock, Package, AlertTriangle, ChevronLeft, ChevronRight, ExternalLink, Tag } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { getExpiryStatus } from "@/lib/dateUtils";
import { format, parseISO } from "date-fns";
import { getBatchesByItem, createBatch, updateBatch, type StockBatch } from "@/lib/batchApi";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";


const InventoryEditStock = () => {
  const { theme } = useTheme();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [items, setItems] = useState<Item[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || "");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [expiringOnly, setExpiringOnly] = useState(searchParams.get('filter') === 'expiring');
  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [itemBatches, setItemBatches] = useState<StockBatch[]>([]);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);

  const [editBuyingPrice, setEditBuyingPrice] = useState("");
  const [editSellingPrice, setEditSellingPrice] = useState("");
  const [editStock, setEditStock] = useState("");
  const [editReorderLevel, setEditReorderLevel] = useState("");
  const [restrictFromBuying, setRestrictFromBuying] = useState(false);
  const [restrictFromSelling, setRestrictFromSelling] = useState(false);

  // Discount states
  const [discountPercent, setDiscountPercent] = useState("");
  const [discountStartDate, setDiscountStartDate] = useState("");
  const [discountEndDate, setDiscountEndDate] = useState("");
  const [discountReason, setDiscountReason] = useState("");

  // Stock adjustment states
  const [adjustmentType, setAdjustmentType] = useState<'none' | 'increase' | 'decrease'>('none');
  const [adjustmentQuantity, setAdjustmentQuantity] = useState("");
  const [adjustmentReason, setAdjustmentReason] = useState("");
  const [selectedBatchForReduction, setSelectedBatchForReduction] = useState<number | null>(null);
  const [newBatchExpiryDate, setNewBatchExpiryDate] = useState("");
  const [increaseMode, setIncreaseMode] = useState<'new' | 'existing'>('new'); // New state for increase mode
  const [selectedBatchForIncrease, setSelectedBatchForIncrease] = useState<number | null>(null); // New state for selecting batch to increase
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 15;

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const calculateProfitPercentage = (buyingPrice: string, sellingPrice: string): number | null => {
    const buy = parseFloat(buyingPrice);
    const sell = parseFloat(sellingPrice);

    if (isNaN(buy) || isNaN(sell) || buy <= 0) {
      return null;
    }

    const profit = sell - buy;
    const profitPercentage = (profit / buy) * 100;
    return profitPercentage;
  };

  useEffect(() => {
    loadCategories();
    loadItems();
  }, []);

  useEffect(() => {
    loadItems();
  }, [searchQuery, categoryFilter, lowStockOnly, expiringOnly, currentPage]);

  useEffect(() => {
    // Reset to page 1 when filters change
    setCurrentPage(1);
  }, [searchQuery, categoryFilter, lowStockOnly, expiringOnly]);

  const loadCategories = async () => {
    try {
      const data = await getCategories();
      setCategories(data);
    } catch (error) {
      console.error('Failed to load categories:', error);
    }
  };

  const loadItems = async () => {
    try {
      setLoading(true);
      const response = await listItems({
        search: searchQuery || undefined,
        category: categoryFilter === "all" ? undefined : categoryFilter,
        lowStock: lowStockOnly,
        expiring: expiringOnly,
        page: currentPage,
        limit: itemsPerPage
      });
      setItems(response.items);
      setTotalItems(response.pagination.total);
      setTotalPages(response.pagination.totalPages);
    } catch (error) {
      console.error('Failed to load items:', error);
      toast({
        title: "Error",
        description: "Failed to load items",
        variant: "destructive"
      });
    } finally {
      setLoading(false);
    }
  };

  const loadBatchesForItem = async (itemId: string) => {
    try {
      console.log('🔍 Fetching batches for item:', itemId);
      const batches = await getBatchesByItem(itemId);
      console.log('📦 Batches received:', batches);
      console.log('📊 Batch count:', batches.length);
      console.log('✅ Active batches:', batches.filter(b => b.status === 'Active' && b.quantity_remaining > 0));
      setItemBatches(batches);
    } catch (error) {
      console.error('❌ Failed to load batches:', error);
      setItemBatches([]);
    }
  };

  const handleEditClick = async (item: Item) => {
    setSelectedItem(item);
    setEditBuyingPrice(item.buying_price.toString());
    setEditSellingPrice(item.selling_price.toString());
    setEditStock(item.current_stock.toString());
    setEditReorderLevel(item.reorder_level?.toString() || "");
    setRestrictFromBuying(item.restrict_from_buying || false);
    setRestrictFromSelling(item.restrict_from_selling || false);

    // Set discount fields
    setDiscountPercent(item.discount_percent?.toString() || "");
    setDiscountStartDate(item.discount_start_date || "");
    setDiscountEndDate(item.discount_end_date || "");
    setDiscountReason(item.discount_reason || "");
    setSheetOpen(true);

    // Load batches for this item
    await loadBatchesForItem(item.item_id);
  };

  const handleSaveChanges = async () => {
    if (!selectedItem) return;

    try {
      // Handle stock adjustments with batch management
      if (adjustmentType === 'increase') {
        const qty = parseFloat(adjustmentQuantity);
        if (isNaN(qty) || qty <= 0) {
          toast({ title: "Error", description: "Please enter a valid quantity to add", variant: "destructive" });
          return;
        }

        if (increaseMode === 'new') {
          // Create a new batch
          if (!newBatchExpiryDate) {
            toast({ title: "Error", description: "Please enter an expiry date for the new batch", variant: "destructive" });
            return;
          }

          try {
            await createBatch({
              item_id: selectedItem.item_id,
              quantity_added: qty,
              expiry_date: newBatchExpiryDate,
              cost_price: parseFloat(editBuyingPrice) || selectedItem.buying_price,
              notes: adjustmentReason || 'Stock adjustment (new batch)'
            });
            console.log('✅ New batch created. Expiry:', newBatchExpiryDate);

            // Reload batches to show the new batch
            await loadBatchesForItem(selectedItem.item_id);
          } catch (error: any) {
            console.error('Failed to create batch:', error);
            const errorMessage = error?.message || "Failed to create new batch. Please try again.";
            toast({
              title: "Error",
              description: errorMessage,
              variant: "destructive"
            });
            return;
          }

          toast({
            title: "Success",
            description: `Added ${qty} units in new batch with expiry ${newBatchExpiryDate}`
          });
        } else {
          // Increase existing batch
          if (!selectedBatchForIncrease) {
            toast({ title: "Error", description: "Please select a batch to increase", variant: "destructive" });
            return;
          }

          const batch = itemBatches.find(b => b.id === selectedBatchForIncrease);
          if (!batch) {
            toast({ title: "Error", description: "Selected batch not found", variant: "destructive" });
            return;
          }

          try {
            await updateBatch(selectedBatchForIncrease, {
              quantity_remaining: batch.quantity_remaining + qty,
              quantity_added: batch.quantity_added + qty,
              notes: adjustmentReason || 'Stock adjustment (increase existing batch)'
            });
            console.log('✅ Existing batch increased. Batch:', batch.batch_code);

            // Reload batches to show updated quantities
            await loadBatchesForItem(selectedItem.item_id);
          } catch (error: any) {
            console.error('Failed to update batch:', error);
            const errorMessage = error?.message || "Failed to increase batch. Please try again.";
            toast({
              title: "Error",
              description: errorMessage,
              variant: "destructive"
            });
            return;
          }

          toast({
            title: "Success",
            description: `Added ${qty} units to batch ${batch.batch_code}`
          });
        }

        // Update item stock after successful batch operation
        await updateItem(selectedItem.item_id, {
          buying_price: parseFloat(editBuyingPrice),
          selling_price: parseFloat(editSellingPrice),
          current_stock: parseFloat(selectedItem.current_stock.toString()) + qty,
          reorder_level: editReorderLevel ? parseFloat(editReorderLevel) : undefined,
          restrict_from_buying: restrictFromBuying,
          restrict_from_selling: restrictFromSelling
        });

        // Reload batches again after item update to ensure UI is in sync
        await loadBatchesForItem(selectedItem.item_id);

      } else if (adjustmentType === 'decrease') {
        const qty = parseFloat(adjustmentQuantity);
        if (isNaN(qty) || qty <= 0) {
          toast({ title: "Error", description: "Please enter a valid quantity to reduce", variant: "destructive" });
          return;
        }

        if (!selectedBatchForReduction) {
          toast({ title: "Error", description: "Please select a batch to reduce from", variant: "destructive" });
          return;
        }

        // Find the selected batch
        const batch = itemBatches.find(b => b.id === selectedBatchForReduction);
        if (!batch) {
          toast({ title: "Error", description: "Selected batch not found", variant: "destructive" });
          return;
        }

        if (qty > batch.quantity_remaining) {
          toast({
            title: "Error",
            description: `Cannot reduce ${qty} units. Only ${batch.quantity_remaining} units available in batch ${batch.batch_code}`,
            variant: "destructive"
          });
          return;
        }

        // Update batch quantity
        await updateBatch(selectedBatchForReduction, {
          quantity_remaining: batch.quantity_remaining - qty,
          notes: adjustmentReason || 'Stock adjustment (decrease)'
        });

        // Update item stock
        await updateItem(selectedItem.item_id, {
          buying_price: parseFloat(editBuyingPrice),
          selling_price: parseFloat(editSellingPrice),
          current_stock: parseFloat(selectedItem.current_stock.toString()) - qty,
          reorder_level: editReorderLevel ? parseFloat(editReorderLevel) : undefined,
          restrict_from_buying: restrictFromBuying,
          restrict_from_selling: restrictFromSelling
        });

        // Reload batches to show updated quantities
        await loadBatchesForItem(selectedItem.item_id);

        toast({
          title: "Success",
          description: `Reduced ${qty} units from batch ${batch.batch_code}`
        });

      } else {
        // No stock adjustment, just update prices
        await updateItem(selectedItem.item_id, {
          buying_price: parseFloat(editBuyingPrice),
          selling_price: parseFloat(editSellingPrice),
          current_stock: parseFloat(editStock),
          reorder_level: editReorderLevel ? parseFloat(editReorderLevel) : undefined,
          restrict_from_buying: restrictFromBuying,
          restrict_from_selling: restrictFromSelling,
          discount_percent: discountPercent ? parseFloat(discountPercent) : 0,
          discount_start_date: discountStartDate || undefined,
          discount_end_date: discountEndDate || undefined,
          discount_reason: discountReason || undefined
        });

        toast({ title: "Success", description: "Item updated successfully" });
      }

      setSheetOpen(false);
      setAdjustmentType('none');
      setAdjustmentQuantity("");
      setAdjustmentReason("");
      setSelectedBatchForReduction(null);
      setNewBatchExpiryDate("");
      setIncreaseMode('new');
      setSelectedBatchForIncrease(null);
      loadItems();
    } catch (error) {
      console.error('Failed to update item:', error);
      toast({ title: "Error", description: "Failed to update item", variant: "destructive" });
    }
  };

  const handleDelete = async () => {
    if (!selectedItem) return;

    const confirmMessage = selectedItem.current_stock > 0
      ? `⚠️ Are you sure you want to delete "${selectedItem.item_name}"?\n\nCurrent stock: ${selectedItem.current_stock} ${selectedItem.unit}\n\nThis will permanently remove the item from the database. This action cannot be undone.`
      : `Delete "${selectedItem.item_name}"?\n\nThis will permanently remove the item from the database.`;

    if (confirm(confirmMessage)) {
      try {
        await deleteItem(selectedItem.item_id);
        toast({
          title: "Success",
          description: `Item "${selectedItem.item_name}" has been deleted. You can now add a new item with code "${selectedItem.item_code}".`
        });
        setSheetOpen(false);
        loadItems();
      } catch (error: any) {
        const errorMessage = error.response?.data?.message || error.message || "Failed to delete item";
        toast({
          title: "Cannot Delete Item",
          description: errorMessage,
          variant: "destructive"
        });
      }
    }
  };

  const getStockStatus = (item: Item) => {
    if (item.current_stock < 0) return { label: "Negative", variant: "destructive" as const };
    if (item.reorder_level && item.current_stock <= item.reorder_level) return { label: "Low", variant: "secondary" as const };
    return { label: "OK", variant: "default" as const };
  };

  // Pagination calculations
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + items.length;

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Edit Stock" />
      <main className="px-4 py-4 flex-1 flex flex-col">
        <Card className="flex-1 flex flex-col">
          <CardHeader>
            <CardTitle className="text-3xl">Edit Stock</CardTitle>

            <div className="flex gap-4 mt-4 flex-wrap">
              <div className="relative flex-1 min-w-[200px]">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by name or code..."
                  className="pl-9"
                />
              </div>

              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="w-[200px]">
                  <SelectValue placeholder="All Categories" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Categories</SelectItem>
                  {categories.map(cat => (
                    <SelectItem key={cat.id} value={cat.name}>{cat.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Button
                variant={lowStockOnly ? "default" : "outline"}
                onClick={() => setLowStockOnly(!lowStockOnly)}
              >
                Low Stock Only
              </Button>

              <Button
                variant={expiringOnly ? "default" : "outline"}
                onClick={() => setExpiringOnly(!expiringOnly)}
              >
                <Clock className="w-4 h-4 mr-2" />
                Expiring ≤5d
              </Button>
            </div>
          </CardHeader>

          <CardContent className="flex-1 flex flex-col">
            <div className="border rounded-lg overflow-x-auto flex-1">
              <table className="w-full">
                <thead className="bg-muted">
                  <tr>
                    <th className="text-left p-4 text-base">Code</th>
                    <th className="text-left p-4 text-base">Name</th>
                    <th className="text-left p-4 text-base">Category</th>
                    <th className="text-right p-4 text-base">Buy Price</th>
                    <th className="text-right p-4 text-base">Sell Price</th>
                    <th className="text-right p-4 text-base">Stock</th>
                    <th className="text-center p-4 text-base">Unit</th>
                    <th className="text-center p-4 text-base">Expiry</th>
                    <th className="text-center p-4 text-base">Status</th>
                    <th className="text-center p-4 text-base">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-muted-foreground">
                        Loading items...
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-muted-foreground">
                        No items found
                      </td>
                    </tr>
                  ) : (
                    items.map((item) => {
                      const status = getStockStatus(item);
                      const expiryStatus = item.expire_date ? getExpiryStatus(item.expire_date, item.current_stock) : null;

                      return (
                        <tr key={item.item_id} className={`border-t hover:bg-accent transition-colors ${expiryStatus?.isExpired ? 'bg-destructive/5' :
                          expiryStatus?.isExpiringSoon ? 'bg-amber-500/5' : ''
                          }`}>
                          <td className="p-4 font-mono text-base">{item.item_code}</td>
                          <td className="p-4 font-medium text-base">
                            <div className="flex items-center gap-2">
                              {item.item_name}
                              {item.discount_percent && item.discount_percent > 0 && (
                                <Badge variant="destructive" className="text-[10px] h-5 animate-pulse">
                                  🏷️ {item.discount_percent}% OFF
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="p-4 text-base">{item.category_name || 'N/A'}</td>
                          <td className="p-4 text-right text-base">{formatCurrency(item.buying_price)}</td>
                          <td className="p-4 text-right text-base">{formatCurrency(item.selling_price)}</td>
                          <td className={`p-4 text-right font-semibold text-base ${item.current_stock < 0 ? 'text-error' : ''}`}>
                            {item.current_stock}
                          </td>
                          <td className="p-4 text-center text-base">{item.unit}</td>
                          <td className="p-4 text-center">
                            {expiryStatus ? (
                              <div className="flex flex-col items-center gap-1">
                                <div className={`text-sm font-medium ${expiryStatus.isExpired ? 'text-destructive' :
                                  expiryStatus.isExpiringSoon ? 'text-amber-600' : 'text-muted-foreground'
                                  }`}>
                                  {item.expire_date ? format(new Date(item.expire_date), 'MMM dd') : '-'}
                                </div>
                                {(expiryStatus.isExpired || expiryStatus.isExpiringSoon) && (
                                  <Badge
                                    variant={expiryStatus.isExpired ? "destructive" : "secondary"}
                                    className="text-xs"
                                  >
                                    {expiryStatus.isExpired
                                      ? `${Math.abs(expiryStatus.daysLeft)}d ago`
                                      : `${expiryStatus.daysLeft}d left`
                                    }
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-sm text-muted-foreground">-</span>
                            )}
                          </td>
                          <td className="p-4 text-center">
                            <Badge variant={status.variant} className="text-sm px-3 py-1">{status.label}</Badge>
                          </td>
                          <td className="p-4 text-center">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleEditClick(item)}
                            >
                              <Edit className="w-4 h-4" />
                            </Button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            {totalItems > 0 && (
              <div className="flex items-center justify-between px-2 mt-4">
                <div className="text-sm text-muted-foreground">
                  Showing {startIndex + 1}-{Math.min(endIndex, totalItems)} of {totalItems} items
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </Button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <Button
                        key={page}
                        variant={currentPage === page ? "default" : "outline"}
                        size="sm"
                        onClick={() => handlePageChange(page)}
                        className="w-9"
                      >
                        {page}
                      </Button>
                    ))}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent className="overflow-y-auto">
          {selectedItem && (
            <>
              <SheetHeader>
                <SheetTitle>Edit {selectedItem.item_name}</SheetTitle>
                <div className="text-sm text-muted-foreground">{selectedItem.item_code}</div>
              </SheetHeader>

              <div className="mt-6 space-y-4">
                {/* Batch Information */}
                {itemBatches.length > 0 && (
                  <div className="border rounded-lg p-3 bg-muted/50">
                    <div className="flex items-center gap-2 mb-3">
                      <Package className="w-4 h-4" />
                      <Label className="text-sm font-semibold">Stock Batches ({itemBatches.length})</Label>
                      {itemBatches.some(b => {
                        const daysUntilExpiry = b.expiry_date
                          ? Math.floor((new Date(b.expiry_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
                          : null;
                        return daysUntilExpiry !== null && daysUntilExpiry <= 7;
                      }) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="ml-auto text-xs h-7"
                            onClick={() => navigate('/tools/expiry')}
                          >
                            <AlertTriangle className="w-3 h-3 mr-1" />
                            Manage Expiry
                            <ExternalLink className="w-3 h-3 ml-1" />
                          </Button>
                        )}
                    </div>
                    <div className="space-y-2 max-h-[200px] overflow-y-auto">
                      {itemBatches
                        .filter(b => (b.status === 'Active' || b.status === 'Queued' || b.status === 'Resolved') && b.quantity_remaining > 0)
                        .sort((a, b) => {
                          // Sort: items with expiry date first (by expiry), then items without expiry
                          if (!a.expiry_date && !b.expiry_date) return 0;
                          if (!a.expiry_date) return 1;
                          if (!b.expiry_date) return -1;
                          return new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime();
                        })
                        .map((batch) => {
                          const daysUntilExpiry = batch.expiry_date
                            ? Math.floor((new Date(batch.expiry_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
                            : null;
                          const isExpired = daysUntilExpiry !== null && daysUntilExpiry < 0;
                          const isCritical = daysUntilExpiry !== null && daysUntilExpiry >= 0 && daysUntilExpiry <= 3;
                          const isWarning = daysUntilExpiry !== null && daysUntilExpiry > 3 && daysUntilExpiry <= 7;

                          return (
                            <div
                              key={batch.id}
                              className={`text-xs p-2 rounded border ${batch.status === 'Queued' ? 'bg-blue-500/10 border-blue-500/20' :
                                batch.status === 'Resolved' ? 'bg-green-500/10 border-green-500/20' :
                                  isExpired ? 'bg-destructive/10 border-destructive/20' :
                                    isCritical ? 'bg-red-600/10 border-red-600/20' :
                                      isWarning ? 'bg-amber-500/10 border-amber-500/20' :
                                        'bg-background border-border'
                                }`}
                            >
                              <div className="flex items-center justify-between mb-1">
                                <span className="font-mono font-semibold">{batch.batch_code}</span>
                                <div className="flex items-center gap-1">
                                  {batch.status === 'Queued' && (
                                    <Badge variant="secondary" className="text-[10px] h-5 bg-blue-500/20 text-blue-700 border-blue-500/30">
                                      Queued
                                    </Badge>
                                  )}
                                  {batch.status === 'Resolved' && (
                                    <Badge variant="secondary" className="text-[10px] h-5 bg-green-500/20 text-green-700 border-green-500/30">
                                      Resolved
                                    </Badge>
                                  )}
                                  {batch.status === 'Active' && daysUntilExpiry !== null ? (
                                    <Badge
                                      variant={isExpired ? "destructive" : isCritical ? "secondary" : "outline"}
                                      className="text-[10px] h-5"
                                    >
                                      {isExpired
                                        ? `${Math.abs(daysUntilExpiry)}d ago`
                                        : daysUntilExpiry === 0
                                          ? 'Today'
                                          : `${daysUntilExpiry}d`
                                      }
                                    </Badge>
                                  ) : batch.status === 'Active' ? (
                                    <Badge variant="outline" className="text-[10px] h-5">
                                      No expiry
                                    </Badge>
                                  ) : null}
                                </div>
                              </div>
                              <div className="flex items-center justify-between text-muted-foreground">
                                <span>{batch.quantity_remaining} {selectedItem.unit}</span>
                                <span>{batch.expiry_date ? format(parseISO(batch.expiry_date), 'MMM dd, yyyy') : 'No expiry'}</span>
                              </div>
                              {batch.supplier_name && (
                                <div className="text-[10px] text-muted-foreground mt-1">
                                  Supplier: {batch.supplier_name}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      {itemBatches.every(b => (b.status !== 'Active' && b.status !== 'Queued' && b.status !== 'Resolved') || b.quantity_remaining <= 0) && (
                        <div className="text-xs text-muted-foreground text-center py-2">
                          No active batches remaining
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Old expiry date display (fallback if no batches) */}
                {selectedItem.expire_date && itemBatches.length === 0 && (
                  <div className="border rounded-lg p-3 bg-amber-500/10 border-amber-500/20">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <div className="text-sm">
                        <span className="font-semibold">Expiry: </span>
                        <span>{format(new Date(selectedItem.expire_date), 'MMM dd, yyyy')}</span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Stock Adjustment Section */}
                <div className="border-t pt-4">
                  <Label className="text-base font-semibold mb-2 block">Stock Adjustment</Label>
                  <div className="space-y-3">
                    <Select value={adjustmentType} onValueChange={(value: any) => {
                      setAdjustmentType(value);
                      setAdjustmentQuantity("");
                      setAdjustmentReason("");
                      setSelectedBatchForReduction(null);
                      setNewBatchExpiryDate("");
                      setIncreaseMode('new');
                      setSelectedBatchForIncrease(null);
                    }}>
                      <SelectTrigger>
                        <SelectValue placeholder="Select adjustment type..." />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="none">No Adjustment</SelectItem>
                        <SelectItem value="increase">➕ Increase Stock (Add New Batch)</SelectItem>
                        <SelectItem value="decrease">➖ Decrease Stock (Reduce from Batch)</SelectItem>
                      </SelectContent>
                    </Select>

                    {/* Increase Stock - Create New Batch */}
                    {adjustmentType === 'increase' && (
                      <div className="space-y-3 p-3 border rounded-lg bg-green-50/50">
                        {/* Mode Selection */}
                        <div>
                          <Label>Increase Method *</Label>
                          <Select value={increaseMode} onValueChange={(value: 'new' | 'existing') => {
                            setIncreaseMode(value);
                            setNewBatchExpiryDate("");
                            setSelectedBatchForIncrease(null);
                          }}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="new">🆕 Add New Batch (requires expiry date)</SelectItem>
                              <SelectItem value="existing">📦 Increase Existing Batch</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>

                        <div>
                          <Label htmlFor="adj-qty">Quantity to Add *</Label>
                          <Input
                            id="adj-qty"
                            type="number"
                            step="0.001"
                            min="0.001"
                            value={adjustmentQuantity}
                            onChange={(e) => setAdjustmentQuantity(e.target.value)}
                            placeholder="Enter quantity..."
                          />
                        </div>

                        {/* New Batch - Requires Expiry Date */}
                        {increaseMode === 'new' && (
                          <div>
                            <Label htmlFor="new-batch-expiry">Expiry Date *</Label>
                            <Input
                              id="new-batch-expiry"
                              type="date"
                              value={newBatchExpiryDate}
                              onChange={(e) => setNewBatchExpiryDate(e.target.value)}
                              min={new Date().toISOString().split('T')[0]}
                            />
                            <p className="text-xs text-muted-foreground mt-1">
                              💡 A new batch will be created with this expiry date for FIFO tracking.
                            </p>
                          </div>
                        )}

                        {/* Existing Batch - Select Batch */}
                        {increaseMode === 'existing' && (
                          <div>
                            <Label>Select Batch to Increase *</Label>
                            {itemBatches.filter(b => b.status === 'Active' && b.quantity_remaining > 0).length > 0 ? (
                              <Select
                                value={selectedBatchForIncrease?.toString() || ""}
                                onValueChange={(value) => setSelectedBatchForIncrease(parseInt(value))}
                              >
                                <SelectTrigger>
                                  <SelectValue placeholder="Choose batch..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {itemBatches
                                    .filter(b => b.status === 'Active' && b.quantity_remaining > 0)
                                    .sort((a, b) => {
                                      if (!a.expiry_date && !b.expiry_date) return 0;
                                      if (!a.expiry_date) return 1;
                                      if (!b.expiry_date) return -1;
                                      return new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime();
                                    })
                                    .map((batch) => {
                                      const daysUntilExpiry = batch.expiry_date
                                        ? Math.floor((new Date(batch.expiry_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24))
                                        : null;
                                      return (
                                        <SelectItem key={batch.id} value={batch.id.toString()}>
                                          {batch.batch_code} - {batch.quantity_remaining} {selectedItem.unit}
                                          {batch.expiry_date && (
                                            <> (expires {daysUntilExpiry !== null && daysUntilExpiry >= 0 ? `in ${daysUntilExpiry}d` : `${Math.abs(daysUntilExpiry || 0)}d ago`})</>
                                          )}
                                          {!batch.expiry_date && ' (no expiry)'}
                                        </SelectItem>
                                      );
                                    })}
                                </SelectContent>
                              </Select>
                            ) : (
                              <div className="text-sm text-muted-foreground p-2 bg-background rounded border">
                                No active batches available. Please create a new batch instead.
                              </div>
                            )}
                            <p className="text-xs text-muted-foreground mt-1">
                              💡 The quantity will be added to the selected batch
                            </p>
                          </div>
                        )}

                        <div>
                          <Label htmlFor="adj-reason">Reason (Optional)</Label>
                          <Input
                            id="adj-reason"
                            value={adjustmentReason}
                            onChange={(e) => setAdjustmentReason(e.target.value)}
                            placeholder="e.g., Stock count correction, Received donation..."
                          />
                        </div>
                        <div className="text-xs text-muted-foreground bg-background p-2 rounded border">
                          <strong>New Stock:</strong> {selectedItem.current_stock} + {adjustmentQuantity || 0} = {parseFloat(selectedItem.current_stock.toString()) + parseFloat(adjustmentQuantity || '0')} {selectedItem.unit}
                        </div>
                      </div>
                    )}

                    {/* Decrease Stock - Select Batch */}
                    {adjustmentType === 'decrease' && (
                      <div className="space-y-3 p-3 border rounded-lg bg-red-50/50">
                        <div>
                          <Label htmlFor="adj-qty-dec">Quantity to Reduce *</Label>
                          <Input
                            id="adj-qty-dec"
                            type="number"
                            step="0.001"
                            min="0.001"
                            value={adjustmentQuantity}
                            onChange={(e) => setAdjustmentQuantity(e.target.value)}
                            placeholder="Enter quantity..."
                          />
                        </div>
                        <div>
                          <Label>Select Batch to Reduce From *</Label>
                          {itemBatches.filter(b => b.status === 'Active' && b.quantity_remaining > 0).length > 0 ? (
                            <Select
                              value={selectedBatchForReduction?.toString() || ""}
                              onValueChange={(value) => setSelectedBatchForReduction(parseInt(value))}
                            >
                              <SelectTrigger>
                                <SelectValue placeholder="Choose batch..." />
                              </SelectTrigger>
                              <SelectContent>
                                {itemBatches
                                  .filter(b => b.status === 'Active' && b.quantity_remaining > 0)
                                  .sort((a, b) => new Date(a.expiry_date).getTime() - new Date(b.expiry_date).getTime())
                                  .map((batch) => {
                                    const daysUntilExpiry = Math.floor(
                                      (new Date(batch.expiry_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
                                    );
                                    return (
                                      <SelectItem key={batch.id} value={batch.id.toString()}>
                                        {batch.batch_code} - {batch.quantity_remaining} {selectedItem.unit}
                                        {batch.cost_price ? ` @ Rs.${batch.cost_price}` : ''}
                                        {' '}(expires {daysUntilExpiry >= 0 ? `in ${daysUntilExpiry}d` : `${Math.abs(daysUntilExpiry)}d ago`})
                                      </SelectItem>
                                    );
                                  })}
                              </SelectContent>
                            </Select>
                          ) : (
                            <div className="text-sm text-muted-foreground p-2 bg-background rounded border">
                              No active batches available. Cannot reduce stock.
                            </div>
                          )}
                          <p className="text-xs text-muted-foreground mt-1">
                            💡 Tip: Oldest batches (by expiry) are listed first
                          </p>
                        </div>
                        <div>
                          <Label htmlFor="adj-reason-dec">Reason (Optional)</Label>
                          <Input
                            id="adj-reason-dec"
                            value={adjustmentReason}
                            onChange={(e) => setAdjustmentReason(e.target.value)}
                            placeholder="e.g., Damaged goods, Stock count correction..."
                          />
                        </div>
                        {selectedBatchForReduction && (
                          <div className="text-xs text-muted-foreground bg-background p-2 rounded border">
                            <strong>Batch After Reduction:</strong> {
                              itemBatches.find(b => b.id === selectedBatchForReduction)?.quantity_remaining
                            } - {adjustmentQuantity || 0} = {
                              (itemBatches.find(b => b.id === selectedBatchForReduction)?.quantity_remaining || 0) - parseFloat(adjustmentQuantity || '0')
                            } {selectedItem.unit}
                          </div>
                        )}
                        <div className="text-xs text-muted-foreground bg-background p-2 rounded border">
                          <strong>New Total Stock:</strong> {selectedItem.current_stock} - {adjustmentQuantity || 0} = {parseFloat(selectedItem.current_stock.toString()) - parseFloat(adjustmentQuantity || '0')} {selectedItem.unit}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div>
                  <Label htmlFor="edit-buying">Buying Price (Rs.)</Label>
                  <Input
                    id="edit-buying"
                    type="number"
                    step="0.01"
                    value={editBuyingPrice}
                    onChange={(e) => setEditBuyingPrice(e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="edit-selling">Selling Price (Rs.)</Label>
                  <Input
                    id="edit-selling"
                    type="number"
                    step="0.01"
                    value={editSellingPrice}
                    onChange={(e) => setEditSellingPrice(e.target.value)}
                  />
                  {(() => {
                    const profitPercent = calculateProfitPercentage(editBuyingPrice, editSellingPrice);
                    if (profitPercent !== null) {
                      const profit = parseFloat(editSellingPrice) - parseFloat(editBuyingPrice);
                      return (
                        <div className={`mt-2 p-2 rounded-md text-sm font-medium ${profitPercent > 0 ? 'bg-green-100 text-green-800 dark:bg-green-900/20 dark:text-green-400' :
                          profitPercent < 0 ? 'bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400' :
                            'bg-gray-100 text-gray-800 dark:bg-gray-800 dark:text-gray-400'
                          }`}>
                          <div className="flex items-center justify-between">
                            <span>
                              {profitPercent > 0 ? '📈' : profitPercent < 0 ? '📉' : '➖'} Profit:
                            </span>
                            <span className="font-bold">
                              {profitPercent.toFixed(2)}%
                            </span>
                          </div>
                          <div className="text-xs mt-1 opacity-80">
                            {profit > 0 ? '+' : ''}{formatCurrency(profit)} per unit
                          </div>
                        </div>
                      );
                    }
                    return null;
                  })()}
                </div>

                <div>
                  <Label htmlFor="edit-stock">Current Stock</Label>
                  <Input
                    id="edit-stock"
                    type="number"
                    value={editStock}
                    onChange={(e) => setEditStock(e.target.value)}
                    disabled={true}
                    className="bg-muted cursor-not-allowed"
                  />
                  <p className="text-xs text-muted-foreground mt-1">
                    ⚠️ Use "Stock Adjustment" dropdown above to change stock levels
                  </p>
                </div>

                <div>
                  <Label htmlFor="edit-reorder">Reorder Level</Label>
                  <Input
                    id="edit-reorder"
                    type="number"
                    value={editReorderLevel}
                    onChange={(e) => setEditReorderLevel(e.target.value)}
                    placeholder="Optional"
                  />
                </div>

                {/* Restriction Options */}
                <div className="space-y-3 pt-2 border-t">
                  <Label className="text-sm font-semibold">Item Restrictions</Label>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="restrict-buying"
                      checked={restrictFromBuying}
                      onCheckedChange={(checked) => setRestrictFromBuying(checked as boolean)}
                    />
                    <Label
                      htmlFor="restrict-buying"
                      className="text-sm font-normal cursor-pointer"
                    >
                      Restrict from buying (hide from buying/purchase search)
                    </Label>
                  </div>

                  <div className="flex items-center space-x-2">
                    <Checkbox
                      id="restrict-selling"
                      checked={restrictFromSelling}
                      onCheckedChange={(checked) => setRestrictFromSelling(checked as boolean)}
                    />
                    <Label
                      htmlFor="restrict-selling"
                      className="text-sm font-normal cursor-pointer"
                    >
                      Restrict from selling (hide from selling/POS search)
                    </Label>
                  </div>
                </div>

                {/* Discount Section */}
                <div className="space-y-3 pt-2 border-t">
                  <div className="flex items-center gap-2">
                    <Tag className="w-4 h-4 text-red-500" />
                    <Label className="text-sm font-semibold">Discount Settings</Label>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="discount-percent">Discount %</Label>
                      <Input
                        id="discount-percent"
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        value={discountPercent}
                        onChange={(e) => setDiscountPercent(e.target.value)}
                        placeholder="e.g., 10"
                        className={parseFloat(discountPercent) > 0 ? 'border-red-500 bg-red-50' : ''}
                      />
                    </div>
                    <div>
                      <Label htmlFor="discount-reason">Reason</Label>
                      <Input
                        id="discount-reason"
                        type="text"
                        value={discountReason}
                        onChange={(e) => setDiscountReason(e.target.value)}
                        placeholder="e.g., Christmas Sale"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label htmlFor="discount-start">Start Date</Label>
                      <Input
                        id="discount-start"
                        type="date"
                        value={discountStartDate}
                        onChange={(e) => setDiscountStartDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <Label htmlFor="discount-end">End Date</Label>
                      <Input
                        id="discount-end"
                        type="date"
                        value={discountEndDate}
                        onChange={(e) => setDiscountEndDate(e.target.value)}
                      />
                    </div>
                  </div>

                  {parseFloat(discountPercent) > 0 && (
                    <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-medium text-red-700">
                          🏷️ {discountPercent}% Discount Active
                        </span>
                        <span className="text-sm font-bold text-red-700">
                          Rs. {((parseFloat(editSellingPrice) || 0) * (1 - parseFloat(discountPercent) / 100)).toFixed(2)}
                        </span>
                      </div>
                      {discountReason && (
                        <div className="text-xs text-red-600 mt-1">{discountReason}</div>
                      )}
                      {(discountStartDate || discountEndDate) && (
                        <div className="text-xs text-red-500 mt-1">
                          Valid: {discountStartDate || 'Now'} → {discountEndDate || 'Indefinite'}
                        </div>
                      )}
                    </div>
                  )}

                  {parseFloat(discountPercent) > 0 && (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full text-red-600 border-red-300 hover:bg-red-50"
                      onClick={() => {
                        setDiscountPercent("");
                        setDiscountStartDate("");
                        setDiscountEndDate("");
                        setDiscountReason("");
                      }}
                    >
                      Clear Discount
                    </Button>
                  )}
                </div>

                <div className="flex gap-2 pt-4">
                  <Button onClick={handleSaveChanges} className="flex-1">
                    Save Changes
                  </Button>
                  <Button variant="destructive" onClick={handleDelete}>
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>
      <Footer />
    </div>
  );
};

export default InventoryEditStock;


