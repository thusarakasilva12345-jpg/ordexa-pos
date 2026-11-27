import { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Pencil, Trash2, Plus, Building2, Search } from "lucide-react";
import Footer from "@/components/Footer";
import { useToast } from "@/hooks/use-toast";
import { listBankAccounts, createBankAccount, updateBankAccount, deleteBankAccount, BankAccount } from "@/lib/bankApi";

const BankManagement = () => {
    const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);
    const [filteredAccounts, setFilteredAccounts] = useState<BankAccount[]>([]);
    const [searchTerm, setSearchTerm] = useState("");
    const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
    const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [selectedAccount, setSelectedAccount] = useState<BankAccount | null>(null);
    const [loading, setLoading] = useState(false);
    const { toast } = useToast();

    const [formData, setFormData] = useState({
        bank_name: "",
        account_number: "",
        account_holder_name: "",
        branch: "",
        account_type: "Savings",
        ifsc_code: "",
        swift_code: "",
        current_balance: "0",
        is_card_machine_linked: false,
        card_commission_percentage: "0",
        notes: "",
    });

    useEffect(() => {
        loadBankAccounts();
    }, []);

    useEffect(() => {
        filterAccounts();
    }, [searchTerm, bankAccounts]);

    const loadBankAccounts = async () => {
        try {
            setLoading(true);
            const data = await listBankAccounts();
            setBankAccounts(data);
            setFilteredAccounts(data);
        } catch (error) {
            toast({
                title: "Error",
                description: "Failed to load bank accounts",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const filterAccounts = () => {
        if (!searchTerm) {
            setFilteredAccounts(bankAccounts);
            return;
        }

        const term = searchTerm.toLowerCase();
        const filtered = bankAccounts.filter(
            (acc) =>
                acc.bank_name.toLowerCase().includes(term) ||
                acc.account_number.toLowerCase().includes(term) ||
                acc.account_holder_name.toLowerCase().includes(term) ||
                (acc.branch && acc.branch.toLowerCase().includes(term))
        );
        setFilteredAccounts(filtered);
    };

    const resetForm = () => {
        setFormData({
            bank_name: "",
            account_number: "",
            account_holder_name: "",
            branch: "",
            account_type: "Savings",
            ifsc_code: "",
            swift_code: "",
            current_balance: "0",
            is_card_machine_linked: false,
            card_commission_percentage: "0",
            notes: "",
        });
    };

    const handleAdd = () => {
        resetForm();
        setIsAddDialogOpen(true);
    };

    const handleEdit = (account: BankAccount) => {
        setSelectedAccount(account);
        setFormData({
            bank_name: account.bank_name,
            account_number: account.account_number,
            account_holder_name: account.account_holder_name,
            branch: account.branch || "",
            account_type: account.account_type,
            ifsc_code: account.ifsc_code || "",
            swift_code: account.swift_code || "",
            current_balance: account.current_balance.toString(),
            is_card_machine_linked: account.is_card_machine_linked || false,
            card_commission_percentage: (account.card_commission_percentage || 0).toString(),
            notes: account.notes || "",
        });
        setIsEditDialogOpen(true);
    };

    const handleDelete = (account: BankAccount) => {
        setSelectedAccount(account);
        setIsDeleteDialogOpen(true);
    };

    const handleSubmitAdd = async () => {
        try {
            setLoading(true);
            await createBankAccount({
                ...formData,
                current_balance: parseFloat(formData.current_balance) || 0,
                is_card_machine_linked: formData.is_card_machine_linked,
                card_commission_percentage: parseFloat(formData.card_commission_percentage) || 0,
            });
            toast({
                title: "Success",
                description: "Bank account created successfully",
            });
            setIsAddDialogOpen(false);
            resetForm();
            loadBankAccounts();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to create bank account",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleSubmitEdit = async () => {
        if (!selectedAccount) return;

        try {
            setLoading(true);
            await updateBankAccount(selectedAccount.account_id, {
                ...formData,
                current_balance: parseFloat(formData.current_balance) || 0,
                is_card_machine_linked: formData.is_card_machine_linked,
                card_commission_percentage: parseFloat(formData.card_commission_percentage) || 0,
            });
            toast({
                title: "Success",
                description: "Bank account updated successfully",
            });
            setIsEditDialogOpen(false);
            setSelectedAccount(null);
            resetForm();
            loadBankAccounts();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to update bank account",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const handleConfirmDelete = async () => {
        if (!selectedAccount) return;

        try {
            setLoading(true);
            await deleteBankAccount(selectedAccount.account_id);
            toast({
                title: "Success",
                description: "Bank account deleted successfully",
            });
            setIsDeleteDialogOpen(false);
            setSelectedAccount(null);
            loadBankAccounts();
        } catch (error) {
            toast({
                title: "Error",
                description: error instanceof Error ? error.message : "Failed to delete bank account",
                variant: "destructive",
            });
        } finally {
            setLoading(false);
        }
    };

    const formatCurrency = (amount: number) => {
        return `Rs. ${amount.toLocaleString("en-LK", {
            minimumFractionDigits: 2,
            maximumFractionDigits: 2,
        })}`;
    };

    return (
        <div className="min-h-screen bg-background flex flex-col">
            <main className="container mx-auto px-4 py-6 flex-grow">
                <div className="mb-6 flex items-center justify-between">
                    <div>
                        <h1 className="text-3xl font-bold flex items-center gap-2">
                            <Building2 className="w-8 h-8" />
                            Bank Account Management
                        </h1>
                        <p className="text-muted-foreground mt-1">
                            Manage your business bank accounts
                        </p>
                    </div>
                    <Button onClick={handleAdd} className="gap-2">
                        <Plus className="w-4 h-4" />
                        Add Bank Account
                    </Button>
                </div>

                <Card>
                    <CardHeader>
                        <div className="flex items-center gap-4">
                            <div className="relative flex-1">
                                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground w-4 h-4" />
                                <Input
                                    placeholder="Search by bank name, account number, holder name..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="pl-10"
                                />
                            </div>
                        </div>
                    </CardHeader>
                    <CardContent>
                        {loading && bankAccounts.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                                Loading bank accounts...
                            </div>
                        ) : filteredAccounts.length === 0 ? (
                            <div className="text-center py-8 text-muted-foreground">
                                {searchTerm ? "No bank accounts found matching your search" : "No bank accounts found. Add one to get started."}
                            </div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Bank Name</TableHead>
                                        <TableHead>Account Number</TableHead>
                                        <TableHead>Account Holder</TableHead>
                                        <TableHead>Type</TableHead>
                                        <TableHead>Branch</TableHead>
                                        <TableHead className="text-right">Balance</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {filteredAccounts.map((account) => (
                                        <TableRow key={account.account_id}>
                                            <TableCell className="font-medium">
                                                {account.bank_name}
                                            </TableCell>
                                            <TableCell>{account.account_number}</TableCell>
                                            <TableCell>{account.account_holder_name}</TableCell>
                                            <TableCell>{account.account_type}</TableCell>
                                            <TableCell>{account.branch || "-"}</TableCell>
                                            <TableCell className="text-right font-semibold">
                                                {formatCurrency(account.current_balance)}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-2">
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => handleEdit(account)}
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </Button>
                                                    <Button
                                                        variant="ghost"
                                                        size="sm"
                                                        onClick={() => handleDelete(account)}
                                                    >
                                                        <Trash2 className="w-4 h-4 text-destructive" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </CardContent>
                </Card>

                {/* Add Dialog */}
                <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle>Add Bank Account</DialogTitle>
                            <DialogDescription>
                                Add a new bank account to your system
                            </DialogDescription>
                        </DialogHeader>

                        <div className="grid gap-4 py-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="bank_name">Bank Name *</Label>
                                    <Input
                                        id="bank_name"
                                        value={formData.bank_name}
                                        onChange={(e) =>
                                            setFormData({ ...formData, bank_name: e.target.value })
                                        }
                                        placeholder="e.g., Commercial Bank"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="account_number">Account Number *</Label>
                                    <Input
                                        id="account_number"
                                        value={formData.account_number}
                                        onChange={(e) =>
                                            setFormData({ ...formData, account_number: e.target.value })
                                        }
                                        placeholder="e.g., 1234567890"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="account_holder_name">Account Holder Name *</Label>
                                <Input
                                    id="account_holder_name"
                                    value={formData.account_holder_name}
                                    onChange={(e) =>
                                        setFormData({ ...formData, account_holder_name: e.target.value })
                                    }
                                    placeholder="e.g., Ordexia"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="account_type">Account Type</Label>
                                    <Select
                                        value={formData.account_type}
                                        onValueChange={(value) =>
                                            setFormData({ ...formData, account_type: value })
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Savings">Savings</SelectItem>
                                            <SelectItem value="Current">Current</SelectItem>
                                            <SelectItem value="Fixed Deposit">Fixed Deposit</SelectItem>
                                            <SelectItem value="Business">Business</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="branch">Branch</Label>
                                    <Input
                                        id="branch"
                                        value={formData.branch}
                                        onChange={(e) =>
                                            setFormData({ ...formData, branch: e.target.value })
                                        }
                                        placeholder="e.g., Colombo Main Branch"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="ifsc_code">IFSC/Sort Code</Label>
                                    <Input
                                        id="ifsc_code"
                                        value={formData.ifsc_code}
                                        onChange={(e) =>
                                            setFormData({ ...formData, ifsc_code: e.target.value })
                                        }
                                        placeholder="Optional"
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="swift_code">SWIFT Code</Label>
                                    <Input
                                        id="swift_code"
                                        value={formData.swift_code}
                                        onChange={(e) =>
                                            setFormData({ ...formData, swift_code: e.target.value })
                                        }
                                        placeholder="Optional"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="current_balance">Current Balance (Rs.)</Label>
                                <Input
                                    id="current_balance"
                                    type="number"
                                    step="0.01"
                                    value={formData.current_balance}
                                    onChange={(e) =>
                                        setFormData({ ...formData, current_balance: e.target.value })
                                    }
                                    placeholder="0.00"
                                />
                            </div>

                            <div className="space-y-4 border-t pt-4">
                                <h3 className="font-semibold text-sm">Card Machine Settings</h3>

                                <div className="flex items-center space-x-2">
                                    <input
                                        type="checkbox"
                                        id="is_card_machine_linked"
                                        checked={formData.is_card_machine_linked}
                                        onChange={(e) =>
                                            setFormData({ ...formData, is_card_machine_linked: e.target.checked })
                                        }
                                        className="w-4 h-4 rounded border-gray-300"
                                    />
                                    <Label htmlFor="is_card_machine_linked" className="font-normal cursor-pointer">
                                        Link this account to a card machine
                                    </Label>
                                </div>

                                {formData.is_card_machine_linked && (
                                    <div className="space-y-2">
                                        <Label htmlFor="card_commission_percentage">
                                            Card Commission Percentage (%)
                                        </Label>
                                        <Input
                                            id="card_commission_percentage"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            max="100"
                                            value={formData.card_commission_percentage}
                                            onChange={(e) =>
                                                setFormData({ ...formData, card_commission_percentage: e.target.value })
                                            }
                                            placeholder="e.g., 2.5 or 5.0"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            When card payments are deposited to this account, this percentage will be deducted as commission
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="notes">Notes</Label>
                                <Textarea
                                    id="notes"
                                    value={formData.notes}
                                    onChange={(e) =>
                                        setFormData({ ...formData, notes: e.target.value })
                                    }
                                    placeholder="Additional notes about this account"
                                    rows={3}
                                />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                variant="outline"
                                onClick={() => setIsAddDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button onClick={handleSubmitAdd} disabled={loading}>
                                {loading ? "Creating..." : "Create Account"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Edit Dialog */}
                <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
                    <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                        <DialogHeader>
                            <DialogTitle>Edit Bank Account</DialogTitle>
                            <DialogDescription>
                                Update bank account information
                            </DialogDescription>
                        </DialogHeader>

                        <div className="grid gap-4 py-4">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="edit_bank_name">Bank Name *</Label>
                                    <Input
                                        id="edit_bank_name"
                                        value={formData.bank_name}
                                        onChange={(e) =>
                                            setFormData({ ...formData, bank_name: e.target.value })
                                        }
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="edit_account_number">Account Number *</Label>
                                    <Input
                                        id="edit_account_number"
                                        value={formData.account_number}
                                        onChange={(e) =>
                                            setFormData({ ...formData, account_number: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="edit_account_holder_name">Account Holder Name *</Label>
                                <Input
                                    id="edit_account_holder_name"
                                    value={formData.account_holder_name}
                                    onChange={(e) =>
                                        setFormData({ ...formData, account_holder_name: e.target.value })
                                    }
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="edit_account_type">Account Type</Label>
                                    <Select
                                        value={formData.account_type}
                                        onValueChange={(value) =>
                                            setFormData({ ...formData, account_type: value })
                                        }
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="Savings">Savings</SelectItem>
                                            <SelectItem value="Current">Current</SelectItem>
                                            <SelectItem value="Fixed Deposit">Fixed Deposit</SelectItem>
                                            <SelectItem value="Business">Business</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="edit_branch">Branch</Label>
                                    <Input
                                        id="edit_branch"
                                        value={formData.branch}
                                        onChange={(e) =>
                                            setFormData({ ...formData, branch: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <Label htmlFor="edit_ifsc_code">IFSC/Sort Code</Label>
                                    <Input
                                        id="edit_ifsc_code"
                                        value={formData.ifsc_code}
                                        onChange={(e) =>
                                            setFormData({ ...formData, ifsc_code: e.target.value })
                                        }
                                    />
                                </div>

                                <div className="space-y-2">
                                    <Label htmlFor="edit_swift_code">SWIFT Code</Label>
                                    <Input
                                        id="edit_swift_code"
                                        value={formData.swift_code}
                                        onChange={(e) =>
                                            setFormData({ ...formData, swift_code: e.target.value })
                                        }
                                    />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="edit_current_balance">Current Balance (Rs.)</Label>
                                <Input
                                    id="edit_current_balance"
                                    type="number"
                                    step="0.01"
                                    value={formData.current_balance}
                                    onChange={(e) =>
                                        setFormData({ ...formData, current_balance: e.target.value })
                                    }
                                />
                            </div>

                            <div className="space-y-4 border-t pt-4">
                                <h3 className="font-semibold text-sm">Card Machine Settings</h3>

                                <div className="flex items-center space-x-2">
                                    <input
                                        type="checkbox"
                                        id="edit_is_card_machine_linked"
                                        checked={formData.is_card_machine_linked}
                                        onChange={(e) =>
                                            setFormData({ ...formData, is_card_machine_linked: e.target.checked })
                                        }
                                        className="w-4 h-4 rounded border-gray-300"
                                    />
                                    <Label htmlFor="edit_is_card_machine_linked" className="font-normal cursor-pointer">
                                        Link this account to a card machine
                                    </Label>
                                </div>

                                {formData.is_card_machine_linked && (
                                    <div className="space-y-2">
                                        <Label htmlFor="edit_card_commission_percentage">
                                            Card Commission Percentage (%)
                                        </Label>
                                        <Input
                                            id="edit_card_commission_percentage"
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            max="100"
                                            value={formData.card_commission_percentage}
                                            onChange={(e) =>
                                                setFormData({ ...formData, card_commission_percentage: e.target.value })
                                            }
                                            placeholder="e.g., 2.5 or 5.0"
                                        />
                                        <p className="text-xs text-muted-foreground">
                                            When card payments are deposited to this account, this percentage will be deducted as commission
                                        </p>
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label htmlFor="edit_notes">Notes</Label>
                                <Textarea
                                    id="edit_notes"
                                    value={formData.notes}
                                    onChange={(e) =>
                                        setFormData({ ...formData, notes: e.target.value })
                                    }
                                    rows={3}
                                />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                variant="outline"
                                onClick={() => setIsEditDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button onClick={handleSubmitEdit} disabled={loading}>
                                {loading ? "Updating..." : "Update Account"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>

                {/* Delete Dialog */}
                <Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                    <DialogContent>
                        <DialogHeader>
                            <DialogTitle>Delete Bank Account</DialogTitle>
                            <DialogDescription>
                                Are you sure you want to delete this bank account?
                                <br />
                                <strong className="text-foreground">
                                    {selectedAccount?.bank_name} - {selectedAccount?.account_number}
                                </strong>
                                <br />
                                This action cannot be undone.
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter>
                            <Button
                                variant="outline"
                                onClick={() => setIsDeleteDialogOpen(false)}
                            >
                                Cancel
                            </Button>
                            <Button
                                variant="destructive"
                                onClick={handleConfirmDelete}
                                disabled={loading}
                            >
                                {loading ? "Deleting..." : "Delete"}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </main>

            <Footer />
        </div>
    );
};

export default BankManagement;
