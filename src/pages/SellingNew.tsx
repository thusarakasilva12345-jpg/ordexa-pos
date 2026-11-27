import { useState, useEffect } from "react";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { format, parseISO } from "date-fns";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { Bell, Wallet, Keyboard, Tag, Percent, Ticket, CheckCircle, XCircle, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useVirtualKeyboard } from "@/contexts/VirtualKeyboardContext";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { InfiniteItemGrid } from "@/components/pos/InfiniteItemGrid";
import { CartPanel, CartItem, PaymentData } from "@/components/pos/CartPanel";
import { ItemSearchResult } from "@/lib/itemsApi";
import { createSaleOfflineFirst, formatLocalId } from "@/lib/offlineSalesApi";
import { toast } from "@/hooks/use-toast";
import { ReceiptModal } from "@/components/pos/ReceiptModal";
import { TxnDetail } from "@/types/pos";
import { createOrFindCustomer } from "@/lib/customerApi";
import { getExpiringItems, ExpiringItem } from "@/lib/batchApi";
import { getLowStockItems } from "@/lib/inventoryApi";
import { Link } from "react-router-dom";
import { useHeldBills } from "@/hooks/useHeldBills";
import { createTransaction, verifyPassword, getActiveUsers } from "@/lib/api";
import { ApprovalDialog } from "@/components/ApprovalDialog";
import { SyncStatusIndicator } from "@/components/pos/SyncStatusIndicator";
import { CashRegisterButton } from "@/components/pos/CashRegisterButton";
import { validateVoucher, redeemVoucher, type Voucher } from "@/lib/voucherApi";
import { Textarea } from "@/components/ui/textarea";
import { updateItemStock } from "@/lib/db/itemsCache";

interface LowStockItem {
  item_id: string | number;
  item_code: string;
  item_name: string;
  current_stock: number | string;
  reorder_level?: number;
  unit: string;
  category_name?: string;
}

interface AppliedVoucher {
  voucher: Voucher;
  discountAmount: number;
}

