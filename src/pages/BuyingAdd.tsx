import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { SearchItemInput } from "@/components/pos/SearchItemInput";
import { useNavigate } from "react-router-dom";
import { BuyingPaymentPanel } from "@/components/pos/BuyingPaymentPanel";
import { Item, PaymentMethod } from "@/types/pos";
import { getSuppliers, Supplier, createSupplier } from "@/lib/inventoryApi";
import { createPurchase } from "@/lib/purchasesApi";
import { listBankAccounts, BankAccount } from "@/lib/bankApi";
import { Trash2, Plus, UserPlus, Package } from "lucide-react";
import { format } from "date-fns";
import { getTodayFormatted } from "@/lib/dateUtils";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

type EntryMode = 'unitCost' | 'totalAmount';
type DiscountType = 'percent' | 'fixed';

interface LineItem {
  itemId: string;
  itemCode: string;
  itemName: string;
  categoryName: string;
  unit: string;
  unitCost: number;
  qty: number;
  freeQty: number;
  entryMode: EntryMode;
  totalAmount?: number;
  discountType: DiscountType;
  discountValue: number;
  netLineAmount: number;
  effectiveUnitCost: number;
  expiryDate?: string; // Optional expiry date for items
}

const BuyingAdd = () => {
  const { theme } = useTheme();
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [date, setDate] = useState(getTodayFormatted());
  const [refNo] = useState(`PUR-${Date.now()}`);
  const [supplierId, setSupplierId] = useState<string>("");
  const [supplierName, setSupplierName] = useState("");
  const [supplierSearch, setSupplierSearch] = useState("");
  const [supplierResults, setSupplierResults] = useState<Supplier[]>([]);
  const [showSupplierDropdown, setShowSupplierDropdown] = useState(false);

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [cardTxnNo, setCardTxnNo] = useState("");
  const [qrRef, setQrRef] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState<Date>();
  const [selectedBankAccountId, setSelectedBankAccountId] = useState<string>();
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
  const [creditCustomerName, setCreditCustomerName] = useState("");
  const [creditCustomerPhone, setCreditCustomerPhone] = useState("");
  const [creditDueDate, setCreditDueDate] = useState<Date>();
  const [notes, setNotes] = useState("");

  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [searchKey, setSearchKey] = useState(0); // Key to reset search input
  const [invoiceDiscountType, setInvoiceDiscountType] = useState<DiscountType>('fixed');
  const [invoiceDiscountValue, setInvoiceDiscountValue] = useState(0);
  const [deliveryCharge, setDeliveryCharge] = useState(0);
  const [spreadCostToFree, setSpreadCostToFree] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  // Add Supplier Dialog State
  const [isAddSupplierDialogOpen, setIsAddSupplierDialogOpen] = useState(false);
  const [newSupplierData, setNewSupplierData] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    contactPerson: "",
    notes: ""
  });

  // Add Item Dialog State
  const [isAddItemDialogOpen, setIsAddItemDialogOpen] = useState(false);
  const [categories, setCategories] = useState<any[]>([]);
  const [newItemData, setNewItemData] = useState({
    item_name: "",
    item_code: "",
    category_id: "",
    supplier_id: supplierId,
    unit: "PCS",
    package_size: "",
    buying_price: "",
    selling_price: "",
    current_stock: "",
    reorder_level: "",
    expire_date: "",
    description: ""
  });

  // Nested dialog states for adding category/supplier from item dialog
  const [isNestedCategoryDialogOpen, setIsNestedCategoryDialogOpen] = useState(false);
  const [isNestedSupplierDialogOpen, setIsNestedSupplierDialogOpen] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newNestedSupplierData, setNewNestedSupplierData] = useState({
    name: "",
    phone: "",
    email: "",
    address: "",
    contactPerson: "",
    notes: ""
  });
  const [categorySearch, setCategorySearch] = useState("");
  const [itemSupplierSearch, setItemSupplierSearch] = useState("");

  useEffect(() => {
    loadSuppliers();
    loadCategories();
    loadBankAccounts();
  }, []);

  const loadBankAccounts = async () => {
    try {
      const accounts = await listBankAccounts();
      setBankAccounts(accounts);
    } catch (error) {
      console.error('Failed to load bank accounts:', error);
      // Non-critical, don't show toast
    }
  };

  const loadSuppliers = async () => {
    try {
      const sups = await getSuppliers({ active: true });
      setSuppliers(sups);
    } catch (error) {
      toast({ title: "Error", description: "Failed to load suppliers", variant: "destructive" });
    }
  };

  const loadCategories = async () => {
    try {
      const { getCategories } = await import("@/lib/inventoryApi");
      const cats = await getCategories();
      setCategories(cats);
    } catch (error) {
      toast({ title: "Error", description: "Failed to load categories", variant: "destructive" });
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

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

      // Check if "No Supplier" should be shown
      const showNoSupplier = searchLower.includes('no') ||
        searchLower.includes('market') ||
        searchLower.includes('purchase');

      setSupplierResults(filtered);
      // Show dropdown if there are results OR if "No Supplier" should be shown
      setShowSupplierDropdown(filtered.length > 0 || showNoSupplier);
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

  const selectNoSupplier = () => {
    setSupplierId("");
    setSupplierName("No Supplier");
    setSupplierSearch("No Supplier");
    setSupplierResults([]);
    setShowSupplierDropdown(false);
  };

  const handleAddSupplier = async () => {
    if (!newSupplierData.name.trim()) {
      toast({ title: "Error", description: "Supplier name is required", variant: "destructive" });
      return;
    }

    try {
      const newSupplier = await createSupplier({
        name: newSupplierData.name,
        phone: newSupplierData.phone,
        email: newSupplierData.email,
        address: newSupplierData.address,
        contactPerson: newSupplierData.contactPerson,
        notes: newSupplierData.notes,
        active: true
      });

      toast({ title: "Success", description: "Supplier added successfully" });

      // Reload suppliers and select the new one
      await loadSuppliers();
      selectSupplier(newSupplier);

      // Reset form and close dialog
      setNewSupplierData({
        name: "",
        phone: "",
        email: "",
        address: "",
        contactPerson: "",
        notes: ""
      });
      setIsAddSupplierDialogOpen(false);
    } catch (error) {
      console.error('Error adding supplier:', error);
      toast({ title: "Error", description: "Failed to add supplier", variant: "destructive" });
    }
  };

  const handleAddNestedCategory = async () => {
    if (!newCategoryName.trim()) {
      toast({ title: "Error", description: "Category name is required", variant: "destructive" });
      return;
    }

    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:3000/api'}/categories`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${localStorage.getItem('cafe_token')}`
        },
        body: JSON.stringify({
          name: newCategoryName,
          type: 'product'
        })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || errorData.message || 'Failed to add category');
      }

      const newCategory = await response.json();
      toast({ title: "Success", description: "Category added successfully" });

      // Reload categories and select the new one
      await loadCategories();
      setNewItemData({ ...newItemData, category_id: newCategory.id?.toString() || newCategory.category_id?.toString() });

      // Reset and close nested dialog
      setNewCategoryName("");
      setIsNestedCategoryDialogOpen(false);
    } catch (error: any) {
      console.error('Error adding category:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to add category",
        variant: "destructive"
      });
    }
  };

  const handleAddNestedSupplier = async () => {
    if (!newNestedSupplierData.name.trim()) {
      toast({ title: "Error", description: "Supplier name is required", variant: "destructive" });
      return;
    }

    try {
      const newSupplier = await createSupplier({
        name: newNestedSupplierData.name,
        phone: newNestedSupplierData.phone,
        email: newNestedSupplierData.email,
        address: newNestedSupplierData.address,
        contactPerson: newNestedSupplierData.contactPerson,
        notes: newNestedSupplierData.notes,
        active: true
      });

      toast({ title: "Success", description: "Supplier added successfully" });

      // Reload suppliers and select the new one
      await loadSuppliers();
      setNewItemData({ ...newItemData, supplier_id: newSupplier.supplierId.toString() });

      // Reset and close nested dialog
      setNewNestedSupplierData({
        name: "",
        phone: "",
        email: "",
        address: "",
        contactPerson: "",
        notes: ""
      });
      setIsNestedSupplierDialogOpen(false);
    } catch (error: any) {
      console.error('Error adding supplier:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to add supplier",
        variant: "destructive"
      });
    }
  };

  const handleAddItem = async () => {
    // Validate required fields
    if (!newItemData.item_name.trim()) {
      toast({ title: "Error", description: "Item name is required", variant: "destructive" });
      return;
    }
    if (!newItemData.item_code.trim()) {
      toast({ title: "Error", description: "Item code is required", variant: "destructive" });
      return;
    }
    if (!newItemData.category_id) {
      toast({ title: "Error", description: "Category is required", variant: "destructive" });
      return;
    }
    if (!newItemData.current_stock || parseFloat(newItemData.current_stock) < 0) {
      toast({ title: "Error", description: "Valid current stock is required", variant: "destructive" });
      return;
    }

    try {
      const { createItem } = await import("@/lib/inventoryApi");

      // Handle supplier_id: convert "none" to empty string for no supplier
      const supplierIdValue = newItemData.supplier_id === "none" ? "" : newItemData.supplier_id;

      const newItem = await createItem({
        item_name: newItemData.item_name,
        item_code: newItemData.item_code,
        category_id: newItemData.category_id,
        supplier_id: supplierIdValue || undefined,
        unit: newItemData.unit,
        package_size: newItemData.package_size || undefined,
        buying_price: newItemData.buying_price ? parseFloat(newItemData.buying_price) : undefined,
        selling_price: newItemData.selling_price ? parseFloat(newItemData.selling_price) : undefined,
        current_stock: parseFloat(newItemData.current_stock),
        reorder_level: newItemData.reorder_level ? parseInt(newItemData.reorder_level) : undefined,
        expire_date: newItemData.expire_date || undefined,
        description: newItemData.description || undefined
      });

      toast({ title: "Success", description: "Item added successfully" });

      // Reset form and close dialog
      setNewItemData({
        item_name: "",
        item_code: "",
        category_id: "",
        supplier_id: supplierId,
        unit: "PCS",
        package_size: "",
        buying_price: "",
        selling_price: "",
        current_stock: "",
        reorder_level: "",
        expire_date: "",
        description: ""
      });
      setIsAddItemDialogOpen(false);
    } catch (error: any) {
      console.error('Error adding item:', error);
      const errorMessage = error?.message || error?.error || 'Failed to add item';

      toast({
        title: "Error",
        description: errorMessage,
        variant: "destructive"
      });
    }
  };

  const calculateLineItem = (
    qty: number,
    freeQty: number,
    unitCost: number,
    totalAmount: number | undefined,
    entryMode: EntryMode,
    discountType: DiscountType,
    discountValue: number
  ) => {
    let baseAmount = entryMode === 'unitCost' ? qty * unitCost : (totalAmount || 0);
    let discountAmount = discountType === 'percent' ? (baseAmount * discountValue / 100) : discountValue;
    let netLineAmount = baseAmount - discountAmount;
    let effectiveUnitCost = spreadCostToFree && (qty + freeQty) > 0
      ? netLineAmount / (qty + freeQty)
      : qty > 0 ? netLineAmount / qty : 0;

    return { netLineAmount, effectiveUnitCost };
  };

  const handleAddNewItem = () => {
    navigate("/inventory/add");
  };

  const handleItemSelect = (item: Item) => {
    const existing = lineItems.find(li => li.itemId === item.itemId);
    if (existing) {
      toast({ title: "Item already added", description: "Update quantity in the table below" });
      setSearchKey(prev => prev + 1); // Reset search
      return;
    }

    const { netLineAmount, effectiveUnitCost } = calculateLineItem(
      1, 0, item.buyingPrice, undefined, 'unitCost', 'fixed', 0
    );

    const newLine: LineItem = {
      itemId: item.itemId,
      itemCode: item.itemCode,
      itemName: item.itemName,
      categoryName: item.categoryName,
      unit: item.unit,
      unitCost: item.buyingPrice,
      qty: 1,
      freeQty: 0,
      entryMode: 'unitCost',
      totalAmount: undefined,
      discountType: 'fixed',
      discountValue: 0,
      netLineAmount,
      effectiveUnitCost,
      expiryDate: undefined
    };

    setLineItems([...lineItems, newLine]);
    setSearchKey(prev => prev + 1); // Reset search after adding item
  };

  const updateLine = (itemId: string, updates: Partial<LineItem>) => {
    setLineItems(lineItems.map(line => {
      if (line.itemId === itemId) {
        const updated = { ...line, ...updates };
        const { netLineAmount, effectiveUnitCost } = calculateLineItem(
          updated.qty,
          updated.freeQty,
          updated.unitCost,
          updated.totalAmount,
          updated.entryMode,
          updated.discountType,
          updated.discountValue
        );
        return { ...updated, netLineAmount, effectiveUnitCost };
      }
      return line;
    }));
  };

  const deleteLine = (itemId: string) => {
    setLineItems(lineItems.filter(line => line.itemId !== itemId));
  };

  const subtotal = lineItems.reduce((sum, line) => sum + line.netLineAmount, 0);
  const invoiceDiscountAmount = invoiceDiscountType === 'percent'
    ? (subtotal * invoiceDiscountValue / 100)
    : invoiceDiscountValue;
  const finalTotal = subtotal - invoiceDiscountAmount + deliveryCharge;

  const validateAndSave = async () => {
    // Prevent multiple submissions
    if (isSaving) {
      return;
    }

    // Supplier is now mandatory
    if (!supplierId) {
      toast({ title: "Error", description: "Please select a supplier", variant: "destructive" });
      return;
    }
    if (lineItems.length === 0) {
      toast({ title: "Error", description: "Please add at least one item", variant: "destructive" });
      return;
    }
    if (paymentMethod === 'Card' && !cardTxnNo) {
      toast({ title: "Error", description: "Card transaction number required", variant: "destructive" });
      return;
    }
    if (paymentMethod === 'QR' && !qrRef) {
      toast({ title: "Error", description: "QR reference required", variant: "destructive" });
      return;
    }
    if (paymentMethod === 'Cheque' && (!chequeBank || !chequeNo || !chequeDate)) {
      toast({ title: "Error", description: "All cheque details required", variant: "destructive" });
      return;
    }
    if (paymentMethod === 'Credit' && (!creditCustomerName || !creditDueDate)) {
      toast({ title: "Error", description: "Customer name and credit due date required", variant: "destructive" });
      return;
    }

    setIsSaving(true);
    try {
      // Create purchase payload for API
      const purchasePayload = {
        supplier_id: supplierId || undefined,
        supplier_name: supplierName || undefined,
        payment_method: paymentMethod,
        card_txn_no: cardTxnNo || undefined,
        qr_ref: qrRef || undefined,
        discount_type: invoiceDiscountValue > 0 ? (invoiceDiscountType === 'fixed' ? 'amount' : invoiceDiscountType) as 'percent' | 'amount' | undefined : undefined,
        discount_value: invoiceDiscountValue > 0 ? invoiceDiscountValue : undefined,
        delivery_charge: deliveryCharge > 0 ? deliveryCharge : undefined,
        notes: notes || undefined,
        // Cheque details (if payment method is Cheque)
        cheque_no: paymentMethod === 'Cheque' ? chequeNo : undefined,
        cheque_bank: paymentMethod === 'Cheque' ? chequeBank : undefined,
        cheque_date: paymentMethod === 'Cheque' && chequeDate ? chequeDate.toISOString().split('T')[0] : undefined,
        cheque_bank_account_id: paymentMethod === 'Cheque' ? selectedBankAccountId : undefined,
        // Credit details (if payment method is Credit)
        credit_customer_name: paymentMethod === 'Credit' ? creditCustomerName : undefined,
        credit_customer_phone: paymentMethod === 'Credit' ? creditCustomerPhone : undefined,
        credit_due_date: paymentMethod === 'Credit' && creditDueDate ? creditDueDate.toISOString().split('T')[0] : undefined,
        items: lineItems.map(line => ({
          item_id: line.itemId,
          item_code: line.itemCode,
          item_name: line.itemName,
          category_name: line.categoryName,
          unit: line.unit,
          unit_cost: line.effectiveUnitCost,
          quantity: line.qty,
          free_qty: line.freeQty,
          line_total: line.netLineAmount,
          expiry_date: line.expiryDate || undefined,
        })),
      };

      // Save to database
      const result = await createPurchase(purchasePayload);

      toast({ title: "Success", description: `Purchase ${result.code} saved successfully` });

      // Clear form
      setLineItems([]);
      setNotes("");
      setSupplierId("");
      setSupplierName("");
      setSupplierSearch("");
      setCardTxnNo("");
      setQrRef("");
      setChequeBank("");
      setChequeNo("");
      setChequeDate(undefined);
      setSelectedBankAccountId(undefined);
      setCreditCustomerName("");
      setCreditCustomerPhone("");
      setCreditDueDate(undefined);
      setInvoiceDiscountValue(0);
    } catch (error: any) {
      toast({
        title: "Error",
        description: error.message || "Failed to save purchase",
        variant: "destructive"
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Buying" />

      <main className="px-4 py-6">
        <Card className="shadow-lg">
          <CardContent className="pt-6 space-y-6">
            {/* Date and Supplier Row */}
            <div className="grid md:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="date">Date</Label>
                <Input
                  id="date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div>
                <Label htmlFor="supplier">Supplier <span className="text-destructive">*</span></Label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="supplier"
                      value={supplierSearch}
                      onChange={(e) => handleSupplierSearch(e.target.value)}
                      placeholder="Type to search supplier..."
                    />
                    {showSupplierDropdown && (
                      <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-md shadow-lg max-h-60 overflow-y-auto">
                        {(supplierSearch.toLowerCase().includes('no') ||
                          supplierSearch.toLowerCase().includes('market') ||
                          supplierSearch.toLowerCase().includes('purchase')) && (
                            <button
                              onClick={selectNoSupplier}
                              className="w-full px-4 py-2 text-left hover:bg-accent border-b border-border font-medium text-muted-foreground"
                            >
                              No Supplier (Market Purchase)
                            </button>
                          )}
                        {supplierResults.map((s) => (
                          <button
                            key={s.supplierId}
                            onClick={() => selectSupplier(s)}
                            className="w-full px-4 py-2 text-left hover:bg-accent"
                          >
                            {s.name} {s.phone && `• ${s.phone}`}
                          </button>
                        ))}
                      </div>
                    )}
                    {supplierName && (
                      <div className="mt-1 text-sm text-muted-foreground">
                        Selected: <span className="font-medium text-foreground">{supplierName}</span>
                      </div>
                    )}
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    onClick={() => setIsAddSupplierDialogOpen(true)}
                    title="Add New Supplier"
                  >
                    <UserPlus className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            </div>

            {/* Payment Method */}
            <div>
              <Label className="font-semibold mb-3 block">Payment Method</Label>
              <BuyingPaymentPanel
                paymentMethod={paymentMethod}
                onPaymentMethodChange={setPaymentMethod}
                cardTxnNo={cardTxnNo}
                onCardTxnNoChange={setCardTxnNo}
                qrRef={qrRef}
                onQrRefChange={setQrRef}
                chequeBank={chequeBank}
                onChequeBankChange={setChequeBank}
                chequeNo={chequeNo}
                onChequeNoChange={setChequeNo}
                chequeDate={chequeDate}
                onChequeDateChange={setChequeDate}
                creditCustomerName={creditCustomerName}
                onCreditCustomerNameChange={setCreditCustomerName}
                creditCustomerPhone={creditCustomerPhone}
                onCreditCustomerPhoneChange={setCreditCustomerPhone}
                creditDueDate={creditDueDate}
                onCreditDueDateChange={setCreditDueDate}
                bankAccounts={bankAccounts}
                selectedBankAccountId={selectedBankAccountId}
                onBankAccountSelect={setSelectedBankAccountId}
              />
            </div>

            {/* Add Items Section */}
            <div>
              <h3 className="font-semibold mb-3">Add Items</h3>
              <div className="flex gap-4 items-end">
                <SearchItemInput
                  key={searchKey}
                  mode="buying"
                  onItemSelect={handleItemSelect}
                  onAddNewItem={handleAddNewItem}
                  placeholder="Search or scan barcode to add item..."
                />
                <Button
                  type="button"
                  variant="outline"
                  size="icon"
                  onClick={() => setIsAddItemDialogOpen(true)}
                  title="Add New Item"
                >
                  <Package className="h-4 w-4" />
                </Button>
                <Button
                  type="button"
                  onClick={() => { }}
                  disabled
                  className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add
                </Button>
              </div>
            </div>

            {lineItems.length > 0 && (
              <div className="border rounded-lg overflow-x-auto mt-4">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr className="border-b">
                      <th className="text-left p-3 font-semibold w-24">Code</th>
                      <th className="text-left p-3 font-semibold min-w-[200px]">Item</th>
                      <th className="text-center p-3 font-semibold w-16">Return</th>
                      <th className="text-right p-3 font-semibold w-28">Cost</th>
                      <th className="text-center p-3 font-semibold w-20">Qty</th>
                      <th className="text-center p-3 font-semibold w-20">Free</th>
                      <th className="text-center p-3 font-semibold w-20">Disc</th>
                      <th className="text-left p-3 font-semibold w-32">Expiry</th>
                      <th className="text-right p-3 font-semibold w-32">Net</th>
                      <th className="text-center p-3 w-12"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {lineItems.map((line) => (
                      <tr key={line.itemId} className={cn("border-b hover:bg-muted/30", line.qty < 0 && "bg-red-500/10")}>
                        <td className="p-3 font-mono text-sm">{line.itemCode}</td>
                        <td className="p-3">
                          {line.itemName}
                          {line.qty < 0 && <span className="ml-2 text-xs text-red-500 font-semibold">(RETURN)</span>}
                        </td>
                        <td className="p-3 text-center">
                          <input
                            type="checkbox"
                            checked={line.qty < 0}
                            onChange={(e) => {
                              const newQty = e.target.checked ? -Math.abs(line.qty) : Math.abs(line.qty);
                              updateLine(line.itemId, { qty: newQty });
                            }}
                            className="w-4 h-4 cursor-pointer"
                            title="Mark as return"
                          />
                        </td>
                        <td className="p-3 text-right">
                          <Input
                            type="number"
                            value={line.unitCost}
                            onChange={(e) => updateLine(line.itemId, { unitCost: parseFloat(e.target.value) || 0 })}
                            onFocus={(e) => {
                              e.target.dataset.previousValue = e.target.value;
                              e.target.value = '';
                            }}
                            onBlur={(e) => {
                              if (e.target.value === '') {
                                updateLine(line.itemId, { unitCost: parseFloat(e.target.dataset.previousValue || '0') || 0 });
                              }
                            }}
                            className="w-24 text-right h-8"
                            step="0.01"
                          />
                        </td>
                        <td className="p-3 text-center">
                          <Input
                            type="number"
                            value={Math.abs(line.qty)}
                            onChange={(e) => {
                              const absQty = parseFloat(e.target.value) || 1;
                              const newQty = line.qty < 0 ? -absQty : absQty;
                              updateLine(line.itemId, { qty: newQty });
                            }}
                            onFocus={(e) => {
                              e.target.dataset.previousValue = e.target.value;
                              e.target.value = '';
                            }}
                            onBlur={(e) => {
                              if (e.target.value === '') {
                                const absQty = parseFloat(e.target.dataset.previousValue || '1') || 1;
                                const newQty = line.qty < 0 ? -absQty : absQty;
                                updateLine(line.itemId, { qty: newQty });
                              }
                            }}
                            className="w-16 text-center h-8"
                            min="0.01"
                            step="0.01"
                          />
                        </td>
                        <td className="p-3 text-center">
                          <Input
                            type="number"
                            value={line.freeQty}
                            onChange={(e) => updateLine(line.itemId, { freeQty: parseInt(e.target.value) || 0 })}
                            onFocus={(e) => {
                              e.target.dataset.previousValue = e.target.value;
                              e.target.value = '';
                            }}
                            onBlur={(e) => {
                              if (e.target.value === '') {
                                updateLine(line.itemId, { freeQty: parseInt(e.target.dataset.previousValue || '0') || 0 });
                              }
                            }}
                            className="w-16 text-center h-8"
                            min="0"
                          />
                        </td>
                        <td className="p-3 text-center">
                          <Input
                            type="number"
                            value={line.discountValue}
                            onChange={(e) => updateLine(line.itemId, { discountValue: parseFloat(e.target.value) || 0 })}
                            onFocus={(e) => {
                              e.target.dataset.previousValue = e.target.value;
                              e.target.value = '';
                            }}
                            onBlur={(e) => {
                              if (e.target.value === '') {
                                updateLine(line.itemId, { discountValue: parseFloat(e.target.dataset.previousValue || '0') || 0 });
                              }
                            }}
                            className="w-16 text-center h-8"
                            step="0.01"
                            min="0"
                          />
                        </td>
                        <td className="p-3">
                          <Input
                            type="date"
                            value={line.expiryDate || ''}
                            onChange={(e) => updateLine(line.itemId, { expiryDate: e.target.value || undefined })}
                            className="w-32 h-8 text-xs"
                            placeholder="Optional"
                          />
                        </td>
                        <td className="p-3 text-right font-semibold">{formatCurrency(line.netLineAmount)}</td>
                        <td className="p-3 text-center">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => deleteLine(line.itemId)}
                            className="h-8 w-8"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="space-y-2 p-4 bg-muted rounded-lg">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-semibold">{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex gap-2 items-center">
                <span className="text-sm">Invoice Discount</span>
                <Input
                  type="number"
                  value={invoiceDiscountValue}
                  onChange={(e) => setInvoiceDiscountValue(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => {
                    e.target.dataset.previousValue = e.target.value;
                    e.target.value = '';
                  }}
                  onBlur={(e) => {
                    if (e.target.value === '') {
                      setInvoiceDiscountValue(parseFloat(e.target.dataset.previousValue || '0') || 0);
                    }
                  }}
                  className="w-24 text-right"
                />
                <Select value={invoiceDiscountType} onValueChange={(v) => setInvoiceDiscountType(v as DiscountType)}>
                  <SelectTrigger className="w-24">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">Rs</SelectItem>
                    <SelectItem value="percent">%</SelectItem>
                  </SelectContent>
                </Select>
                <span className="ml-auto">{formatCurrency(invoiceDiscountAmount)}</span>
              </div>
              <div className="flex gap-2 items-center">
                <span className="text-sm">Delivery Charge</span>
                <Input
                  type="number"
                  value={deliveryCharge}
                  onChange={(e) => setDeliveryCharge(parseFloat(e.target.value) || 0)}
                  onFocus={(e) => {
                    e.target.dataset.previousValue = e.target.value;
                    e.target.value = '';
                  }}
                  onBlur={(e) => {
                    if (e.target.value === '') {
                      setDeliveryCharge(parseFloat(e.target.dataset.previousValue || '0') || 0);
                    }
                  }}
                  placeholder="0.00"
                  className="w-32 text-right"
                />
                <span className="ml-auto text-muted-foreground">Rs</span>
                <span className="ml-auto">{formatCurrency(deliveryCharge)}</span>
              </div>
              <div className="flex justify-between text-lg font-bold border-t pt-2">
                <span>Total</span>
                <span className="text-primary font-bold text-xl">{formatCurrency(finalTotal)}</span>
              </div>
            </div>

            <div>
              <Label htmlFor="notes">Notes</Label>
              <Textarea
                id="notes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Additional notes..."
                rows={3}
              />
            </div>

            <Button
              onClick={validateAndSave}
              size="lg"
              className="w-full bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
              disabled={isSaving || lineItems.length === 0}
            >
              {isSaving ? "Saving..." : "Save Purchase"}
            </Button>
          </CardContent>
        </Card>
      </main>
      <Footer />

      {/* Add Supplier Dialog */}
      <Dialog open={isAddSupplierDialogOpen} onOpenChange={setIsAddSupplierDialogOpen}>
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
                <Label htmlFor="new-supplier-name">
                  Supplier Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="new-supplier-name"
                  value={newSupplierData.name}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, name: e.target.value })}
                  placeholder="Enter supplier name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-supplier-contact">Contact Person</Label>
                <Input
                  id="new-supplier-contact"
                  value={newSupplierData.contactPerson}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, contactPerson: e.target.value })}
                  placeholder="Contact person name"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="new-supplier-phone">Phone</Label>
                <Input
                  id="new-supplier-phone"
                  value={newSupplierData.phone}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, phone: e.target.value })}
                  placeholder="0771234567"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-supplier-email">Email</Label>
                <Input
                  id="new-supplier-email"
                  type="email"
                  value={newSupplierData.email}
                  onChange={(e) => setNewSupplierData({ ...newSupplierData, email: e.target.value })}
                  placeholder="supplier@example.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-supplier-address">Address</Label>
              <Input
                id="new-supplier-address"
                value={newSupplierData.address}
                onChange={(e) => setNewSupplierData({ ...newSupplierData, address: e.target.value })}
                placeholder="Enter address"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-supplier-notes">Notes</Label>
              <Textarea
                id="new-supplier-notes"
                value={newSupplierData.notes}
                onChange={(e) => setNewSupplierData({ ...newSupplierData, notes: e.target.value })}
                placeholder="Additional notes about this supplier"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddSupplierDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddSupplier}
              className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
            >
              Add Supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add Item Dialog */}
      <Dialog open={isAddItemDialogOpen} onOpenChange={setIsAddItemDialogOpen}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Item</DialogTitle>
            <DialogDescription>Add a new item to your inventory</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="new-item-name">Item Name *</Label>
                <Input
                  id="new-item-name"
                  value={newItemData.item_name}
                  onChange={(e) => setNewItemData({ ...newItemData, item_name: e.target.value })}
                  placeholder="Enter item name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-item-code">Item Code *</Label>
                <Input
                  id="new-item-code"
                  value={newItemData.item_code}
                  onChange={(e) => setNewItemData({ ...newItemData, item_code: e.target.value })}
                  placeholder="Enter item code"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="new-item-category">Category *</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsNestedCategoryDialogOpen(true)}
                    className="h-6 px-2 text-xs"
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Add
                  </Button>
                </div>
                <Select
                  value={newItemData.category_id}
                  onValueChange={(value) => setNewItemData({ ...newItemData, category_id: value })}
                >
                  <SelectTrigger id="new-item-category">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    <div className="px-2 pb-2">
                      <Input
                        placeholder="Search categories..."
                        value={categorySearch}
                        onChange={(e) => setCategorySearch(e.target.value)}
                        className="h-8"
                      />
                    </div>
                    <ScrollArea className="h-[200px]">
                      {categories
                        .filter(cat =>
                          (cat.name || cat.category_name || '').toLowerCase().includes(categorySearch.toLowerCase().trim())
                        )
                        .map((cat) => (
                          <SelectItem key={cat.id || cat.category_id} value={(cat.id || cat.category_id)?.toString() || ''}>
                            {cat.name || cat.category_name || 'Unknown'}
                          </SelectItem>
                        ))}
                    </ScrollArea>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="new-item-supplier">Supplier</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsNestedSupplierDialogOpen(true)}
                    className="h-6 px-2 text-xs"
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Add
                  </Button>
                </div>
                <Select
                  value={newItemData.supplier_id}
                  onValueChange={(value) => setNewItemData({ ...newItemData, supplier_id: value })}
                >
                  <SelectTrigger id="new-item-supplier">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    <div className="px-2 pb-2">
                      <Input
                        placeholder="Search suppliers..."
                        value={itemSupplierSearch}
                        onChange={(e) => setItemSupplierSearch(e.target.value)}
                        className="h-8"
                      />
                    </div>
                    <ScrollArea className="h-[200px]">
                      <SelectItem value="none">No Supplier (Market Purchase)</SelectItem>
                      {suppliers
                        .filter(sup =>
                          sup.name.toLowerCase().includes(itemSupplierSearch.toLowerCase().trim())
                        )
                        .map((sup) => (
                          <SelectItem key={sup.supplierId} value={sup.supplierId.toString()}>
                            {sup.name}
                          </SelectItem>
                        ))}
                    </ScrollArea>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="new-item-unit">Unit *</Label>
                <Select
                  value={newItemData.unit}
                  onValueChange={(value) => setNewItemData({ ...newItemData, unit: value })}
                >
                  <SelectTrigger id="new-item-unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {['PCS', 'KG', 'liters', 'Pack', 'Bottle', 'Scoop'].map((u) => (
                      <SelectItem key={u} value={u}>{u}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {(newItemData.unit === 'KG' || newItemData.unit === 'liters') && (
              <div className="space-y-2">
                <Label htmlFor="new-item-package-size">Package Size</Label>
                <Input
                  id="new-item-package-size"
                  value={newItemData.package_size}
                  onChange={(e) => setNewItemData({ ...newItemData, package_size: e.target.value })}
                  placeholder="e.g. 500ml, 1kg"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="new-item-buying-price">Buying Price</Label>
                <Input
                  id="new-item-buying-price"
                  type="number"
                  step="0.01"
                  value={newItemData.buying_price}
                  onChange={(e) => setNewItemData({ ...newItemData, buying_price: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-item-selling-price">Selling Price</Label>
                <Input
                  id="new-item-selling-price"
                  type="number"
                  step="0.01"
                  value={newItemData.selling_price}
                  onChange={(e) => setNewItemData({ ...newItemData, selling_price: e.target.value })}
                  placeholder="0.00"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="new-item-stock">Current Stock *</Label>
                <Input
                  id="new-item-stock"
                  type="number"
                  step="0.01"
                  value={newItemData.current_stock}
                  onChange={(e) => setNewItemData({ ...newItemData, current_stock: e.target.value })}
                  placeholder="0"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new-item-reorder">Reorder Level</Label>
                <Input
                  id="new-item-reorder"
                  type="number"
                  value={newItemData.reorder_level}
                  onChange={(e) => setNewItemData({ ...newItemData, reorder_level: e.target.value })}
                  placeholder="0"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-item-expiry">Expiry Date (Optional)</Label>
              <Input
                id="new-item-expiry"
                type="date"
                value={newItemData.expire_date}
                onChange={(e) => setNewItemData({ ...newItemData, expire_date: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="new-item-description">Description</Label>
              <Textarea
                id="new-item-description"
                value={newItemData.description}
                onChange={(e) => setNewItemData({ ...newItemData, description: e.target.value })}
                placeholder="Additional details about this item"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsAddItemDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddItem}
              className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
            >
              Add Item
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nested Category Dialog */}
      <Dialog open={isNestedCategoryDialogOpen} onOpenChange={setIsNestedCategoryDialogOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Add New Category</DialogTitle>
            <DialogDescription>Add a new product category</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label htmlFor="new-category-name">Category Name *</Label>
              <Input
                id="new-category-name"
                value={newCategoryName}
                onChange={(e) => setNewCategoryName(e.target.value)}
                placeholder="Enter category name"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNestedCategoryDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddNestedCategory}
              className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
            >
              Add Category
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nested Supplier Dialog */}
      <Dialog open={isNestedSupplierDialogOpen} onOpenChange={setIsNestedSupplierDialogOpen}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Add New Supplier</DialogTitle>
            <DialogDescription>Add a new supplier to your database</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nested-supplier-name">Supplier Name *</Label>
                <Input
                  id="nested-supplier-name"
                  value={newNestedSupplierData.name}
                  onChange={(e) => setNewNestedSupplierData({ ...newNestedSupplierData, name: e.target.value })}
                  placeholder="Enter supplier name"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nested-supplier-contact">Contact Person</Label>
                <Input
                  id="nested-supplier-contact"
                  value={newNestedSupplierData.contactPerson}
                  onChange={(e) => setNewNestedSupplierData({ ...newNestedSupplierData, contactPerson: e.target.value })}
                  placeholder="Contact person name"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nested-supplier-phone">Phone</Label>
                <Input
                  id="nested-supplier-phone"
                  value={newNestedSupplierData.phone}
                  onChange={(e) => setNewNestedSupplierData({ ...newNestedSupplierData, phone: e.target.value })}
                  placeholder="0771234567"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="nested-supplier-email">Email</Label>
                <Input
                  id="nested-supplier-email"
                  type="email"
                  value={newNestedSupplierData.email}
                  onChange={(e) => setNewNestedSupplierData({ ...newNestedSupplierData, email: e.target.value })}
                  placeholder="supplier@example.com"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="nested-supplier-address">Address</Label>
              <Input
                id="nested-supplier-address"
                value={newNestedSupplierData.address}
                onChange={(e) => setNewNestedSupplierData({ ...newNestedSupplierData, address: e.target.value })}
                placeholder="Enter address"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="nested-supplier-notes">Notes</Label>
              <Textarea
                id="nested-supplier-notes"
                value={newNestedSupplierData.notes}
                onChange={(e) => setNewNestedSupplierData({ ...newNestedSupplierData, notes: e.target.value })}
                placeholder="Additional notes about this supplier"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsNestedSupplierDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAddNestedSupplier}
              className="bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
            >
              Add Supplier
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default BuyingAdd;

