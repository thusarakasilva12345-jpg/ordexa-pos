import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus, Minus, ShoppingCart, Pause, Play, Clock, X, Expand, Banknote, CreditCard, QrCode, Landmark, FileText, Loader2, User } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useTheme } from "@/contexts/ThemeContext";
import { ItemSearchResult } from "@/lib/itemsApi";
import { HeldBill } from "@/hooks/useHeldBills";
import { format, parseISO } from "date-fns";
import { searchCustomers } from "@/lib/customerApi";

export interface CartItem {
  id: string; // Unique cart ID
  item: ItemSearchResult;
  quantity: number;
  price: number;               // Original price (before discount)
  discountPercent: number;     // Applied discount percentage (0 if none)
  discountedPrice: number;     // Price after discount
  discountReason?: string;     // Reason for the discount
  sellingMode?: 'scoop' | 'container';
  total: number;               // Uses discounted price * quantity
}

interface CartPanelProps {
  cart: CartItem[];
  onUpdateQuantity: (id: string, quantity: number) => void;
  onRemoveItem: (id: string) => void;
  onClearCart: () => void;
  onSave: (paymentData: PaymentData) => Promise<void>;
  isSaving: boolean;
  // Hold bill functionality
  heldBills?: HeldBill[];
  onHoldBill?: (label?: string) => void;
  onResumeBill?: (id: string) => void;
  onDeleteHeldBill?: (id: string) => void;
  // Discount props (lifted state)
  discountType?: 'percent' | 'amount';
  discountValue?: string;
  // Voucher discount (calculated externally)
  voucherDiscount?: number;
  // Highlight last modified item
  lastModifiedItemId?: string | null;
}

export interface PaymentData {
  paymentMethod: string;
  givenAmount?: string;
  cardTransactionNo?: string;
  qrReference?: string;
  chequeBank?: string;
  chequeNo?: string;
  chequeDate?: string;
  customerName?: string;
  customerPhone?: string;
  customerNotes?: string;
  comments?: string;
}

