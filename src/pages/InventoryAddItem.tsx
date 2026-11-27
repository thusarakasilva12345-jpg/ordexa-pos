import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
// createPortal removed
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
import { Package, Barcode, Tag, User, Scale, DollarSign, AlertCircle, Calendar, FileText, Save, X, Plus, ExternalLink } from "lucide-react";
import { Badge } from "@/components/ui/badge";

const units = ['PCS', 'KG', 'liters', 'Pack', 'Bottle', 'Scoop'];

const InventoryAddItem = () => {
  const { theme, currentTheme } = useTheme();
  const navigate = useNavigate();
  const isDark = currentTheme.isDark;
  const isBlackTheme = theme === 'black' || theme === 'midnight-black'; // Maintain logic for black-specific styling if needed, or rely on isDark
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
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to load data",
        description: err instanceof Error ? err.message : "Unknown error"
      });
    }
  };

  const handleSupplierSearch = (search: string) => {
    setSupplierSearch(search);

    // Clear selection if user is typing something different
    if (supplierName && search !== supplierName) {
      setSupplierId("");
      setSupplierName("");
    }

    const searchLower = search.toLowerCase().trim();

    if (searchLower.length > 0) {
      const results = suppliers.filter(s => {
        const nameMatch = s.name.toLowerCase().includes(searchLower);
        const phoneMatch = s.phone && s.phone.toLowerCase().includes(searchLower);
        const contactMatch = s.contactPerson && s.contactPerson.toLowerCase().includes(searchLower);
        return nameMatch || phoneMatch || contactMatch;
      });
      setSupplierResults(results);
    } else {
      // Show all suppliers when search is empty
      setSupplierResults(suppliers);
    }
  };

  const selectSupplier = (s: Supplier) => {
    setSupplierId(s.supplierId);
    setSupplierName(s.name);
    setSupplierSearch(s.name);
    setShowSupplierDropdown(false);
  };

  const clearSupplier = () => {
    setSupplierId("");
    setSupplierName("");
    setSupplierSearch("");
    setSupplierResults(suppliers);
  };

  const profitMargin = buyingPrice && sellingPrice
    ? ((parseFloat(sellingPrice) - parseFloat(buyingPrice)) / parseFloat(buyingPrice) * 100).toFixed(2)
    : "0.00";

  const handleSubmit = async () => {
    if (!itemName.trim() || !itemCode.trim() || !category || !supplierId || !buyingPrice || !sellingPrice) {
      toast({
        variant: "destructive",
        title: "Missing required fields",
        description: "Please fill in all required fields marked with *"
      });
      return;
    }

    const buying = parseFloat(buyingPrice);
    const selling = parseFloat(sellingPrice);
    if (isNaN(buying) || isNaN(selling) || buying <= 0 || selling <= 0) {
      toast({
        variant: "destructive",
        title: "Invalid prices",
        description: "Please enter valid positive numbers for prices"
      });
      return;
    }

    try {
      const payload: any = {
        item_name: itemName.trim(),
        item_code: itemCode.trim(),
        category_id: category,
        supplier_id: supplierId,
        unit,
        buying_price: buying,
        selling_price: selling,
        current_stock: initialStock ? parseInt(initialStock) : 0,
        reorder_level: reorderLevel ? parseInt(reorderLevel) : 0,
        description: description.trim() || null,
        expire_date: expireDate || null
      };

      if ((unit === 'KG' || unit === 'liters') && packageSize) {
        payload.package_size = parseFloat(packageSize);
      }

      await createItem(payload);
      toast({
        title: "Item added successfully",
        description: `${itemName} has been added to inventory`
      });
      handleClear();
    } catch (err) {
      toast({
        variant: "destructive",
        title: "Failed to add item",
        description: err instanceof Error ? err.message : "Unknown error"
      });
    }
  };

  const handleClear = () => {
    setItemName("");
    setItemCode("");
    setCategory("");
    setSupplierId("");
    setSupplierName("");
    setSupplierSearch("");
    setUnit("PCS");
    setPackageSize("");
    setBuyingPrice("");
    setSellingPrice("");
    setInitialStock("");
    setReorderLevel("");
    setExpireDate("");
    setDescription("");
  };

  return (
    <div className={cn(
      "min-h-screen transition-colors duration-300",
      isBlackTheme
        ? "bg-black"
        : "bg-background"
    )}>
      <PageHeaderWithNotifications title="Add Inventory Item" />

      <main className="container mx-auto px-4 py-6 max-w-7xl">
        {/* Hero Header */}
        <Card className={cn(
          "mb-6 border-0 shadow-xl overflow-hidden glass",
          isBlackTheme ? "bg-gradient-to-r from-slate-900 via-slate-800 to-slate-900" : ""
        )}>
          <CardHeader>
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-4">
                <div className={cn(
                  "p-3 backdrop-blur-sm rounded-xl",
                  isBlackTheme ? "bg-white/5" : "bg-primary/10"
                )}>
                  <Package className={cn("h-8 w-8", isBlackTheme ? "text-blue-400" : "text-primary")} />
                </div>
                <div>
                  <CardTitle className={cn("text-2xl font-bold tracking-tight", isBlackTheme ? "text-slate-100" : "text-foreground")}>
                    Add New Inventory Item
                  </CardTitle>
                  <p className={cn("mt-1 text-sm", isBlackTheme ? "text-slate-400" : "text-muted-foreground")}>
                    Fill in the details below to add a new product
                  </p>
                </div>
              </div>
              <Badge className={cn(
                "px-3 py-1.5 text-xs font-semibold",
                isBlackTheme
                  ? "bg-green-950/40 text-green-400 border-green-800"
                  : "bg-green-100 text-green-700 border-green-300"
              )}>
                <div className="h-2 w-2 rounded-full bg-green-400 animate-pulse mr-2"></div>
                Ready to Add
              </Badge>
            </div>
          </CardHeader>
        </Card>

        {/* Main Content Grid */}
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          {/* Left Column - Main Form */}
          <div className="xl:col-span-2 space-y-6">

            {/* Basic Information Card */}
            <Card className={cn(
              "border shadow-lg hover:shadow-xl transition-shadow glass overflow-visible",
              isBlackTheme ? "border-slate-800" : ""
            )}>
              <CardHeader className={cn(
                "rounded-t-lg border-b",
                isBlackTheme
                  ? "bg-slate-900/50 border-slate-800"
                  : "bg-gradient-to-r from-primary/5 to-primary/10 border-border"
              )}>
                <CardTitle className={cn("flex items-center gap-2 text-lg font-semibold", isBlackTheme ? "text-slate-100" : "text-foreground")}>
                  <Package className="h-5 w-5" />
                  Basic Information
                  <Badge className={cn(
                    "ml-auto text-xs",
                    isBlackTheme ? "bg-red-950/40 text-red-400 border-red-800" : "bg-red-100 text-red-700 border-red-300"
                  )}>Required</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4 overflow-visible">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Item Name */}
                  <div className="space-y-2">
                    <Label htmlFor="item-name" className="flex items-center gap-2 text-sm font-semibold">
                      <Tag className="h-4 w-4" />
                      Item Name *
                    </Label>
                    <Input
                      id="item-name"
                      value={itemName}
                      onChange={(e) => setItemName(e.target.value)}
                      placeholder="Enter product name"
                      className="h-11"
                    />
                  </div>

                  {/* Item Code */}
                  <div className="space-y-2">
                    <Label htmlFor="item-code" className="flex items-center gap-2 text-sm font-semibold">
                      <Barcode className="h-4 w-4" />
                      Item Code / Barcode *
                    </Label>
                    <Input
                      id="item-code"
                      value={itemCode}
                      onChange={(e) => setItemCode(e.target.value)}
                      placeholder="Scan or type barcode"
                      className="h-11 font-mono"
                    />
                  </div>

                  {/* Category */}
                  <div className="space-y-2">
                    <Label htmlFor="category" className="text-sm font-semibold">
                      Category *
                    </Label>
                    <Select value={category} onValueChange={setCategory}>
                      <SelectTrigger className="h-11">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                      <SelectContent>
                        {categories.map(cat => (
                          <SelectItem key={cat.id} value={cat.id}>{cat.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Unit */}
                  <div className="space-y-2">
                    <Label htmlFor="unit" className="flex items-center gap-2 text-sm font-semibold">
                      <Scale className="h-4 w-4" />
                      Unit *
                    </Label>
                    <Select value={unit} onValueChange={(value) => {
                      setUnit(value);
                      if (value !== 'KG' && value !== 'liters') {
                        setPackageSize("");
                      }
                    }}>
                      <SelectTrigger className="h-11">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {units.map(u => (
                          <SelectItem key={u} value={u}>{u}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Package Size (conditional) */}
                  {(unit === 'KG' || unit === 'liters') && (
                    <div className="space-y-2 md:col-span-2">
                      <Label htmlFor="package-size" className="flex items-center gap-2 text-sm font-semibold">
                        <Package className="h-4 w-4" />
                        Package Size ({unit})
                      </Label>
                      <Input
                        id="package-size"
                        type="number"
                        step="0.01"
                        value={packageSize}
                        onChange={(e) => setPackageSize(e.target.value)}
                        placeholder={`Enter size in ${unit}`}
                        className="h-11"
                      />
                    </div>
                  )}

                  {/* Supplier Search */}
                  <div className="space-y-2 md:col-span-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="supplier" className="flex items-center gap-2 text-sm font-semibold">
                        <User className="h-4 w-4" />
                        Supplier *
                      </Label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate('/inventory/suppliers')}
                        className="h-7 text-xs gap-1"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Manage Suppliers
                      </Button>
                    </div>

                    <div className="relative">
                      <Input
                        id="supplier"
                        value={supplierSearch}
                        onChange={(e) => handleSupplierSearch(e.target.value)}
                        onFocus={() => {
                          if (supplierResults.length === 0 && suppliers.length > 0) {
                            setSupplierResults(suppliers);
                          }
                          setShowSupplierDropdown(true);
                        }}
                        onBlur={() => {
                          // Allow time for click event on dropdown items
                          setTimeout(() => setShowSupplierDropdown(false), 200);
                        }}
                        placeholder="Type to search supplier name, contact, phone..."
                        className="h-11"
                        autoComplete="off"
                      />

                      {showSupplierDropdown && supplierSearch && supplierResults.length === 0 && (
                        <div className="absolute z-50 w-full mt-1 bg-popover text-popover-foreground border rounded-md shadow-lg p-4 text-center">
                          <p className="text-sm font-medium mb-2">No suppliers found</p>
                          <Button
                            type="button"
                            variant="default"
                            size="sm"
                            onClick={() => navigate('/inventory/suppliers')}
                            className="w-full"
                          >
                            <Plus className="h-4 w-4 mr-2" />
                            Add New Supplier
                          </Button>
                        </div>
                      )}

                      {showSupplierDropdown && supplierResults.length > 0 && (
                        <div className="absolute z-50 w-full mt-1 bg-popover text-popover-foreground border rounded-md shadow-lg max-h-60 overflow-y-auto">
                          {supplierResults.map((s) => (
                            <div
                              key={s.supplierId}
                              className="px-4 py-2 hover:bg-accent hover:text-accent-foreground cursor-pointer transition-colors"
                              onMouseDown={(e) => {
                                e.preventDefault(); // Prevent blur
                                selectSupplier(s);
                              }}
                            >
                              <div className="font-medium">{s.name}</div>
                              {s.phone && <div className="text-xs text-muted-foreground">{s.phone}</div>}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {supplierName && (
                      <div className={cn(
                        "mt-2 p-3 rounded-lg border flex items-center justify-between",
                        isBlackTheme ? "bg-green-950/20 border-green-800" : "bg-green-50 border-green-200"
                      )}>
                        <div className="flex items-center gap-2">
                          <div className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></div>
                          <span className="text-sm font-medium">{supplierName}</span>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={clearSupplier}
                          className="h-8 text-xs"
                        >
                          Remove
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Pricing Card */}
            <Card className={cn(
              "border shadow-lg hover:shadow-xl transition-shadow glass",
              isBlackTheme ? "border-slate-800" : ""
            )}>
              <CardHeader className={cn(
                "rounded-t-lg border-b",
                isBlackTheme
                  ? "bg-slate-900/50 border-slate-800"
                  : "bg-gradient-to-r from-green-500/5 to-emerald-500/10 border-border"
              )}>
                <CardTitle className={cn("flex items-center gap-2 text-lg font-semibold", isBlackTheme ? "text-slate-100" : "text-foreground")}>
                  <DollarSign className="h-5 w-5" />
                  Pricing
                  <Badge className={cn(
                    "ml-auto text-xs",
                    isBlackTheme ? "bg-red-950/40 text-red-400 border-red-800" : "bg-red-100 text-red-700 border-red-300"
                  )}>Required</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {/* Buying Price */}
                  <div className="space-y-2">
                    <Label htmlFor="buying-price" className="text-sm font-semibold">
                      Buying Price (Rs.) *
                    </Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">Rs.</span>
                      <Input
                        id="buying-price"
                        type="number"
                        step="0.01"
                        value={buyingPrice}
                        onChange={(e) => setBuyingPrice(e.target.value)}
                        placeholder="0.00"
                        className="h-11 pl-12"
                      />
                    </div>
                  </div>

                  {/* Selling Price */}
                  <div className="space-y-2">
                    <Label htmlFor="selling-price" className="text-sm font-semibold">
                      Selling Price (Rs.) *
                    </Label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm">Rs.</span>
                      <Input
                        id="selling-price"
                        type="number"
                        step="0.01"
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value)}
                        placeholder="0.00"
                        className="h-11 pl-12"
                      />
                    </div>
                  </div>

                  {/* Profit Margin (calculated) */}
                  <div className="space-y-2">
                    <Label className="text-sm font-semibold">
                      Profit Margin
                    </Label>
                    <div className={cn(
                      "h-11 px-3 flex items-center justify-center text-xl font-bold rounded-md border",
                      isBlackTheme ? "bg-green-950/20 border-green-800" : "bg-green-50 border-green-200"
                    )}>
                      <span className={cn(
                        parseFloat(profitMargin) > 0
                          ? isBlackTheme ? "text-green-400" : "text-green-700"
                          : "text-muted-foreground"
                      )}>
                        {profitMargin}%
                      </span>
                    </div>
                  </div>
                </div>
                <p className={cn(
                  "text-xs text-muted-foreground flex items-center gap-2 p-2 rounded-md border",
                  isBlackTheme ? "bg-blue-950/20 border-blue-800" : "bg-blue-50 border-blue-200"
                )}>
                  <AlertCircle className="h-3 w-3 shrink-0" />
                  <span>Profit margin is automatically calculated based on buying and selling prices</span>
                </p>
              </CardContent>
            </Card>

            {/* Additional Details Card */}
            <Card className={cn(
              "border shadow-lg hover:shadow-xl transition-shadow glass",
              isBlackTheme ? "border-slate-800" : ""
            )}>
              <CardHeader className={cn(
                "rounded-t-lg border-b",
                isBlackTheme
                  ? "bg-slate-900/50 border-slate-800"
                  : "bg-gradient-to-r from-indigo-500/5 to-purple-500/10 border-border"
              )}>
                <CardTitle className={cn("flex items-center gap-2 text-lg font-semibold", isBlackTheme ? "text-slate-100" : "text-foreground")}>
                  <FileText className="h-5 w-5" />
                  Additional Details
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="description" className="text-sm font-semibold">
                    Description
                  </Label>
                  <Textarea
                    id="description"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Additional notes about this item..."
                    rows={4}
                    className="resize-none"
                  />
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column - Sidebar */}
          <div className="space-y-6">

            {/* Inventory Card */}
            <Card className={cn(
              "border shadow-lg glass",
              isBlackTheme ? "border-slate-800" : ""
            )}>
              <CardHeader className={cn(
                "rounded-t-lg border-b",
                isBlackTheme
                  ? "bg-slate-900/50 border-slate-800"
                  : "bg-gradient-to-r from-orange-500/5 to-amber-500/10 border-border"
              )}>
                <CardTitle className={cn("flex items-center gap-2 text-lg font-semibold", isBlackTheme ? "text-slate-100" : "text-foreground")}>
                  <Package className="h-5 w-5" />
                  Inventory
                </CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                {/* Initial Stock */}
                <div className="space-y-2">
                  <Label htmlFor="initial-stock" className="text-sm font-semibold">
                    Initial Stock
                  </Label>
                  <Input
                    id="initial-stock"
                    type="number"
                    value={initialStock}
                    onChange={(e) => setInitialStock(e.target.value)}
                    placeholder="0"
                    className="h-11 text-lg font-semibold text-center"
                  />
                </div>

                {/* Reorder Level */}
                <div className="space-y-2">
                  <Label htmlFor="reorder-level" className="text-sm font-semibold">
                    Reorder Level
                  </Label>
                  <Input
                    id="reorder-level"
                    type="number"
                    value={reorderLevel}
                    onChange={(e) => setReorderLevel(e.target.value)}
                    placeholder="0"
                    className="h-11 text-lg font-semibold text-center"
                  />
                </div>

                {/* Expiry Date */}
                <div className="space-y-2">
                  <Label htmlFor="expire-date" className="flex items-center gap-2 text-sm font-semibold">
                    <Calendar className="h-4 w-4" />
                    Expiry Date
                  </Label>
                  <Input
                    id="expire-date"
                    type="date"
                    value={expireDate}
                    onChange={(e) => setExpireDate(e.target.value)}
                    className="h-11"
                  />
                </div>
              </CardContent>
            </Card>

            {/* Actions Card */}
            <Card className={cn(
              "border shadow-lg glass",
              isBlackTheme ? "border-slate-800" : ""
            )}>
              <CardHeader className={cn(
                "rounded-t-lg border-b",
                isBlackTheme
                  ? "bg-slate-900/50 border-slate-800"
                  : "bg-gradient-to-r from-purple-500/5 to-fuchsia-500/10 border-border"
              )}>
                <CardTitle className={cn("text-lg font-semibold", isBlackTheme ? "text-slate-100" : "text-foreground")}>Actions</CardTitle>
              </CardHeader>
              <CardContent className="p-6 space-y-3">
                <Button
                  onClick={handleSubmit}
                  className="w-full h-12 text-base font-bold"
                >
                  <Save className="mr-2 h-5 w-5" />
                  Save Item
                </Button>
                <Button
                  onClick={handleClear}
                  variant="outline"
                  className="w-full h-11 text-sm font-semibold"
                >
                  <X className="mr-2 h-4 w-4" />
                  Clear All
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
