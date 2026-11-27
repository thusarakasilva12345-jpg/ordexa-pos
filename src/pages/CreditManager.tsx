import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { CreditPurchase, CreditPurchaseStatus, PaymentMethod } from "@/types/pos";
import { listCreditPurchases, payCreditPurchase, updateCreditPurchaseStatus } from "@/lib/creditPurchaseApi";
import { diffInDays, getTodayInTimezone } from "@/lib/dateUtils";
import { format } from "date-fns";
import { Search, DollarSign, Package, AlertCircle } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const CreditManager = () => {
  const { theme } = useTheme();
  const [credits, setCredits] = useState<CreditPurchase[]>([]);
  const [filteredCredits, setFilteredCredits] = useState<CreditPurchase[]>([]);
  const [search, setSearch] = useState("");
  const [selectedTab, setSelectedTab] = useState<"payables" | "receivables">("payables");
  const [statusTab, setStatusTab] = useState<"pending" | "paid">("pending");
  const [paymentDialog, setPaymentDialog] = useState(false);
  const [detailDialog, setDetailDialog] = useState(false);
  const [selectedCredit, setSelectedCredit] = useState<CreditPurchase | null>(null);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("Cash");
  const [paymentNotes, setPaymentNotes] = useState("");
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    action: "cancel" | null;
    credit: CreditPurchase | null;
  }>({ open: false, action: null, credit: null });

  useEffect(() => {
    loadCredits();
  }, []);

  useEffect(() => {
    filterCredits();
  }, [credits, search, selectedTab, statusTab]);

  const loadCredits = async () => {
    try {
      const data = await listCreditPurchases();
      setCredits(data);
    } catch (error) {
      console.error('Error loading credits:', error);
      toast({
        title: "Error",
        description: "Failed to load credit purchases",
        variant: "destructive",
      });
    }
  };

  const filterCredits = () => {
    let filtered = credits;

    // Filter by type (Payable or Receivable)
    if (selectedTab === "payables") {
      filtered = filtered.filter(c => c.type === "Payable");
    } else if (selectedTab === "receivables") {
      filtered = filtered.filter(c => c.type === "Receivable");
    }

    // Filter by status
    if (statusTab === "pending") {
      filtered = filtered.filter(c => c.status === "Pending" || c.status === "PartialPaid" || c.status === "Overdue");
    } else if (statusTab === "paid") {
      filtered = filtered.filter(c => c.status === "FullyPaid" || c.status === "Cancelled");
    }

    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      filtered = filtered.filter(c =>
        c.supplierName?.toLowerCase().includes(q) ||
        c.invoiceNo?.toLowerCase().includes(q) ||
        false
      );
    }

    setFilteredCredits(filtered);
  };

  const getStatusBadge = (status: CreditPurchaseStatus) => {
    const variants: Record<CreditPurchaseStatus, { color: string; text: string }> = {
      "Pending": { color: "bg-yellow-100 text-yellow-800", text: "Pending" },
      "PartialPaid": { color: "bg-blue-100 text-blue-800", text: "Partially Paid" },
      "FullyPaid": { color: "bg-green-100 text-green-800", text: "Paid" },
      "Overdue": { color: "bg-red-100 text-red-800", text: "Overdue" },
      "Cancelled": { color: "bg-gray-100 text-gray-800", text: "Cancelled" },
    };
    const v = variants[status];
    return <Badge className={v.color}>{v.text}</Badge>;
  };

  const getDaysInfo = (dueDateISO: string) => {
    const days = diffInDays(dueDateISO, getTodayInTimezone());
    if (days < 0) {
      return <span className="text-red-600 font-semibold">Overdue by {Math.abs(days)} day(s)</span>;
    } else if (days === 0) {
      return <span className="text-orange-600 font-semibold">Due Today</span>;
    } else if (days <= 3) {
      return <span className="text-yellow-600">Due in {days} day(s)</span>;
    } else {
      return <span className="text-muted-foreground">{days} day(s) left</span>;
    }
  };

  const handlePayment = async () => {
    if (!selectedCredit) return;

    const amount = parseFloat(paymentAmount);
    if (isNaN(amount) || amount <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid payment amount",
        variant: "destructive"
      });
      return;
    }

    if (amount > selectedCredit.balanceAmount) {
      toast({
        title: "Amount Exceeds Balance",
        description: `Payment amount cannot exceed balance of Rs. ${selectedCredit.balanceAmount.toFixed(2)}`,
        variant: "destructive"
      });
      return;
    }

    try {
      await payCreditPurchase(selectedCredit.id, {
        amount,
        payment_method: paymentMethod,
        notes: paymentNotes
      });

      toast({
        title: "Payment Recorded",
        description: `Rs. ${amount.toFixed(2)} paid to ${selectedCredit.supplierName}`,
      });

      setPaymentDialog(false);
      setPaymentAmount("");
      setPaymentNotes("");
      setSelectedCredit(null);
      loadCredits();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to record payment",
        variant: "destructive"
      });
    }
  };

  const handleAction = async () => {
    if (!confirmDialog.credit) return;

    try {
      if (confirmDialog.action === "cancel") {
        await updateCreditPurchaseStatus(confirmDialog.credit.id, "Cancelled");
        toast({
          title: "Credit Cancelled",
          description: `Invoice ${confirmDialog.credit.invoiceNo} has been cancelled`,
        });
      }

      setConfirmDialog({ open: false, action: null, credit: null });
      loadCredits();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to update credit status",
        variant: "destructive"
      });
    }
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  // Calculate totals
  const payableCredits = credits.filter(c => c.type === "Payable");
  const receivableCredits = credits.filter(c => c.type === "Receivable");

  const totalPayable = payableCredits
    .filter(c => c.status === "Pending" || c.status === "PartialPaid" || c.status === "Overdue")
    .reduce((sum, c) => sum + Number(c.balanceAmount), 0);

  const totalReceivable = receivableCredits
    .filter(c => c.status === "Pending" || c.status === "PartialPaid" || c.status === "Overdue")
    .reduce((sum, c) => sum + Number(c.balanceAmount), 0);

  const totalOverduePayable = payableCredits
    .filter(c => (c.status === "Pending" || c.status === "PartialPaid" || c.status === "Overdue") && diffInDays(c.dueDateISO, getTodayInTimezone()) < 0)
    .reduce((sum, c) => sum + Number(c.balanceAmount), 0);

  const totalOverdueReceivable = receivableCredits
    .filter(c => (c.status === "Pending" || c.status === "PartialPaid" || c.status === "Overdue") && diffInDays(c.dueDateISO, getTodayInTimezone()) < 0)
    .reduce((sum, c) => sum + Number(c.balanceAmount), 0);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Credit Management" />
      <main className="px-4 py-4 flex-1">
        <Card>
          <CardHeader>
            <CardTitle className="text-5xl">Credit Purchase Manager</CardTitle>
            <p className="text-lg text-muted-foreground">Track goods purchased on credit from suppliers</p>
          </CardHeader>
          <CardContent>
            {/* Summary Cards */}
            <div className="grid md:grid-cols-3 gap-4 mb-6">
              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-lg text-muted-foreground">Credits to Pay (Payable)</p>
                      <p className="text-4xl font-bold text-red-600">{formatCurrency(totalPayable)}</p>
                      <p className="text-base text-muted-foreground mt-1">{payableCredits.length} suppliers</p>
                    </div>
                    <Package className="h-12 w-12 text-red-600" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-lg text-muted-foreground">Credits to Receive (Receivable)</p>
                      <p className="text-4xl font-bold text-green-600">{formatCurrency(totalReceivable)}</p>
                      <p className="text-base text-muted-foreground mt-1">{receivableCredits.length} customers</p>
                    </div>
                    <DollarSign className="h-12 w-12 text-green-600" />
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardContent className="pt-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-lg text-muted-foreground">Overdue Amount</p>
                      <p className="text-3xl font-bold text-amber-600">
                        Pay: {formatCurrency(totalOverduePayable)}
                      </p>
                      <p className="text-3xl font-bold text-orange-600">
                        Receive: {formatCurrency(totalOverdueReceivable)}
                      </p>
                    </div>
                    <AlertCircle className="h-12 w-12 text-amber-600" />
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Main Tabs: Payables vs Receivables */}
            <Tabs value={selectedTab} onValueChange={(v: any) => setSelectedTab(v)}>
              <TabsList className="grid w-full grid-cols-2 mb-4">
                <TabsTrigger value="payables" className="text-red-600 data-[state=active]:bg-red-100">
                  Credits to Pay (Suppliers)
                </TabsTrigger>
                <TabsTrigger value="receivables" className="text-green-600 data-[state=active]:bg-green-100">
                  Credits to Receive (Customers)
                </TabsTrigger>
              </TabsList>

              {/* Sub Tabs: Pending vs Paid */}
              <Tabs value={statusTab} onValueChange={(v: any) => setStatusTab(v)}>
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="pending">Pending/Partial</TabsTrigger>
                  <TabsTrigger value="paid">Paid/Cancelled</TabsTrigger>
                </TabsList>

                <div className="flex gap-4 mt-4 mb-6">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-muted-foreground h-4 w-4" />
                    <Input
                      placeholder={`Search by ${selectedTab === 'payables' ? 'supplier' : 'customer'} or invoice...`}
                      className="pl-10"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                </div>

                <TabsContent value="pending">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-lg">Invoice</TableHead>
                        <TableHead className="text-lg">{selectedTab === 'payables' ? 'Supplier' : 'Customer'}</TableHead>
                        <TableHead className="text-lg">Issue Date</TableHead>
                        <TableHead className="text-lg">Due Date</TableHead>
                        <TableHead className="text-right text-lg">Total Amount</TableHead>
                        <TableHead className="text-right text-lg">Paid</TableHead>
                        <TableHead className="text-right text-lg">Balance</TableHead>
                        <TableHead className="text-lg">Status</TableHead>
                        <TableHead className="text-lg">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredCredits.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="text-center text-muted-foreground text-lg">
                            No pending {selectedTab === 'payables' ? 'payables' : 'receivables'}
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredCredits.map((credit) => (
                          <TableRow key={credit.id}>
                            <TableCell className="font-medium text-lg">{credit.invoiceNo}</TableCell>
                            <TableCell className="text-lg">{credit.supplierName}</TableCell>
                            <TableCell className="text-lg">{format(new Date(credit.issueDateISO), 'MMM dd, yyyy')}</TableCell>
                            <TableCell>
                              <div className="flex flex-col">
                                <span className="text-lg">{format(new Date(credit.dueDateISO), 'MMM dd, yyyy')}</span>
                                <span className="text-base">{getDaysInfo(credit.dueDateISO)}</span>
                              </div>
                            </TableCell>
                            <TableCell className="text-right text-lg">{formatCurrency(credit.amount)}</TableCell>
                            <TableCell className="text-right text-green-600 text-lg">{formatCurrency(credit.paidAmount)}</TableCell>
                            <TableCell className="text-right font-semibold text-lg">{formatCurrency(credit.balanceAmount)}</TableCell>
                            <TableCell>{getStatusBadge(credit.status)}</TableCell>
                            <TableCell>
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => {
                                    setSelectedCredit(credit);
                                    setDetailDialog(true);
                                  }}
                                >
                                  Details
                                </Button>
                                <Button
                                  size="sm"
                                  onClick={() => {
                                    setSelectedCredit(credit);
                                    setPaymentAmount(credit.balanceAmount.toString());
                                    setPaymentDialog(true);
                                  }}
                                >
                                  {selectedTab === 'payables' ? 'Pay' : 'Receive'}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => setConfirmDialog({ open: true, action: "cancel", credit })}
                                >
                                  Cancel
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TabsContent>

                <TabsContent value="paid">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-lg">Invoice</TableHead>
                        <TableHead className="text-lg">{selectedTab === 'payables' ? 'Supplier' : 'Customer'}</TableHead>
                        <TableHead className="text-lg">Issue Date</TableHead>
                        <TableHead className="text-lg">Due Date</TableHead>
                        <TableHead className="text-right text-lg">Total Amount</TableHead>
                        <TableHead className="text-right text-lg">Paid</TableHead>
                        <TableHead className="text-lg">Status</TableHead>
                        <TableHead className="text-lg">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredCredits.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={8} className="text-center text-muted-foreground text-lg">
                            No paid or cancelled {selectedTab === 'payables' ? 'payables' : 'receivables'}
                          </TableCell>
                        </TableRow>
                      ) : (
                        filteredCredits.map((credit) => (
                          <TableRow key={credit.id}>
                            <TableCell className="font-medium text-lg">{credit.invoiceNo}</TableCell>
                            <TableCell className="text-lg">{credit.supplierName}</TableCell>
                            <TableCell className="text-lg">{format(new Date(credit.issueDateISO), 'MMM dd, yyyy')}</TableCell>
                            <TableCell className="text-lg">{format(new Date(credit.dueDateISO), 'MMM dd, yyyy')}</TableCell>
                            <TableCell className="text-right text-lg">{formatCurrency(credit.amount)}</TableCell>
                            <TableCell className="text-right text-green-600 text-lg">{formatCurrency(credit.paidAmount)}</TableCell>
                            <TableCell>{getStatusBadge(credit.status)}</TableCell>
                            <TableCell>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedCredit(credit);
                                  setDetailDialog(true);
                                }}
                              >
                                Details
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TabsContent>
              </Tabs>
            </Tabs>
          </CardContent>
        </Card>
      </main>

      {/* Payment Dialog */}
      <Dialog open={paymentDialog} onOpenChange={setPaymentDialog}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment</DialogTitle>
          </DialogHeader>
          {selectedCredit && (
            <div className="space-y-4">
              <div className="bg-muted p-3 rounded-md">
                <p className="text-sm"><strong>Supplier:</strong> {selectedCredit.supplierName}</p>
                <p className="text-sm"><strong>Invoice:</strong> {selectedCredit.invoiceNo}</p>
                <p className="text-sm"><strong>Total Amount:</strong> {formatCurrency(selectedCredit.amount)}</p>
                <p className="text-sm"><strong>Balance:</strong> {formatCurrency(selectedCredit.balanceAmount)}</p>
              </div>

              <div>
                <Label>Payment Amount</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={paymentAmount}
                  onChange={(e) => setPaymentAmount(e.target.value)}
                  placeholder="0.00"
                />
              </div>

              <div>
                <Label>Payment Method</Label>
                <Select value={paymentMethod} onValueChange={(v: PaymentMethod) => setPaymentMethod(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Card">Card</SelectItem>
                    <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Notes (Optional)</Label>
                <Input
                  value={paymentNotes}
                  onChange={(e) => setPaymentNotes(e.target.value)}
                  placeholder="Add any notes..."
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPaymentDialog(false)}>Cancel</Button>
            <Button onClick={handlePayment}>Record Payment</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Detail Dialog */}
      <Dialog open={detailDialog} onOpenChange={setDetailDialog}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Credit Purchase Details</DialogTitle>
          </DialogHeader>
          {selectedCredit && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Supplier</p>
                  <p className="font-medium">{selectedCredit.supplierName}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Invoice No</p>
                  <p className="font-medium">{selectedCredit.invoiceNo}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Issue Date</p>
                  <p className="font-medium">{format(new Date(selectedCredit.issueDateISO), 'MMM dd, yyyy')}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Due Date</p>
                  <p className="font-medium">{format(new Date(selectedCredit.dueDateISO), 'MMM dd, yyyy')}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Total Amount</p>
                  <p className="font-medium">{formatCurrency(selectedCredit.amount)}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Status</p>
                  <div>{getStatusBadge(selectedCredit.status)}</div>
                </div>
              </div>

              {selectedCredit.items && selectedCredit.items.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Items</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Item</TableHead>
                        <TableHead className="text-right">Qty</TableHead>
                        <TableHead className="text-right">Unit Cost</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedCredit.items.map((item, idx) => (
                        <TableRow key={idx}>
                          <TableCell>{item.itemName}</TableCell>
                          <TableCell className="text-right">{item.qty}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.unitCost)}</TableCell>
                          <TableCell className="text-right">{formatCurrency(item.lineTotal)}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {selectedCredit.payments && selectedCredit.payments.length > 0 && (
                <div>
                  <h4 className="font-semibold mb-2">Payment History</h4>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Date</TableHead>
                        <TableHead>Method</TableHead>
                        <TableHead className="text-right">Amount</TableHead>
                        <TableHead>Notes</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedCredit.payments.map((payment) => (
                        <TableRow key={payment.id}>
                          <TableCell>{format(new Date(payment.dateISO), 'MMM dd, yyyy')}</TableCell>
                          <TableCell>{payment.paymentMethod}</TableCell>
                          <TableCell className="text-right">{formatCurrency(payment.amount)}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{payment.notes || '-'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <div className="mt-2 text-right">
                    <p className="text-sm text-muted-foreground">Paid: {formatCurrency(selectedCredit.paidAmount)}</p>
                    <p className="text-sm font-semibold">Balance: {formatCurrency(selectedCredit.balanceAmount)}</p>
                  </div>
                </div>
              )}

              {selectedCredit.notes && (
                <div>
                  <p className="text-sm text-muted-foreground">Notes</p>
                  <p className="text-sm">{selectedCredit.notes}</p>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setDetailDialog(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirm Dialog */}
      <AlertDialog open={confirmDialog.open} onOpenChange={(open) => setConfirmDialog({ ...confirmDialog, open })}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm Action</AlertDialogTitle>
            <AlertDialogDescription>
              {confirmDialog.action === "cancel" && confirmDialog.credit && (
                `Are you sure you want to cancel credit purchase ${confirmDialog.credit.invoiceNo}? This action cannot be undone.`
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleAction}>Confirm</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Footer />
    </div>
  );
};

export default CreditManager;


