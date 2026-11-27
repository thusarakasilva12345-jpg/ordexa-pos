import { useState, useEffect } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useToast } from "@/components/ui/use-toast";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Plus, ArrowRightLeft, Link as LinkIcon, AlertCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { format, subDays } from "date-fns";
import { TxnSummary } from "@/types/pos";
import { createTransaction, listTransactions, linkTransactions, getActiveUsers } from "@/lib/api";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";
import { ChevronLeft } from "lucide-react";
import { Link } from "react-router-dom";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

const CashTransfer = () => {
    const { user } = useAuth();
    const { toast } = useToast();
    const [activeTab, setActiveTab] = useState("floats");
    const [floats, setFloats] = useState<TxnSummary[]>([]);
    const [loading, setLoading] = useState(false);

    // New Float Form
    const [amount, setAmount] = useState("");
    const [notes, setNotes] = useState("");
    const [selectedUserId, setSelectedUserId] = useState("");
    const [users, setUsers] = useState<{ id: string, full_name: string, role: string }[]>([]);
    const [submitting, setSubmitting] = useState(false);

    // Reconciliation
    const [selectedFloat, setSelectedFloat] = useState<TxnSummary | null>(null);
    const [unlinkedExpenses, setUnlinkedExpenses] = useState<TxnSummary[]>([]);
    const [selectedExpenseIds, setSelectedExpenseIds] = useState<string[]>([]);
    const [reconciling, setReconciling] = useState(false);

    useEffect(() => {
        const loadUsers = async () => {
            try {
                const activeUsers = await getActiveUsers();
                setUsers(activeUsers);
            } catch (error) {
                console.error("Failed to load users", error);
            }
        };
        loadUsers();
    }, []);

    // Fetch Floats (Transfers)
    const fetchFloats = async () => {
        try {
            setLoading(true);
            // Default 30 days history for floats
            const startDate = new Date();
            startDate.setDate(startDate.getDate() - 30);
            const startDateStr = format(startDate, 'yyyy-MM-dd');

            console.log("DEBUG: Fetching floats for user:", user);

            const res = await listTransactions({
                type: 'Transfer',
                pageSize: 50,
                start_date: startDateStr,
                transfer_to_user_id: user?.id
            } as any);

            console.log("DEBUG: Floats response:", res);
            setFloats(res.rows);
        } catch (error) {
            console.error("Failed to fetch floats", error);
        } finally {
            setLoading(false);
        }
    };

    // Create New Float
    const handleCreateFloat = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedUserId) {
            toast({ title: "Recipient Required", description: "Please select a user to issue the float to", variant: "destructive" });
            return;
        }

        if (!amount || parseFloat(amount) <= 0) {
            toast({ title: "Invalid Amount", description: "Please enter a valid amount", variant: "destructive" });
            return;
        }

        try {
            setSubmitting(true);
            await createTransaction({
                type: "Transfer",
                paymentMethod: "Cash",
                amount: parseFloat(amount),
                notes: notes || "Manager Float",
                dateTimeISO: new Date().toISOString(),
                transferToUserId: selectedUserId,
                // Add other required fields if necessary
            } as any);

            toast({ title: "Success", description: "Manager Float created successfully" });
            setAmount("");
            setNotes("");
            setSelectedUserId("");
            setActiveTab("floats");
            fetchFloats();
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to create float", variant: "destructive" });
        } finally {
            setSubmitting(false);
        }
    };

    // Fetch Unlinked Expenses for current user when a float is selected
    const fetchUnlinkedExpenses = async () => {
        if (!user) return;
        try {
            // Fetch validation: type=Expense
            // We need to filter by created_by on client side if API doesn't support it in params (listTransactionsParams might not have createdBy)
            // But let's check listTransactionsParams: startDate, endDate, type, paymentMethod 
            // It does NOT have createdBy. 
            // So we fetch expenses and filter client side.
            const res = await listTransactions({ type: 'Expense', pageSize: 100 });

            // Filter: Created by me AND No parent_id
            const unlinked = res.rows.filter(txn =>
                String(txn.created_by) === String(user.id) && !txn.parent_id
            );

            setUnlinkedExpenses(unlinked);
        } catch (error) {
            console.error("Failed to fetch expenses", error);
        }
    };

    const handleOpenReconcile = (float: TxnSummary) => {
        setSelectedFloat(float);
        setSelectedExpenseIds([]);
        fetchUnlinkedExpenses();
    };

    const toggleExpenseSelection = (id: string) => {
        setSelectedExpenseIds(prev =>
            prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
        );
    };

    const handleLinkTransactions = async () => {
        if (!selectedFloat || selectedExpenseIds.length === 0) return;

        try {
            setReconciling(true);
            await linkTransactions(selectedFloat.id, selectedExpenseIds);

            toast({ title: "Success", description: "Expenses linked to float successfully" });
            setSelectedFloat(null);
            fetchFloats(); // Refresh floats list
        } catch (error) {
            console.error(error);
            toast({ title: "Error", description: "Failed to link transactions", variant: "destructive" });
        } finally {
            setReconciling(false);
        }
    };

    useEffect(() => {
        if (activeTab === "floats" && user) {
            fetchFloats();
        }
    }, [activeTab, user]);





    return (
        <div className="min-h-screen bg-background">
            <div className="sticky top-0 z-10">
                <PageHeaderWithNotifications title="Cash Transfer" />
            </div>

            <div className="container mx-auto p-4 space-y-6 max-w-6xl">
                <div className="flex items-center gap-2 mb-4">
                    <Button variant="ghost" size="icon" asChild>
                        <Link to="/selling">
                            <ChevronLeft className="h-6 w-6" />
                        </Link>
                    </Button>
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight">Manager Float Management</h1>
                        <p className="text-muted-foreground mt-1">Issue, track, and reconcile cash floats.</p>
                    </div>
                </div>

                <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
                    <TabsList className="grid w-full grid-cols-2 max-w-[400px]">
                        <TabsTrigger value="floats">Active Floats</TabsTrigger>
                        <TabsTrigger value="new">Issue Float</TabsTrigger>
                    </TabsList>

                    <TabsContent value="floats" className="mt-6">
                        <Card>
                            <CardHeader>
                                <CardTitle>Active Floats</CardTitle>
                                <CardDescription>View and manage active cash transfers.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Code</TableHead>
                                            <TableHead>Date</TableHead>
                                            <TableHead>Issued By</TableHead>
                                            <TableHead>Amount</TableHead>
                                            <TableHead>Notes</TableHead>
                                            <TableHead className="text-right">Actions</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {!floats || floats.length === 0 ? (
                                            <TableRow>
                                                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                                                    No active floats found.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            floats.map((float) => (
                                                <TableRow key={float.id}>
                                                    <TableCell className="font-medium">{float.code}</TableCell>
                                                    <TableCell>{format(new Date(float.date_time), "MMM dd, yyyy HH:mm")}</TableCell>
                                                    <TableCell>{float.created_by_username}</TableCell>
                                                    <TableCell>Rs. {float.amount.toLocaleString()}</TableCell>
                                                    <TableCell className="max-w-[200px] truncate">{float.notes}</TableCell>
                                                    <TableCell className="text-right">
                                                        <Button
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => handleOpenReconcile(float)}
                                                        >
                                                            <ArrowRightLeft className="mr-2 h-4 w-4" />
                                                            Reconcile
                                                        </Button>
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </CardContent>
                        </Card>

                        {/* Reconciliation Dialog - Managed outside the loop to be clean */}
                        <Dialog open={!!selectedFloat} onOpenChange={(open) => !open && setSelectedFloat(null)}>
                            <DialogContent className="max-w-3xl">
                                <DialogHeader>
                                    <DialogTitle>Reconcile Float: {selectedFloat?.code}</DialogTitle>
                                    <DialogDescription>
                                        Link your unmapped expenses to this float.
                                        <div className="mt-2 text-sm font-medium text-foreground">
                                            Float Amount: Rs. {selectedFloat?.amount.toLocaleString()}
                                        </div>
                                    </DialogDescription>
                                </DialogHeader>

                                <div className="py-4">
                                    <h4 className="mb-4 text-sm font-medium leading-none">Select Unlinked Expenses</h4>
                                    {unlinkedExpenses.length === 0 ? (
                                        <Alert>
                                            <AlertCircle className="h-4 w-4" />
                                            <AlertTitle>No Expenses Found</AlertTitle>
                                            <AlertDescription>
                                                You don't have any unlinked expenses to reconcile.
                                            </AlertDescription>
                                        </Alert>
                                    ) : (
                                        <ScrollArea className="h-[300px] border rounded-md p-4">
                                            <div className="space-y-4">
                                                {unlinkedExpenses.map((expense) => (
                                                    <div key={expense.id} className="flex items-center space-x-4 border-b pb-4 last:border-0 last:pb-0">
                                                        <Checkbox
                                                            id={expense.id}
                                                            checked={selectedExpenseIds.includes(expense.id)}
                                                            onCheckedChange={() => toggleExpenseSelection(expense.id)}
                                                        />
                                                        <div className="flex-1 space-y-1">
                                                            <Label htmlFor={expense.id} className="font-medium">
                                                                {expense.code} - {format(new Date(expense.date_time), "MMM dd")}
                                                            </Label>
                                                            <p className="text-sm text-muted-foreground">
                                                                {expense.notes || "No notes"}
                                                            </p>
                                                        </div>
                                                        <div className="font-bold">
                                                            Rs. {expense.amount.toLocaleString()}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </ScrollArea>
                                    )}

                                    <div className="flex justify-between items-center mt-4 bg-muted p-3 rounded-md">
                                        <span>Selected Total:</span>
                                        <span className="font-bold text-lg">
                                            Rs. {unlinkedExpenses
                                                .filter(e => selectedExpenseIds.includes(e.id))
                                                .reduce((sum, e) => sum + Number(e.amount), 0)
                                                .toLocaleString()}
                                        </span>
                                    </div>
                                </div>

                                <DialogFooter>
                                    <Button
                                        onClick={handleLinkTransactions}
                                        disabled={selectedExpenseIds.length === 0 || reconciling}
                                    >
                                        {reconciling ? "Linking..." : "Link Selected Expenses"}
                                    </Button>
                                </DialogFooter>
                            </DialogContent>
                        </Dialog>
                    </TabsContent>

                    <TabsContent value="new" className="mt-6">
                        <Card className="max-w-xl mx-auto">
                            <CardHeader>
                                <CardTitle>Issue New Float</CardTitle>
                                <CardDescription>Create a new cash transfer for a manager.</CardDescription>
                            </CardHeader>
                            <CardContent>
                                <form onSubmit={handleCreateFloat} className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="issue-to">Issue To</Label>
                                        <Select value={selectedUserId} onValueChange={setSelectedUserId} required>
                                            <SelectTrigger>
                                                <SelectValue placeholder="Select Manager/Staff" />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {users.map((u) => (
                                                    <SelectItem key={u.id} value={u.id}>
                                                        {u.full_name} ({u.role})
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                    </div>

                                    <div className="space-y-2">
                                        <Label htmlFor="amount">Amount (Rs.)</Label>
                                        <Input
                                            id="amount"
                                            type="number"
                                            placeholder="0.00"
                                            value={amount}
                                            onChange={(e) => setAmount(e.target.value)}
                                            required
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="notes">Notes / Reference</Label>
                                        <Input
                                            id="notes"
                                            placeholder="e.g. Weekly Manager Float"
                                            value={notes}
                                            onChange={(e) => setNotes(e.target.value)}
                                        />
                                    </div>
                                    <Button type="submit" className="w-full" disabled={submitting}>
                                        {submitting ? "Processing..." : "Issue Float"}
                                    </Button>
                                </form>
                            </CardContent>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div>
        </div>
    );
};

export default CashTransfer;
