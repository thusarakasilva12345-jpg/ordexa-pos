import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { toast } from "@/hooks/use-toast";
import { Trash2, Plus, Wallet, AlertCircle, ArrowRightLeft } from "lucide-react";
import { format } from "date-fns";
import { SearchItemInput } from "@/components/pos/SearchItemInput";
import { Item, TxnDetail } from "@/types/pos";
import { createSale } from "@/lib/salesApi";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";
import { ReceiptModal } from "@/components/pos/ReceiptModal";
import { useBarcodeScanner } from "@/hooks/useBarcodeScanner";
import { searchCustomers, createOrFindCustomer } from "@/lib/customerApi";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { createTransaction } from "@/lib/api";
import { ApprovalDialog } from "@/components/ApprovalDialog";
import { hasPageAccess } from "@/lib/permissions";
import { CashRegisterButton } from "@/components/pos/CashRegisterButton";

// Mock item data
const mockItems = [
  { code: "IC001", name: "Vanilla Ice Cream", category: "Ice Cream Parlour", sellingPrice: 350, stockQty: 50 },
  { code: "IC002", name: "Chocolate Ice Cream", category: "Ice Cream Parlour", sellingPrice: 380, stockQty: 45 },
  { code: "BT001", name: "Mango Bubble Tea", category: "Bubble Tea", sellingPrice: 450, stockQty: 30 },
  { code: "CF001", name: "Cappuccino", category: "Coffee", sellingPrice: 420, stockQty: 100 },
  { code: "CF002", name: "Latte", category: "Coffee", sellingPrice: 400, stockQty: 100 },
  { code: "FJ001", name: "Orange Juice", category: "Fruit Juice", sellingPrice: 300, stockQty: 60 },
  { code: "SE001", name: "Sandwich", category: "Short Eats", sellingPrice: 250, stockQty: 25 },
];

interface LineItem {
  id: string; // Local ID for React keys
  itemId: string; // Database UUID
  code: string;
  name: string;
  category: string;
  price: number;
  quantity: number;
  total: number;
  stockQty: number;
  // Ice cream dual-mode fields
  sellingMode?: 'scoop' | 'container';
  unitLabel?: string; // e.g., "scoops" or "containers"
}

