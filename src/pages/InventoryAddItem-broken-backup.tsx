import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/hooks/use-toast";
import { createItem, getSuppliers, getCategories, Supplier, Category } from "@/lib/inventoryApi";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";
import { Package, Barcode, Tag, User, Scale, DollarSign, AlertCircle, Calendar, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const units = ['PCS', 'KG', 'liters', 'Pack', 'Bottle', 'Scoop'];

const InventoryAddItem = () => {
  const { theme } = useTheme();
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [itemName, setItemName] = useState("");
  const [itemCode, setItemCode] = useState("");
  const [category, setCategory] = useState("");
  const [supplierId, setSupplierId] = useState("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierResults, setSupplierResults] = useState<Supplier[]>([]);
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);
  const [unit, setUnit] = useState("PCS");
  const [packageSize, setPackageSize] = useState("");
  const [buyingPrice, setBuyingPrice] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [initialStock, setInitialStock] = useState("");
  const [reorderLevel, setReorderLevel] = useState("");
  const [expireDate, setExpireDate] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    loadCategoriesAndSuppliers();
  }, []);

  const loadCategoriesAndSuppliers = async () => {
    try {
      const [cats, sups] = await Promise.all([
        getCategories(),
        getSuppliers({ active: true })
      ]);
      setCategories(cats);
      setSuppliers(sups);
    } catch (error) {
      toast({ title: "Error", description: "Failed to load data", variant: "destructive" });
    }
  };

  const profitMargin = buyingPrice && sellingPrice 
    ? (((parseFloat(sellingPrice) - parseFloat(buyingPrice)) / parseFloat(buyingPrice)) * 100).toFixed(2)
    : "0.00";

  const handleSupplierSearch = async (query: string) => {
    setSupplierSearch(query);
    if (query.trim().length >= 1) {
      const searchLower = query.toLowerCase().trim();
      const filtered = suppliers.filter(s => 
        s.name.toLowerCase().includes(searchLower) ||
        (s.contactPerson && s.contactPerson.toLowerCase().includes(searchLower)) ||
        (s.phone && s.phone.includes(query.trim())) ||
        (s.email && s.email.toLowerCase().includes(searchLower))
      );
      
      setSupplierResults(filtered);
      setShowSupplierDropdown(filtered.length > 0);
    } else {
      setSupplierResults([]);
      setShowSupplierDropdown(false);
    }
  };

  const selectSupplier = (supplier: Supplier) => {
    setSupplierId(supplier.supplierId);
    setSupplierName(supplier.name);
    setSupplierSearch(supplier.name);
    setSupplierResults([]);
    setShowSupplierDropdown(false);
  };

  const clearSupplier = () => {
    setSupplierId("");
    setSupplierName("");
    setSupplierSearch("");
    setSupplierResults([]);
    setShowSupplierDropdown(false);
  };

  const resetForm = () => {
    setItemName("");
    setItemCode("");
    setCategory("");
    clearSupplier();
    setUnit("PCS");
    setPackageSize("");
    setBuyingPrice("");
    setSellingPrice("");
    setInitialStock("");
    setReorderLevel("");
    setExpireDate("");
    setDescription("");
  };

  const handleSave = async () => {
    if (!itemName || !itemCode || !initialStock || !unit) {
      toast({ title: "Error", description: "Please fill all required fields", variant: "destructive" });
      return;
    }

    // Supplier is mandatory - check if supplierName is set (covers both regular suppliers and "No Supplier")
    if (!supplierName) {
      toast({ title: "Error", description: "Please select a supplier", variant: "destructive" });
      return;
    }

    const buyPrice = buyingPrice ? parseFloat(buyingPrice) : 0;
    const sellPrice = sellingPrice ? parseFloat(sellingPrice) : 0;

    // Only validate if both prices are provided
    if (buyPrice > 0 && sellPrice > 0 && sellPrice < buyPrice) {
      toast({ title: "Error", description: "Selling price must be ≥ buying price", variant: "destructive" });
      return;
    }

    try {
      await createItem({
        item_code: itemCode,
        item_name: itemName,
        category_id: category || undefined,
        unit,
        package_size: packageSize ? parseFloat(packageSize) : undefined,
        supplier_id: supplierId || undefined,
        buying_price: buyPrice,
        selling_price: sellPrice,
        current_stock: parseInt(initialStock),
        reorder_level: reorderLevel ? parseInt(reorderLevel) : undefined,
        expire_date: expireDate || undefined,
        description: description || undefined
      });

      toast({ title: "Success", description: `Item ${itemName} created successfully` });
      resetForm();
      document.getElementById('item-name')?.focus();
    } catch (error: any) {
      // Display the specific error message from the backend
      const errorMessage = error.response?.data?.message || error.message || "Failed to create item";
      const errorTitle = error.response?.data?.error || "Error";
      toast({ title: errorTitle, description: errorMessage, variant: "destructive" });
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50 to-indigo-50 dark:from-gray-950 dark:via-slate-900 dark:to-gray-950 flex flex-col">
      <PageHeaderWithNotifications title="Add New Item" />
      
      <main className="px-6 py-8 max-w-7xl mx-auto w-full flex-1">
        {/* Hero Header Section */}
        <div className="mb-8 relative">
          <div className="absolute inset-0 bg-gradient-to-r from-primary/10 via-purple-500/10 to-pink-500/10 blur-3xl -z-10"></div>
          <div className="bg-white/80 dark:bg-gray-900/80 backdrop-blur-xl rounded-2xl shadow-2xl border border-gray-200 dark:border-gray-800 p-6">
            <div className="flex items-center gap-4">
              <div className="relative">
                <div className="absolute inset-0 bg-gradient-to-br from-primary to-purple-600 blur-lg opacity-50 rounded-2xl"></div>
                <div className="relative p-4 rounded-2xl bg-gradient-to-br from-primary to-purple-600 shadow-xl">
                  <Package className="h-8 w-8 text-white" />
                </div>
              </div>
              <div className="flex-1">
                <h1 className="text-4xl font-black bg-gradient-to-r from-gray-900 via-primary to-purple-600 dark:from-white dark:via-blue-400 dark:to-purple-400 bg-clip-text text-transparent mb-1">
                  Create New Item
                </h1>
                <p className="text-lg text-gray-600 dark:text-gray-400">Add a new product to your inventory system</p>
              </div>
              <div className="hidden md:flex items-center gap-2 px-4 py-2 rounded-full bg-gradient-to-r from-green-500/10 to-emerald-500/10 border border-green-500/20">
                <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></div>
                <span className="text-sm font-semibold text-green-700 dark:text-green-400">Ready to Add</span>
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Main Form - Takes 2 columns */}
          <div className="xl:col-span-2 space-y-6">
            {/* Basic Information Card */}
            <Card className="border-2 border-blue-200/50 dark:border-blue-900/30 shadow-xl hover:shadow-2xl transition-all duration-300">
              <CardHeader className="bg-gradient-to-br from-blue-500/10 via-indigo-500/5 to-purple-500/10 border-b-2 border-blue-200/50 dark:border-blue-900/30">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-3 text-2xl">
                    <div className="p-2 rounded-xl bg-gradient-to-br from-blue-500 to-indigo-600 shadow-lg">
                      <Package className="h-6 w-6 text-white" />
                    </div>
                    <span className="font-bold bg-gradient-to-r from-blue-600 to-indigo-600 dark:from-blue-400 dark:to-indigo-400 bg-clip-text text-transparent">
                      Basic Information
                    </span>
                  </CardTitle>
                  <Badge className="bg-red-500/10 text-red-700 dark:text-red-400 border-2 border-red-500/30 px-3 py-1 text-sm font-bold">
                    ● Required
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-8 space-y-6 bg-gradient-to-br from-white to-blue-50/30 dark:from-gray-900 dark:to-blue-950/20">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3 group">
                    <Label htmlFor="item-name" className="flex items-center gap-2 text-base font-bold text-gray-700 dark:text-gray-200">
                      <Tag className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      Item Name *
                    </Label>
                    <div className="relative">
                      <Input
                        id="item-name"
                        value={itemName}
                        onChange={(e) => setItemName(e.target.value)}
                        placeholder="e.g., Coca Cola 330ml"
                        className="h-14 text-lg font-medium border-2 border-gray-300 dark:border-gray-700 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 rounded-xl shadow-sm transition-all"
                        autoFocus
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-3 group">
                    <Label htmlFor="item-code" className="flex items-center gap-2 text-base font-bold text-gray-700 dark:text-gray-200">
                      <Barcode className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      Item Code / Barcode *
                    </Label>
                    <div className="relative">
                      <Input
                        id="item-code"
                        value={itemCode}
                        onChange={(e) => setItemCode(e.target.value)}
                        placeholder="Scan or type barcode"
                        className="h-14 text-lg font-mono border-2 border-gray-300 dark:border-gray-700 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 rounded-xl shadow-sm transition-all"
                  <div className="space-y-3">
                    <Label htmlFor="category" className="text-base font-bold text-gray-700 dark:text-gray-200">
                      Category *
                    </Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger className="h-14 text-lg font-medium border-2 border-gray-300 dark:border-gray-700 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 rounded-xl">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map(cat => (
                          <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-3">
                    <Label htmlFor="unit" className="flex items-center gap-2 text-base font-bold text-gray-700 dark:text-gray-200">
                      <Scale className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      Unit *
                    </Label>
                    <Select value={unit} onValueChange={(value) => {
                      setUnit(value);
                      if (value !== 'KG' && value !== 'liters') {
                        setPackageSize("");
                      }
                    }}>
                      <SelectTrigger className="h-14 text-lg font-medium border-2 border-gray-300 dark:border-gray-700 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 rounded-xl">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {units.map(u => (
                          <SelectItem key={u} value={u}>{u}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>  <SelectItem key={u} value={u}>{u}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-3 relative md:col-span-2">
                    <Label htmlFor="supplier" className="flex items-center gap-2 text-base font-bold text-gray-700 dark:text-gray-200">
                      <User className="h-5 w-5 text-blue-600 dark:text-blue-400" />
                      Supplier *
                    </Label>
                    <Input
                      id="supplier"
                      value={supplierSearch}
                      onChange={(e) => handleSupplierSearch(e.target.value)}
                      placeholder="Type to search supplier name, contact, phone..."
                      className="h-14 text-lg font-medium border-2 border-gray-300 dark:border-gray-700 focus:border-blue-500 focus:ring-4 focus:ring-blue-500/20 rounded-xl shadow-sm transition-all"
                    />
                    {showSupplierDropdown && (
                      <div className="absolute z-50 w-full mt-2 bg-white dark:bg-gray-800 border-2 border-blue-300 dark:border-blue-700 rounded-2xl shadow-2xl max-h-64 overflow-y-auto">
                        {supplierResults.map((s) => (
                          <button
                            key={s.supplierId}
                            onClick={() => selectSupplier(s)}
                            className="w-full px-5 py-4 text-left hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-all border-b last:border-0 flex items-center justify-between group"
                          >
                            <div>
                              <div className="font-bold text-gray-900 dark:text-gray-100 group-hover:text-blue-600 dark:group-hover:text-blue-400">{s.name}</div>
                              {s.phone && s.phone !== 'N/A' && (
                                <div className="text-sm text-gray-600 dark:text-gray-400 mt-1">{s.phone}</div>
                              )}
                            </div>
                            <Tag className="h-4 w-4 text-gray-400 group-hover:text-blue-600 dark:group-hover:text-blue-400" />
                          </button>
                        ))}
                      </div>
                    )}
                    {supplierName && (
                      <div className="mt-3 p-4 bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-950/30 dark:to-emerald-950/30 rounded-xl border-2 border-green-300 dark:border-green-700 shadow-lg flex items-center justify-between">
                        <div className="flex items-center gap-3">
                          <div className="h-3 w-3 rounded-full bg-green-500 animate-pulse shadow-lg shadow-green-500/50"></div>
                          <span className="text-base font-bold text-green-900 dark:text-green-100">{supplierName}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={clearSupplier}
                          className="h-9 px-4 font-semibold hover:bg-red-100 dark:hover:bg-red-950/30 hover:text-red-600 dark:hover:text-red-400 rounded-lg transition-all"
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>

                  {(unit === 'KG' || unit === 'liters') && (
                    <div className="space-y-3 md:col-span-2 p-4 bg-amber-50 dark:bg-amber-950/20 rounded-xl border-2 border-amber-300 dark:border-amber-800">
                      <Label htmlFor="package-size" className="text-base font-bold text-gray-700 dark:text-gray-200">
                        Package Size ({unit === 'KG' ? 'Kilograms' : 'Liters'})
                      </Label>
                      <Input
                        id="package-size"
                        type="number"
                        step="0.001"
                        min="0"
                        value={packageSize}
                        onChange={(e) => setPackageSize(e.target.value)}
                        placeholder={unit === 'KG' ? 'e.g., 2.5 for 2.5 KG' : 'e.g., 1.5 for 1.5 liters'}
                        className="h-14 text-lg font-medium border-2 border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-4 focus:ring-amber-500/20 rounded-xl"
                      />
                      <p className="text-sm text-amber-800 dark:text-amber-300 flex items-start gap-2 mt-2">
                        <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0" />
                        <span>
                          {unit === 'KG' ? 'Enter weight in kilograms (e.g., 0.5 for 500g, 2.5 for 2.5kg)' : 'Enter volume in liters (e.g., 0.5 for 500ml, 1.5 for 1.5 liters)'}
                        </span>
                      </p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
            {/* Pricing Card */}
            <Card className="border-2 border-green-200/50 dark:border-green-900/30 shadow-xl hover:shadow-2xl transition-all duration-300">
              <CardHeader className="bg-gradient-to-br from-green-500/10 via-emerald-500/5 to-teal-500/10 border-b-2 border-green-200/50 dark:border-green-900/30">
                <div className="flex items-center justify-between">
                  <CardTitle className="flex items-center gap-3 text-2xl">
                    <div className="p-2 rounded-xl bg-gradient-to-br from-green-500 to-emerald-600 shadow-lg">
                      <DollarSign className="h-6 w-6 text-white" />
                    </div>
                    <span className="font-bold bg-gradient-to-r from-green-600 to-emerald-600 dark:from-green-400 dark:to-emerald-400 bg-clip-text text-transparent">
                      Pricing
                    </span>
                  <div className="space-y-3">
                    <Label htmlFor="buying-price" className="text-base font-bold text-gray-700 dark:text-gray-200">
                      Buying Price
                    </Label>
                    <div className="relative">
                      <span className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 font-bold text-lg">Rs.</span>
                      <Input
                        id="buying-price"
                        type="number"
                        step="0.01"
                        value={buyingPrice}
                        onChange={(e) => setBuyingPrice(e.target.value)}
                        placeholder="0.00"
                        className="h-14 text-xl font-bold pl-16 border-2 border-gray-300 dark:border-gray-700 focus:border-green-500 focus:ring-4 focus:ring-green-500/20 rounded-xl"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <Label htmlFor="selling-price" className="text-base font-bold text-gray-700 dark:text-gray-200">
                      Selling Price
                    </Label>
                    <div className="relative">
                      <span className="absolute left-5 top-1/2 -translate-y-1/2 text-gray-600 dark:text-gray-400 font-bold text-lg">Rs.</span>
                      <Input
                        id="selling-price"
                        type="number"
                        step="0.01"
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value)}
                        placeholder="0.00"
                        className="h-14 text-xl font-bold pl-16 border-2 border-gray-300 dark:border-gray-700 focus:border-green-500 focus:ring-4 focus:ring-green-500/20 rounded-xl"
                      />
                    </div>
                  </div>
                  
                  <div className="space-y-3">
                    <Label className="text-base font-bold text-gray-700 dark:text-gray-200">Profit Margin</Label>
                    <div className="relative group">
                      <div className="absolute inset-0 bg-gradient-to-r from-green-400 to-emerald-500 blur-xl opacity-20 group-hover:opacity-30 transition-opacity rounded-xl"></div>
                      <Input
                        value={`${profitMargin}%`}
                        disabled
                        className="relative h-14 text-2xl font-black bg-gradient-to-br from-green-100 via-emerald-50 to-green-100 dark:from-green-950 dark:via-emerald-950 dark:to-green-950 text-green-700 dark:text-green-300 border-2 border-green-400 dark:border-green-700 rounded-xl shadow-lg"
                      />
                    </div>
                  </div>lassName="space-y-2">
                    <Label className="text-base font-semibold">Profit Margin</Label>
                    <div className="relative">
                      <Input
                        value={`${profitMargin}%`}
                        disabled
                        className="h-11 text-base font-bold bg-gradient-to-r from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 text-green-700 dark:text-green-300 border-green-200 dark:border-green-800"
                      />
                    </div>
                  </div>
                </div>
                <p className="text-sm text-gray-600 dark:text-gray-400 flex items-start gap-2 mt-4 p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
                  <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0 text-blue-600 dark:text-blue-400" />
                  <span>Leave blank for internal-use items that are not sold</span>
                </p>
              </CardContent>
            </Card>

            {/* Description Card */}
            <Card className="border-2 shadow-lg">
              <CardHeader className="bg-gradient-to-r from-blue-500/5 to-blue-500/10 border-b">
                <CardTitle className="flex items-center gap-2 text-xl">
                  <FileText className="h-5 w-5" />
                  Additional Details
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="space-y-2">
                  <Label htmlFor="description" className="text-base font-semibold">Description</Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add notes, specifications, or other details about this item..."
            {/* Inventory Card */}
            <Card className="border-2 border-orange-200/50 dark:border-orange-900/30 shadow-xl hover:shadow-2xl transition-all duration-300 sticky top-6">
              <CardHeader className="bg-gradient-to-br from-orange-500/10 via-amber-500/5 to-yellow-500/10 border-b-2 border-orange-200/50 dark:border-orange-900/30">
                <CardTitle className="flex items-center gap-3 text-2xl">
                  <div className="p-2 rounded-xl bg-gradient-to-br from-orange-500 to-amber-600 shadow-lg">
                    <Package className="h-6 w-6 text-white" />
                  </div>
                  <span className="font-bold bg-gradient-to-r from-orange-600 to-amber-600 dark:from-orange-400 dark:to-amber-400 bg-clip-text text-transparent">
                    Inventory
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-8 space-y-6 bg-gradient-to-br from-white to-orange-50/30 dark:from-gray-900 dark:to-orange-950/20">
          <div className="space-y-6">
            {/* Inventory Card */}
            <Card className="border-2 shadow-lg sticky top-6">
              <CardHeader className="bg-gradient-to-r from-orange-500/5 to-orange-500/10 border-b">
                <CardTitle className="flex items-center gap-2 text-xl">
                  <Package className="h-5 w-5" />
                  Inventory
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="initial-stock" className="text-base font-semibold">
                    Initial Stock Qty *
                  </Label>
                  <Input
                    id="initial-stock"
                    type="number"
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                    placeholder="0"
                    className="h-11 text-base"
                  />
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="reorder-level" className="text-base font-semibold flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 text-orange-500" />
                    Reorder Level
                  </Label>
                  <Input
                    id="reorder-level"
                    type="number"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    placeholder="Optional"
                    className="h-11 text-base"
                  />
                  <p className="text-xs text-muted-foreground">
                    Get alerted when stock falls below this level
                  </p>
                </div>
                
                <div className="space-y-2">
                  <Label htmlFor="expire-date" className="text-base font-semibold flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-orange-500" />
                    Expiry Date
            {/* Action Buttons */}
            <Card className="border-2 border-purple-200/50 dark:border-purple-900/30 shadow-xl overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-purple-500/5 via-pink-500/5 to-blue-500/5 pointer-events-none"></div>
              <CardContent className="relative pt-6 space-y-4 bg-gradient-to-br from-white to-purple-50/30 dark:from-gray-900 dark:to-purple-950/20">
                <Button 
                  onClick={handleSave} 
                  size="lg" 
                  className="w-full h-16 bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 hover:from-blue-700 hover:via-purple-700 hover:to-pink-700 text-white font-black text-xl shadow-2xl hover:shadow-purple-500/50 hover:scale-105 transition-all duration-300 rounded-xl relative overflow-hidden group"
                >
                  <div className="absolute inset-0 bg-gradient-to-r from-blue-400 to-purple-400 opacity-0 group-hover:opacity-20 transition-opacity"></div>
                  <Package className="mr-3 h-6 w-6 relative z-10" />
                  <span className="relative z-10">Save Item</span>
                </Button>
                
                <Button 
                  onClick={resetForm}
                  variant="outline" 
                  size="lg" 
                  className="w-full h-14 font-bold text-lg border-2 border-gray-300 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800 hover:border-gray-400 dark:hover:border-gray-600 rounded-xl transition-all"
                >
                  Clear Form
                </Button>
              </CardContent>
            </Card>Package className="mr-2 h-5 w-5" />
                  Save Item
                </Button>
                
                <Button 
                  onClick={resetForm}
                  variant="outline" 
                  size="lg" 
                  className="w-full h-12 font-semibold border-2"
                >
                  Clear Form
                </Button>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default InventoryAddItem;