export function CartPanel({
  cart,
  onUpdateQuantity,
  onRemoveItem,
  onClearCart,
  onSave,
  isSaving,
  heldBills = [],
  onHoldBill,
  onResumeBill,
  onDeleteHeldBill,
  discountType = 'percent',
  discountValue = "",
  voucherDiscount = 0,
  lastModifiedItemId = null,
}: CartPanelProps) {
  const { currentTheme } = useTheme();
  const cartContainerRef = React.useRef<HTMLDivElement>(null);
  const prevCartLengthRef = React.useRef(cart.length);
  const itemRefs = React.useRef<Map<string, HTMLDivElement>>(new Map());

  const [paymentMethod, setPaymentMethod] = React.useState("Cash");
  const [givenAmount, setGivenAmount] = React.useState("");
  const [cardTransactionNo, setCardTransactionNo] = React.useState("");
  const [qrReference, setQrReference] = React.useState("");
  const [chequeBank, setChequeBank] = React.useState("");
  const [chequeNo, setChequeNo] = React.useState("");
  const [chequeDate, setChequeDate] = React.useState("");
  const [customerName, setCustomerName] = React.useState("");
  const [customerPhone, setCustomerPhone] = React.useState("");
  const [customerNotes, setCustomerNotes] = React.useState("");
  const [comments, setComments] = React.useState("");

  // Customer lookup state
  const [isLookingUpCustomer, setIsLookingUpCustomer] = React.useState(false);
  const [foundCustomer, setFoundCustomer] = React.useState<{ id: string; name: string } | null>(null);
  const customerLookupTimeoutRef = React.useRef<NodeJS.Timeout | null>(null);

  // Customer lookup effect - debounced search when phone changes
  React.useEffect(() => {
    // Clear previous timeout
    if (customerLookupTimeoutRef.current) {
      clearTimeout(customerLookupTimeoutRef.current);
    }

    // Reset found customer when phone is cleared or incomplete
    // Only lookup when exactly 10 digits are entered (Sri Lankan phone format)
    const phoneDigits = customerPhone.replace(/\D/g, '');
    if (!customerPhone || phoneDigits.length < 10) {
      setFoundCustomer(null);
      return;
    }

    // Debounce the lookup
    customerLookupTimeoutRef.current = setTimeout(async () => {
      setIsLookingUpCustomer(true);
      try {
        const result = await searchCustomers(customerPhone);
        // API returns array directly, not { customers: [] }
        const customers = Array.isArray(result) ? result : (result.customers || result.data || []);

        // Only match if phone number matches exactly
        const exactMatch = customers.find((c: any) =>
          c.phone === customerPhone ||
          c.phone === phoneDigits ||
          c.phone?.replace(/\D/g, '') === phoneDigits
        );

        if (exactMatch) {
          setFoundCustomer({ id: exactMatch.customer_id || exactMatch.id, name: exactMatch.name });
          // Auto-fill the name if it's empty
          if (!customerName) {
            setCustomerName(exactMatch.name);
          }
        } else {
          setFoundCustomer(null);
        }
      } catch (error) {
        console.error('Customer lookup failed:', error);
        setFoundCustomer(null);
      } finally {
        setIsLookingUpCustomer(false);
      }
    }, 500);

    return () => {
      if (customerLookupTimeoutRef.current) {
        clearTimeout(customerLookupTimeoutRef.current);
      }
    };
  }, [customerPhone]);

  // Auto-scroll to bottom when new item is added
  React.useEffect(() => {
    if (cart.length > prevCartLengthRef.current && cartContainerRef.current) {
      // Scroll to bottom smoothly
      cartContainerRef.current.scrollTo({
        top: cartContainerRef.current.scrollHeight,
        behavior: 'smooth'
      });
    }
    prevCartLengthRef.current = cart.length;
  }, [cart.length]);

  // Scroll to the modified item when quantity is increased
  React.useEffect(() => {
    if (lastModifiedItemId && itemRefs.current.has(lastModifiedItemId)) {
      const itemElement = itemRefs.current.get(lastModifiedItemId);
      if (itemElement) {
        itemElement.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [lastModifiedItemId]);

  // Calculate totals
  const subtotal = cart.reduce((sum, item) => sum + item.total, 0);
  // Bill discount (percentage or fixed amount)
  const billDiscountAmount =
    discountType === "percent"
      ? (subtotal * (parseFloat(discountValue) || 0)) / 100
      : (parseFloat(discountValue) || 0);
  // Total discount = voucher discounts + bill discount
  const totalDiscount = voucherDiscount + billDiscountAmount;
  const finalTotal = Math.max(0, subtotal - totalDiscount);
  const balance = (parseFloat(givenAmount) || 0) - finalTotal;

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const handleSave = async () => {
    const paymentData: PaymentData = {
      paymentMethod,
      givenAmount,
      cardTransactionNo,
      qrReference,
      chequeBank,
      chequeNo,
      chequeDate,
      customerName,
      customerPhone,
      customerNotes,
      comments,
    };

    await onSave(paymentData);

    // Clear form after successful save
    setGivenAmount("");
    setCardTransactionNo("");
    setQrReference("");
    setChequeBank("");
    setChequeNo("");
    setChequeDate("");
    setCustomerName("");
    setCustomerPhone("");
    setCustomerNotes("");
    setComments("");
  };

  const handleHoldBill = () => {
    if (cart.length === 0) return;

    // Quick hold without dialog - use customer name or default label
    const label = customerName || `Bill ${heldBills.length + 1}`;
    onHoldBill?.(label);

    // Clear cart after holding
    onClearCart();

    // Reset form
    setCustomerName("");
    setCustomerPhone("");
  };

  const handleResumeWithConfirm = (billId: string) => {
    // If cart has items, ask for confirmation
    if (cart.length > 0) {
      if (!confirm("Current cart has items. They will be replaced with the held bill. Continue?")) {
        return;
      }
    }
    onResumeBill?.(billId);
  };

  return (
    <Card className="h-full flex flex-col overflow-hidden border-0 rounded-none">
      {/* Cart Header */}
      <CardHeader
        className="text-white flex-shrink-0 py-2"
        style={{ background: currentTheme.colors.gradientCSS }}
      >
        <CardTitle className="flex items-center justify-between text-white text-base">
          <span className="flex items-center gap-1.5">
            <ShoppingCart className="w-4 h-4" />
            Cart ({cart.length} items)
          </span>
          <div className="flex items-center gap-2">
            {/* Hold Bill Button */}
            {cart.length > 0 && onHoldBill && (
              <Button
                variant="ghost"
                onClick={handleHoldBill}
                className="text-white hover:bg-white/20 h-7 px-2 gap-1 text-xs font-bold"
                title="Hold this bill for later"
              >
                <Pause className="w-3.5 h-3.5" />
                Hold
              </Button>
            )}

            {/* Resume Bill Dropdown */}
            {heldBills.length > 0 && onResumeBill && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="text-white hover:bg-white/20 h-7 px-2 gap-1 text-xs font-bold"
                  >
                    <Play className="w-3.5 h-3.5" />
                    Resume
                    <Badge variant="secondary" className="ml-1 h-4 w-4 p-0 flex items-center justify-center text-[10px] bg-white/20 text-white">
                      {heldBills.length}
                    </Badge>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-96">
                  <DropdownMenuLabel className="flex items-center gap-3 text-2xl py-4">
                    <Clock className="w-8 h-8" />
                    Held Bills
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {heldBills.map((bill) => (
                    <DropdownMenuItem
                      key={bill.id}
                      className="flex items-center justify-between p-5 cursor-pointer"
                      onClick={() => handleResumeWithConfirm(bill.id)}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="font-bold text-xl truncate">{bill.label}</div>
                        <div className="text-lg text-muted-foreground mt-1">
                          {bill.items.length} items • {formatCurrency(bill.subtotal)}
                        </div>
                        <div className="text-base text-muted-foreground mt-0.5">
                          {format(parseISO(bill.heldAt), 'h:mm a')}
                        </div>
                      </div>
                      {onDeleteHeldBill && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-12 w-12 text-destructive hover:bg-destructive/10 flex-shrink-0 ml-4"
                          onClick={(e) => {
                            e.stopPropagation();
                            onDeleteHeldBill(bill.id);
                          }}
                        >
                          <X className="w-8 h-8" />
                        </Button>
                      )}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            )}

            {/* View All & Clear Buttons */}
            {cart.length > 0 && (
              <div className="flex items-center gap-1">
                <Dialog>
                  <DialogTrigger asChild>
                    <Button
                      variant="ghost"
                      className="text-white hover:bg-white/20 h-7 px-2 gap-1 text-xs font-bold"
                      title="View all items"
                    >
                      <Expand className="w-3.5 h-3.5" />
                      View All
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-[95vw] w-full max-h-[90vh] overflow-hidden flex flex-col p-8">
                    <DialogHeader className="pb-6 border-b pr-16">
                      <DialogTitle className="text-4xl font-black flex items-center gap-4">
                        <ShoppingCart className="w-10 h-10" />
                        Cart Items ({cart.length})
                      </DialogTitle>
                    </DialogHeader>
                    <div className="flex-1 min-h-0 overflow-y-auto py-6 pr-2">
                      <div className="space-y-4">
                        {cart.map((item) => (
                          <div key={item.id} className="flex items-center justify-between p-6 border-2 rounded-2xl bg-card shadow-md">
                            <div className="flex-1 min-w-0">
                              <h4 className="font-bold text-3xl truncate">{item.item.itemName}</h4>
                              <span className="text-xl text-muted-foreground font-mono">{item.item.itemCode}</span>
                            </div>
                            <div className="flex items-center gap-6">
                              <div className="flex items-center gap-3">
                                <Button size="icon" variant="outline" className="h-20 w-20 border-2" onClick={() => onUpdateQuantity(item.id, Math.max(1, item.quantity - 1))}>
                                  <Minus className="w-10 h-10" />
                                </Button>
                                <span className="w-24 text-center font-black text-5xl">{item.quantity}</span>
                                <Button size="icon" variant="outline" className="h-20 w-20 border-2" onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}>
                                  <Plus className="w-10 h-10" />
                                </Button>
                              </div>
                              <div className="text-right w-48">
                                <div className="font-black text-3xl text-primary">{formatCurrency(item.total)}</div>
                                <div className="text-lg text-muted-foreground">@{formatCurrency(item.price)}</div>
                              </div>
                              <Button size="icon" variant="destructive" className="h-20 w-20" onClick={() => onRemoveItem(item.id)}>
                                <Trash2 className="w-10 h-10" />
                              </Button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </DialogContent>
                </Dialog>

                <Button
                  variant="ghost"
                  onClick={onClearCart}
                  className="text-white hover:bg-white/20 h-7 px-2 gap-1 text-xs font-bold"
                >
                  Clear
                </Button>
              </div>
            )}
          </div>
        </CardTitle>
      </CardHeader>

      {/* Cart Items - Scrollable Area */}
      <div ref={cartContainerRef} className="flex-1 overflow-y-auto p-2 space-y-1.5 min-h-0 bg-muted/30">
        {cart.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
            <ShoppingCart className="w-8 h-8 mb-2 opacity-20" />
            <p className="text-xs">Cart is empty</p>
            <p className="text-[10px]">Click items to add them</p>
          </div>
        ) : (
          cart.map((item) => {
            const remainingStock = item.item.currentStock - item.quantity;
            const isHighlighted = item.id === lastModifiedItemId;
            return (
              <Card
                key={item.id}
                ref={(el) => {
                  if (el) itemRefs.current.set(item.id, el);
                  else itemRefs.current.delete(item.id);
                }}
                className={cn(
                  "p-2 shadow-sm border-l-2 transition-all duration-300 bg-card",
                  isHighlighted && "ring-2 ring-green-400 ring-opacity-75 scale-[1.01] bg-green-500/10"
                )}
                style={{ borderLeftColor: currentTheme.colors.primary }}
              >
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0">
                    <h4 className="font-bold text-sm truncate mb-0.5">{item.item.itemName}</h4>
                    <div className="flex items-center gap-1 mt-0.5">
                      <span className="text-[10px] text-muted-foreground font-mono">{item.item.itemCode}</span>
                      {item.sellingMode && (
                        <Badge variant="outline" className="text-[9px] px-1 py-0 h-4">
                          {item.sellingMode === 'scoop' ? '🍦 Scoop' : '📦 Cont.'}
                        </Badge>
                      )}
                      {/* Discount Badge */}
                      {item.discountPercent > 0 && (
                        <Badge className="bg-red-500 text-white text-[10px] px-1.5 py-0 h-5 animate-pulse">
                          🏷️ {item.discountPercent}% OFF
                        </Badge>
                      )}
                    </div>
                    {/* Price Display with Discount */}
                    {/* Price Display with Discount */}
                    <div className="text-xs font-bold mt-0.5">
                      {item.discountPercent > 0 ? (
                        <div className="flex items-center gap-1 flex-wrap">
                          <span className="text-muted-foreground line-through text-[10px]">
                            {formatCurrency(item.price)}
                          </span>
                          <span className="text-red-600">
                            {formatCurrency(item.discountedPrice)}
                          </span>
                          <span className="text-muted-foreground">
                            × {item.quantity} =
                          </span>
                          <span className="text-primary">
                            {formatCurrency(item.total)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-primary">
                          {formatCurrency(item.price)} × {item.quantity} = {formatCurrency(item.total)}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1">
                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 border shadow-sm hover:bg-accent"
                      onClick={() => onUpdateQuantity(item.id, Math.max(1, item.quantity - 1))}
                    >
                      <Minus className="w-3 h-3" />
                    </Button>

                    <Input
                      type="number"
                      value={item.quantity}
                      onChange={(e) => {
                        const qty = parseInt(e.target.value) || 1;
                        onUpdateQuantity(item.id, Math.max(1, Math.min(qty, remainingStock + item.quantity)));
                      }}
                      className="h-7 w-12 text-center font-bold bg-background border text-sm"
                      min="1"
                      max={remainingStock + item.quantity}
                    />

                    <Button
                      variant="outline"
                      size="icon"
                      className="h-7 w-7 border shadow-sm hover:bg-accent"
                      onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                      disabled={remainingStock <= 0}
                    >
                      <Plus className="w-3 h-3" />
                    </Button>

                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:bg-destructive/10 -mr-1"
                      onClick={() => onRemoveItem(item.id)}
                    >
                      <Trash2 className="w-3 h-3" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>

      {/* Summary & Payment Section */}
      <CardContent className="flex-shrink-0 p-2 space-y-2 border-t bg-background">
        {/* Subtotal & Discount - Increased Visibility */}
        <div className="space-y-0.5">
          <div className="flex justify-between text-xs font-medium">
            <span className="text-muted-foreground">Subtotal:</span>
            <span className="font-semibold">{formatCurrency(subtotal)}</span>
          </div>

          {/* Voucher Discount Display */}
          {voucherDiscount > 0 && (
            <div className="flex justify-between text-xs text-red-600 font-bold">
              <span>🎫 Voucher Discount:</span>
              <span>-{formatCurrency(voucherDiscount)}</span>
            </div>
          )}

          {/* Bill Discount Display */}
          {parseFloat(discountValue || "0") > 0 && (
            <div className="flex justify-between text-xs text-amber-600 font-bold">
              <span>🏷️ Bill Discount ({discountType === 'percent' ? `${discountValue}%` : 'Rs'}):</span>
              <span>-{formatCurrency(billDiscountAmount)}</span>
            </div>
          )}
        </div>

        {/* Final Total - Highlighted (Compact) */}
        <div className={cn(
          "flex justify-between items-center p-3 rounded-lg bg-gradient-to-r text-white shadow-sm mb-2 transform transition-all",
          currentTheme.colors.primaryDark
        )}>
          <span className="text-base font-bold opacity-90">Total:</span>
          <span className="text-2xl font-black tracking-tight">{formatCurrency(finalTotal)}</span>
        </div>

        {/* Payment Method (Compact) */}
        <div className="mb-2">
          <div className="grid grid-cols-3 gap-1.5">
            {[
              { id: 'Cash', label: 'Cash', icon: Banknote },
              { id: 'Card', label: 'Card', icon: CreditCard },
              { id: 'QR', label: 'QR', icon: QrCode },
              { id: 'Cheque', label: 'Cheque', icon: Landmark },
              { id: 'Credit', label: 'Credit', icon: FileText },
            ].map(({ id, label, icon: Icon }) => (
              <Button
                key={id}
                variant="outline"
                className={cn(
                  "h-8 flex flex-row items-center justify-center gap-1 border transition-all shadow-sm",
                  paymentMethod === id
                    ? "bg-primary text-primary-foreground border-primary ring-1 ring-primary ring-offset-0 font-bold shadow-sm z-10"
                    : "bg-card hover:bg-accent text-muted-foreground hover:text-foreground border-input"
                )}
                onClick={() => setPaymentMethod(id)}
              >
                <Icon className={cn("h-3.5 w-3.5", paymentMethod === id ? "stroke-2" : "stroke-1.5")} />
                <span className="text-[10px] font-medium tracking-wide">{label}</span>
              </Button>
            ))}
          </div>
        </div>

        {/* Payment Fields (Compact) */}
        {paymentMethod === "Cash" && (
          <div className="space-y-2 animate-in fade-in slide-in-from-top-1 duration-200">
            <div>
              <div className="relative">
                <Input
                  type="number"
                  value={givenAmount}
                  onChange={(e) => setGivenAmount(e.target.value)}
                  placeholder="Given Amount..."
                  className="h-10 text-xl font-bold text-center shadow-inner border focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:border-primary bg-background rounded-lg transition-all"
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && cart.length > 0) {
                      e.preventDefault();
                      handleSave();
                    }
                  }}
                />
              </div>
            </div>

            {/* Balance Display Removed per user request */}
          </div>
        )}

        {paymentMethod === "Card" && (
          <div className="space-y-1.5">
            <div>
              <Label className="text-xs font-bold mb-0.5 block">Card Txn No</Label>
              <Input
                value={cardTransactionNo}
                onChange={(e) => setCardTransactionNo(e.target.value)}
                placeholder="Transaction number"
                className="h-7 text-xs font-medium shadow-sm border focus-visible:ring-2"
              />
            </div>
          </div>
        )}

        {paymentMethod === "QR" && (
          <div className="space-y-1.5">
            <div>
              <Label className="text-xs font-bold mb-0.5 block">QR Reference</Label>
              <Input
                value={qrReference}
                onChange={(e) => setQrReference(e.target.value)}
                placeholder="QR reference"
                className="h-7 text-xs font-medium shadow-sm border focus-visible:ring-2"
              />
            </div>
          </div>
        )}

        {paymentMethod === "Cheque" && (
          <div className="space-y-1.5">
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <Label className="text-xs font-bold mb-0.5 block">Bank</Label>
                <Input
                  value={chequeBank}
                  onChange={(e) => setChequeBank(e.target.value)}
                  placeholder="Bank"
                  className="h-7 text-xs font-medium shadow-sm border focus-visible:ring-2"
                />
              </div>
              <div>
                <Label className="text-xs font-bold mb-0.5 block">Cheque No</Label>
                <Input
                  value={chequeNo}
                  onChange={(e) => setChequeNo(e.target.value)}
                  placeholder="Number"
                  className="h-7 text-xs font-medium shadow-sm border focus-visible:ring-2"
                />
              </div>
            </div>
            <div>
              <Label className="text-xs font-bold mb-0.5 block">Date</Label>
              <Input
                type="date"
                value={chequeDate}
                onChange={(e) => setChequeDate(e.target.value)}
                className="h-7 text-xs font-medium shadow-sm border focus-visible:ring-2"
              />
            </div>
          </div>
        )}

        {/* Customer Info */}
        <div className="space-y-1 border-t pt-1.5">
          <div className="flex items-center justify-between">
            <Label className="text-xs font-bold">
              Customer {paymentMethod === "Credit" && <span className="text-red-600">*</span>}
            </Label>
            {isLookingUpCustomer && (
              <span className="text-xs text-muted-foreground flex items-center gap-1">
                <Loader2 className="w-3 h-3 animate-spin" />
                Looking up...
              </span>
            )}
            {foundCustomer && !isLookingUpCustomer && (
              <span className="text-xs text-green-600 flex items-center gap-1">
                <User className="w-3 h-3" />
                Found: {foundCustomer.name}
              </span>
            )}
            {customerPhone && customerPhone.replace(/\D/g, '').length >= 10 && !foundCustomer && !isLookingUpCustomer && (
              <span className="text-xs text-blue-600">
                New customer
              </span>
            )}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <div className="relative">
              <Input
                value={customerPhone}
                onChange={(e) => {
                  const val = e.target.value.replace(/[^0-9]/g, '');
                  setCustomerPhone(val);
                }}
                placeholder="Customer Phone"
                className={cn(
                  "h-10 text-sm focus-visible:ring-2",
                  foundCustomer && "border-green-500 bg-green-50/50"
                )}
                inputMode="numeric"
              />
              {isLookingUpCustomer && (
                <Loader2 className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-muted-foreground" />
              )}
            </div>
            <Input
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Customer Name"
              className={cn(
                "h-10 text-sm focus-visible:ring-2",
                foundCustomer && "border-green-500 bg-green-50/50"
              )}
              required={paymentMethod === "Credit"}
            />
          </div>
        </div>

        {/* Save Button */}
        <Button
          onClick={handleSave}
          disabled={isSaving || cart.length === 0}
          className={cn(
            "w-full h-8 text-sm font-bold bg-gradient-to-r text-white shadow-md hover:shadow-lg hover:scale-[1.01] transition-all mt-2 rounded-lg animate-in fade-in zoom-in duration-300",
            currentTheme.colors.secondary
          )}
        >
          {isSaving ? "PROCESSING..." : `💾 PAID & SAVE`}
        </Button>
      </CardContent>
    </Card>
  );
}
