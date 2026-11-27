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
import { searchInventoryItems } from "@/lib/inventoryApi";
import type { Item } from "@/types/pos";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";

type ReturnType = "cash" | "replacement";
type TabType = "return" | "loss";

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

const InventoryReturns = () => {
  const { theme } = useTheme();
  const [activeTab, setActiveTab] = useState<TabType>("return");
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
      const results = await searchInventoryItems(searchQuery);
      setSearchResults(results);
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
      currentStock: item.current_stock,
      unit: item.unit,
      buyingPrice: item.buying_price,
      sellingPrice: item.selling_price,
      returnQty: 1,
      reason: returnReason || "Damaged/Expired",
      returnType: defaultReturnType,
      refundAmount: defaultReturnType === "cash" ? item.selling_price : undefined,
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
      currentStock: item.current_stock,
      unit: item.unit,
      buyingPrice: item.buying_price,
      lossQty: 1,
      reason: lossReason || "Wastage",
      costValue: item.buying_price,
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

  const handleUpdateQty = (index: number, qty: number) => {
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
    setReturnItems(updated);
  };

  const handleUpdateReason = (index: number, reason: string) => {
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

  const handleRemoveItem = (index: number) => {
    setReturnItems(returnItems.filter((_, i) => i !== index));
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

    // Validate cash refund items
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

    // Validate replacement items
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
      // Prepare return transaction
      const transaction: ReturnTransaction = {
        items: returnItems.map(item => ({
          itemId: item.itemId,
          itemName: item.itemName,
          returnQty: item.returnQty,
          unit: item.unit,
          reason: item.reason,
          buyingPrice: item.buyingPrice,
          returnType: item.returnType,
          refundAmount: item.refundAmount,
          newExpireDate: item.newExpireDate,
        })),
        notes,
      };

      // Process returns via API
      await processInventoryReturns(transaction);

      const cashRefundCount = returnItems.filter(i => i.returnType === "cash").length;
      const replacementCount = returnItems.filter(i => i.returnType === "replacement").length;

      toast({
        title: "Returns Processed",
        description: `${returnItems.length} items processed (${cashRefundCount} refunds, ${replacementCount} replacements)`,
      });

      // Reset form
      setReturnItems([]);
      setNotes("");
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

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const totalValue = returnItems.reduce(
    (sum, item) => sum + (item.buyingPrice * item.returnQty),
    0
  );

  const totalCashRefunds = returnItems
    .filter(item => item.returnType === "cash")
    .reduce((sum, item) => sum + (item.refundAmount || 0), 0);

  const totalReplacements = returnItems.filter(item => item.returnType === "replacement").length;

  return (
    <div className="min-h-screen bg-background flex flex-col">      
      <div className="p-6 space-y-6 flex-1">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 bg-red-500/10 rounded-lg flex items-center justify-center">
            <PackageMinus className="w-6 h-6 text-red-500" />
          </div>
          <div>
            <h1 className="text-3xl font-bold">Inventory Returns</h1>
            <p className="text-muted-foreground">Deduct damaged, expired, or returned items from stock</p>
          </div>
        </div>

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
                          <TableRow key={item.itemId}>
                            <TableCell>
                              <div>
                                <div className="font-medium">{item.itemName}</div>
                                <div className="text-sm text-muted-foreground">{item.itemCode}</div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline">{item.categoryName}</Badge>
                            </TableCell>
                            <TableCell>
                              <span className={item.currentStock <= (item.reorderLevel || 0) ? "text-red-500 font-semibold" : ""}>
                                {item.currentStock} {item.unit}
                              </span>
                            </TableCell>
                            <TableCell>{formatCurrency(item.buyingPrice)}</TableCell>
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
                                value={item.returnQty}
                                onChange={(e) => handleUpdateQty(index, parseFloat(e.target.value) || 0)}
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
                                onChange={(e) => handleUpdateReason(index, e.target.value)}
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
                                onClick={() => handleRemoveItem(index)}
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
                      -{formatCurrency(totalValue)}
                    </span>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="notes">Additional Notes</Label>
                  <Textarea
                    id="notes"
                    placeholder="Add any additional information about this return..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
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
                  <p className="text-sm text-yellow-700 dark:text-yellow-400">
                    <strong>Warning:</strong> This action will permanently deduct stock. 
                    Make sure all quantities and reasons are correct.
                  </p>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Return Types</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="flex items-start gap-2">
                  <Package className="w-4 h-4 text-blue-500 mt-0.5" />
                  <div>
                    <strong className="text-blue-600">Item Replacement:</strong>
                    <p className="text-muted-foreground text-xs mt-1">
                      Stock is deducted then re-added with a new expiry date. 
                      Use for exchanging damaged items.
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <DollarSign className="w-4 h-4 text-green-500 mt-0.5" />
                  <div>
                    <strong className="text-green-600">Cash Refund:</strong>
                    <p className="text-muted-foreground text-xs mt-1">
                      Stock is deducted and cash is returned to customer. 
                      Refund amount is deducted from sales.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Common Reasons</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-sm">
                <div className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5"></div>
                  <div>
                    <strong>Damaged:</strong> Physical damage to products
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5"></div>
                  <div>
                    <strong>Expired:</strong> Products past expiration date
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5"></div>
                  <div>
                    <strong>Customer Return:</strong> Items returned by customers
                  </div>
                </div>
                <div className="flex items-start gap-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-red-500 mt-1.5"></div>
                  <div>
                    <strong>Wastage:</strong> Spillage or other waste
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>

      <Footer />
    </div>
  );
};

export default InventoryReturns;
