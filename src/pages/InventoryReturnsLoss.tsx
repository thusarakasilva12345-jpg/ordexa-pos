import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";
import { PackageMinus, Search, Trash2, Plus, DollarSign, Package, AlertTriangle } from "lucide-react";
import { listItems, type Item } from "@/lib/inventoryApi";
import { getApiUrl } from "@/config/api";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

type ReturnType = "cash" | "replacement";

interface ReturnItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  currentStock: number;
  unit: string;
  buyingPrice: number;
  sellingPrice: number;
  returnQty: number;
  reason: string;
  returnType: ReturnType;
  newExpireDate?: string;
  refundAmount?: number;
}

interface LossItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  currentStock: number;
  unit: string;
  buyingPrice: number;
  lossQty: number;
  reason: string;
  costValue: number;
}

const InventoryReturnsLoss = () => {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState<"return" | "loss">("return");
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<Item[]>([]);
  const [showResults, setShowResults] = useState(false);
  
  // Return states
  const [returnItems, setReturnItems] = useState<ReturnItem[]>([]);
  const [returnReason, setReturnReason] = useState("");
  const [defaultReturnType, setDefaultReturnType] = useState<ReturnType>("replacement");
  const [returnNotes, setReturnNotes] = useState("");
  
  // Loss states
  const [lossItems, setLossItems] = useState<LossItem[]>([]);
  const [lossReason, setLossReason] = useState("");
  const [lossNotes, setLossNotes] = useState("");
  
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      if (searchQuery.trim()) {
        handleSearch();
      } else {
        setSearchResults([]);
        setShowResults(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery]);

  const handleSearch = async () => {
    try {
      const results = await listItems({ search: searchQuery, active: true, limit: 50 });
      setSearchResults(results.items);
      setShowResults(true);
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to search items",
        variant: "destructive",
      });
    }
  };

  const handleAddItem = (item: Item) => {
    if (activeTab === "return") {
      handleAddReturnItem(item);
    } else {
      handleAddLossItem(item);
    }
  };

  const handleAddReturnItem = (item: Item) => {
    const existingIndex = returnItems.findIndex(r => r.itemId === item.item_id);
    
    if (existingIndex >= 0) {
      toast({
        title: "Item Already Added",
        description: "This item is already in the return list",
        variant: "destructive",
      });
      return;
    }

    const returnItem: ReturnItem = {
      itemId: item.item_id,
      itemCode: item.item_code,
      itemName: item.item_name,
      currentStock: parseFloat(item.current_stock.toString()),
      unit: item.unit || "pcs",
      buyingPrice: parseFloat(item.buying_price.toString()),
      sellingPrice: parseFloat(item.selling_price.toString()),
      returnQty: 1,
      reason: returnReason || "Damaged/Expired",
      returnType: defaultReturnType,
      refundAmount: defaultReturnType === "cash" ? parseFloat(item.selling_price.toString()) : undefined,
      newExpireDate: defaultReturnType === "replacement" ? new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0] : undefined,
    };

    setReturnItems([...returnItems, returnItem]);
    setSearchQuery("");
    setShowResults(false);
    setReturnReason("");
    
    toast({
      title: "Item Added",
      description: `${item.item_name} added to return list`,
    });
  };

  const handleAddLossItem = (item: Item) => {
    const existingIndex = lossItems.findIndex(l => l.itemId === item.item_id);
    
    if (existingIndex >= 0) {
      toast({
        title: "Item Already Added",
        description: "This item is already in the loss list",
        variant: "destructive",
      });
      return;
    }

    const lossItem: LossItem = {
      itemId: item.item_id,
      itemCode: item.item_code,
      itemName: item.item_name,
      currentStock: parseFloat(item.current_stock.toString()),
      unit: item.unit || "pcs",
      buyingPrice: parseFloat(item.buying_price.toString()),
      lossQty: 1,
      reason: lossReason || "Wastage",
      costValue: parseFloat(item.buying_price.toString()),
    };

    setLossItems([...lossItems, lossItem]);
    setSearchQuery("");
    setShowResults(false);
    setLossReason("");
    
    toast({
      title: "Item Added",
      description: `${item.item_name} added to loss list`,
    });
  };

  // Return handlers
  const handleUpdateReturnQty = (index: number, value: string) => {
    const qty = parseFloat(value);
    
    // Allow empty value for editing
    if (value === '' || isNaN(qty)) {
      const updated = [...returnItems];
      updated[index].returnQty = 0;
      if (updated[index].returnType === "cash") {
        updated[index].refundAmount = 0;
      }
      setReturnItems(updated);
      return;
    }

    if (qty <= 0) {
      toast({
        title: "Invalid Quantity",
        description: "Quantity must be greater than 0",
        variant: "destructive",
      });
      return;
    }

    const item = returnItems[index];
    if (qty > item.currentStock) {
      toast({
        title: "Insufficient Stock",
        description: `Only ${item.currentStock} ${item.unit} available in stock`,
        variant: "destructive",
      });
      return;
    }

    const updated = [...returnItems];
    updated[index].returnQty = qty;
    if (updated[index].returnType === "cash") {
      updated[index].refundAmount = updated[index].sellingPrice * qty;
    }
    setReturnItems(updated);
  };

  const handleUpdateReturnReason = (index: number, reason: string) => {
    const updated = [...returnItems];
    updated[index].reason = reason;
    setReturnItems(updated);
  };

  const handleUpdateReturnType = (index: number, returnType: ReturnType) => {
    const updated = [...returnItems];
    updated[index].returnType = returnType;
    
    if (returnType === "cash") {
      updated[index].refundAmount = updated[index].sellingPrice * updated[index].returnQty;
      updated[index].newExpireDate = undefined;
    } else {
      updated[index].refundAmount = undefined;
      updated[index].newExpireDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    }
    
    setReturnItems(updated);
  };

  const handleUpdateRefundAmount = (index: number, amount: number) => {
    const updated = [...returnItems];
    updated[index].refundAmount = amount;
    setReturnItems(updated);
  };

  const handleUpdateExpireDate = (index: number, date: string) => {
    const updated = [...returnItems];
    updated[index].newExpireDate = date;
    setReturnItems(updated);
  };

  const handleRemoveReturnItem = (index: number) => {
    setReturnItems(returnItems.filter((_, i) => i !== index));
  };

  // Loss handlers
  const handleUpdateLossQty = (index: number, value: string) => {
    const qty = parseFloat(value);
    
    // Allow empty value for editing
    if (value === '' || isNaN(qty)) {
      const updated = [...lossItems];
      updated[index].lossQty = 0;
      updated[index].costValue = 0;
      setLossItems(updated);
      return;
    }

    if (qty <= 0) {
      toast({
        title: "Invalid Quantity",
        description: "Quantity must be greater than 0",
        variant: "destructive",
      });
      return;
    }

    const item = lossItems[index];
    if (qty > item.currentStock) {
      toast({
        title: "Insufficient Stock",
        description: `Only ${item.currentStock} ${item.unit} available in stock`,
        variant: "destructive",
      });
      return;
    }

    const updated = [...lossItems];
    updated[index].lossQty = qty;
    updated[index].costValue = updated[index].buyingPrice * qty;
    setLossItems(updated);
  };

  const handleUpdateLossReason = (index: number, reason: string) => {
    const updated = [...lossItems];
    updated[index].reason = reason;
    setLossItems(updated);
  };

  const handleRemoveLossItem = (index: number) => {
    setLossItems(lossItems.filter((_, i) => i !== index));
  };

  const handleSubmitReturns = async () => {
    if (returnItems.length === 0) {
      toast({
        title: "No Items",
        description: "Please add items to return",
        variant: "destructive",
      });
      return;
    }

    // Validate
    const invalidCashItems = returnItems.filter(
      item => item.returnType === "cash" && (!item.refundAmount || item.refundAmount <= 0)
    );
    
    if (invalidCashItems.length > 0) {
      toast({
        title: "Invalid Refund Amount",
        description: "Please enter valid refund amounts for all cash returns",
        variant: "destructive",
      });
      return;
    }

    const invalidReplacementItems = returnItems.filter(
      item => item.returnType === "replacement" && !item.newExpireDate
    );
    
    if (invalidReplacementItems.length > 0) {
      toast({
        title: "Missing Expiry Date",
        description: "Please enter expiry dates for all replacement items",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      // TODO: Implement API call to process returns
      console.log("Processing returns:", { returnItems, returnNotes });
      
      toast({
        title: "Returns Processed",
        description: `${returnItems.length} items processed successfully`,
      });

      // Reset form
      setReturnItems([]);
      setReturnNotes("");
      setSearchQuery("");
      
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to process returns",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitLoss = async () => {
    if (lossItems.length === 0) {
      toast({
        title: "No Items",
        description: "Please add items to record loss",
        variant: "destructive",
      });
      return;
    }

    // Validate all items have positive quantity
    const invalidItems = lossItems.filter(item => item.lossQty <= 0);
    if (invalidItems.length > 0) {
      toast({
        title: "Invalid Quantities",
        description: "All items must have quantity greater than 0",
        variant: "destructive",
      });
      return;
    }

    setIsSubmitting(true);

    try {
      const token = localStorage.getItem('cafe_token');
      if (!token) {
        throw new Error('Not authenticated');
      }

      // Prepare payload
      const payload = {
        items: lossItems.map(item => ({
          itemId: item.itemId,
          itemName: item.itemName,
          lossQty: item.lossQty,
          reason: item.reason,
          costValue: item.costValue
        })),
        notes: lossNotes
      };

      const response = await fetch(`${getApiUrl()}/inventory/loss`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.details || 'Failed to record loss');
      }

      const result = await response.json();
      
      toast({
        title: "Loss Recorded Successfully",
        description: `Transaction ${result.transactionCode} - ${result.itemsProcessed} items recorded. Total loss: Rs. ${result.totalLossValue.toFixed(2)}`,
      });

      // Reset form
      setLossItems([]);
      setLossNotes("");
      setSearchQuery("");
      
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to record loss",
        variant: "destructive",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const totalReturnValue = returnItems.reduce(
    (sum, item) => sum + (item.buyingPrice * item.returnQty),
    0
  );

  const totalCashRefunds = returnItems
    .filter(item => item.returnType === "cash")
    .reduce((sum, item) => sum + (item.refundAmount || 0), 0);

  const totalReplacements = returnItems.filter(item => item.returnType === "replacement").length;

  const totalLossValue = lossItems.reduce(
    (sum, item) => sum + item.costValue,
    0
  );

  const totalLossQty = lossItems.reduce((sum, item) => sum + item.lossQty, 0);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Returns & Loss" />
      
      <div className="p-6 space-y-6 flex-1">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-red-500/10 rounded-lg flex items-center justify-center">
            <PackageMinus className="w-6 h-6 text-red-500" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Inventory Returns & Loss</h1>
            <p className="text-muted-foreground">Manage returned items and record wastage/losses</p>
          </div>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as "return" | "loss")} className="space-y-6">
          <TabsList className="grid w-full max-w-md grid-cols-2">
            <TabsTrigger value="return" className="flex items-center gap-2">
              <Package className="w-4 h-4" />
              Returns
            </TabsTrigger>
            <TabsTrigger value="loss" className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />
              Loss/Wastage
            </TabsTrigger>
          </TabsList>

          {/* RETURNS TAB */}
          <TabsContent value="return" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Search & Add Items */}
              <div className="lg:col-span-2 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Search Items</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        placeholder="Search by item name or code..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="returnReason">Default Return Reason</Label>
                      <Input
                        id="returnReason"
                        placeholder="e.g., Damaged, Expired, Customer Return"
                        value={returnReason}
                        onChange={(e) => setReturnReason(e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="returnType">Default Return Type</Label>
                      <Select value={defaultReturnType} onValueChange={(v: ReturnType) => setDefaultReturnType(v)}>
                        <SelectTrigger id="returnType">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="replacement">
                            <div className="flex items-center gap-2">
                              <Package className="w-4 h-4" />
                              <span>Item Replacement (Add new stock)</span>
                            </div>
                          </SelectItem>
                          <SelectItem value="cash">
                            <div className="flex items-center gap-2">
                              <DollarSign className="w-4 h-4" />
                              <span>Cash Refund (Deduct from sales)</span>
                            </div>
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Search Results */}
                    {showResults && searchResults.length > 0 && (
                      <div className="border rounded-lg max-h-80 overflow-y-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Item</TableHead>
                              <TableHead>Category</TableHead>
                              <TableHead>Stock</TableHead>
                              <TableHead>Cost</TableHead>
                              <TableHead className="w-20"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {searchResults.map((item) => (
                              <TableRow key={item.item_id}>
                                <TableCell>
                                  <div>
                                    <div className="font-medium">{item.item_name}</div>
                                    <div className="text-sm text-muted-foreground">{item.item_code}</div>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline">{item.category_name || 'N/A'}</Badge>
                                </TableCell>
                                <TableCell>
                                  <span className={parseFloat(item.current_stock.toString()) <= 0 ? "text-red-500 font-semibold" : ""}>
                                    {item.current_stock} {item.unit}
                                  </span>
                                </TableCell>
                                <TableCell>{formatCurrency(parseFloat(item.buying_price.toString()))}</TableCell>
                                <TableCell>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleAddItem(item)}
                                  >
                                    <Plus className="w-4 h-4" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}

                    {showResults && searchResults.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        No items found
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Return Items List */}
                {returnItems.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Items to Return ({returnItems.length})</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="border rounded-lg overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Item</TableHead>
                              <TableHead>Qty</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead>Reason</TableHead>
                              <TableHead>Details</TableHead>
                              <TableHead className="w-16"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {returnItems.map((item, index) => (
                              <TableRow key={item.itemId}>
                                <TableCell>
                                  <div>
                                    <div className="font-medium">{item.itemName}</div>
                                    <div className="text-sm text-muted-foreground">{item.itemCode}</div>
                                    <div className="text-xs text-muted-foreground">Stock: {item.currentStock} {item.unit}</div>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    min="1"
                                    max={item.currentStock}
                                    value={item.returnQty === 0 ? '' : item.returnQty}
                                    onChange={(e) => handleUpdateReturnQty(index, e.target.value)}
                                    className="w-20"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Select 
                                    value={item.returnType} 
                                    onValueChange={(v: ReturnType) => handleUpdateReturnType(index, v)}
                                  >
                                    <SelectTrigger className="w-32">
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="replacement">
                                        <div className="flex items-center gap-1">
                                          <Package className="w-3 h-3" />
                                          <span className="text-xs">Replace</span>
                                        </div>
                                      </SelectItem>
                                      <SelectItem value="cash">
                                        <div className="flex items-center gap-1">
                                          <DollarSign className="w-3 h-3" />
                                          <span className="text-xs">Refund</span>
                                        </div>
                                      </SelectItem>
                                    </SelectContent>
                                  </Select>
                                </TableCell>
                                <TableCell>
                                  <Input
                                    placeholder="Reason"
                                    value={item.reason}
                                    onChange={(e) => handleUpdateReturnReason(index, e.target.value)}
                                    className="w-32"
                                  />
                                </TableCell>
                                <TableCell>
                                  {item.returnType === "cash" ? (
                                    <div className="space-y-1">
                                      <Label className="text-xs">Refund Amount</Label>
                                      <Input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={item.refundAmount || 0}
                                        onChange={(e) => handleUpdateRefundAmount(index, parseFloat(e.target.value) || 0)}
                                        className="w-32"
                                        placeholder="Rs."
                                      />
                                    </div>
                                  ) : (
                                    <div className="space-y-1">
                                      <Label className="text-xs">New Expiry Date</Label>
                                      <Input
                                        type="date"
                                        value={item.newExpireDate || ""}
                                        onChange={(e) => handleUpdateExpireDate(index, e.target.value)}
                                        className="w-36"
                                      />
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleRemoveReturnItem(index)}
                                  >
                                    <Trash2 className="w-4 h-4 text-red-500" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Right Column: Summary & Submit */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Return Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Total Items:</span>
                        <span className="font-semibold">{returnItems.length}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Total Quantity:</span>
                        <span className="font-semibold">
                          {returnItems.reduce((sum, item) => sum + item.returnQty, 0)}
                        </span>
                      </div>
                      
                      <div className="pt-2 border-t space-y-2">
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground flex items-center gap-1">
                            <Package className="w-3 h-3" />
                            Replacements:
                          </span>
                          <span className="font-semibold">{totalReplacements}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                          <span className="text-muted-foreground flex items-center gap-1">
                            <DollarSign className="w-3 h-3" />
                            Cash Refunds:
                          </span>
                          <span className="font-semibold text-red-500">
                            {formatCurrency(totalCashRefunds)}
                          </span>
                        </div>
                      </div>
                      
                      <div className="flex justify-between pt-2 border-t">
                        <span className="font-medium">Stock Value Loss:</span>
                        <span className="text-lg font-bold text-red-500">
                          -{formatCurrency(totalReturnValue)}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="returnNotes">Additional Notes</Label>
                      <Textarea
                        id="returnNotes"
                        placeholder="Add any additional information about this return..."
                        value={returnNotes}
                        onChange={(e) => setReturnNotes(e.target.value)}
                        rows={4}
                      />
                    </div>

                    <Button
                      className="w-full"
                      size="lg"
                      onClick={handleSubmitReturns}
                      disabled={returnItems.length === 0 || isSubmitting}
                    >
                      {isSubmitting ? "Processing..." : "Process Returns"}
                    </Button>

                    <div className="bg-yellow-500/10 border border-yellow-500/20 rounded-lg p-3">
                      <p className="text-xs text-yellow-700 dark:text-yellow-300">
                        <strong>Warning:</strong> This action will permanently deduct stock. Make sure all quantities and reasons are correct.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Return Types</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3 text-xs">
                    <div className="flex items-start gap-2">
                      <Package className="w-4 h-4 text-primary mt-0.5" />
                      <div>
                        <p className="font-semibold">Item Replacement:</p>
                        <p className="text-muted-foreground">Stock is deducted then re-added with a new expiry date. Use for exchanging damaged items.</p>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <DollarSign className="w-4 h-4 text-success mt-0.5" />
                      <div>
                        <p className="font-semibold">Cash Refund:</p>
                        <p className="text-muted-foreground">Stock is deducted and cash is returned to customer. Refund amount is deducted from sales.</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>

          {/* LOSS TAB */}
          <TabsContent value="loss" className="space-y-6">
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              {/* Left Column: Search & Add Items */}
              <div className="lg:col-span-2 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Search Items</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                      <Input
                        placeholder="Search by item name or code..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="pl-9"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="lossReason">Default Loss Reason</Label>
                      <Input
                        id="lossReason"
                        placeholder="e.g., Wastage, Spillage, Expired"
                        value={lossReason}
                        onChange={(e) => setLossReason(e.target.value)}
                      />
                    </div>

                    {/* Search Results */}
                    {showResults && searchResults.length > 0 && (
                      <div className="border rounded-lg max-h-80 overflow-y-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Item</TableHead>
                              <TableHead>Category</TableHead>
                              <TableHead>Stock</TableHead>
                              <TableHead>Cost</TableHead>
                              <TableHead className="w-20"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {searchResults.map((item) => (
                              <TableRow key={item.item_id}>
                                <TableCell>
                                  <div>
                                    <div className="font-medium">{item.item_name}</div>
                                    <div className="text-sm text-muted-foreground">{item.item_code}</div>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Badge variant="outline">{item.category_name || 'N/A'}</Badge>
                                </TableCell>
                                <TableCell>
                                  <span className={parseFloat(item.current_stock.toString()) <= 0 ? "text-red-500 font-semibold" : ""}>
                                    {item.current_stock} {item.unit}
                                  </span>
                                </TableCell>
                                <TableCell>{formatCurrency(parseFloat(item.buying_price.toString()))}</TableCell>
                                <TableCell>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() => handleAddItem(item)}
                                  >
                                    <Plus className="w-4 h-4" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}

                    {showResults && searchResults.length === 0 && (
                      <div className="text-center py-8 text-muted-foreground">
                        No items found
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Loss Items List */}
                {lossItems.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle>Items to Record as Loss ({lossItems.length})</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="border rounded-lg overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Item</TableHead>
                              <TableHead>Quantity</TableHead>
                              <TableHead>Cost/Unit</TableHead>
                              <TableHead>Total Cost</TableHead>
                              <TableHead>Reason</TableHead>
                              <TableHead className="w-16"></TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {lossItems.map((item, index) => (
                              <TableRow key={item.itemId}>
                                <TableCell>
                                  <div>
                                    <div className="font-medium">{item.itemName}</div>
                                    <div className="text-sm text-muted-foreground">{item.itemCode}</div>
                                    <div className="text-xs text-muted-foreground">Stock: {item.currentStock} {item.unit}</div>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    min="1"
                                    max={item.currentStock}
                                    value={item.lossQty === 0 ? '' : item.lossQty}
                                    onChange={(e) => handleUpdateLossQty(index, e.target.value)}
                                    className="w-20"
                                  />
                                </TableCell>
                                <TableCell>
                                  <span className="font-mono text-sm">{formatCurrency(item.buyingPrice)}</span>
                                </TableCell>
                                <TableCell>
                                  <span className="font-semibold text-red-500">{formatCurrency(item.costValue)}</span>
                                </TableCell>
                                <TableCell>
                                  <Input
                                    placeholder="Reason"
                                    value={item.reason}
                                    onChange={(e) => handleUpdateLossReason(index, e.target.value)}
                                    className="w-40"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleRemoveLossItem(index)}
                                  >
                                    <Trash2 className="w-4 h-4 text-red-500" />
                                  </Button>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>

              {/* Right Column: Summary & Submit */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Loss Summary</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Total Items:</span>
                        <span className="font-semibold">{lossItems.length}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-muted-foreground">Total Quantity:</span>
                        <span className="font-semibold">{totalLossQty}</span>
                      </div>
                      
                      <div className="flex justify-between pt-2 border-t">
                        <span className="font-medium">Total Loss Value:</span>
                        <span className="text-lg font-bold text-red-500">
                          -{formatCurrency(totalLossValue)}
                        </span>
                      </div>
                    </div>

                    <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-3">
                      <p className="text-xs text-orange-700 dark:text-orange-300">
                        <strong>Note:</strong> This loss will be recorded as an expense under "Wastage/Loss" category.
                      </p>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="lossNotes">Additional Notes</Label>
                      <Textarea
                        id="lossNotes"
                        placeholder="Add any additional information about this loss..."
                        value={lossNotes}
                        onChange={(e) => setLossNotes(e.target.value)}
                        rows={4}
                      />
                    </div>

                    <Button
                      className="w-full"
                      size="lg"
                      variant="destructive"
                      onClick={handleSubmitLoss}
                      disabled={lossItems.length === 0 || isSubmitting}
                    >
                      {isSubmitting ? "Recording..." : "Record Loss"}
                    </Button>

                    <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3">
                      <p className="text-xs text-red-700 dark:text-red-300">
                        <strong>Warning:</strong> This will permanently deduct stock and add the cost to expenses.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Common Reasons</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="text-red-500">●</span>
                      <strong>Damaged:</strong> <span className="text-muted-foreground">Physical damage to products</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-red-500">●</span>
                      <strong>Expired:</strong> <span className="text-muted-foreground">Products past expiration date</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-red-500">●</span>
                      <strong>Wastage:</strong> <span className="text-muted-foreground">Spillage or other waste</span>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>
      
      <Footer />
    </div>
  );
};

export default InventoryReturnsLoss;