const Selling = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [billNo] = useState(`BILL${Math.floor(Math.random() * 10000)}`);

  const [paymentMethod, setPaymentMethod] = useState("Cash");
  const [givenAmount, setGivenAmount] = useState("");
  const [cardTransactionNo, setCardTransactionNo] = useState("");
  const [qrReference, setQrReference] = useState("");
  const [chequeBank, setChequeBank] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerNotes, setCustomerNotes] = useState("");

  const [selectedItem, setSelectedItem] = useState<Item | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [price, setPrice] = useState("0");
  const [sellingMode, setSellingMode] = useState<'scoop' | 'container'>('scoop'); // For dual-mode items
  const [lineItems, setLineItems] = useState<LineItem[]>([]);
  const [searchKey, setSearchKey] = useState(0); // Key to reset search input
  const [scannedBarcode, setScannedBarcode] = useState(""); // For barcode scanner
  const [isProcessingBarcode, setIsProcessingBarcode] = useState(false); // Prevent duplicate processing
  const [discountType, setDiscountType] = useState<"percent" | "amount">("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [comments, setComments] = useState("");
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastTransaction, setLastTransaction] = useState<TxnDetail | null>(null);
  const [lastGivenAmount, setLastGivenAmount] = useState<number | undefined>(undefined);
  const [isSaving, setIsSaving] = useState(false);

  // Customer auto-suggest state
  const [customerSuggestions, setCustomerSuggestions] = useState<any[]>([]);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [isCustomerLoading, setIsCustomerLoading] = useState(false);

  // Petty Cash state
  const [pettyCashDialogOpen, setPettyCashDialogOpen] = useState(false);
  const [pettyCashAmount, setPettyCashAmount] = useState("");
  const [pettyCashReason, setPettyCashReason] = useState("");
  const [isSubmittingPettyCash, setIsSubmittingPettyCash] = useState(false);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [pendingPettyCash, setPendingPettyCash] = useState<{ amount: number, reason: string } | null>(null);

  // Debounce customer search
  useEffect(() => {
    const timer = setTimeout(() => {
      if (customerPhone && customerPhone.length >= 3) {
        handleCustomerInput('phone', customerPhone);
      }
    }, 500); // 500ms delay
    return () => clearTimeout(timer);
  }, [customerPhone]);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (customerName && customerName.length >= 3) {
        handleCustomerInput('name', customerName);
      }
    }, 500); // 500ms delay
    return () => clearTimeout(timer);
  }, [customerName]);

  // USB Barcode Scanner Integration
  useBarcodeScanner({
    onScan: (barcode) => {
      console.log('📷 Barcode scanned:', barcode);

      // Prevent processing if already processing a barcode
      if (isProcessingBarcode) {
        console.log('⏭️ Skipping - already processing a barcode');
        return;
      }

      setIsProcessingBarcode(true);
      setScannedBarcode(barcode);

      toast({
        title: "Barcode Scanned",
        description: `Searching for: ${barcode}`,
      });

      // Don't clear barcode here - let it stay visible in search
      // It will be cleared when user adds item or starts new search

      // Reset processing flag after a delay
      setTimeout(() => {
        setIsProcessingBarcode(false);
      }, 1500);
    },
    onError: (error) => {
      console.error('Barcode scan error:', error);
      toast({
        title: "Scan Error",
        description: error,
        variant: "destructive",
      });
      setIsProcessingBarcode(false);
    },
    enabled: true,
  });

  const handleItemSelect = async (item: Item, autoAdd: boolean = false) => {
    // Always update fields for both barcode and manual selection
    console.log('🎯 Item selected:', item.itemName, 'autoAdd:', autoAdd);
    let itemPrice: string;
    let currentSellingMode: 'scoop' | 'container' = 'scoop';
    if (item.canSellByScoop && item.canSellDirect) {
      currentSellingMode = 'scoop';
      itemPrice = item.scoopPrice?.toString() || item.sellingPrice.toString();
      setSellingMode(currentSellingMode);
    } else if (item.canSellByScoop) {
      currentSellingMode = 'scoop';
      itemPrice = item.scoopPrice?.toString() || item.sellingPrice.toString();
      setSellingMode(currentSellingMode);
    } else if (item.canSellDirect) {
      currentSellingMode = 'container';
      itemPrice = item.containerPrice?.toString() || item.sellingPrice.toString();
      setSellingMode(currentSellingMode);
    } else {
      itemPrice = item.sellingPrice.toString();
    }
    // Force update fields
    console.log('💰 Setting price to:', itemPrice);
    console.log('📦 Setting quantity to: 1');
    setSelectedItem(item);
    setPrice(itemPrice);
    setQuantity("1");
    console.log('✅ Fields updated - selectedItem:', item.itemName, 'price:', itemPrice, 'qty: 1');
    // Optionally, focus the quantity input for fast entry
    setTimeout(() => {
      const qtyInput = document.getElementById('quantity-input');
      if (qtyInput) {
        console.log('🔍 Focusing quantity input');
        qtyInput.focus();
      } else {
        console.log('⚠️ Quantity input not found');
      }
    }, 100);
  };

  // Helper function to add item to cart (extracted from handleAddItem)
  const addItemToCart = (item: Item, qty: number, itemPrice: number, mode: 'scoop' | 'container') => {
    // Calculate actual stock deduction for dual-mode items
    let actualStockDeduction = qty;
    let unitLabel = item.unit;

    if (item.canSellByScoop && item.canSellDirect) {
      // Dual-mode ice cream item
      if (mode === 'container') {
        // Selling containers - need to check if enough scoops for containers
        const scoopsNeeded = qty * (item.containerSize || 1);
        if (scoopsNeeded > item.currentStock) {
          toast({
            title: "⚠️ Stock Warning",
            description: `Not enough stock for ${qty} container(s). Need ${scoopsNeeded} scoops, have ${item.currentStock}. Item will be added with negative stock.`,
            variant: "default",
          });
        }
        actualStockDeduction = scoopsNeeded;
        unitLabel = qty === 1 ? 'container' : 'containers';
      } else {
        // Selling scoops - direct 1:1
        if (qty > item.currentStock) {
          toast({
            title: "⚠️ Stock Warning",
            description: `Selling ${qty - item.currentStock} more than available stock (${item.currentStock} scoops). Item will be added with negative stock.`,
            variant: "default",
          });
        }
        unitLabel = qty === 1 ? 'scoop' : 'scoops';
      }
    } else if (qty > item.currentStock) {
      // Regular item stock warning (not blocking)
      toast({
        title: "⚠️ Stock Warning",
        description: `Selling ${qty - item.currentStock} more than available stock (${item.currentStock} ${item.unit}). Item will be added with negative stock.`,
        variant: "default",
      });
    }

    const newItem: LineItem = {
      id: `${item.itemCode}-${Date.now()}`,
      itemId: item.itemId,
      code: item.itemCode,
      name: item.itemName,
      category: item.categoryName,
      price: itemPrice,
      quantity: actualStockDeduction,
      total: itemPrice * qty,
      stockQty: item.currentStock,
      sellingMode: (item.canSellByScoop || item.canSellDirect) ? mode : undefined,
      unitLabel: unitLabel
    };

    setLineItems(prev => [...prev, newItem]);
    setSelectedItem(null);
    setQuantity("1");
    setPrice("0");
    setSearchKey(prev => prev + 1);
    setScannedBarcode(""); // Clear barcode after adding to cart

    toast({
      title: "✅ Item Added",
      description: `${item.itemName} - ${qty} ${unitLabel}`,
    });
  };

  const subtotal = lineItems.reduce((sum, item) => sum + item.total, 0);
  const discountAmount =
    discountType === "percent"
      ? (subtotal * (parseFloat(discountValue) || 0)) / 100
      : (parseFloat(discountValue) || 0);
  const finalTotal = subtotal - discountAmount;
  const balance = (parseFloat(givenAmount) || 0) - finalTotal;

  const handleAddItem = () => {
    if (!selectedItem) {
      toast({
        title: "Error",
        description: "Please select an item",
        variant: "destructive",
      });
      return;
    }

    const qty = parseFloat(quantity);
    if (isNaN(qty) || qty <= 0) {
      toast({
        title: "Error",
        description: "Please enter a valid quantity",
        variant: "destructive",
      });
      return;
    }

    const itemPrice = parseFloat(price);
    if (isNaN(itemPrice) || itemPrice <= 0) {
      toast({
        title: "Error",
        description: "Please enter a valid price",
        variant: "destructive",
      });
      return;
    }

    // Use the extracted function to add the item
    addItemToCart(selectedItem, qty, itemPrice, sellingMode);
  };

  const handleDeleteItem = (id: string) => {
    setLineItems(lineItems.filter((item) => item.id !== id));
  };

  const handleUpdateQuantity = (id: string, newQty: number) => {
    setLineItems(
      lineItems.map((item) => {
        if (item.id === id) {
          if (newQty > item.stockQty) {
            toast({
              title: "⚠️ Overstock Sale",
              description: `Selling ${newQty - item.stockQty} more than available stock (${item.stockQty} available). This will create negative stock.`,
              variant: "default",
            });
          }
          return {
            ...item,
            quantity: newQty,
            total: item.price * newQty,
          };
        }
        return item;
      })
    );
  };

  const handleSaveSale = async () => {
    // Prevent double submission
    if (isSaving) return;

    if (lineItems.length === 0) {
      toast({
        title: "No Items",
        description: "Please add at least one item",
        variant: "destructive",
      });
      return;
    }

    if (paymentMethod === "Cash" && balance < 0) {
      toast({
        title: "Payment Error",
        description: "Given amount is less than the total",
        variant: "destructive",
      });
      return;
    }

    // Validate payment method specific fields
    if (paymentMethod === "Card" && !cardTransactionNo) {
      toast({
        title: "Validation Error",
        description: "Card transaction number is required",
        variant: "destructive",
      });
      return;
    }

    if (paymentMethod === "QR" && !qrReference) {
      toast({
        title: "Validation Error",
        description: "QR reference is required",
        variant: "destructive",
      });
      return;
    }

    if (paymentMethod === "Cheque" && (!chequeBank || !chequeNo || !chequeDate)) {
      toast({
        title: "Validation Error",
        description: "All cheque details are required",
        variant: "destructive",
      });
      return;
    }

    if (paymentMethod === "Credit" && !customerName) {
      toast({
        title: "Validation Error",
        description: "Customer name is required for credit sales",
        variant: "destructive",
      });
      return;
    }

    try {
      setIsSaving(true);

      // Create or find customer
      let customerId = selectedCustomerId;
      if (!customerId && (customerName || customerPhone)) {
        const customerData = {
          name: customerName,
          phone: customerPhone,
          notes: customerNotes,
        };
        const customerResult = await createOrFindCustomer(customerData);
        customerId = customerResult.id;
        toast({
          title: "Customer Info",
          description: `Customer ${customerResult.name} (${customerResult.phone}) saved.`,
        });
      }

      // Create sale payload for API
      const salePayload = {
        customer_id: customerId || undefined,
        customer_name: customerName || undefined,
        customer_phone: customerPhone || undefined,
        payment_method: paymentMethod as any,
        given_amount: paymentMethod === "Cash" ? parseFloat(givenAmount) : undefined,
        card_txn_no: paymentMethod === "Card" ? cardTransactionNo : undefined,
        qr_ref: paymentMethod === "QR" ? qrReference : undefined,
        discount_type: discountValue ? discountType : undefined,
        discount_value: discountValue ? parseFloat(discountValue) : undefined,
        notes: comments || undefined,
        // Cheque details (if payment method is Cheque)
        cheque_no: paymentMethod === "Cheque" ? chequeNo : undefined,
        cheque_bank: paymentMethod === "Cheque" ? chequeBank : undefined,
        cheque_date: paymentMethod === "Cheque" ? chequeDate : undefined,
        items: lineItems.map(item => ({
          item_id: item.itemId, // Use database UUID
          item_code: item.code,
          item_name: item.name,
          category_name: item.category,
          unit: 'unit',
          unit_price: item.price,
          quantity: item.quantity,
          line_total: item.total,
        })),
      };

      console.log('💰 Saving sale:', { billNo, items: lineItems.length, total: finalTotal });
      console.log('📦 Sale payload:', JSON.stringify(salePayload, null, 2));
      console.log('🔍 First item details:', salePayload.items[0]);

      // Save to database
      const result = await createSale(salePayload);

      console.log('✅ Sale saved successfully:', result);

      // Create transaction object for receipt
      const transaction: TxnDetail = {
        id: result.id,
        code: result.code,
        type: 'Selling',
        dateTimeISO: result.date_time,
        paymentMethod: paymentMethod as any,
        amount: finalTotal,
        items: lineItems.map(item => ({
          itemId: item.itemId,
          itemCode: item.code,
          itemName: item.name,
          categoryName: item.category || '',
          unitPriceOrCost: item.price,
          qty: item.quantity,
          lineTotal: item.total,
          unit: item.unitLabel || 'unit',
        })),
        invoiceDiscount: discountValue ? {
          type: discountType === 'percent' ? '%' : 'Rs',
          value: parseFloat(discountValue),
        } : undefined,
        customer: customerName ? {
          name: customerName,
          phone: customerPhone || undefined,
        } : undefined,
        cardTxnNo: paymentMethod === 'Card' ? cardTransactionNo : undefined,
        qrRef: paymentMethod === 'QR' ? qrReference : undefined,
        cheque: paymentMethod === 'Cheque' ? {
          bank: chequeBank,
          no: chequeNo,
          dueDateISO: chequeDate,
        } : undefined,
        notes: comments || undefined,
      };

      setLastTransaction(transaction);

      // Save givenAmount for receipt before clearing
      setLastGivenAmount(paymentMethod === 'Cash' ? parseFloat(givenAmount) : undefined);

      setShowReceipt(true);

      toast({
        title: "Sale Saved",
        description: `Bill ${result.code} saved successfully!`,
      });

      // Clear form
      setLineItems([]);
      setGivenAmount("");
      setDiscountValue("");
      setComments("");
      setCardTransactionNo("");
      setQrReference("");
      setChequeBank("");
      setChequeNo("");
      setChequeDate("");
      setCustomerName("");
      setCustomerPhone("");
      setCustomerNotes("");
      setSelectedCustomerId(null);
      setCustomerSuggestions([]);
    } catch (error: any) {
      console.error('❌ Error saving sale:', error);
      console.error('Error details:', error.message, error.response);
      toast({
        title: "Error",
        description: error.message || "Failed to save sale. Please try again.",
        variant: "destructive",
      });
      console.error("Error saving sale:", error);
    } finally {
      setIsSaving(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const handleCustomerInput = async (field: 'name' | 'phone', value: string) => {
    if (!value || value.length < 2) {
      setCustomerSuggestions([]);
      if (!value) {
        setSelectedCustomerId(null);
      }
      return;
    }

    setIsCustomerLoading(true);
    try {
      const results = await searchCustomers(value);
      setCustomerSuggestions(results || []);

      // We removed the auto-fill logic to let user select from dropdown
      // This prevents annoying auto-changes when typing a new customer similar to an existing one
    } catch (e) {
      console.error("Error searching customers:", e);
      setCustomerSuggestions([]);
    } finally {
      setIsCustomerLoading(false);
    }
  };

  const handlePettyCashWithdraw = async () => {
    if (!pettyCashAmount || parseFloat(pettyCashAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount",
        variant: "destructive"
      });
      return;
    }

    if (!pettyCashReason.trim()) {
      toast({
        title: "Reason Required",
        description: "Please provide a reason for the withdrawal",
        variant: "destructive"
      });
      return;
    }

    const amount = parseFloat(pettyCashAmount);
    const userRole = user?.role?.toLowerCase() || '';
    const isCashier = userRole === 'user' || userRole === 'cashier';

    if (isCashier) {
      // Cashier needs approval - show approval dialog
      setPendingPettyCash({ amount, reason: pettyCashReason });
      setShowApprovalDialog(true);
      return;
    } else {
      // Admin/Manager can proceed directly
      await processPettyCashWithdrawal(amount, pettyCashReason, undefined);
    }
  };

  const processPettyCashWithdrawal = async (
    amount: number,
    reason: string,
    approverCredentials?: { username: string; password: string }
  ) => {
    setIsSubmittingPettyCash(true);
    try {
      await createTransaction({
        type: 'Expense',
        paymentMethod: 'Cash',
        amount: amount,
        dateTimeISO: new Date().toISOString(),
        notes: `Petty Cash Withdrawal: ${reason}`,
        items: []
      }, approverCredentials);

      toast({
        title: "Success",
        description: `Petty cash withdrawal of Rs. ${amount.toFixed(2)} recorded successfully`
      });

      // Reset form and close dialogs
      setPettyCashAmount("");
      setPettyCashReason("");
      setPettyCashDialogOpen(false);
      setPendingPettyCash(null);
      setShowApprovalDialog(false);
    } catch (error: any) {
      console.error('Failed to record petty cash withdrawal:', error);

      // Check if this is an approval-required error
      if (error.message?.includes('Approval required') || error.message?.includes('approver')) {
        toast({
          title: "Approval Required",
          description: "Manager or admin approval is needed for this withdrawal",
          variant: "destructive"
        });
      } else {
        toast({
          title: "Error",
          description: error.message || "Failed to record withdrawal",
          variant: "destructive"
        });
      }
    } finally {
      setIsSubmittingPettyCash(false);
    }
  };

  const handleApprovalGranted = async (approverUsername: string, approverPassword: string) => {
    if (pendingPettyCash) {
      await processPettyCashWithdrawal(
        pendingPettyCash.amount,
        pendingPettyCash.reason,
        { username: approverUsername, password: approverPassword }
      );
    }
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <div className="p-6 space-y-6">
        {/* Header */}
        <Card className="border-2 shadow-xl bg-gradient-to-r from-primary to-primary/80 text-white">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-2xl font-bold text-white">Selling</CardTitle>
              <div className="flex items-center gap-6">
                <div className="flex gap-8 text-sm">
                  <div>
                    <span className="text-white/70">User: </span>
                    <span className="font-medium text-white">{user?.full_name || user?.username || 'Guest'}</span>
                  </div>
                  <div>
                    <span className="text-white/70">Bill No: </span>
                    <span className="font-bold text-white">{billNo}</span>
                  </div>
                </div>

                {/* Cash Register Button */}
                <CashRegisterButton />

                {/* Cash Transfer Button */}
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-white hover:bg-white/10 h-9 w-9"
                  title="Cash Transfer / Issue Float"
                  onClick={() => window.location.href = '/tools/cash-transfer'}
                >
                  <ArrowRightLeft className="h-5 w-5" />
                </Button>

                {/* Petty Cash Button */}
                <Dialog open={pettyCashDialogOpen} onOpenChange={setPettyCashDialogOpen}>
                  <DialogTrigger asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-white hover:bg-white/10 h-9 w-9"
                      title="Petty Cash Withdrawal"
                    >
                      <Wallet className="h-5 w-5" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                      <DialogTitle>Petty Cash Withdrawal</DialogTitle>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      {user?.role === 'user' && (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2">
                          <AlertCircle className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
                          <p className="text-sm text-amber-800">
                            <strong>Manager/Admin approval required.</strong> After clicking Withdraw, you'll need to authenticate with manager or admin credentials.
                          </p>
                        </div>
                      )}
                      <div className="space-y-2">
                        <Label htmlFor="petty-amount">Amount (Rs.)</Label>
                        <Input
                          id="petty-amount"
                          type="number"
                          placeholder="Enter amount"
                          value={pettyCashAmount}
                          onChange={(e) => setPettyCashAmount(e.target.value)}
                          step="0.01"
                          min="0"
                          disabled={isSubmittingPettyCash}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="petty-reason">Reason</Label>
                        <Textarea
                          id="petty-reason"
                          placeholder="Enter reason for withdrawal (e.g., Break rolls, Small change, etc.)"
                          value={pettyCashReason}
                          onChange={(e) => setPettyCashReason(e.target.value)}
                          rows={3}
                          disabled={isSubmittingPettyCash}
                        />
                      </div>
                      <div className="flex justify-end gap-2 pt-4">
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => setPettyCashDialogOpen(false)}
                          disabled={isSubmittingPettyCash}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          onClick={handlePettyCashWithdraw}
                          disabled={isSubmittingPettyCash}
                        >
                          {isSubmittingPettyCash ? "Processing..." : "Withdraw"}
                        </Button>
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </div>
          </CardHeader>
        </Card>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:h-[calc(100vh-220px)]">
          {/* Payment Panel */}
          <Card className="lg:col-span-1 flex flex-col">
            <CardHeader>
              <CardTitle>Payment</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 flex-1 overflow-y-auto">
              <div>
                <Label>Payment Method</Label>
                <Select value={paymentMethod} onValueChange={setPaymentMethod}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Card">Card</SelectItem>
                    <SelectItem value="QR">QR</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                    <SelectItem value="Credit">Credit</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {paymentMethod === "Card" && (
                <div>
                  <Label>Card Transaction No</Label>
                  <Input
                    value={cardTransactionNo}
                    onChange={(e) => setCardTransactionNo(e.target.value)}
                    placeholder="Enter transaction number"
                  />
                </div>
              )}

              {paymentMethod === "QR" && (
                <div>
                  <Label>QR Reference</Label>
                  <Input
                    value={qrReference}
                    onChange={(e) => setQrReference(e.target.value)}
                    placeholder="Enter QR reference"
                  />
                </div>
              )}

              {paymentMethod === "Cheque" && (
                <>
                  <div>
                    <Label>Bank</Label>
                    <Input
                      value={chequeBank}
                      onChange={(e) => setChequeBank(e.target.value)}
                      placeholder="Enter bank name"
                    />
                  </div>
                  <div>
                    <Label>Cheque No</Label>
                    <Input
                      value={chequeNo}
                      onChange={(e) => setChequeNo(e.target.value)}
                      placeholder="Enter cheque number"
                    />
                  </div>
                  <div>
                    <Label>Cheque Date</Label>
                    <Input
                      type="date"
                      value={chequeDate}
                      onChange={(e) => setChequeDate(e.target.value)}
                    />
                  </div>
                </>
              )}

              {paymentMethod === "Credit" && (
                <>
                  <div>
                    <Label>Customer Name</Label>
                    <Input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter customer name"
                    />
                  </div>
                  <div>
                    <Label>Phone (Optional)</Label>
                    <Input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="Enter phone number"
                    />
                  </div>
                </>
              )}

              <div>
                <Label>Given Amount (Rs)</Label>
                <Input
                  type="number"
                  value={givenAmount}
                  onChange={(e) => setGivenAmount(e.target.value)}
                  onFocus={(e) => e.target.select()}
                  onClick={(e) => e.currentTarget.select()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && paymentMethod === 'Cash') {
                      e.preventDefault();
                      handleSaveSale();
                    }
                  }}
                  placeholder="0.00"
                  className="text-lg font-semibold focus:ring-2 focus:ring-primary focus:border-primary"
                />
              </div>

              <div>
                <Label>Balance</Label>
                <div
                  className={`text-2xl font-bold p-3 rounded-md ${balance >= 0 ? "text-success bg-success/10" : "text-error bg-error/10"
                    }`}
                >
                  {formatCurrency(balance)}
                </div>
              </div>

              <div className="mt-6 space-y-2">
                <Label className="font-semibold">Customer Info (Optional)</Label>
                <div className="grid grid-cols-2 gap-3 relative z-20">
                  {/* Phone Input */}
                  <div className="relative">
                    <Input
                      type="text"
                      value={customerPhone}
                      onChange={e => {
                        setCustomerPhone(e.target.value);
                        // Clear selected customer if user modifies input
                        if (selectedCustomerId && e.target.value !== customerSuggestions.find(c => c.id === selectedCustomerId)?.phone) {
                          setSelectedCustomerId(null);
                        }
                      }}
                      placeholder="Phone Number"
                      className={cn(
                        "focus:ring-2 focus:ring-primary focus:border-primary",
                        selectedCustomerId ? "border-green-500 bg-green-50" : ""
                      )}
                      onFocus={() => {
                        if (customerPhone.length >= 2) handleCustomerInput('phone', customerPhone);
                      }}
                    />
                    {isCustomerLoading && (
                      <div className="absolute right-2 top-2.5 text-xs text-muted-foreground">
                        Searching...
                      </div>
                    )}
                    {/* Suggestions Dropdown for Phone */}
                    {customerSuggestions.length > 0 && !selectedCustomerId && customerPhone.length >= 2 && (
                      <div className="absolute top-full left-0 w-full bg-white dark:bg-slate-950 border rounded-md shadow-lg mt-1 max-h-60 overflow-y-auto z-50">
                        {customerSuggestions.map((customer) => (
                          <div
                            key={customer.id}
                            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer border-b last:border-0"
                            onClick={() => {
                              setCustomerName(customer.name || "");
                              setCustomerPhone(customer.phone || "");
                              setCustomerNotes(customer.notes || "");
                              setSelectedCustomerId(customer.id);
                              setCustomerSuggestions([]);
                            }}
                          >
                            <p className="font-medium text-sm">{customer.phone}</p>
                            <p className="text-xs text-muted-foreground">{customer.name}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Name Input */}
                  <div className="relative">
                    <Input
                      type="text"
                      value={customerName}
                      onChange={e => {
                        setCustomerName(e.target.value);
                        if (selectedCustomerId && e.target.value !== customerSuggestions.find(c => c.id === selectedCustomerId)?.name) {
                          setSelectedCustomerId(null);
                        }
                      }}
                      placeholder="Customer Name"
                      className={cn(
                        "focus:ring-2 focus:ring-primary focus:border-primary",
                        selectedCustomerId ? "border-green-500 bg-green-50" : ""
                      )}
                      onFocus={() => {
                        if (customerName.length >= 2) handleCustomerInput('name', customerName);
                      }}
                    />
                    {/* Suggestions Dropdown for Name */}
                    {customerSuggestions.length > 0 && !selectedCustomerId && customerName.length >= 2 && (
                      <div className="absolute top-full left-0 w-full bg-white dark:bg-slate-950 border rounded-md shadow-lg mt-1 max-h-60 overflow-y-auto z-50">
                        {customerSuggestions.map((customer) => (
                          <div
                            key={customer.id}
                            className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer border-b last:border-0"
                            onClick={() => {
                              setCustomerName(customer.name || "");
                              setCustomerPhone(customer.phone || "");
                              setCustomerNotes(customer.notes || "");
                              setSelectedCustomerId(customer.id);
                              setCustomerSuggestions([]);
                            }}
                          >
                            <p className="font-medium text-sm">{customer.name}</p>
                            <p className="text-xs text-muted-foreground">{customer.phone}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <Input
                  type="text"
                  value={customerNotes}
                  onChange={e => setCustomerNotes(e.target.value)}
                  placeholder="Special Notes (optional)"
                  className="mt-2"
                />
              </div>
            </CardContent>
          </Card>

          {/* Items Section */}
          <Card className="lg:col-span-2 flex flex-col">
            <CardHeader>
              <CardTitle>Add Items</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 flex flex-col flex-1 overflow-hidden">
              {/* Item Selector */}
              <div className="grid grid-cols-12 gap-3">
                <div className="col-span-6">
                  <SearchItemInput
                    key={searchKey}
                    mode="selling"
                    onItemSelect={handleItemSelect}
                    placeholder="Scan barcode or search..."
                    autoFocus
                    externalQuery={scannedBarcode}
                  />
                </div>

                {/* Selling Mode Selector (for dual-mode ice cream items) */}
                {selectedItem && selectedItem.canSellByScoop && selectedItem.canSellDirect && (
                  <div className="col-span-2">
                    <Label>Selling Mode</Label>
                    <Select
                      value={sellingMode}
                      onValueChange={(value: 'scoop' | 'container') => {
                        setSellingMode(value);
                        // Update price based on mode
                        if (value === 'scoop') {
                          setPrice(selectedItem.scoopPrice?.toString() || selectedItem.sellingPrice.toString());
                        } else {
                          setPrice(selectedItem.containerPrice?.toString() || selectedItem.sellingPrice.toString());
                        }
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="scoop">
                          By Scoop (Rs.{selectedItem.scoopPrice})
                        </SelectItem>
                        <SelectItem value="container">
                          Container (Rs.{selectedItem.containerPrice} / {selectedItem.containerSize} scoops)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className={selectedItem && selectedItem.canSellByScoop && selectedItem.canSellDirect ? "col-span-2" : "col-span-2"}>
                  <Label>Price</Label>
                  <Input
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && selectedItem) {
                        e.preventDefault();
                        handleAddItem();
                      }
                    }}
                    step="0.01"
                    min="0"
                    disabled={!selectedItem}
                    className={!selectedItem ? "bg-muted" : "focus:ring-2 focus:ring-primary focus:border-primary"}
                  />
                </div>
                <div className="col-span-2">
                  <Label>Quantity</Label>
                  <Input
                    id="quantity-input"
                    type="number"
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => e.currentTarget.select()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && selectedItem) {
                        e.preventDefault();
                        handleAddItem();
                      }
                    }}
                    step="0.01"
                    min="0.01"
                    max={selectedItem?.currentStock || undefined}
                    className="focus:ring-2 focus:ring-primary focus:border-primary"
                  />
                  {selectedItem && selectedItem.currentStock < 10 && (
                    <p className="text-xs text-warning mt-1">
                      Low stock: {selectedItem.currentStock} {selectedItem.unit}
                    </p>
                  )}
                </div>
                <div className="col-span-2 flex items-end">
                  <Button
                    onClick={handleAddItem}
                    className="w-full bg-primary text-white font-semibold shadow-md hover:shadow-lg"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add
                  </Button>
                </div>
              </div>

              {/* Items Table */}
              <div className="border rounded-md flex-1 overflow-y-auto min-h-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item Code</TableHead>
                      <TableHead>Item Name</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead className="text-right">Price (Rs)</TableHead>
                      <TableHead className="text-right">Qty</TableHead>
                      <TableHead className="text-right">Total (Rs)</TableHead>
                      <TableHead className="text-center">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lineItems.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={7} className="text-center text-muted-foreground py-8">
                          No items added yet
                        </TableCell>
                      </TableRow>
                    ) : (
                      lineItems.map((item) => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">{item.code}</TableCell>
                          <TableCell>
                            {item.name}
                            {item.sellingMode && (
                              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-blue-100 text-blue-700">
                                {item.sellingMode === 'scoop' ? '🍦 Scoop' : '📦 Container'}
                              </span>
                            )}
                            {item.stockQty <= 0 && (
                              <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-700 border border-yellow-300">
                                ⚠️ Low Stock
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="text-muted-foreground">{item.category}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.price)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex flex-col items-end">
                              <Input
                                type="number"
                                value={item.sellingMode === 'container' ? item.quantity / (item.stockQty > 0 ? Math.ceil(item.quantity / 5) : 5) : item.quantity}
                                onChange={(e) => {
                                  const displayQty = parseInt(e.target.value);
                                  const actualQty = item.sellingMode === 'container' ? displayQty * 5 : displayQty;
                                  handleUpdateQuantity(item.id, actualQty);
                                }}
                                onFocus={(e) => e.target.select()}
                                onClick={(e) => e.currentTarget.select()}
                                min="1"
                                className="w-16 text-right"
                              />
                              {item.unitLabel && (
                                <span className="text-xs text-muted-foreground mt-1">{item.unitLabel}</span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right font-semibold">{formatCurrency(item.total)}</TableCell>
                          <TableCell className="text-center">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDeleteItem(item.id)}
                              className="text-error hover:text-error hover:bg-error/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Summary */}
              <div className="border-t pt-4 space-y-3">
                <div className="flex justify-between text-lg">
                  <span className="text-muted-foreground">Subtotal:</span>
                  <span className="font-semibold">{formatCurrency(subtotal)}</span>
                </div>

                <div className="flex items-center gap-3">
                  <Label className="flex-shrink-0">Discount:</Label>
                  <Select value={discountType} onValueChange={(v) => setDiscountType(v as "percent" | "amount")}>
                    <SelectTrigger className="w-24">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="percent">%</SelectItem>
                      <SelectItem value="amount">Rs</SelectItem>
                    </SelectContent>
                  </Select>
                  <Input
                    type="number"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onClick={(e) => e.currentTarget.select()}
                    placeholder="0"
                    className="flex-1"
                  />
                  <span className="text-muted-foreground min-w-32 text-right">
                    -{formatCurrency(discountAmount)}
                  </span>
                </div>

                <div className="flex justify-between text-2xl font-bold text-primary border-t pt-3">
                  <span>Final Total:</span>
                  <span>{formatCurrency(finalTotal)}</span>
                </div>
              </div>

              {/* Comments */}
              <div>
                <Label>Comments (Optional)</Label>
                <Textarea
                  value={comments}
                  onChange={(e) => setComments(e.target.value)}
                  placeholder="Add any notes or comments..."
                  rows={3}
                />
              </div>

              {/* Save Button */}
              <Button
                onClick={handleSaveSale}
                className="w-full bg-primary text-white font-bold shadow-lg hover:shadow-xl hover:opacity-90"
                size="lg"
                disabled={isSaving || lineItems.length === 0}
              >
                {isSaving ? "Saving..." : "Save Sale"}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Receipt Modal */}
      {lastTransaction && (
        <ReceiptModal
          open={showReceipt}
          onOpenChange={setShowReceipt}
          transaction={lastTransaction}
          givenAmount={lastGivenAmount}
        />
      )}

      {/* Approval Dialog for Petty Cash */}
      <ApprovalDialog
        open={showApprovalDialog}
        onOpenChange={setShowApprovalDialog}
        onApproved={handleApprovalGranted}
        title="Petty Cash Approval Required"
        description="Please authenticate with manager or admin credentials to approve this withdrawal."
        requiredRoles={['admin', 'super_admin', 'manager']}
      />

      <Footer />
    </div>
  );
};

export default Selling;
