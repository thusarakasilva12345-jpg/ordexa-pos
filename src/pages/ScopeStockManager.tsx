import { useState } from "react";
import Footer from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { Search, Package, ArrowRightLeft, Link as LinkIcon, Plus } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:3000/api";

interface BulkItem {
  id: number;
  name: string;
  barcode?: string;
}

interface LinkedScope {
  id: number;
  name: string;
  parent_item_id: number;
  unit: string;
  current_stock: number;
}

interface ScopeOption {
  id: number;
  name: string;
  unit: string;
}

export default function ScopeStockManager() {
  const { theme } = useTheme();
  const { toast } = useToast();
  const { user } = useAuth();

  // Main States
  const [searchQuery, setSearchQuery] = useState("");
  const [bulkItem, setBulkItem] = useState<BulkItem | null>(null);
  const [linkedScopes, setLinkedScopes] = useState<LinkedScope[]>([]);
  const [loading, setLoading] = useState(false);

  // Transfer States
  const [selectedScope, setSelectedScope] = useState<LinkedScope | null>(null);
  const [transferAmount, setTransferAmount] = useState("");
  const [targetBucket, setTargetBucket] = useState("");
  const [showTransferDialog, setShowTransferDialog] = useState(false);

  // Create Scope Dialog States
  const [showCreateDialog, setShowCreateDialog] = useState(false);
  const [newScopeName, setNewScopeName] = useState("");
  const [newScopeUnit, setNewScopeUnit] = useState("");

  // Link Sources Dialog States
  const [showLinkDialog, setShowLinkDialog] = useState(false);
  const [availableScopes, setAvailableScopes] = useState<ScopeOption[]>([]);
  const [selectedSourceScope, setSelectedSourceScope] = useState("");

  // Search for bulk item by name or barcode
  const handleSearch = async () => {
    if (!searchQuery.trim()) {
      toast({
        title: "Enter Item Name or Barcode",
        description: "Please enter a bulk item name or scan barcode",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch(
        `${API_BASE}/items/search?query=${encodeURIComponent(searchQuery)}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to search items");

      const data = await response.json();

      if (data.length === 0) {
        toast({
          title: "No Items Found",
          description: `No bulk items found matching "${searchQuery}"`,
          variant: "destructive",
        });
        setBulkItem(null);
        setLinkedScopes([]);
        return;
      }

      // Take first result (could be enhanced with selection dialog)
      const foundItem = data[0];
      setBulkItem(foundItem);

      // Load linked scopes for this bulk item
      await loadLinkedScopes(foundItem.id);

    } catch (error) {
      console.error("Search error:", error);
      toast({
        title: "Search Failed",
        description: "Failed to search for items",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Load scopes linked to the bulk item
  const loadLinkedScopes = async (parentItemId: number) => {
    try {
      const response = await fetch(
        `${API_BASE}/scope-links/${parentItemId}`,
        {
          headers: {
            Authorization: `Bearer ${localStorage.getItem("token")}`,
          },
        }
      );

      if (!response.ok) throw new Error("Failed to load linked scopes");

      const data = await response.json();
      setLinkedScopes(data);

      if (data.length === 0) {
        toast({
          title: "No Linked Scopes",
          description: "This bulk item has no linked scope items yet. Create or link scopes to start transferring.",
        });
      }

    } catch (error) {
      console.error("Load scopes error:", error);
      toast({
        title: "Failed to Load Scopes",
        description: "Could not load linked scope items",
        variant: "destructive",
      });
    }
  };

  // Handle scope selection for transfer
  const handleSelectScope = (scope: LinkedScope) => {
    setSelectedScope(scope);
    setTransferAmount("");
    setTargetBucket("");
    setShowTransferDialog(true);
  };

  // Execute the transfer
  const handleTransfer = async () => {
    if (!selectedScope || !bulkItem) return;

    const amount = parseFloat(transferAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid transfer amount",
        variant: "destructive",
      });
      return;
    }

    if (!targetBucket.trim()) {
      toast({
        title: "Select Bucket",
        description: "Please select the target bucket for transfer",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("${API_BASE}/scope-transfer", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          scopeItemId: selectedScope.id,
          amount: amount,
          targetBucket: targetBucket,
          performedBy: user?.username || "Unknown",
        }),
      });

      if (!response.ok) throw new Error("Transfer failed");

      toast({
        title: "Transfer Successful! ✅",
        description: `Transferred ${amount} ${selectedScope.unit} of ${selectedScope.name} to ${targetBucket}`,
      });

      // Refresh the scopes list
      await loadLinkedScopes(bulkItem.id);

      // Close dialog and reset
      setShowTransferDialog(false);
      setSelectedScope(null);
      setTransferAmount("");
      setTargetBucket("");

    } catch (error) {
      console.error("Transfer error:", error);
      toast({
        title: "Transfer Failed",
        description: "Failed to complete the transfer",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Create new scope item
  const handleCreateScope = async () => {
    if (!bulkItem) return;

    if (!newScopeName.trim() || !newScopeUnit.trim()) {
      toast({
        title: "Missing Information",
        description: "Please enter scope name and unit",
        variant: "destructive",
      });
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("${API_BASE}/scope-items", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          name: newScopeName,
          unit: newScopeUnit,
          parentItemId: bulkItem.id,
        }),
      });

      if (!response.ok) throw new Error("Failed to create scope");

      toast({
        title: "Scope Created! ✅",
        description: `Created ${newScopeName} (${newScopeUnit})`,
      });

      // Refresh scopes list
      await loadLinkedScopes(bulkItem.id);

      // Close dialog and reset
      setShowCreateDialog(false);
      setNewScopeName("");
      setNewScopeUnit("");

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

  // Load available scopes for linking
  const loadAvailableScopes = async () => {
    try {
      const response = await fetch("${API_BASE}/scope-items", {
        headers: {
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (!response.ok) throw new Error("Failed to load scopes");

      const data = await response.json();
      setAvailableScopes(data);

    } catch (error) {
      console.error("Load available scopes error:", error);
      toast({
        title: "Failed to Load Scopes",
        description: "Could not load available scope items",
        variant: "destructive",
      });
    }
  };

  // Link existing scope to bulk item
  const handleLinkScope = async () => {
    if (!bulkItem || !selectedSourceScope) return;

    setLoading(true);
    try {
      const response = await fetch("${API_BASE}/scope-links", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token")}`,
        },
        body: JSON.stringify({
          parentItemId: bulkItem.id,
          scopeItemId: parseInt(selectedSourceScope),
        }),
      });

      if (!response.ok) throw new Error("Failed to link scope");

      toast({
        title: "Scope Linked! ✅",
        description: "Successfully linked scope to bulk item",
      });

      // Refresh scopes list
      await loadLinkedScopes(bulkItem.id);

      // Close dialog and reset
      setShowLinkDialog(false);
      setSelectedSourceScope("");

    } catch (error) {
      console.error("Link scope error:", error);
      toast({
        title: "Link Failed",
        description: "Failed to link scope item",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  // Handle Enter key in search
  const handleKeyPress = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      handleSearch();
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="🍦 Scope Stock Manager" />

      <div className="p-6 space-y-6">
        {/* Search Section */}
        <Card className="border-2 border-primary shadow-lg">
          <CardHeader>
            <CardTitle className="text-2xl flex items-center gap-2">
              Search Bulk Stock Item
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <div className="flex-1 space-y-2">
                <Label htmlFor="search" className="text-2xl font-bold">
                  Scan or Enter Bulk Stock Item
                </Label>
                <Input
                  id="search"
                  placeholder="Scan barcode or type item name (e.g., test2, Vanilla Ice Cream)"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyPress={handleKeyPress}
                  className="text-xl h-14"
                  autoFocus
                />
              </div>
              <Button
                onClick={handleSearch}
                disabled={loading}
                size="lg"
                className="h-14 px-8 mt-8"
              >
                <Search className="h-6 w-6 mr-2" />
                Search
              </Button>
            </div>

            {/* Action Buttons */}
            {bulkItem && (
              <div className="flex gap-4 pt-4">
                <Button
                  onClick={() => setShowCreateDialog(true)}
                  variant="outline"
                  size="lg"
                  className="flex-1"
                >
                  <Plus className="h-5 w-5 mr-2" />
                  Create New Scope Item
                </Button>
                <Button
                  onClick={() => {
                    loadAvailableScopes();
                    setShowLinkDialog(true);
                  }}
                  variant="outline"
                  size="lg"
                  className="flex-1"
                >
                  <LinkIcon className="h-5 w-5 mr-2" />
                  Link Existing Scope
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Results Section */}
        {bulkItem && (
          <Card>
            <CardHeader>
              <CardTitle className="text-2xl font-bold">
                📦 {bulkItem.name}
                {bulkItem.barcode && (
                  <span className="text-sm text-muted-foreground ml-2">
                    (Barcode: {bulkItem.barcode})
                  </span>
                )}
              </CardTitle>
              <CardDescription>
                Select a scope item below to transfer stock
              </CardDescription>
            </CardHeader>
            <CardContent>
              {linkedScopes.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  <Package className="h-16 w-16 mx-auto mb-4 opacity-50" />
                  <p className="text-lg">No linked scope items found</p>
                  <p>Create a new scope item or link an existing one to get started</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {linkedScopes.map((scope) => (
                    <Card
                      key={scope.id}
                      className="hover:shadow-lg transition-shadow cursor-pointer border-2"
                      onClick={() => handleSelectScope(scope)}
                    >
                      <CardHeader>
                        <CardTitle className="text-lg">{scope.name}</CardTitle>
                        <CardDescription>
                          Current Stock: {scope.current_stock} {scope.unit}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <Button className="w-full" size="lg">
                          <ArrowRightLeft className="h-5 w-5 mr-2" />
                          Transfer Stock
                        </Button>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Transfer Dialog */}
        <Dialog open={showTransferDialog} onOpenChange={setShowTransferDialog}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="text-2xl">Transfer Stock</DialogTitle>
              <DialogDescription>
                Transfer {selectedScope?.name} to a scope bucket
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="amount" className="text-lg">
                  Amount to Transfer ({selectedScope?.unit})
                </Label>
                <Input
                  id="amount"
                  type="number"
                  placeholder="Enter amount"
                  value={transferAmount}
                  onChange={(e) => setTransferAmount(e.target.value)}
                  className="text-xl h-12"
                  min="0"
                  step="0.01"
                />
                <p className="text-sm text-muted-foreground">
                  Available: {selectedScope?.current_stock} {selectedScope?.unit}
                </p>
              </div>
              <div className="space-y-2">
                <Label htmlFor="bucket" className="text-lg">
                  Target Bucket
                </Label>
                <Select value={targetBucket} onValueChange={setTargetBucket}>
                  <SelectTrigger className="h-12 text-lg">
                    <SelectValue placeholder="Select bucket" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Bucket 1">Bucket 1</SelectItem>
                    <SelectItem value="Bucket 2">Bucket 2</SelectItem>
                    <SelectItem value="Bucket 3">Bucket 3</SelectItem>
                    <SelectItem value="Bucket 4">Bucket 4</SelectItem>
                    <SelectItem value="Bucket 5">Bucket 5</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowTransferDialog(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleTransfer}
                disabled={loading}
                size="lg"
              >
                <ArrowRightLeft className="h-5 w-5 mr-2" />
                Transfer Now
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Create Scope Dialog */}
        <Dialog open={showCreateDialog} onOpenChange={setShowCreateDialog}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="text-2xl">Create New Scope Item</DialogTitle>
              <DialogDescription>
                Create a new scope item linked to {bulkItem?.name}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="scopeName" className="text-lg">
                  Scope Item Name
                </Label>
                <Input
                  id="scopeName"
                  placeholder="e.g., Vanilla Scope, Chocolate Scope"
                  value={newScopeName}
                  onChange={(e) => setNewScopeName(e.target.value)}
                  className="text-lg h-12"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="scopeUnit" className="text-lg">
                  Unit of Measurement
                </Label>
                <Input
                  id="scopeUnit"
                  placeholder="e.g., kg, liters, pieces"
                  value={newScopeUnit}
                  onChange={(e) => setNewScopeUnit(e.target.value)}
                  className="text-lg h-12"
                />
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowCreateDialog(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleCreateScope}
                disabled={loading}
                size="lg"
              >
                <Plus className="h-5 w-5 mr-2" />
                Create Scope
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Link Scope Dialog */}
        <Dialog open={showLinkDialog} onOpenChange={setShowLinkDialog}>
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle className="text-2xl">Link Existing Scope</DialogTitle>
              <DialogDescription>
                Link an existing scope item to {bulkItem?.name}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="existingScope" className="text-lg">
                  Select Scope Item
                </Label>
                <Select value={selectedSourceScope} onValueChange={setSelectedSourceScope}>
                  <SelectTrigger className="h-12 text-lg">
                    <SelectValue placeholder="Choose scope item" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableScopes.map((scope) => (
                      <SelectItem key={scope.id} value={scope.id.toString()}>
                        {scope.name} ({scope.unit})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter>
              <Button
                variant="outline"
                onClick={() => setShowLinkDialog(false)}
              >
                Cancel
              </Button>
              <Button
                onClick={handleLinkScope}
                disabled={loading}
                size="lg"
              >
                <LinkIcon className="h-5 w-5 mr-2" />
                Link Scope
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
      <Footer />
    </div>
  );
}


