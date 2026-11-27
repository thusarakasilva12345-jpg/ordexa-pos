import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { 
  getSuppliers, 
  createSupplier, 
  updateSupplier, 
  deleteSupplier,
  getSupplierPurchases,
  getSupplierStats,
  Supplier,
  SupplierPurchase,
  SupplierStats
} from "@/lib/inventoryApi";
import { Building2, Edit, Trash2, Plus, Phone, Mail, MapPin, User, Calendar, Package, DollarSign, ShoppingCart, TrendingUp } from "lucide-react";
import { format } from "date-fns";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

type SupplierFormData = {
  name: string;
  phone: string;
  email: string;
  address: string;
  contactPerson: string;
  notes: string;
  active: boolean;
};

const SupplierManager = () => {
  const { theme } = useTheme();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isProfileDialogOpen, setIsProfileDialogOpen] = useState(false);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [supplierPurchases, setSupplierPurchases] = useState<SupplierPurchase[]>([]);
  const [supplierStats, setSupplierStats] = useState<SupplierStats | null>(null);
  const [dateRange, setDateRange] = useState<{
    start: string;
    end: string;
  }>({
    start: format(new Date(new Date().setMonth(new Date().getMonth() - 1)), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd')
  });
  
  const [formData, setFormData] = useState<SupplierFormData>({
    name: "",
    phone: "",
    email: "",
    address: "",
    contactPerson: "",
    notes: "",
    active: true
  });

  useEffect(() => {
    loadSuppliers();
  }, []);

  const loadSuppliers = async () => {
    try {
      setLoading(true);
      const data = await getSuppliers();
      console.log('✅ Suppliers loaded from API:', data);
      setSuppliers(data);
    } catch (error) {
      console.error('❌ Failed to load suppliers:', error);
      toast({ title: "Error", description: "Failed to load suppliers", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      name: "",
      phone: "",
      email: "",
      address: "",
      contactPerson: "",
      notes: "",
      active: true
    });
  };

  const handleAdd = () => {
    resetForm();
    setIsAddDialogOpen(true);
  };

  const handleEdit = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setFormData({
      name: supplier.name,
      phone: supplier.phone || "",
      email: supplier.email || "",
      address: supplier.address || "",
      contactPerson: supplier.contactPerson || "",
      notes: supplier.notes || "",
      active: supplier.active !== false
    });
    setIsEditDialogOpen(true);
  };

  const handleDelete = (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setIsDeleteDialogOpen(true);
  };

  const handleViewProfile = async (supplier: Supplier) => {
    setSelectedSupplier(supplier);
    setIsProfileDialogOpen(true);
    
    try {
      const [purchases, stats] = await Promise.all([
        getSupplierPurchases(supplier.supplierId, dateRange.start, dateRange.end),
        getSupplierStats(supplier.supplierId)
      ]);
      setSupplierPurchases(purchases);
      setSupplierStats(stats);
    } catch (error) {
      console.error('Failed to load supplier data:', error);
      toast({ title: "Error", description: "Failed to load supplier data", variant: "destructive" });
    }
  };

  const loadSupplierPurchases = async () => {
    if (!selectedSupplier) return;
    
    try {
      const purchases = await getSupplierPurchases(
        selectedSupplier.supplierId, 
        dateRange.start, 
        dateRange.end
      );
      setSupplierPurchases(purchases);
    } catch (error) {
      console.error('Failed to load purchases:', error);
      toast({ title: "Error", description: "Failed to load purchases", variant: "destructive" });
    }
  };

  const submitAdd = async () => {
    if (!formData.name.trim()) {
      toast({ title: "Error", description: "Supplier name is required", variant: "destructive" });
      return;
    }

    try {
      await createSupplier({
        name: formData.name.trim(),
        phone: formData.phone.trim() || undefined,
        email: formData.email.trim() || undefined,
        address: formData.address.trim() || undefined,
        contact_person: formData.contactPerson.trim() || undefined,
        notes: formData.notes.trim() || undefined,
        active: formData.active
      });
      
      toast({ title: "Success", description: `Supplier "${formData.name}" added successfully` });
      setIsAddDialogOpen(false);
      resetForm();
      loadSuppliers();
    } catch (error) {
      toast({ 
        title: "Error", 
        description: error instanceof Error ? error.message : "Failed to add supplier", 
        variant: "destructive" 
      });
    }
  };

  const submitEdit = async () => {
    if (!selectedSupplier) return;
    
    if (!formData.name.trim()) {
      toast({ title: "Error", description: "Supplier name is required", variant: "destructive" });
      return;
    }

    try {
      await updateSupplier(selectedSupplier.supplierId, {
        name: formData.name.trim(),
        phone: formData.phone.trim() || undefined,
        email: formData.email.trim() || undefined,
        address: formData.address.trim() || undefined,
        contact_person: formData.contactPerson.trim() || undefined,
        notes: formData.notes.trim() || undefined,
        active: formData.active
      });
      
      toast({ title: "Success", description: `Supplier "${formData.name}" updated successfully` });
      setIsEditDialogOpen(false);
      setSelectedSupplier(null);
      resetForm();
      loadSuppliers();
    } catch (error) {
      toast({ 
        title: "Error", 
        description: error instanceof Error ? error.message : "Failed to update supplier", 
        variant: "destructive" 
      });
    }
  };

  const confirmDelete = async () => {
    if (!selectedSupplier) return;

    try {
      await deleteSupplier(selectedSupplier.supplierId);
      toast({ title: "Success", description: `Supplier "${selectedSupplier.name}" deleted successfully` });
      setIsDeleteDialogOpen(false);
      setSelectedSupplier(null);
      loadSuppliers();
    } catch (error) {
      toast({ 
        title: "Error", 
        description: error instanceof Error ? error.message : "Failed to delete supplier", 
        variant: "destructive" 
      });
    }
  };

  const formatCurrency = (amount: number | null | undefined) => {
    if (!amount && amount !== 0) return 'Rs. 0.00';
    return `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  const formatDate = (isoString: string | null | undefined) => {
    if (!isoString) return 'N/A';
    const date = new Date(isoString);
    if (isNaN(date.getTime())) return 'Invalid Date';
    return format(date, 'dd MMM yyyy, hh:mm a');
  };

  const activeSuppliers = suppliers.filter(s => s.active !== false);
  const inactiveSuppliers = suppliers.filter(s => s.active === false);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="shadow-lg bg-gradient-to-r from-primary to-primary/80 py-4 px-6 rounded-t-lg text-white">
        <div className="w-full">
          <h1 className="text-3xl font-bold text-white text-center">Supplier Manager</h1>
        </div>
      </header>
      <main className="px-4 py-4">
        <Card>
          <CardHeader>
            <div className="flex justify-between items-start">
              <div>
                <CardTitle className="text-3xl flex items-center gap-2">
                  <Building2 className="w-8 h-8" />
                  Supplier Management
                </CardTitle>
                <CardDescription className="mt-2">
                  Manage your suppliers and track purchase history
                </CardDescription>
              </div>
              <Button 
                onClick={handleAdd} 
                size="lg"
                className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
              >
                <Plus className="w-4 h-4 mr-2" />
                Add Supplier
              </Button>
            </div>
          </CardHeader>

          <CardContent>
            <Tabs defaultValue="active" className="w-full">
              <TabsList className="grid w-full max-w-md grid-cols-2">
                <TabsTrigger value="active">
                  Active Suppliers ({activeSuppliers.length})
                </TabsTrigger>
                <TabsTrigger value="inactive">
                  Inactive ({inactiveSuppliers.length})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="active" className="mt-6">
                {loading ? (
                  <div className="text-center py-8">Loading suppliers...</div>
                ) : activeSuppliers.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No active suppliers found. Click "Add Supplier" to get started.
                  </div>
                ) : (
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Supplier Name</TableHead>
                          <TableHead>Contact Person</TableHead>
                          <TableHead>Phone</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Address</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {activeSuppliers.map((supplier) => (
                          <TableRow key={supplier.supplierId}>
                            <TableCell className="font-medium">
                              <button
                                onClick={() => handleViewProfile(supplier)}
                                className="hover:underline text-primary"
                              >
                                {supplier.name}
                              </button>
                            </TableCell>
                            <TableCell>{supplier.contactPerson || '-'}</TableCell>
                            <TableCell>{supplier.phone || '-'}</TableCell>
                            <TableCell>{supplier.email || '-'}</TableCell>
                            <TableCell>{supplier.address || '-'}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex gap-2 justify-end">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleViewProfile(supplier)}
                                  title="View Profile"
                                >
                                  <ShoppingCart className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEdit(supplier)}
                                  title="Edit"
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleDelete(supplier)}
                                  title="Delete"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="inactive" className="mt-6">
                {inactiveSuppliers.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    No inactive suppliers
                  </div>
                ) : (
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Supplier Name</TableHead>
                          <TableHead>Contact Person</TableHead>
                          <TableHead>Phone</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {inactiveSuppliers.map((supplier) => (
                          <TableRow key={supplier.supplierId} className="opacity-60">
                            <TableCell className="font-medium">
                              {supplier.name}
                              <Badge variant="secondary" className="ml-2">Inactive</Badge>
                            </TableCell>
                            <TableCell>{supplier.contactPerson || '-'}</TableCell>
                            <TableCell>{supplier.phone || '-'}</TableCell>
                            <TableCell>{supplier.email || '-'}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex gap-2 justify-end">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleViewProfile(supplier)}
                                  title="View Profile"
                                >
                                  <ShoppingCart className="w-4 h-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => handleEdit(supplier)}
                                  title="Edit"
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </main>

      {/* Add Supplier Dialog */}
      <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Add New Supplier</DialogTitle>
            <DialogDescription>
              Enter the details of the new supplier
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="add-name">
                  Supplier Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="add-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter supplier name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-contact">Contact Person</Label>
                <Input
                  id="add-contact"
                  value={formData.contactPerson}
                  onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                  placeholder="Contact person name"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="add-phone">Phone</Label>
                <Input
                  id="add-phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="0771234567"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-email">Email</Label>
                <Input
                  id="add-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="supplier@example.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-address">Address</Label>
              <Input
                id="add-address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Enter address"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="add-notes">Notes</Label>
              <Textarea
                id="add-notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Additional notes about this supplier"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={submitAdd}
              className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
            >
              Add Supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Supplier Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit Supplier</DialogTitle>
            <DialogDescription>
              Update supplier information
            </DialogDescription>
          </DialogHeader>
          
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">
                  Supplier Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter supplier name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-contact">Contact Person</Label>
                <Input
                  id="edit-contact"
                  value={formData.contactPerson}
                  onChange={(e) => setFormData({ ...formData, contactPerson: e.target.value })}
                  placeholder="Contact person name"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-phone">Phone</Label>
                <Input
                  id="edit-phone"
                  value={formData.phone}
                  onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  placeholder="0771234567"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-email">Email</Label>
                <Input
                  id="edit-email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="supplier@example.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-address">Address</Label>
              <Input
                id="edit-address"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                placeholder="Enter address"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-notes">Notes</Label>
              <Textarea
                id="edit-notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Additional notes about this supplier"
                rows={3}
              />
            </div>

            <div className="flex items-center space-x-2">
              <input
                type="checkbox"
                id="edit-active"
                checked={formData.active}
                onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                className="w-4 h-4"
              />
              <Label htmlFor="edit-active" className="cursor-pointer">
                Active
              </Label>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>
              Cancel
            </Button>
            <Button 
              onClick={submitEdit}
              className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
            >
              Update Supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Supplier</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{selectedSupplier?.name}"? 
              This action cannot be undone. If this supplier has existing purchases, 
              you should deactivate them instead.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Supplier Profile Dialog */}
      <Dialog open={isProfileDialogOpen} onOpenChange={setIsProfileDialogOpen}>
        <DialogContent className="max-w-5xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-2xl flex items-center gap-2">
              <Building2 className="w-6 h-6" />
              {selectedSupplier?.name}
            </DialogTitle>
            <DialogDescription>
              Supplier profile and purchase history
            </DialogDescription>
          </DialogHeader>

          {selectedSupplier && (
            <div className="space-y-6">
              {/* Supplier Information */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Contact Information</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="flex items-start gap-2">
                      <User className="w-4 h-4 mt-1 text-muted-foreground" />
                      <div>
                        <div className="text-sm text-muted-foreground">Contact Person</div>
                        <div className="font-medium">{selectedSupplier.contactPerson || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Phone className="w-4 h-4 mt-1 text-muted-foreground" />
                      <div>
                        <div className="text-sm text-muted-foreground">Phone</div>
                        <div className="font-medium">{selectedSupplier.phone || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <Mail className="w-4 h-4 mt-1 text-muted-foreground" />
                      <div>
                        <div className="text-sm text-muted-foreground">Email</div>
                        <div className="font-medium">{selectedSupplier.email || 'N/A'}</div>
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="w-4 h-4 mt-1 text-muted-foreground" />
                      <div>
                        <div className="text-sm text-muted-foreground">Address</div>
                        <div className="font-medium">{selectedSupplier.address || 'N/A'}</div>
                      </div>
                    </div>
                  </div>
                  {selectedSupplier.notes && (
                    <div className="mt-4 p-3 bg-muted rounded-md">
                      <div className="text-sm text-muted-foreground mb-1">Notes</div>
                      <div className="text-sm">{selectedSupplier.notes}</div>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Statistics */}
              {supplierStats && (
                <div className="grid grid-cols-4 gap-4">
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-primary/10 rounded-lg">
                          <ShoppingCart className="w-5 h-5 text-primary" />
                        </div>
                        <div>
                          <div className="text-2xl font-bold">{supplierStats.total_purchases}</div>
                          <div className="text-xs text-muted-foreground">Total Purchases</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-500/10 rounded-lg">
                          <DollarSign className="w-5 h-5 text-green-600" />
                        </div>
                        <div>
                          <div className="text-2xl font-bold">{formatCurrency(supplierStats.total_amount)}</div>
                          <div className="text-xs text-muted-foreground">Total Amount</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-blue-500/10 rounded-lg">
                          <Package className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                          <div className="text-2xl font-bold">{supplierStats.item_count}</div>
                          <div className="text-xs text-muted-foreground">Unique Items</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                  
                  <Card>
                    <CardContent className="pt-6">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-purple-500/10 rounded-lg">
                          <Calendar className="w-5 h-5 text-purple-600" />
                        </div>
                        <div>
                          <div className="text-sm font-bold">
                            {supplierStats.last_purchase_date 
                              ? format(new Date(supplierStats.last_purchase_date), 'dd MMM yyyy')
                              : 'N/A'}
                          </div>
                          <div className="text-xs text-muted-foreground">Last Purchase</div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </div>
              )}

              {/* Purchase History */}
              <Card>
                <CardHeader>
                  <div className="flex justify-between items-center">
                    <CardTitle className="text-lg">Purchase History</CardTitle>
                    <div className="flex gap-2 items-center">
                      <Input
                        type="date"
                        value={dateRange.start}
                        onChange={(e) => setDateRange({ ...dateRange, start: e.target.value })}
                        className="w-40"
                      />
                      <span className="text-muted-foreground">to</span>
                      <Input
                        type="date"
                        value={dateRange.end}
                        onChange={(e) => setDateRange({ ...dateRange, end: e.target.value })}
                        className="w-40"
                      />
                      <Button onClick={loadSupplierPurchases} size="sm">
                        Filter
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  {supplierPurchases.length === 0 ? (
                    <div className="text-center py-8 text-muted-foreground">
                      No purchases found in the selected date range
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {supplierPurchases.map((purchase) => (
                        <div key={purchase.id} className="border rounded-lg p-4">
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <div className="font-semibold">{purchase.transaction_code}</div>
                              <div className="text-sm text-muted-foreground">
                                {formatDate(purchase.transaction_date)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="text-lg font-bold text-primary">
                                {formatCurrency(purchase.total_amount)}
                              </div>
                              <Badge variant="outline">{purchase.payment_method || 'N/A'}</Badge>
                            </div>
                          </div>
                          
                          {/* Payment Details */}
                          <div className="border-t pt-3 pb-3">
                            {purchase.payment_method === 'Cheque' && purchase.cheque_info && (
                              <div className="text-sm text-muted-foreground">
                                💳 Cheque: {purchase.cheque_info.chequeNo} ({purchase.cheque_info.bank})
                                {purchase.cheque_info.dueDate && ` - Due: ${format(new Date(purchase.cheque_info.dueDate), 'dd MMM yyyy')}`}
                              </div>
                            )}
                            {purchase.payment_method === 'Card' && purchase.card_txn_no && (
                              <div className="text-sm text-muted-foreground">
                                💳 Card Payment - Txn: {purchase.card_txn_no}
                              </div>
                            )}
                            {purchase.payment_method === 'QR' && purchase.qr_ref && (
                              <div className="text-sm text-muted-foreground">
                                📱 QR Payment - Ref: {purchase.qr_ref}
                              </div>
                            )}
                            {purchase.payment_method === 'Cash' && (
                              <div className="text-sm text-muted-foreground">
                                💵 Cash Payment
                              </div>
                            )}
                          </div>

                          {/* Items & Batches */}
                          {purchase.items && purchase.items.length > 0 && (
                            <div className="border-t pt-3">
                              <div className="text-sm font-medium mb-2">
                                📦 Items Purchased ({purchase.items.length})
                              </div>
                              <div className="space-y-2">
                                {purchase.items.map((item, idx) => (
                                  <div key={idx} className="bg-muted/50 rounded-md p-3">
                                    <div className="flex justify-between items-start">
                                      <div className="flex-1">
                                        <div className="font-medium">{item.itemName}</div>
                                        <div className="text-sm text-muted-foreground">
                                          Code: {item.itemCode} {item.categoryName && `• ${item.categoryName}`}
                                        </div>
                                        <div className="text-sm mt-1">
                                          <span className="font-medium">{item.quantity} {item.unit}</span>
                                          {' '} @ {formatCurrency(item.unitCost)} = {formatCurrency(item.lineTotal)}
                                        </div>
                                      </div>
                                    </div>

                                    {/* Batches for this purchase */}
                                    {purchase.batches && purchase.batches.filter(b => b.itemId === item.itemId).length > 0 && (
                                      <div className="mt-2 pl-3 border-l-2 border-primary/30">
                                        <div className="text-xs font-medium text-muted-foreground mb-1">
                                          Batches Created ({purchase.batches.filter(b => b.itemId === item.itemId).length})
                                        </div>
                                        <div className="space-y-1">
                                          {purchase.batches.filter(b => b.itemId === item.itemId).map((batch) => (
                                            <div key={batch.batchId} className="text-xs bg-background rounded px-2 py-1">
                                              <span className="font-mono font-medium">{batch.batchCode}</span>
                                              {' '}- {batch.quantityRemaining}/{batch.quantityAdded} {item.unit}
                                              {batch.costPrice && (
                                                <span className="text-muted-foreground"> @ {formatCurrency(batch.costPrice)}</span>
                                              )}
                                              {batch.expiryDate && (
                                                <span className="text-muted-foreground"> • Exp: {format(new Date(batch.expiryDate), 'dd/MM/yy')}</span>
                                              )}
                                              <Badge variant={
                                                batch.status === 'Active' ? 'default' : 
                                                batch.status === 'Consumed' ? 'secondary' : 
                                                'destructive'
                                              } className="ml-2 text-xs py-0">
                                                {batch.status}
                                              </Badge>
                                            </div>
                                          ))}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          
                          {purchase.notes && (
                            <div className="mt-3 p-2 bg-muted rounded text-sm">
                              <strong>Notes:</strong> {purchase.notes}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>
      <Footer />
    </div>
  );
};

export default SupplierManager;


