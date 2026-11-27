import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import { Plus, Pencil, Trash2, Tag, Package, Shield, DollarSign, ShoppingBag, User } from "lucide-react";
import { 
  getCategories, 
  createCategory, 
  updateCategory, 
  deleteCategory,
  Category
} from "@/lib/categoryApi";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const CategoryManager = () => {
  const { theme } = useTheme();
  const [productCategories, setProductCategories] = useState<Category[]>([]);
  const [expenseCategories, setExpenseCategories] = useState<Category[]>([]);
  const [ledgerCategories, setLedgerCategories] = useState<Category[]>([]);
  const [activeTab, setActiveTab] = useState<'product' | 'expense' | 'ledger'>('product');
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<Category | null>(null);
  
  // Form state
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");

  useEffect(() => {
    loadCategories();
  }, []);

  const loadCategories = async () => {
    try {
      const [products, expenses, ledger] = await Promise.all([
        getCategories('product'),
        getCategories('expense'),
        getCategories('ledger')
      ]);
      setProductCategories(products);
      setExpenseCategories(expenses);
      setLedgerCategories(ledger);
    } catch (error) {
      console.error("Failed to load categories:", error);
      toast({
        title: "Error",
        description: "Failed to load categories",
        variant: "destructive",
      });
    }
  };

  const handleAddCategory = async () => {
    if (!categoryName.trim()) {
      toast({
        title: "Validation Error",
        description: "Category name is required",
        variant: "destructive",
      });
      return;
    }

    try {
      await createCategory({
        name: categoryName.trim(),
        type: activeTab,
        description: categoryDescription.trim() || undefined
      });
      
      toast({
        title: "Success",
        description: `${activeTab === 'product' ? 'Product' : 'Expense'} category "${categoryName}" created successfully`,
      });
      
      // Reset form and close dialog
      setCategoryName("");
      setCategoryDescription("");
      setIsAddDialogOpen(false);
      
      // Reload categories
      await loadCategories();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to create category",
        variant: "destructive",
      });
    }
  };

  const handleEditClick = (category: Category) => {
    setSelectedCategory(category);
    setCategoryName(category.name);
    setCategoryDescription(category.description || "");
    setIsEditDialogOpen(true);
  };

  const handleUpdateCategory = async () => {
    if (!selectedCategory || !categoryName.trim()) {
      toast({
        title: "Validation Error",
        description: "Category name is required",
        variant: "destructive",
      });
      return;
    }

    try {
      await updateCategory(selectedCategory.id, {
        name: categoryName.trim(),
        description: categoryDescription.trim() || undefined
      });
      
      toast({
        title: "Success",
        description: `Category updated successfully`,
      });
      
      // Reset form and close dialog
      setCategoryName("");
      setCategoryDescription("");
      setSelectedCategory(null);
      setIsEditDialogOpen(false);
      
      // Reload categories
      await loadCategories();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to update category",
        variant: "destructive",
      });
    }
  };

  const handleDeleteClick = (category: Category) => {
    setSelectedCategory(category);
    setIsDeleteDialogOpen(true);
  };

  const handleDeleteCategory = async () => {
    if (!selectedCategory) return;

    try {
      await deleteCategory(selectedCategory.id);
      toast({
        title: "Success",
        description: `Category "${selectedCategory.name}" deleted successfully`,
      });
      
      setSelectedCategory(null);
      setIsDeleteDialogOpen(false);
      
      // Reload categories
      await loadCategories();
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to delete category",
        variant: "destructive",
      });
    }
  };

  const handleCloseAddDialog = () => {
    setCategoryName("");
    setCategoryDescription("");
    setIsAddDialogOpen(false);
  };

  const handleCloseEditDialog = () => {
    setCategoryName("");
    setCategoryDescription("");
    setSelectedCategory(null);
    setIsEditDialogOpen(false);
  };

  const renderCategoryTable = (categories: Category[], type: 'product' | 'expense' | 'ledger') => {
    const Icon = type === 'product' ? ShoppingBag : type === 'expense' ? DollarSign : User;
    
    return (
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Category Name</TableHead>
            <TableHead>Description</TableHead>
            <TableHead className="text-center">
              {type === 'product' ? 'Items' : type === 'expense' ? 'Expenses' : 'Usage'}
            </TableHead>
            <TableHead className="text-center">Type</TableHead>
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {categories.length === 0 ? (
            <TableRow>
              <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                No {type} categories found
              </TableCell>
            </TableRow>
          ) : (
            categories.map((category) => (
              <TableRow key={category.id}>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-muted-foreground" />
                    {category.name}
                  </div>
                </TableCell>
                <TableCell className="text-muted-foreground">
                  {category.description || "-"}
                </TableCell>
                <TableCell className="text-center">
                  <div className="flex items-center justify-center gap-1">
                    <Package className="h-4 w-4 text-muted-foreground" />
                    <span className="font-semibold">{category.item_count || 0}</span>
                  </div>
                </TableCell>
                <TableCell className="text-center">
                  {category.is_default ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 text-blue-700 rounded-md text-xs font-medium">
                      <Shield className="h-3 w-3" />
                      Default
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 rounded-md text-xs font-medium">
                      Custom
                    </div>
                  )}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex items-center justify-end gap-2">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleEditClick(category)}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => handleDeleteClick(category)}
                      disabled={category.is_default}
                      className={category.is_default ? 'opacity-50 cursor-not-allowed' : ''}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>
    );
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Category Manager" />
      
      <main className="px-4 py-4 max-w-6xl flex-1">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold flex items-center gap-2">
              <Tag className="h-8 w-8" />
              Category Manager
            </h1>
            <p className="text-muted-foreground mt-1">
              Manage product, expense, and ledger entry categories
            </p>
          </div>
          <Button onClick={() => setIsAddDialogOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Add Category
          </Button>
        </div>

        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as 'product' | 'expense' | 'ledger')}>
          <TabsList className="grid w-full max-w-3xl grid-cols-3">
            <TabsTrigger value="product" className="flex items-center gap-2">
              <ShoppingBag className="h-4 w-4" />
              Product Categories ({productCategories.length})
            </TabsTrigger>
            <TabsTrigger value="expense" className="flex items-center gap-2">
              <DollarSign className="h-4 w-4" />
              Expense Categories ({expenseCategories.length})
            </TabsTrigger>
            <TabsTrigger value="ledger" className="flex items-center gap-2">
              <User className="h-4 w-4" />
              Ledger Entry Types ({ledgerCategories.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="product" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Product Categories</CardTitle>
                <CardDescription>
                  Categories for inventory items, recipes, and products
                </CardDescription>
              </CardHeader>
              <CardContent>
                {renderCategoryTable(productCategories, 'product')}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="expense" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Expense Categories</CardTitle>
                <CardDescription>
                  Categories for tracking business expenses
                </CardDescription>
              </CardHeader>
              <CardContent>
                {renderCategoryTable(expenseCategories, 'expense')}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="ledger" className="mt-6">
            <Card>
              <CardHeader>
                <CardTitle>Ledger Entry Types</CardTitle>
                <CardDescription>
                  Types of ledger entries for staff payroll management (Advance, Goods Taken, Allowance, Overtime, Other Deduction)
                </CardDescription>
              </CardHeader>
              <CardContent>
                {renderCategoryTable(ledgerCategories, 'ledger')}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Add Category Dialog */}
        <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                Add New {activeTab === 'product' ? 'Product' : activeTab === 'expense' ? 'Expense' : 'Ledger Entry Type'} Category
              </DialogTitle>
              <DialogDescription>
                Create a new category for {activeTab === 'product' ? 'organizing your inventory items' : activeTab === 'expense' ? 'tracking business expenses' : 'staff payroll ledger entries'}
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="add-name">Category Name *</Label>
                <Input
                  id="add-name"
                  placeholder={activeTab === 'product' ? 'e.g., Beverages, Snacks' : activeTab === 'expense' ? 'e.g., Marketing, Equipment' : 'e.g., Bonus, Deduction'}
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                  autoFocus
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="add-description">Description</Label>
                <Textarea
                  id="add-description"
                  placeholder="Optional description..."
                  value={categoryDescription}
                  onChange={(e) => setCategoryDescription(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={handleCloseAddDialog}>
                Cancel
              </Button>
              <Button onClick={handleAddCategory}>
                <Plus className="mr-2 h-4 w-4" />
                Add Category
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Edit Category Dialog */}
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Category</DialogTitle>
              <DialogDescription>
                Update category name and description
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Category Name *</Label>
                <Input
                  id="edit-name"
                  placeholder="Category name"
                  value={categoryName}
                  onChange={(e) => setCategoryName(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description">Description</Label>
                <Textarea
                  id="edit-description"
                  placeholder="Optional description..."
                  value={categoryDescription}
                  onChange={(e) => setCategoryDescription(e.target.value)}
                  rows={3}
                />
              </div>
              {selectedCategory?.item_count && selectedCategory.item_count > 0 && (
                <div className="p-3 bg-blue-50 border border-blue-200 rounded-md">
                  <p className="text-sm text-blue-800">
                    <strong>Note:</strong> This category is used by {selectedCategory.item_count}{' '}
                    {selectedCategory.type === 'product' ? 'item(s)' : 'expense(s)'}. 
                    Updating the name will affect all {selectedCategory.type === 'product' ? 'items' : 'records'} in this category.
                  </p>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={handleCloseEditDialog}>
                Cancel
              </Button>
              <Button onClick={handleUpdateCategory}>
                <Pencil className="mr-2 h-4 w-4" />
                Update Category
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Delete Category Dialog */}
        <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Are you sure?</AlertDialogTitle>
              <AlertDialogDescription>
                {selectedCategory?.is_default ? (
                  <span>
                    Cannot delete <strong>{selectedCategory.name}</strong> as it is a default category.
                  </span>
                ) : selectedCategory?.item_count && selectedCategory.item_count > 0 ? (
                  <span>
                    Cannot delete <strong>{selectedCategory.name}</strong> because it has{' '}
                    <strong>{selectedCategory.item_count}</strong>{' '}
                    {selectedCategory.type === 'product' ? 'item(s)' : 'expense(s)'}. 
                    Please reassign or delete those {selectedCategory.type === 'product' ? 'items' : 'records'} first.
                  </span>
                ) : (
                  <span>
                    This will permanently delete the category <strong>{selectedCategory?.name}</strong>. 
                    This action cannot be undone.
                  </span>
                )}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancel</AlertDialogCancel>
              {!selectedCategory?.is_default && (!selectedCategory?.item_count || selectedCategory.item_count === 0) && (
                <AlertDialogAction onClick={handleDeleteCategory} className="bg-destructive hover:bg-destructive/90">
                  Delete
                </AlertDialogAction>
              )}
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </main>
      <Footer />
    </div>
  );
};

export default CategoryManager;