const SellingNew = () => {
  const { currentTheme } = useTheme();
  const { user } = useAuth();
  const [cart, setCart] = useState<CartItem[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [lastTransaction, setLastTransaction] = useState<TxnDetail | null>(null);
  const [lastGivenAmount, setLastGivenAmount] = useState<number | undefined>(undefined);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Use global virtual keyboard context
  const { isKeyboardEnabled, setIsKeyboardEnabled, isKeyboardVisible } = useVirtualKeyboard();
  const [discountType, setDiscountType] = useState<"percent" | "amount">("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [lastModifiedItemId, setLastModifiedItemId] = useState<string | null>(null);
  const [managerDiscountReason, setManagerDiscountReason] = useState("");
  const [appliedVouchers, setAppliedVouchers] = useState<AppliedVoucher[]>([]);
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);

  // Voucher & Discount State
  const [voucherCode, setVoucherCode] = useState("");
  const [isValidatingVoucher, setIsValidatingVoucher] = useState(false);
  const [managerDiscountValue, setManagerDiscountValue] = useState("");
  const [managerDiscountType, setManagerDiscountType] = useState<"percent" | "amount">("percent");
  const [showManagerApprovalDialog, setShowManagerApprovalDialog] = useState(false);
  const [pendingManagerDiscount, setPendingManagerDiscount] = useState<{
    type: "percent" | "amount";
    value: string;
    reason: string;
  } | null>(null);

  // Petty Cash state
  const [pettyCashDialogOpen, setPettyCashDialogOpen] = useState(false);
  const [pettyCashAmount, setPettyCashAmount] = useState("");
  const [pettyCashReason, setPettyCashReason] = useState("");
  const [isSubmittingPettyCash, setIsSubmittingPettyCash] = useState(false);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [pendingPettyCash, setPendingPettyCash] = useState<{ amount: number, reason: string } | null>(null);

  // Cash Transfer Modal State
  const [cashTransferDialogOpen, setCashTransferDialogOpen] = useState(false);
  const [transferAmount, setTransferAmount] = useState("");
  const [transferNotes, setTransferNotes] = useState("");
  const [isSubmittingTransfer, setIsSubmittingTransfer] = useState(false);
  const [availableUsers, setAvailableUsers] = useState<{ id: string; full_name: string }[]>([]);
  const [selectedTransferUser, setSelectedTransferUser] = useState<string>("");
  const [showIssuerAuthDialog, setShowIssuerAuthDialog] = useState(false);
  const [issuerPassword, setIssuerPassword] = useState("");
  const [isVerifyingIssuer, setIsVerifyingIssuer] = useState(false);

  // ... (existing state)




  const [expiringItems, setExpiringItems] = useState<ExpiringItem[]>([]);
  const [lowStockItems, setLowStockItems] = useState<LowStockItem[]>([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [lastStockUpdate, setLastStockUpdate] = useState<Record<string, number> | undefined>(undefined);

  // Hold bill functionality
  const { heldBills, holdBill, resumeBill, removeHeldBill } = useHeldBills();

  // Handle holding the current bill
  const handleHoldBill = (label?: string) => {
    if (cart.length === 0) return;

    const heldBill = holdBill(cart, label);
    setCart([]);

    toast({
      title: "📋 Bill Held",
      description: `"${heldBill.label}" saved with ${heldBill.items.length} items`,
    });
  };

  // Handle resuming a held bill
  const handleResumeBill = (id: string) => {
    const bill = resumeBill(id);
    if (bill) {
      setCart(bill.items);

      toast({
        title: "▶️ Bill Resumed",
        description: `"${bill.label}" loaded with ${bill.items.length} items`,
      });
    }
  };

  // Handle deleting a held bill
  const handleDeleteHeldBill = (id: string) => {
    const bill = heldBills.find(b => b.id === id);
    removeHeldBill(id);

    if (bill) {
      toast({
        title: "🗑️ Bill Deleted",
        description: `"${bill.label}" has been removed`,
        variant: "destructive",
      });
    }
  };

  // Listen for sidebar collapse events
  useEffect(() => {
    const handleSidebarChange = (e: CustomEvent) => {
      setSidebarCollapsed(e.detail.isCollapsed);
    };

    window.addEventListener('sidebar-collapse-change', handleSidebarChange as EventListener);

    return () => {
      window.removeEventListener('sidebar-collapse-change', handleSidebarChange as EventListener);
    };
  }, []);

  // Load notifications
  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  // Fetch active users for transfer
  useEffect(() => {
    const fetchUsers = async () => {
      try {
        const users = await getActiveUsers();
        // Filter out current user? No, maybe I want to transfer to myself (as a test) or another manager.
        // Actually, usually you transfer to SOMEONE ELSE.
        // But for now, show all.
        setAvailableUsers(users);
      } catch (error) {
        console.error("Failed to fetch users", error);
      }
    };
    fetchUsers();
  }, []);

  const loadNotifications = async () => {
    try {
      const [expiring, lowStock] = await Promise.all([
        getExpiringItems(7),
        getLowStockItems()
      ]);

      setExpiringItems(expiring);
      setLowStockItems(lowStock);

      const expiryCount = expiring.reduce((sum, item) => {
        return sum + item.batches.filter(b =>
          b.status === 'expired' || b.status === 'critical' || b.status === 'warning'
        ).length;
      }, 0);

      setNotificationCount(expiryCount + lowStock.length);
    } catch (error) {
      console.error('Failed to load notifications:', error);
    }
  };

  const getExpiryAlerts = () => {
    const alerts: any[] = [];

    expiringItems.forEach(item => {
      item.batches
        .filter(b => b.status === 'expired' || b.status === 'critical' || b.status === 'warning')
        .forEach(batch => {
          alerts.push({
            id: `expiry-${batch.batch_id}`,
            type: batch.status,
            itemName: item.item_name,
            itemCode: item.item_code,
            batchNo: batch.batch_code,
            expiryDate: batch.expiry_date,
            quantity: batch.quantity_remaining,
            unit: item.unit,
            category: item.category_name,
            link: '/batches/expiry'
          });
        });
    });

    return alerts;
  };

  const getLowStockAlerts = () => {
    return lowStockItems.map(item => ({
      id: `stock-${item.item_id}`,
      type: 'low-stock',
      itemName: item.item_name,
      itemCode: item.item_code,
      currentStock: item.current_stock,
      reorderLevel: item.reorder_level,
      unit: item.unit,
      category: item.category_name,
      link: '/inventory/edit-stock?filter=low-stock'
    }));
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

  // Voucher validation handler
  const handleValidateVoucher = async () => {
    if (!voucherCode.trim()) {
      toast({
        title: "Enter Voucher Code",
        description: "Please enter a voucher code to validate",
        variant: "destructive"
      });
      return;
    }

    // Check if voucher is already applied
    const alreadyApplied = appliedVouchers.some(v => v.voucher.voucher_code.toLowerCase() === voucherCode.toLowerCase());
    if (alreadyApplied) {
      toast({
        title: "Already Applied",
        description: "This voucher has already been applied to the bill",
        variant: "destructive"
      });
      return;
    }

    const subtotal = cart.reduce((sum, item) => sum + item.total, 0);

    // Calculate remaining total after existing voucher discounts
    const existingVoucherDiscounts = appliedVouchers.reduce((sum, v) => sum + v.discountAmount, 0);
    const remainingTotal = subtotal - existingVoucherDiscounts;

    if (subtotal === 0) {
      toast({
        title: "Empty Cart",
        description: "Please add items to cart first",
        variant: "destructive"
      });
      return;
    }

    if (remainingTotal <= 0) {
      toast({
        title: "Bill Already Fully Discounted",
        description: "No remaining amount to apply voucher to",
        variant: "destructive"
      });
      return;
    }

    setIsValidatingVoucher(true);
    try {
      const result = await validateVoucher(voucherCode.toUpperCase(), remainingTotal);

      if (result.valid && result.voucher) {
        // Add voucher to the list
        setAppliedVouchers(prev => [
          ...prev,
          { voucher: result.voucher!, discountAmount: result.discount_amount || 0 }
        ]);

        toast({
          title: "✅ Voucher Applied!",
          description: `${result.voucher.voucher_code} - ${result.voucher.voucher_type === 'percentage' ? `${result.voucher.value}% OFF` : `Rs. ${result.voucher.value} OFF`}`,
        });

        setVoucherCode("");
      } else {
        toast({
          title: "Invalid Voucher",
          description: result.message || "Voucher is not valid",
          variant: "destructive"
        });
      }
    } catch (error: any) {
      toast({
        title: "Validation Failed",
        description: error.message || "Failed to validate voucher",
        variant: "destructive"
      });
    } finally {
      setIsValidatingVoucher(false);
    }
  };

  // Manager discount handler
  const handleApplyManagerDiscount = () => {
    if (!managerDiscountValue || parseFloat(managerDiscountValue) <= 0) {
      toast({
        title: "Invalid Discount",
        description: "Please enter a valid discount value",
        variant: "destructive"
      });
      return;
    }

    if (!managerDiscountReason.trim()) {
      toast({
        title: "Reason Required",
        description: "Please provide a reason for the discount",
        variant: "destructive"
      });
      return;
    }

    const userRole = user?.role?.toLowerCase() || '';
    const isManagerOrAdmin = ['admin', 'manager', 'super_admin'].includes(userRole);

    if (isManagerOrAdmin) {
      // Manager/admin can apply directly
      applyManagerDiscount(managerDiscountType, parseFloat(managerDiscountValue), managerDiscountReason);
    } else {
      // Cashier needs approval
      setPendingManagerDiscount({
        type: managerDiscountType,
        value: managerDiscountValue,
        reason: managerDiscountReason
      });
      setShowManagerApprovalDialog(true);
    }
  };




  const applyManagerDiscount = (type: "percent" | "amount", value: number, reason: string) => {
    setDiscountType(type);
    setDiscountValue(value.toString());

    toast({
      title: "🏷️ Bill Discount Applied",
      description: `${type === 'percent' ? `${value}%` : `Rs. ${value}`} discount - ${reason}`,
    });

    setDiscountDialogOpen(false);
    setManagerDiscountValue("");
    setManagerDiscountReason("");
    setShowManagerApprovalDialog(false);
    setPendingManagerDiscount(null);
  };

  const handleManagerDiscountApproval = (approverUsername: string, approverPassword: string) => {
    if (pendingManagerDiscount) {
      // In a real scenario, you'd verify the approver credentials here
      applyManagerDiscount(
        pendingManagerDiscount.type,
        parseFloat(pendingManagerDiscount.value),
        pendingManagerDiscount.reason
      );
    }
  };

  // Handle Cash Transfer (Issue Float)
  // Handle Cash Transfer (Issue Float)
  const handleInitiateTransfer = () => {
    if (!transferAmount || parseFloat(transferAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount",
        variant: "destructive"
      });
      return;
    }

    if (!selectedTransferUser) {
      toast({
        title: "Select User",
        description: "Please select who you are issuing this float to",
        variant: "destructive"
      });
      return;
    }

    // Open Auth Dialog
    setShowIssuerAuthDialog(true);
    setIssuerPassword("");
  };

  const handleIssuerAuthAndCreateDetails = async () => {
    if (!issuerPassword) {
      toast({ title: "Password Required", description: "Please enter your password", variant: "destructive" });
      return;
    }

    setIsVerifyingIssuer(true);
    try {
      // 1. Verify Password
      await verifyPassword(issuerPassword);

      // 2. Create Transaction
      setIsSubmittingTransfer(true);
      await createTransaction({
        type: "Transfer",
        paymentMethod: "Cash",
        amount: parseFloat(transferAmount),
        notes: transferNotes || "Manager Float",
        dateTimeISO: new Date().toISOString(),
        transferToUserId: selectedTransferUser
      } as any);

      toast({
        title: "Success",
        description: `Cash Transfer of Rs. ${parseFloat(transferAmount).toLocaleString()} issued successfully`
      });

      // Reset
      setTransferAmount("");
      setTransferNotes("");
      setSelectedTransferUser("");
      setCashTransferDialogOpen(false);
      setShowIssuerAuthDialog(false);

    } catch (error: any) {
      console.error(error);
      toast({
        title: "Verification/Transfer Failed",
        description: error.message || "Failed to process transfer",
        variant: "destructive"
      });
    } finally {
      setIsVerifyingIssuer(false);
      setIsSubmittingTransfer(false);
    }
  };



  // Remove a specific voucher
  const removeVoucher = (voucherCode: string) => {
    setAppliedVouchers(prev => prev.filter(v => v.voucher.voucher_code !== voucherCode));
    toast({
      title: "Voucher Removed",
      description: `Voucher ${voucherCode} has been removed`,
    });
  };

  // Remove all discounts (vouchers and bill discount)
  const removeAllDiscounts = () => {
    setAppliedVouchers([]);
    setDiscountType("percent");
    setDiscountValue("");
    toast({
      title: "All Discounts Removed",
      description: "All vouchers and discounts have been cleared",
    });
  };

  // Handle item click from grid - add to cart or increment quantity
  const handleItemClick = (item: ItemSearchResult, customQuantity?: number) => {
    const qtyToAdd = customQuantity || 1;
    const canSellOverStock = user?.settings?.allowSellingOverStock;

    // Check if item is already in cart
    const existingIndex = cart.findIndex(
      ci => ci.item.itemId === item.itemId && !ci.sellingMode
    );

    if (existingIndex >= 0) {
      // Item exists - check if we can increment quantity
      const currentCartQty = cart[existingIndex].quantity;
      const availableStock = item.currentStock;

      if (!canSellOverStock && currentCartQty + qtyToAdd > availableStock) {
        toast({
          title: "Stock Limit Reached",
          description: `Only ${availableStock} ${item.unit} available in stock`,
          variant: "destructive",
        });
        return;
      }

      // Item exists - increment quantity
      const updated = [...cart];
      const newQuantity = updated[existingIndex].quantity + qtyToAdd;
      updated[existingIndex] = {
        ...updated[existingIndex],
        quantity: newQuantity,
        total: Number(updated[existingIndex].discountedPrice) * newQuantity,
      };
      setCart(updated);

      // Highlight the modified item and scroll to it
      setLastModifiedItemId(updated[existingIndex].id);
      // Clear highlight after 2 seconds
      setTimeout(() => setLastModifiedItemId(null), 2000);

      toast({
        title: "Quantity Updated",
        description: `${item.itemName} - Qty: ${updated[existingIndex].quantity}`,
      });
    } else {
      // Check if item has stock before adding (if overstock not allowed)
      if (!canSellOverStock) {
        if (item.currentStock < qtyToAdd) {
          toast({
            title: "Insufficient Stock",
            description: `Only ${item.currentStock} ${item.unit} available in stock`,
            variant: "destructive",
          });
          return;
        }

        if (item.currentStock <= 0) {
          toast({
            title: "Out of Stock",
            description: `${item.itemName} is currently out of stock`,
            variant: "destructive",
          });
          return;
        }
      }

      // New item - add to cart
      // Handle dual-mode items (ice cream)
      if (item.canSellByScoop && item.canSellDirect) {
        // Default to scoop mode
        const originalPrice = Number(item.scoopPrice || item.sellingPrice || 0);
        const discountPercent = item.hasActiveDiscount ? (item.discountPercent || 0) : 0;
        const discountedPrice = item.hasActiveDiscount && item.discountedPrice
          ? item.discountedPrice
          : originalPrice;

        const newItem: CartItem = {
          id: `${item.itemId}-scoop-${Date.now()}`,
          item,
          quantity: qtyToAdd,
          price: originalPrice,
          discountPercent: discountPercent,
          discountedPrice: discountedPrice,
          discountReason: item.discountReason,
          sellingMode: 'scoop',
          total: discountedPrice * qtyToAdd,
        };
        setCart([...cart, newItem]);
      } else {
        const originalPrice = Number(item.sellingPrice || 0);
        const discountPercent = item.hasActiveDiscount ? (item.discountPercent || 0) : 0;
        const discountedPrice = item.hasActiveDiscount && item.discountedPrice
          ? item.discountedPrice
          : originalPrice;

        const newItem: CartItem = {
          id: `${item.itemId}-${Date.now()}`,
          item,
          quantity: qtyToAdd,
          price: originalPrice,
          discountPercent: discountPercent,
          discountedPrice: discountedPrice,
          discountReason: item.discountReason,
          total: discountedPrice * qtyToAdd,
        };
        setCart([...cart, newItem]);
      }

      // Show toast with discount info if applicable
      if (item.hasActiveDiscount && item.discountPercent) {
        toast({
          title: "🏷️ Item Added with Discount!",
          description: `${item.itemName} - ${item.discountPercent}% OFF (${item.discountReason || 'Special Offer'})`,
        });
      } else {
        toast({
          title: "Item Added",
          description: `${qtyToAdd} x ${item.itemName} added to cart`,
        });
      }
    }
  };

  // Update item quantity
  const handleUpdateQuantity = (id: string, quantity: number) => {
    // Find the cart item to check stock
    const cartItem = cart.find(item => item.id === id);
    if (!cartItem) return;

    const canSellOverStock = user?.settings?.allowSellingOverStock;
    const availableStock = cartItem.item.currentStock;

    // Check if requested quantity exceeds available stock (if overstock not allowed)
    if (!canSellOverStock && quantity > availableStock) {
      toast({
        title: "Stock Limit Exceeded",
        description: `Only ${availableStock} ${cartItem.item.unit} available in stock`,
        variant: "destructive",
      });
      return;
    }

    setCart(cart.map(item =>
      item.id === id
        ? { ...item, quantity, total: Number(item.discountedPrice) * quantity }
        : item
    ));
  };

  // Remove item from cart
  const handleRemoveItem = (id: string) => {
    const item = cart.find(i => i.id === id);
    setCart(cart.filter(i => i.id !== id));

    if (item) {
      toast({
        title: "Item Removed",
        description: `${item.item.itemName} removed from cart`,
      });
    }
  };

  // Clear entire cart
  const handleClearCart = () => {
    setCart([]);
    setAppliedVouchers([]); // Also clear vouchers when cart is cleared
    setDiscountValue("");
    setDiscountType("percent");
    toast({
      title: "Cart Cleared",
      description: "All items and discounts removed",
    });
  };

  // Save sale
  const handleSaveSale = async (paymentData: PaymentData) => {
    if (cart.length === 0) {
      toast({
        title: "Empty Cart",
        description: "Please add items to cart",
        variant: "destructive",
      });
      return;
    }

    // Validate payment method specific requirements
    if (paymentData.paymentMethod === "Cash") {
      const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
      // Include both voucher discounts and bill discount
      const voucherDiscounts = appliedVouchers.reduce((sum, v) => sum + v.discountAmount, 0);
      const billDiscount = discountType === "percent"
        ? (subtotal * (parseFloat(discountValue || "0") || 0)) / 100
        : (parseFloat(discountValue || "0") || 0);
      const totalDiscount = voucherDiscounts + billDiscount;
      const finalTotal = Math.max(0, subtotal - totalDiscount);
      const balance = (parseFloat(paymentData.givenAmount || "0") || 0) - finalTotal;

      if (balance < 0) {
        toast({
          title: "Insufficient Payment",
          description: "Given amount is less than total",
          variant: "destructive",
        });
        return;
      }
    }

    if (paymentData.paymentMethod === "Card" && !paymentData.cardTransactionNo) {
      toast({
        title: "Card Transaction Required",
        description: "Please enter card transaction number",
        variant: "destructive",
      });
      return;
    }

    if (paymentData.paymentMethod === "QR" && !paymentData.qrReference) {
      toast({
        title: "QR Reference Required",
        description: "Please enter QR reference",
        variant: "destructive",
      });
      return;
    }

    if (paymentData.paymentMethod === "Cheque" && (!paymentData.chequeBank || !paymentData.chequeNo || !paymentData.chequeDate)) {
      toast({
        title: "Cheque Details Required",
        description: "Please enter all cheque details",
        variant: "destructive",
      });
      return;
    }

    if (paymentData.paymentMethod === "Credit" && !paymentData.customerName) {
      toast({
        title: "Customer Name Required",
        description: "Customer name is required for credit sales",
        variant: "destructive",
      });
      return;
    }

    setIsSaving(true);

    try {
      // Create or find customer if provided
      let customerId: string | undefined;
      if (paymentData.customerName || paymentData.customerPhone) {
        const customerResult = await createOrFindCustomer({
          name: paymentData.customerName || "",
          phone: paymentData.customerPhone || "",
          notes: paymentData.customerNotes || "",
        });
        customerId = customerResult.id;
      }

      // Prepare sale payload
      const voucherDiscountTotal = appliedVouchers.reduce((sum, v) => sum + v.discountAmount, 0);
      const salePayload = {
        customer_id: customerId,
        customer_name: paymentData.customerName,
        customer_phone: paymentData.customerPhone,
        payment_method: paymentData.paymentMethod as any,
        given_amount: paymentData.paymentMethod === "Cash" ? parseFloat(paymentData.givenAmount || "0") : undefined,
        card_txn_no: paymentData.cardTransactionNo,
        qr_ref: paymentData.qrReference,
        cheque_no: paymentData.chequeNo,
        cheque_bank: paymentData.chequeBank,
        cheque_date: paymentData.chequeDate,
        discount_type: discountValue ? discountType : undefined,
        discount_value: discountValue ? parseFloat(discountValue) : undefined,
        // Voucher information
        voucher_codes: appliedVouchers.length > 0 ? appliedVouchers.map(v => v.voucher.voucher_code).join(', ') : undefined,
        voucher_discount: voucherDiscountTotal > 0 ? voucherDiscountTotal : undefined,
        notes: appliedVouchers.length > 0
          ? `${paymentData.comments || ''} [Vouchers: ${appliedVouchers.map(v => `${v.voucher.voucher_code} (-Rs.${v.discountAmount})`).join(', ')}]`.trim()
          : paymentData.comments,
        items: cart.map(item => ({
          item_id: item.item.itemId,
          item_code: item.item.itemCode,
          item_name: item.item.itemName,
          category_name: item.item.categoryName,
          unit: item.sellingMode === 'scoop' ? 'scoop' : item.sellingMode === 'container' ? 'container' : item.item.unit,
          unit_price: item.price,
          quantity: item.quantity,
          line_total: item.total,
        })),
      };

      console.log('💰 Saving sale:', salePayload);

      // Save sale using offline-first approach
      const result = await createSaleOfflineFirst(salePayload);

      console.log('✅ Sale result:', result);

      // Calculate final total for receipt
      const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
      // Include voucher discounts
      const voucherDiscounts = appliedVouchers.reduce((sum, v) => sum + v.discountAmount, 0);
      const billDiscount = discountType === "percent"
        ? (subtotal * (parseFloat(discountValue || "0") || 0)) / 100
        : (parseFloat(discountValue || "0") || 0);
      const totalDiscount = voucherDiscounts + billDiscount;
      const finalTotal = Math.max(0, subtotal - totalDiscount);

      // Create transaction for receipt
      // Use server code if available, otherwise use formatted local ID
      const displayCode = result.serverCode || formatLocalId(result.localId || '');
      const transaction: TxnDetail = {
        id: result.serverId || result.localId || '',
        code: displayCode,
        type: 'Selling',
        dateTimeISO: new Date().toISOString(),
        paymentMethod: paymentData.paymentMethod as any,
        amount: finalTotal,
        items: cart.map(item => ({
          itemId: item.item.itemId,
          itemCode: item.item.itemCode,
          itemName: item.item.itemName,
          categoryName: item.item.categoryName,
          unitPriceOrCost: item.price,
          qty: item.quantity,
          lineTotal: item.total,
          unit: item.sellingMode === 'scoop' ? 'scoop' : item.sellingMode === 'container' ? 'container' : item.item.unit,
        })),
        invoiceDiscount: discountValue ? {
          type: discountType === 'percent' ? '%' : 'Rs',
          value: parseFloat(discountValue),
        } : undefined,
        customer: paymentData.customerName ? {
          name: paymentData.customerName,
          phone: paymentData.customerPhone,
        } : undefined,
        cardTxnNo: paymentData.cardTransactionNo,
        qrRef: paymentData.qrReference,
        cheque: paymentData.chequeNo ? {
          bank: paymentData.chequeBank!,
          no: paymentData.chequeNo,
          dueDateISO: paymentData.chequeDate!,
        } : undefined,
        notes: paymentData.comments,
      };

      setLastTransaction(transaction);
      setLastGivenAmount(paymentData.paymentMethod === "Cash" ? parseFloat(paymentData.givenAmount || "0") : undefined);
      setShowReceipt(true);

      // Store vouchers before clearing (React state updates are async)
      const vouchersToRedeem = [...appliedVouchers];

      // ⭐ Update cached stock locally for instant UI feedback
      // This ensures the InfiniteItemGrid shows updated stock immediately
      const stockUpdates: Record<string, number> = {};

      for (const cartItem of cart) {
        const currentStock = Number(cartItem.item.currentStock || 0);
        const newStock = currentStock - cartItem.quantity;
        stockUpdates[cartItem.item.itemId] = newStock;

        try {
          await updateItemStock(cartItem.item.itemId, newStock);
          console.log(`📦 Cache updated: ${cartItem.item.itemName} stock ${currentStock} → ${newStock}`);
        } catch (err) {
          console.warn(`Failed to update cache for ${cartItem.item.itemName}:`, err);
        }
      }
      setLastStockUpdate(stockUpdates);

      // Clear cart and discounts first
      setCart([]);
      setAppliedVouchers([]);
      setDiscountValue("");
      setDiscountType("percent");

      // Redeem applied vouchers (mark as used in backend)
      const transactionId = result.serverId || result.localId || '';
      for (const appliedVoucher of vouchersToRedeem) {
        try {
          await redeemVoucher(
            appliedVoucher.voucher.voucher_code,
            transactionId,
            appliedVoucher.discountAmount
          );
          console.log(`✅ Voucher ${appliedVoucher.voucher.voucher_code} redeemed successfully`);
        } catch (error: any) {
          console.error(`❌ Failed to redeem voucher ${appliedVoucher.voucher.voucher_code}:`, error);
          toast({
            title: "Voucher Redemption Warning",
            description: `Voucher ${appliedVoucher.voucher.voucher_code} couldn't be marked as used: ${error.message}`,
            variant: "destructive"
          });
        }
      }

      // Show appropriate toast based on sync status
      if (result.pendingSync) {
        toast({
          title: "📴 Sale Saved Offline",
          description: `Transaction ${displayCode} saved locally. Will sync when online.`,
        });
      } else {
        toast({
          title: "Sale Completed! 🎉",
          description: `Transaction ${displayCode} saved successfully`,
        });
      }

    } catch (error: any) {
      console.error('❌ Error saving sale:', error);
      toast({
        title: "Save Failed",
        description: error.message || "Failed to save sale",
        variant: "destructive",
      });
    } finally {
      setIsSaving(false);
    }
  };

  const expiryAlerts = getExpiryAlerts();
  const lowStockAlerts = getLowStockAlerts();

  return (
    <div className="h-screen flex flex-col">
      {/* Combined Header - Centered Title + Notifications */}
      <div
        className="px-6 py-3 shadow-sm text-white flex-shrink-0 flex items-center justify-center relative"
        style={{ background: currentTheme.colors.gradientCSS }}
      >
        {/* Left - Title */}
        <h1 className="text-2xl font-bold tracking-wide pr-16">Selling</h1>

        {/* Right - Actions & Notifications */}
        <div className="absolute right-6 flex items-center gap-2">
          {/* Discounts Button */}
          <Dialog open={discountDialogOpen} onOpenChange={setDiscountDialogOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className={cn(
                  "h-16 w-16 text-white hover:bg-white/10 rounded-full relative",
                  (appliedVouchers.length > 0 || (discountValue && parseFloat(discountValue) > 0)) && "bg-green-500/30 ring-2 ring-green-400"
                )}
                title="Bill Discounts"
              >
                <Tag className="h-8 w-8" />
                {(appliedVouchers.length > 0 || (discountValue && parseFloat(discountValue) > 0)) && (
                  <Badge className="absolute -top-1 -right-1 h-6 w-6 p-0 bg-green-500 text-white text-xs flex items-center justify-center font-bold">
                    {appliedVouchers.length > 0 ? appliedVouchers.length : "✓"}
                  </Badge>
                )}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md max-h-[85vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2 text-xl">
                  <Tag className="w-5 h-5 text-violet-500" />
                  Bill Discounts
                </DialogTitle>
              </DialogHeader>

              {/* Currently Applied Vouchers */}
              {appliedVouchers.length > 0 && (
                <div className="space-y-2 mb-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-semibold text-green-700 dark:text-green-300 flex items-center gap-2">
                      <CheckCircle className="w-4 h-4" />
                      Applied Vouchers ({appliedVouchers.length})
                    </p>
                    {appliedVouchers.length > 1 && (
                      <Button variant="ghost" size="sm" onClick={removeAllDiscounts} className="text-red-500 hover:text-red-700 h-7 px-2 text-xs">
                        Remove All
                      </Button>
                    )}
                  </div>
                  <div className="space-y-2">
                    {appliedVouchers.map((item) => (
                      <div
                        key={item.voucher.voucher_code}
                        className="bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 rounded-lg p-3 flex items-center justify-between"
                      >
                        <div className="flex-1">
                          <p className="font-mono font-semibold text-green-700 dark:text-green-300 text-sm">
                            {item.voucher.voucher_code}
                          </p>
                          <p className="text-xs text-green-600 dark:text-green-400">
                            {item.voucher.voucher_type === 'percentage'
                              ? `${item.voucher.value}% OFF`
                              : `Rs. ${item.discountAmount.toFixed(2)} OFF`
                            }
                          </p>
                        </div>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removeVoucher(item.voucher.voucher_code)}
                          className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-100"
                        >
                          <XCircle className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                  <div className="bg-green-100 dark:bg-green-900 rounded-lg p-2 text-center">
                    <p className="text-sm font-bold text-green-800 dark:text-green-200">
                      Total Voucher Savings: Rs. {appliedVouchers.reduce((sum, v) => sum + v.discountAmount, 0).toFixed(2)}
                    </p>
                  </div>
                </div>
              )}

              {/* Manager Bill Discount Status */}
              {discountValue && parseFloat(discountValue) > 0 && (
                <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-amber-700 dark:text-amber-300 flex items-center gap-2 text-sm">
                        <Percent className="w-4 h-4" />
                        Bill Discount Applied
                      </p>
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        {discountType === 'percent' ? `${discountValue}%` : `Rs. ${discountValue}`}
                      </p>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { setDiscountValue(""); setDiscountType("percent"); }}
                      className="h-8 w-8 p-0 text-red-500 hover:text-red-700 hover:bg-red-100"
                    >
                      <XCircle className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              )}

              <Tabs defaultValue="voucher" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="voucher" className="flex items-center gap-2">
                    <Ticket className="w-4 h-4" />
                    Voucher
                  </TabsTrigger>
                  <TabsTrigger value="manager" className="flex items-center gap-2">
                    <Percent className="w-4 h-4" />
                    Bill Discount
                  </TabsTrigger>
                </TabsList>

                {/* Voucher Tab */}
                <TabsContent value="voucher" className="space-y-4 mt-4">
                  <div className="space-y-2">
                    <Label htmlFor="voucher_code">Enter or Scan Voucher Code</Label>
                    <div className="flex gap-2">
                      <Input
                        id="voucher_code"
                        value={voucherCode}
                        onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                        placeholder="e.g., VCH-XXXX-XXXX"
                        className="font-mono h-12 text-lg"
                        onKeyDown={(e) => e.key === 'Enter' && handleValidateVoucher()}
                      />
                      <Button
                        onClick={handleValidateVoucher}
                        disabled={isValidatingVoucher}
                        className="h-12 px-6 bg-violet-600 hover:bg-violet-700"
                      >
                        {isValidatingVoucher ? "..." : "Apply"}
                      </Button>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Scan the voucher barcode or enter the code manually
                    </p>
                  </div>
                </TabsContent>

                {/* Manager Discount Tab */}
                <TabsContent value="manager" className="space-y-4 mt-4">
                  <div className="bg-amber-50 dark:bg-amber-950 border border-amber-200 dark:border-amber-800 rounded-lg p-3 mb-4">
                    <p className="text-sm text-amber-700 dark:text-amber-300">
                      ⚠️ Bill discounts require manager/admin approval for cashiers
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label>Discount Type</Label>
                      <Select
                        value={managerDiscountType}
                        onValueChange={(v: "percent" | "amount") => setManagerDiscountType(v)}
                      >
                        <SelectTrigger className="h-11">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="percent">Percentage (%)</SelectItem>
                          <SelectItem value="amount">Amount (Rs)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="discount_value">
                        {managerDiscountType === 'percent' ? 'Discount %' : 'Amount (Rs)'}
                      </Label>
                      <Input
                        id="discount_value"
                        type="number"
                        value={managerDiscountValue}
                        onChange={(e) => setManagerDiscountValue(e.target.value)}
                        placeholder={managerDiscountType === 'percent' ? "e.g., 10" : "e.g., 500"}
                        className="h-11"
                        min={0}
                        max={managerDiscountType === 'percent' ? 100 : undefined}
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="discount_reason">Reason *</Label>
                    <Textarea
                      id="discount_reason"
                      value={managerDiscountReason}
                      onChange={(e) => setManagerDiscountReason(e.target.value)}
                      placeholder="e.g., Loyal customer, Damaged packaging, Promotion..."
                      rows={2}
                    />
                  </div>

                  <Button
                    onClick={handleApplyManagerDiscount}
                    className="w-full h-12 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-600 hover:to-orange-700"
                  >
                    Apply Bill Discount
                  </Button>
                </TabsContent>
              </Tabs>
            </DialogContent>
          </Dialog>

          {/* Keyboard Toggle */}
          <Button
            variant="ghost"
            size="icon"
            className={cn(
              "h-16 w-16 text-white hover:bg-white/10 rounded-full",
              isKeyboardEnabled && "bg-white/20 ring-2 ring-white/50"
            )}
            onClick={() => setIsKeyboardEnabled(!isKeyboardEnabled)}
            title={isKeyboardEnabled ? "Disable Virtual Keyboard" : "Enable Virtual Keyboard"}
          >
            <Keyboard className="h-8 w-8" />
          </Button>

          {/* Sync Status Indicator */}
          <SyncStatusIndicator />

          {/* Cash Register Button */}
          <CashRegisterButton showHistory={false} />

          {/* Cash Transfer Button with Dialog */}
          <Dialog open={cashTransferDialogOpen} onOpenChange={setCashTransferDialogOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-16 w-16 text-white hover:bg-white/10 rounded-full"
                title="Cash Transfer / Issue Float"
              >
                <ArrowRightLeft className="h-8 w-8" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Issue Cash Transfer (Float)</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="transferUser">Issue To</Label>
                  <Select value={selectedTransferUser} onValueChange={setSelectedTransferUser}>
                    <SelectTrigger id="transferUser">
                      <SelectValue placeholder="Select Manager/Staff" />
                    </SelectTrigger>
                    <SelectContent>
                      {availableUsers.map(u => (
                        <SelectItem key={u.id} value={u.id}>{u.full_name}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="transferAmount">Amount (Rs)</Label>
                  <Input
                    id="transferAmount"
                    type="number"
                    value={transferAmount}
                    onChange={(e) => setTransferAmount(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="transferNotes">Notes / Reference</Label>
                  <Input
                    id="transferNotes"
                    value={transferNotes}
                    onChange={(e) => setTransferNotes(e.target.value)}
                    placeholder="e.g. Weekly Manager Float"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setCashTransferDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleInitiateTransfer}>Issue Transfer</Button>
              </div>
            </DialogContent>
          </Dialog>

          {/* Issuer Authentication Dialog */}
          <Dialog open={showIssuerAuthDialog} onOpenChange={setShowIssuerAuthDialog}>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Verify Identity</DialogTitle>
                <DialogDescription>
                  Please enter your password to confirm this transfer.
                  <br />
                  <span className="font-semibold text-foreground mt-2 block">
                    Issuing Rs. {parseFloat(transferAmount || "0").toLocaleString()} to {availableUsers.find(u => u.id === selectedTransferUser)?.full_name}
                  </span>
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4 py-4">
                <div className="space-y-2">
                  <Label htmlFor="issuer-password">Your Password</Label>
                  <Input
                    id="issuer-password"
                    type="password"
                    placeholder="Enter your password"
                    value={issuerPassword}
                    onChange={(e) => setIssuerPassword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleIssuerAuthAndCreateDetails()}
                  />
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setShowIssuerAuthDialog(false)}>Cancel</Button>
                <Button onClick={handleIssuerAuthAndCreateDetails} disabled={isVerifyingIssuer}>
                  {isVerifyingIssuer ? "Verifying..." : "Confirm & Issue"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>

          {/* Petty Cash Button */}
          <Dialog open={pettyCashDialogOpen} onOpenChange={setPettyCashDialogOpen}>
            <DialogTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-16 w-16 text-white hover:bg-white/10 rounded-full relative"
                title="Petty Cash"
              >
                <Wallet className="h-8 w-8" />
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Petty Cash Withdrawal</DialogTitle>
              </DialogHeader>
              <div className="grid gap-4 py-4">
                <div className="grid gap-2">
                  <Label htmlFor="amount">Amount (Rs)</Label>
                  <Input
                    id="amount"
                    type="number"
                    value={pettyCashAmount}
                    onChange={(e) => setPettyCashAmount(e.target.value)}
                    placeholder="0.00"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="reason">Reason</Label>
                  <Input
                    id="reason"
                    value={pettyCashReason}
                    onChange={(e) => setPettyCashReason(e.target.value)}
                    placeholder="e.g., Tea for staff"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setPettyCashDialogOpen(false)}>Cancel</Button>
                <Button onClick={handlePettyCashWithdraw} disabled={isSubmittingPettyCash}>
                  {isSubmittingPettyCash ? "Processing..." : "Withdraw"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
          <Popover open={isNotificationOpen} onOpenChange={setIsNotificationOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative text-white hover:bg-white/10 h-16 w-16 rounded-full"
              >
                <Bell className="h-8 w-8" />
                {notificationCount > 0 && (
                  <Badge
                    variant="destructive"
                    className="absolute top-1 right-1 h-6 w-6 flex items-center justify-center p-0 text-sm"
                  >
                    {notificationCount}
                  </Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-96 p-0" align="end">
              <Tabs defaultValue="all" className="w-full">
                <div className="px-4 py-3 border-b">
                  <h3 className="font-semibold text-lg">Notifications</h3>
                  <TabsList className="grid w-full grid-cols-3 mt-2">
                    <TabsTrigger value="all">
                      All ({expiryAlerts.length + lowStockAlerts.length})
                    </TabsTrigger>
                    <TabsTrigger value="expiry">
                      Expiry ({expiryAlerts.length})
                    </TabsTrigger>
                    <TabsTrigger value="stock">
                      Stock ({lowStockAlerts.length})
                    </TabsTrigger>
                  </TabsList>
                </div>

                <TabsContent value="all" className="max-h-96 overflow-y-auto m-0">
                  {expiryAlerts.length === 0 && lowStockAlerts.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      <Bell className="h-12 w-12 mx-auto mb-2 opacity-50" />
                      <p>No notifications</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {expiryAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          className="block p-4 hover:bg-accent transition-colors"
                          onClick={() => setIsNotificationOpen(false)}
                        >
                          <div className="flex items-start gap-3">
                            <div className={cn(
                              "w-2 h-2 rounded-full mt-2 flex-shrink-0",
                              alert.type === 'expired' ? 'bg-destructive' :
                                alert.type === 'critical' ? 'bg-orange-500' : 'bg-yellow-500'
                            )} />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">{alert.itemName}</p>
                              <p className="text-xs text-muted-foreground">
                                Batch: {alert.batchNo} • Expires: {alert.expiryDate ? format(parseISO(alert.expiryDate), 'MMM dd, yyyy') : 'N/A'}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {alert.quantity} {alert.unit} • {alert.category}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}
                      {lowStockAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          className="block p-4 hover:bg-accent transition-colors"
                          onClick={() => setIsNotificationOpen(false)}
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">{alert.itemName}</p>
                              <p className="text-xs text-muted-foreground">
                                Stock: {alert.currentStock} {alert.unit} (Reorder: {alert.reorderLevel})
                              </p>
                              <p className="text-xs text-muted-foreground">{alert.category}</p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="expiry" className="max-h-96 overflow-y-auto m-0">
                  {expiryAlerts.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      <p>No expiring items</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {expiryAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          className="block p-4 hover:bg-accent transition-colors"
                          onClick={() => setIsNotificationOpen(false)}
                        >
                          <div className="flex items-start gap-3">
                            <div className={cn(
                              "w-2 h-2 rounded-full mt-2 flex-shrink-0",
                              alert.type === 'expired' ? 'bg-destructive' :
                                alert.type === 'critical' ? 'bg-orange-500' : 'bg-yellow-500'
                            )} />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">{alert.itemName}</p>
                              <p className="text-xs text-muted-foreground">
                                Batch: {alert.batchNo} • Expires: {alert.expiryDate ? format(parseISO(alert.expiryDate), 'MMM dd, yyyy') : 'N/A'}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {alert.quantity} {alert.unit} • {alert.category}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="stock" className="max-h-96 overflow-y-auto m-0">
                  {lowStockAlerts.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      <p>No low stock items</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {lowStockAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          className="block p-4 hover:bg-accent transition-colors"
                          onClick={() => setIsNotificationOpen(false)}
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">{alert.itemName}</p>
                              <p className="text-xs text-muted-foreground">
                                Stock: {alert.currentStock} {alert.unit} (Reorder: {alert.reorderLevel})
                              </p>
                              <p className="text-xs text-muted-foreground">{alert.category}</p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </TabsContent>
              </Tabs>
            </PopoverContent>
          </Popover>
        </div>
      </div>

      {/* Main Content - Items Grid + Cart */}
      <div className="flex-1 grid grid-cols-1 lg:grid-cols-3 gap-0 overflow-hidden">
        {/* Items Grid - Takes 2 columns on large screens */}
        <div className={cn(
          "lg:col-span-2 h-full overflow-y-auto bg-background relative",
          isKeyboardVisible && "pb-[320px]"
        )}>
          <InfiniteItemGrid
            onItemClick={handleItemClick}
            cart={cart}
            lastStockUpdate={lastStockUpdate}
          />

          {/* Virtual Keyboard - positioned within items area */}

        </div>

        {/* Cart Panel - Takes 1 column on large screens */}
        <div className="lg:col-span-1 h-full overflow-y-auto border-l">
          <CartPanel
            cart={cart}
            onUpdateQuantity={handleUpdateQuantity}
            onRemoveItem={handleRemoveItem}
            onClearCart={handleClearCart}
            onSave={handleSaveSale}
            isSaving={isSaving}
            heldBills={heldBills}
            onHoldBill={handleHoldBill}
            onResumeBill={handleResumeBill}
            onDeleteHeldBill={handleDeleteHeldBill}
            discountType={discountType}
            discountValue={discountValue}
            voucherDiscount={appliedVouchers.reduce((sum, v) => sum + v.discountAmount, 0)}
            lastModifiedItemId={lastModifiedItemId}
          />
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


      <ApprovalDialog
        open={showApprovalDialog}
        onOpenChange={setShowApprovalDialog}
        onApproved={handleApprovalGranted}
        title="Petty Cash Approval"
        description={`Approve withdrawal of Rs. ${pendingPettyCash?.amount} for ${pendingPettyCash?.reason}`}
      />

      {/* Manager Discount Approval Dialog */}
      <ApprovalDialog
        open={showManagerApprovalDialog}
        onOpenChange={setShowManagerApprovalDialog}
        onApproved={handleManagerDiscountApproval}
        title="Bill Discount Approval"
        description={`Approve ${pendingManagerDiscount?.type === 'percent' ? `${pendingManagerDiscount?.value}%` : `Rs. ${pendingManagerDiscount?.value}`} discount - ${pendingManagerDiscount?.reason}`}
      />

    </div>
  );
};

export default SellingNew;
