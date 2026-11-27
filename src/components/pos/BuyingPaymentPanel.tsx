
import React, { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Banknote, CreditCard, QrCode, Landmark, FileText, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { PaymentMethod } from "@/types/pos";

interface BankAccountOption {
    account_id: string;
    bank_name: string;
    account_number: string;
    account_holder_name: string;
}

interface BuyingPaymentPanelProps {
    paymentMethod: PaymentMethod;
    onPaymentMethodChange: (method: PaymentMethod) => void;
    cardTxnNo: string;
    onCardTxnNoChange: (val: string) => void;
    qrRef: string;
    onQrRefChange: (val: string) => void;
    chequeBank: string;
    onChequeBankChange: (val: string) => void;
    chequeNo: string;
    onChequeNoChange: (val: string) => void;
    chequeDate: Date | undefined;
    onChequeDateChange: (date: Date | undefined) => void;
    creditCustomerName: string;
    onCreditCustomerNameChange: (val: string) => void;
    creditCustomerPhone: string;
    onCreditCustomerPhoneChange: (val: string) => void;
    creditDueDate: Date | undefined;
    onCreditDueDateChange: (date: Date | undefined) => void;
    // New props for bank account selection
    bankAccounts?: BankAccountOption[];
    selectedBankAccountId?: string;
    onBankAccountSelect?: (accountId: string | undefined) => void;
}

export function BuyingPaymentPanel({
    paymentMethod,
    onPaymentMethodChange,
    cardTxnNo,
    onCardTxnNoChange,
    qrRef,
    onQrRefChange,
    chequeBank,
    onChequeBankChange,
    chequeNo,
    onChequeNoChange,
    chequeDate,
    onChequeDateChange,
    creditCustomerName,
    onCreditCustomerNameChange,
    creditCustomerPhone,
    onCreditCustomerPhoneChange,
    creditDueDate,
    onCreditDueDateChange,
    bankAccounts = [],
    selectedBankAccountId,
    onBankAccountSelect
}: BuyingPaymentPanelProps) {

    const [showBankDropdown, setShowBankDropdown] = useState(false);
    const [bankSearchQuery, setBankSearchQuery] = useState("");
    const dropdownRef = useRef<HTMLDivElement>(null);

    // Close dropdown when clicking outside
    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
                setShowBankDropdown(false);
            }
        }
        document.addEventListener("mousedown", handleClickOutside);
        return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    // Filter bank accounts based on search query
    const filteredBankAccounts = bankAccounts.filter(account =>
        account.bank_name.toLowerCase().includes(bankSearchQuery.toLowerCase()) ||
        account.account_number.includes(bankSearchQuery)
    );

    // Handle bank account selection
    const handleBankSelect = (account: BankAccountOption) => {
        onChequeBankChange(account.bank_name);
        onBankAccountSelect?.(account.account_id);
        setShowBankDropdown(false);
        setBankSearchQuery("");
    };

    // Handle clearing selection
    const handleClearBankSelection = () => {
        onChequeBankChange("");
        onBankAccountSelect?.(undefined);
    };

    // Handle typing custom bank name
    const handleBankInputChange = (value: string) => {
        setBankSearchQuery(value);
        onChequeBankChange(value);
        // Clear the selected account ID if user is typing a custom name
        if (selectedBankAccountId) {
            onBankAccountSelect?.(undefined);
        }
        if (value.trim()) {
            setShowBankDropdown(true);
        }
    };

    const methods: { id: PaymentMethod; label: string; icon: any }[] = [
        { id: 'Cash', label: 'Cash', icon: Banknote },
        { id: 'Card', label: 'Card', icon: CreditCard },
        { id: 'QR', label: 'QR', icon: QrCode },
        { id: 'Cheque', label: 'Cheque', icon: Landmark },
        { id: 'Credit', label: 'Credit', icon: FileText },
    ];

    return (
        <div className="space-y-4">
            {/* Payment Method Grid */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {methods.map(({ id, label, icon: Icon }) => (
                    <Button
                        key={id}
                        type="button"
                        variant="outline"
                        className={cn(
                            "h-16 flex flex-col items-center justify-center gap-1 border-2 transition-all shadow-sm rounded-xl",
                            paymentMethod === id
                                ? "bg-primary/5 border-primary text-primary shadow-md z-10"
                                : "bg-card hover:bg-accent text-muted-foreground hover:text-foreground border-transparent bg-muted/30"
                        )}
                        onClick={() => onPaymentMethodChange(id)}
                    >
                        <Icon className={cn("h-6 w-6", paymentMethod === id ? "stroke-[2.5px]" : "stroke-1.5")} />
                        <span className="text-xs font-bold tracking-wide">{label}</span>
                    </Button>
                ))}
            </div>

            {/* Dynamic Fields */}
            <div className="bg-muted/20 rounded-xl p-4 border border-dashed min-h-[100px]">
                {paymentMethod === "Cash" && (
                    <div className="flex items-center justify-center h-full text-muted-foreground text-sm italic">
                        Cash payment selected. No additional details required.
                    </div>
                )}

                {paymentMethod === "Card" && (
                    <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <Label className="text-xs font-bold mb-1 block">Card Transaction No</Label>
                        <Input
                            value={cardTxnNo}
                            onChange={(e) => onCardTxnNoChange(e.target.value)}
                            placeholder="Last 4 digits / Ref"
                            className="h-10 border-2"
                        />
                    </div>
                )}

                {paymentMethod === "QR" && (
                    <div className="space-y-3 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <Label className="text-xs font-bold mb-1 block">QR Reference No</Label>
                        <Input
                            value={qrRef}
                            onChange={(e) => onQrRefChange(e.target.value)}
                            placeholder="Reference Code"
                            className="h-10 border-2"
                        />
                    </div>
                )}

                {paymentMethod === "Cheque" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="space-y-2">
                            <Label className="text-xs font-bold">Bank Name</Label>
                            <div className="relative" ref={dropdownRef}>
                                <div className="relative">
                                    <Input
                                        value={chequeBank}
                                        onChange={(e) => handleBankInputChange(e.target.value)}
                                        onFocus={() => {
                                            if (bankAccounts.length > 0) {
                                                setShowBankDropdown(true);
                                            }
                                        }}
                                        placeholder="Select or type bank name..."
                                        className={cn(
                                            "h-9 pr-16",
                                            selectedBankAccountId && "border-primary/50 bg-primary/5"
                                        )}
                                    />
                                    <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                                        {chequeBank && (
                                            <button
                                                type="button"
                                                onClick={handleClearBankSelection}
                                                className="p-1 hover:bg-muted rounded"
                                            >
                                                <X className="h-3 w-3 text-muted-foreground" />
                                            </button>
                                        )}
                                        {bankAccounts.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setShowBankDropdown(!showBankDropdown)}
                                                className="p-1 hover:bg-muted rounded"
                                            >
                                                <ChevronDown className={cn(
                                                    "h-4 w-4 text-muted-foreground transition-transform",
                                                    showBankDropdown && "rotate-180"
                                                )} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {showBankDropdown && bankAccounts.length > 0 && (
                                    <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-md shadow-lg max-h-48 overflow-y-auto">
                                        {filteredBankAccounts.length > 0 ? (
                                            filteredBankAccounts.map((account) => (
                                                <button
                                                    key={account.account_id}
                                                    type="button"
                                                    onClick={() => handleBankSelect(account)}
                                                    className={cn(
                                                        "w-full px-3 py-2 text-left hover:bg-accent flex flex-col",
                                                        selectedBankAccountId === account.account_id && "bg-primary/10"
                                                    )}
                                                >
                                                    <span className="font-medium text-sm">{account.bank_name}</span>
                                                    <span className="text-xs text-muted-foreground">
                                                        {account.account_number} • {account.account_holder_name}
                                                    </span>
                                                </button>
                                            ))
                                        ) : (
                                            <div className="px-3 py-2 text-sm text-muted-foreground italic">
                                                No matching accounts. Type to use custom bank name.
                                            </div>
                                        )}
                                    </div>
                                )}
                                {selectedBankAccountId && (
                                    <div className="mt-1 text-xs text-primary">
                                        ✓ Linked to bank account
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-bold">Cheque No</Label>
                            <Input
                                value={chequeNo}
                                onChange={(e) => onChequeNoChange(e.target.value)}
                                placeholder="Cheque Number"
                                className="h-9"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-bold">Cheque Date</Label>
                            <Input
                                type="date"
                                value={chequeDate ? chequeDate.toISOString().split('T')[0] : ''}
                                onChange={(e) => onChequeDateChange(e.target.value ? new Date(e.target.value) : undefined)}
                                className="h-9"
                            />
                        </div>
                    </div>
                )}

                {paymentMethod === "Credit" && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
                        {/* Note: In Buying context, credit means WE owe the Supplier. But the props say 'creditCustomerName'.
                 BuyingAdd uses 'creditCustomerName' state. I'll stick to props. 
                 Ideally this should be "Creditor Name" or implicit Supplier. 
                 But let's match existing state usage. */}
                        <div className="space-y-2">
                            <Label className="text-xs font-bold">Name (Optional)</Label>
                            <Input
                                value={creditCustomerName}
                                onChange={(e) => onCreditCustomerNameChange(e.target.value)}
                                placeholder="Name"
                                className="h-9"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-bold">Phone (Optional)</Label>
                            <Input
                                value={creditCustomerPhone}
                                onChange={(e) => onCreditCustomerPhoneChange(e.target.value)}
                                placeholder="Phone"
                                className="h-9"
                            />
                        </div>
                        <div className="space-y-2">
                            <Label className="text-xs font-bold">Due Date</Label>
                            <Input
                                type="date"
                                value={creditDueDate ? creditDueDate.toISOString().split('T')[0] : ''}
                                onChange={(e) => onCreditDueDateChange(e.target.value ? new Date(e.target.value) : undefined)}
                                className="h-9"
                            />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
