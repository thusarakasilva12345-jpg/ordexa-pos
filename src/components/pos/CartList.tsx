import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Trash2, Plus, Minus, ShoppingCart, Pause, Play, Clock, X, Expand, Banknote, CreditCard, QrCode, Landmark, FileText } from "lucide-react";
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
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { useTheme } from "@/contexts/ThemeContext";
import { ItemSearchResult } from "@/lib/itemsApi";
import { HeldBill } from "@/hooks/useHeldBills";
import { format, parseISO } from "date-fns";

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

export interface CartListProps {
    cart: CartItem[];
    onUpdateQuantity: (id: string, quantity: number) => void;
    onRemoveItem: (id: string) => void;
    onClearCart: () => void;
    heldBills?: HeldBill[];
    onHoldBill?: (label?: string) => void;
    onResumeBill?: (id: string) => void;
    onDeleteHeldBill?: (id: string) => void;
    lastModifiedItemId?: string | null;
    customerName: string;
    setCustomerName: (name: string) => void;
    setCustomerPhone: (phone: string) => void;
}

export function CartList({
    cart,
    onUpdateQuantity,
    onRemoveItem,
    onClearCart,
    heldBills = [],
    onHoldBill,
    onResumeBill,
    onDeleteHeldBill,
    lastModifiedItemId = null,
    customerName,
    setCustomerName,
    setCustomerPhone
}: CartListProps) {
    const { currentTheme } = useTheme();
    const cartContainerRef = React.useRef<HTMLDivElement>(null);
    const prevCartLengthRef = React.useRef(cart.length);
    const itemRefs = React.useRef<Map<string, HTMLDivElement>>(new Map());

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

    const formatCurrency = (amount: number) => {
        return `Rs. ${amount.toLocaleString("en-LK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })}`;
    };

    const handleHoldBill = () => {
        if (cart.length === 0) return;

        // Quick hold without dialog - use customer name or default label
        const label = customerName || `Bill ${heldBills.length + 1}`;
        onHoldBill?.(label);

        // Clear cart after holding
        onClearCart();

        // Reset customer fields via parent state if needed, but handled by parent mostly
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
                className="text-white flex-shrink-0 py-3"
                style={{ background: currentTheme.colors.gradientCSS }}
            >
                <CardTitle className="flex items-center justify-between text-white">
                    <span className="flex items-center gap-2">
                        <ShoppingCart className="w-5 h-5" />
                        Cart ({cart.length})
                    </span>
                    <div className="flex items-center gap-2">
                        {/* Hold Bill Button */}
                        {cart.length > 0 && onHoldBill && (
                            <Button
                                variant="ghost"
                                onClick={handleHoldBill}
                                className="text-white hover:bg-white/20 h-9 px-3 gap-1 text-xs font-bold"
                                title="Hold this bill for later"
                            >
                                <Pause className="w-4 h-4" />
                                Hold
                            </Button>
                        )}

                        {/* Resume Bill Dropdown */}
                        {heldBills.length > 0 && onResumeBill && (
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button
                                        variant="ghost"
                                        className="text-white hover:bg-white/20 h-9 px-3 gap-1 text-xs font-bold"
                                    >
                                        <Play className="w-4 h-4" />
                                        Resume
                                        <Badge variant="secondary" className="ml-2 h-5 w-5 p-0 flex items-center justify-center text-[10px] bg-white/20 text-white">
                                            {heldBills.length}
                                        </Badge>
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-96">
                                    <DropdownMenuLabel className="flex items-center gap-3 text-lg py-2">
                                        <Clock className="w-5 h-5" />
                                        Held Bills
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    {heldBills.map((bill) => (
                                        <DropdownMenuItem
                                            key={bill.id}
                                            className="flex items-center justify-between p-3 cursor-pointer"
                                            onClick={() => handleResumeWithConfirm(bill.id)}
                                        >
                                            <div className="flex-1 min-w-0">
                                                <div className="font-bold text-base truncate">{bill.label}</div>
                                                <div className="text-sm text-muted-foreground mt-0.5">
                                                    {bill.items.length} items • {formatCurrency(bill.subtotal)}
                                                </div>
                                                <div className="text-xs text-muted-foreground mt-0.5">
                                                    {format(parseISO(bill.heldAt), 'h:mm a')}
                                                </div>
                                            </div>
                                            {onDeleteHeldBill && (
                                                <Button
                                                    variant="ghost"
                                                    size="icon"
                                                    className="h-8 w-8 text-destructive hover:bg-destructive/10 flex-shrink-0 ml-2"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        onDeleteHeldBill(bill.id);
                                                    }}
                                                >
                                                    <X className="w-5 h-5" />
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
                                            className="text-white hover:bg-white/20 h-9 px-3 gap-1 text-xs font-bold"
                                            title="View all items"
                                        >
                                            <Expand className="w-4 h-4" />
                                            All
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
                                            {/* Expanded View Content */}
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
                                    className="text-white hover:bg-white/20 h-9 px-3 gap-1 text-xs font-bold"
                                >
                                    Clear
                                </Button>
                            </div>
                        )}
                    </div>
                </CardTitle>
            </CardHeader>

            {/* Cart Items - Scrollable Area */}
            <div ref={cartContainerRef} className="flex-1 overflow-y-auto p-2 space-y-2 min-h-0 bg-muted/30">
                {cart.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                        <ShoppingCart className="w-12 h-12 mb-3 opacity-20" />
                        <p className="text-sm">Cart is empty</p>
                        <p className="text-xs">Click items to add them</p>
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
                                    "p-2 shadow-sm border-l-4 transition-all duration-300 bg-card",
                                    isHighlighted && "ring-2 ring-green-400 ring-opacity-75 scale-[1.01] bg-green-500/10"
                                )}
                                style={{ borderLeftColor: currentTheme.colors.primary }}
                            >
                                <div className="flex items-center gap-2">
                                    <div className="flex-1 min-w-0">
                                        <h4 className="font-bold text-sm truncate mb-0.5">{item.item.itemName}</h4>
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs text-muted-foreground font-mono">{item.item.itemCode}</span>
                                            <span className="text-primary font-bold text-xs">
                                                {formatCurrency(item.total)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-1">
                                        <Button
                                            variant="outline"
                                            size="icon"
                                            className="h-8 w-8 border shadow-sm hover:bg-accent"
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
                                            className="h-8 w-12 text-center font-bold bg-background border text-sm p-0"
                                            min="1"
                                            max={remainingStock + item.quantity}
                                        />

                                        <Button
                                            variant="outline"
                                            size="icon"
                                            className="h-8 w-8 border shadow-sm hover:bg-accent"
                                            onClick={() => onUpdateQuantity(item.id, item.quantity + 1)}
                                            disabled={remainingStock <= 0}
                                        >
                                            <Plus className="w-3 h-3" />
                                        </Button>

                                        <Button
                                            variant="ghost"
                                            size="icon"
                                            className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                            onClick={() => onRemoveItem(item.id)}
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </Button>
                                    </div>
                                </div>
                            </Card>
                        );
                    })
                )}
            </div>
        </Card>
    );
}
