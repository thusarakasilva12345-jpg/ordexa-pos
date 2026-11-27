import { useState, useEffect } from 'react';
import { Plus, Trash2, Calendar, DollarSign, Building2, FileText, CheckSquare, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { useToast } from '@/hooks/use-toast';
import {
    listBankDeposits,
    createBankDeposit,
    deleteBankDeposit,
    getUnclearedCheques,
    type BankDeposit,
    type UnclearedCheque,
    type CreateBankDepositData
} from '@/lib/bankDepositApi';
import { listBankAccounts, type BankAccount } from '@/lib/bankApi';
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"; // Added Card components for consistent styling

export default function BankDeposits() {
    const [deposits, setDeposits] = useState<BankDeposit[]>([]);
    const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
    const [unclearedCheques, setUnclearedCheques] = useState<UnclearedCheque[]>([]);
    const [loading, setLoading] = useState(true);
    const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
    const [selectedBankAccount, setSelectedBankAccount] = useState('');
    const [depositType, setDepositType] = useState<'Cash' | 'ChequeReceived' | 'ChequeGiven'>('Cash');
    const [selectedCheques, setSelectedCheques] = useState<string[]>([]);
    const [clearChequeNow, setClearChequeNow] = useState(false);
    const { toast } = useToast();

    const [formData, setFormData] = useState<{
        deposit_date: string;
        amount: string;
        reason: string;
        source: 'business' | 'capital';
    }>({
        deposit_date: new Date().toISOString().split('T')[0],
        amount: '',
        reason: '',
        source: 'business'
    });

    useEffect(() => {
        loadData();
    }, []);

    useEffect(() => {
        if (selectedBankAccount && (depositType === 'ChequeReceived' || depositType === 'ChequeGiven')) {
            loadUnclearedCheques(selectedBankAccount, depositType);
        } else {
            setUnclearedCheques([]);
            setSelectedCheques([]);
        }
        setClearChequeNow(false);
    }, [selectedBankAccount, depositType]);

    const loadData = async () => {
        try {
            setLoading(true);
            const [depositsData, accountsData] = await Promise.all([
                listBankDeposits(),
                listBankAccounts()
            ]);
            setDeposits(depositsData);
            setBankAccounts(accountsData);
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message,
                variant: 'destructive',
            });
        } finally {
            setLoading(false);
        }
    };

    const loadUnclearedCheques = async (bankAccountId: string, chequeType: 'ChequeReceived' | 'ChequeGiven') => {
        try {
            const data = await getUnclearedCheques(bankAccountId, chequeType);
            setUnclearedCheques(data.cheques || []);
        } catch (error: any) {
            console.error('Error loading uncleared cheques:', error);
            toast({
                title: 'Error',
                description: error.message,
                variant: 'destructive',
            });
        }
    };

    const handleCreateDeposit = async () => {
        try {
            if (!selectedBankAccount) {
                toast({
                    title: 'Error',
                    description: 'Please select a bank account',
                    variant: 'destructive',
                });
                return;
            }

            const depositAmount = parseFloat(formData.amount);

            if (!depositAmount || depositAmount <= 0) {
                toast({
                    title: 'Error',
                    description: 'Please enter a valid amount',
                    variant: 'destructive',
                });
                return;
            }

            // For cheque deposits, ensure at least one cheque is selected
            if ((depositType === 'ChequeReceived' || depositType === 'ChequeGiven') && selectedCheques.length === 0) {
                toast({
                    title: 'Error',
                    description: 'Please select at least one cheque',
                    variant: 'destructive',
                });
                return;
            }

            const depositData: CreateBankDepositData = {
                bank_account_id: selectedBankAccount,
                deposit_date: formData.deposit_date,
                amount: depositAmount,
                deposit_type: depositType,
                source: formData.source,
                reason: formData.reason,
            };

            if ((depositType === 'ChequeReceived' || depositType === 'ChequeGiven') && selectedCheques.length > 0) {
                depositData.cheque_ids = selectedCheques;
                depositData.clear_cheque_now = clearChequeNow;
            }

            await createBankDeposit(depositData);

            toast({
                title: 'Success',
                description: 'Bank deposit created successfully',
            });

            setIsCreateDialogOpen(false);
            resetForm();
            loadData();
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message,
                variant: 'destructive',
            });
        }
    };

    const handleDeleteDeposit = async (id: string) => {
        if (!confirm('Are you sure you want to delete this deposit? This will reverse the deposit and unclear any cheques.')) {
            return;
        }

        try {
            await deleteBankDeposit(id);
            toast({
                title: 'Success',
                description: 'Deposit deleted successfully',
            });
            loadData();
        } catch (error: any) {
            toast({
                title: 'Error',
                description: error.message,
                variant: 'destructive',
            });
        }
    };

    const resetForm = () => {
        setFormData({
            deposit_date: new Date().toISOString().split('T')[0],
            amount: '',
            reason: '',
            source: 'business'
        });
        setSelectedBankAccount('');
        setDepositType('Cash');
        setSelectedCheques([]);
        setClearChequeNow(false);
    };

    const toggleChequeSelection = (chequeId: string) => {
        setSelectedCheques(prev =>
            prev.includes(chequeId)
                ? prev.filter(id => id !== chequeId)
                : [...prev, chequeId]
        );
    };

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('en-IN', {
            style: 'currency',
            currency: 'LKR',
            minimumFractionDigits: 2,
        }).format(amount);
    };

    const formatDate = (dateString: string) => {
        const [year, month, day] = dateString.split('T')[0].split('-').map(Number);
        const date = new Date(year, month - 1, day);
        return date.toLocaleDateString('en-GB', {
            day: '2-digit',
            month: 'short',
            year: 'numeric'
        });
    };

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <div className="container mx-auto p-6 space-y-6 flex-grow">
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-3xl font-bold flex items-center gap-2">
                            <Building2 className="h-8 w-8" />
                            Bank Deposits
                        </h1>
                        <p className="text-muted-foreground mt-1">
                            Manage cash deposits and cheque clearances
                        </p>
                    </div>
                    <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
                        <DialogTrigger asChild>
                            <Button onClick={() => setIsCreateDialogOpen(true)}>
                                <Plus className="mr-2 h-4 w-4" />
                                New Deposit
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                            <DialogHeader>
                                <DialogTitle>Create Bank Deposit</DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4 py-4">
                                <div className="space-y-2">
                                    <Label htmlFor="bank_account">Bank Account *</Label>
                                    <Select value={selectedBankAccount} onValueChange={setSelectedBankAccount}>
                                        <SelectTrigger>
                                            <SelectValue placeholder="Select bank account" />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {bankAccounts.map((account) => (
                                                <SelectItem key={account.account_id} value={account.account_id}>
                                                    {account.bank_name} - {account.account_number} (Balance: {formatCurrency(account.current_balance)})
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                {selectedBankAccount && (
                                    <div className="bg-muted/50 p-4 rounded-md space-y-3 border">
                                        <div className="flex items-center gap-2 pb-2 border-b">
                                            <Building2 className="h-4 w-4 text-muted-foreground" />
                                            <span className="font-semibold">
                                                {bankAccounts.find(a => a.account_id === selectedBankAccount)?.bank_name}
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-2 gap-4">
                                            <div>
                                                <Label className="text-xs text-muted-foreground">Account Number</Label>
                                                <p className="text-sm font-medium">
                                                    {bankAccounts.find(a => a.account_id === selectedBankAccount)?.account_number}
                                                </p>
                                            </div>
                                            <div>
                                                <Label className="text-xs text-muted-foreground">Account Holder</Label>
                                                <p className="text-sm font-medium">
                                                    {bankAccounts.find(a => a.account_id === selectedBankAccount)?.account_holder_name}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="pt-2 border-t">
                                            <Label className="text-xs text-muted-foreground">Current Balance</Label>
                                            <p className="text-xl font-bold text-green-600">
                                                {formatCurrency(bankAccounts.find(a => a.account_id === selectedBankAccount)?.current_balance || 0)}
                                            </p>
                                        </div>
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <Label htmlFor="deposit_type">Deposit Type *</Label>
                                    <Select value={depositType} onValueChange={(value: 'Cash' | 'ChequeReceived' | 'ChequeGiven') => setDepositType(value)}>
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Cash">Cash Deposit</SelectItem>
                                            <SelectItem value="ChequeReceived">Cheque Clearance (Received from customers)</SelectItem>
                                            <SelectItem value="ChequeGiven">Cheque Clearance (Given to suppliers)</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="source">Source *</Label>
                                    <Select
                                        value={formData.source || 'business'}
                                        onValueChange={(value: 'business' | 'capital') => setFormData({ ...formData, source: value })}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="business">Business Money (Reduces Cash Drawer)</SelectItem>
                                            <SelectItem value="capital">My Capital / External</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <p className="text-xs text-muted-foreground">
                                        {formData.source === 'business'
                                            ? "Money taken from daily sales/drawer. Will be recorded as an expense."
                                            : "Money introduced from personal funds. Does not affect drawer balance."}
                                    </p>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="deposit_date">Deposit Date *</Label>
                                    <Input
                                        id="deposit_date"
                                        type="date"
                                        value={formData.deposit_date}
                                        onChange={(e) => setFormData({ ...formData, deposit_date: e.target.value })}
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="amount">Deposit Amount *</Label>
                                    <Input
                                        id="amount"
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={formData.amount}
                                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                                    />
                                    {(depositType === 'ChequeReceived' || depositType === 'ChequeGiven') && (
                                        <p className="text-xs text-muted-foreground">
                                            Enter the actual amount received/deposited (may be less than cheque total)
                                        </p>
                                    )}
                                </div>

                                {(depositType === 'ChequeReceived' || depositType === 'ChequeGiven') && selectedBankAccount && (
                                    <div className="space-y-2">
                                        <Label>
                                            {depositType === 'ChequeReceived'
                                                ? 'Select Received Cheques to Clear (From customers)'
                                                : 'Select Given Cheques to Clear (To suppliers)'}
                                        </Label>
                                        {unclearedCheques.length === 0 ? (
                                            <p className="text-sm text-muted-foreground py-4 text-center border rounded-md">
                                                No uncleared {depositType === 'ChequeReceived' ? 'received' : 'given'} cheques available
                                            </p>
                                        ) : (
                                            <div className="border rounded-md max-h-64 overflow-y-auto">
                                                {unclearedCheques.map((cheque) => (
                                                    <div
                                                        key={cheque.id}
                                                        className="flex items-center space-x-3 p-3 hover:bg-muted/50 border-b last:border-0"
                                                    >
                                                        <Checkbox
                                                            checked={selectedCheques.includes(cheque.id)}
                                                            onCheckedChange={() => toggleChequeSelection(cheque.id)}
                                                        />
                                                        <div className="flex-1 grid grid-cols-4 gap-2 text-sm">
                                                            <div>
                                                                <span className="font-medium">{cheque.chequeNo}</span>
                                                            </div>
                                                            <div className="text-right font-semibold">
                                                                {formatCurrency(cheque.amount)}
                                                            </div>
                                                            <div className="text-muted-foreground">
                                                                {cheque.partyName}
                                                            </div>
                                                            <div className="text-muted-foreground text-right">
                                                                Due: {formatDate(cheque.dueDate)}
                                                            </div>
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                        {selectedCheques.length > 0 && (
                                            <>
                                                <div className="bg-blue-50 dark:bg-blue-950 p-3 rounded-md border border-blue-200 dark:border-blue-800">
                                                    <p className="text-sm font-medium text-blue-900 dark:text-blue-100">
                                                        Selected Cheque Total: {formatCurrency(
                                                            unclearedCheques
                                                                .filter(c => selectedCheques.includes(c.id))
                                                                .reduce((sum, c) => sum + c.amount, 0)
                                                        )}
                                                    </p>
                                                    <p className="text-xs text-blue-700 dark:text-blue-300 mt-1">
                                                        {selectedCheques.length} cheque(s) selected • Enter actual deposited amount above
                                                    </p>
                                                </div>

                                                <div className="flex items-start space-x-2 p-3 bg-amber-50 dark:bg-amber-950 rounded-md border border-amber-200 dark:border-amber-800">
                                                    <Checkbox
                                                        id="clearChequeNow"
                                                        checked={clearChequeNow}
                                                        onCheckedChange={(checked) => setClearChequeNow(checked as boolean)}
                                                    />
                                                    <div className="space-y-1 leading-none">
                                                        <label
                                                            htmlFor="clearChequeNow"
                                                            className="text-sm font-medium text-amber-900 dark:text-amber-100 cursor-pointer"
                                                        >
                                                            Clear Cheque Now
                                                        </label>
                                                        <p className="text-xs text-amber-700 dark:text-amber-300">
                                                            {depositType === 'ChequeGiven'
                                                                ? 'Mark cheque as cleared, reduce bank balance, and record as expense'
                                                                : 'Mark cheque as cleared and add amount to bank balance'}
                                                        </p>
                                                        <p className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                                                            If unchecked, you must manually clear the cheque in Cheque Manager
                                                        </p>
                                                    </div>
                                                </div>
                                            </>
                                        )}
                                    </div>
                                )}

                                <div className="space-y-2">
                                    <Label htmlFor="reason">Reason / Notes</Label>
                                    <Input
                                        id="reason"
                                        placeholder="e.g., Daily cash deposit, Cheque clearance"
                                        value={formData.reason}
                                        onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                                    />
                                </div>

                                <div className="flex justify-end gap-3 pt-4">
                                    <Button variant="outline" onClick={() => setIsCreateDialogOpen(false)}>
                                        Cancel
                                    </Button>
                                    <Button onClick={handleCreateDeposit}>
                                        Create Deposit
                                    </Button>
                                </div>
                            </div>
                        </DialogContent>
                    </Dialog>
                </div>

                {/* Deposits List */}
                <div className="bg-card rounded-lg border">
                    {loading ? (
                        <div className="flex items-center justify-center p-12">
                            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
                        </div>
                    ) : deposits.length === 0 ? (
                        <div className="text-center py-12">
                            <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                            <p className="text-muted-foreground">No deposits yet</p>
                            <p className="text-sm text-muted-foreground mt-1">
                                Create your first deposit to get started
                            </p>
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead className="border-b bg-muted/50">
                                    <tr>
                                        <th className="text-left p-4 font-semibold">Date</th>
                                        <th className="text-left p-4 font-semibold">Bank Account</th>
                                        <th className="text-left p-4 font-semibold">Type</th>
                                        <th className="text-left p-4 font-semibold">Amount</th>
                                        <th className="text-left p-4 font-semibold">Reason</th>
                                        <th className="text-left p-4 font-semibold">Cheques</th>
                                        <th className="text-right p-4 font-semibold">Actions</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {deposits.map((deposit) => (
                                        <tr key={deposit.id} className="border-b hover:bg-muted/30">
                                            <td className="p-4">
                                                <div className="flex items-center gap-2">
                                                    <Calendar className="h-4 w-4 text-muted-foreground" />
                                                    {formatDate(deposit.depositDate)}
                                                </div>
                                            </td>
                                            <td className="p-4">
                                                <div>
                                                    <div className="font-medium">{deposit.bankName}</div>
                                                    <div className="text-sm text-muted-foreground">
                                                        {deposit.accountNumber}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="p-4">
                                                <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${deposit.depositType === 'Cash'
                                                    ? 'bg-green-100 dark:bg-green-900 text-green-700 dark:text-green-100'
                                                    : 'bg-blue-100 dark:bg-blue-900 text-blue-700 dark:text-blue-100'
                                                    }`}>
                                                    {deposit.depositType === 'Cash' ? (
                                                        <DollarSign className="h-3 w-3" />
                                                    ) : (
                                                        <FileText className="h-3 w-3" />
                                                    )}
                                                    {deposit.depositType}
                                                </span>
                                            </td>
                                            <td className="p-4 font-semibold text-green-600 dark:text-green-400">
                                                +{formatCurrency(deposit.amount)}
                                            </td>
                                            <td className="p-4 text-sm text-muted-foreground">
                                                {deposit.reason || '-'}
                                            </td>
                                            <td className="p-4">
                                                {deposit.chequeIds.length > 0 ? (
                                                    <span className="inline-flex items-center gap-1 text-sm">
                                                        <CheckSquare className="h-4 w-4 text-blue-600" />
                                                        {deposit.chequeIds.length} cleared
                                                    </span>
                                                ) : (
                                                    <span className="text-muted-foreground">-</span>
                                                )}
                                            </td>
                                            <td className="p-4 text-right">
                                                <Button
                                                    variant="ghost"
                                                    size="sm"
                                                    onClick={() => handleDeleteDeposit(deposit.id)}
                                                    className="text-destructive hover:text-destructive"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
            <Footer />
        </div>
    );
}
