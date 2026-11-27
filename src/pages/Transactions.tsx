import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { hasPageAccess } from "@/lib/permissions";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Separator } from "@/components/ui/separator";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { format, addDays, subDays } from "date-fns";
import { ChevronLeft, ChevronRight, Search, Trash2, Printer, Edit, Save, X, AlertCircle, Plus, Minus, ArrowRightLeft } from "lucide-react";
import { PaymentMethod } from "@/types/pos";
import { listTransactions, getTransactionSummary, deleteTransaction as deleteTransactionApi, updateTransaction, Transaction } from "@/lib/transactionApi";
import { getUsers, User } from "@/lib/userApi";
import { ReceiptModal } from "@/components/pos/ReceiptModal";
import { getTodayFormatted, formatDateLocal } from "@/lib/dateUtils";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const Transactions = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState(getTodayFormatted());
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "Selling" | "Buying" | "Expense" | "BankDeposit">("all");
  const [paymentFilter, setPaymentFilter] = useState<"all" | PaymentMethod>("all");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [stats, setStats] = useState({ sales: 0, purchases: 0, expenses: 0 });
  const [userFilter, setUserFilter] = useState<string>("all");
  const [showDeleted, setShowDeleted] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [isEditing, setIsEditing] = useState(false);
  const [editedTransaction, setEditedTransaction] = useState<Transaction | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;

  // Check if user is a cashier (user role) - they only see their own transactions
  const isCashier = user?.role === 'user' || user?.role === 'cashier';
  const pageTitle = isCashier ? 'My Transactions' : 'All Transactions';

  useEffect(() => {
    loadData();
    if (!isCashier) {
      fetchUsers();
    }
  }, [selectedDate, searchQuery, typeFilter, paymentFilter, userFilter, showDeleted, user]);

  useEffect(() => {
    // Reset to page 1 when filters change
    setCurrentPage(1);
  }, [selectedDate, searchQuery, typeFilter, paymentFilter, userFilter, showDeleted]);

  const fetchUsers = async () => {
    try {
      const response = await getUsers();
      setUsers(response.users);
    } catch (error) {
      console.error("Failed to fetch users", error);
    }
  };

  const loadData = async () => {
    console.log('FRONTEND DEBUG: loadData called, showDeleted =', showDeleted);
    try {
      const [txnsResponse, summary] = await Promise.all([
        listTransactions({
          date: selectedDate,
          type: typeFilter,
          payment_method: paymentFilter,
          created_by: userFilter,
          include_deleted: showDeleted,
          search: searchQuery || undefined,
          page: 1,
          limit: 100
        }),
        getTransactionSummary({
          date: selectedDate,
          type: typeFilter,
          payment_method: paymentFilter,
          created_by: userFilter,
          search: searchQuery || undefined
        })
      ]);

      console.log("DEBUG: Fetched Transactions:", JSON.stringify(txnsResponse.transactions[0], null, 2));
      // @ts-ignore
      console.log("DEBUG STATUS:", txnsResponse.debug_status);



      // Filter transactions based on user role
      // Cashiers (user role) only see their own transactions
      // Managers/Admins see all transactions within their tenant
      let filteredTransactions = txnsResponse.transactions;
      if (isCashier && user) {
        filteredTransactions = txnsResponse.transactions.filter(
          txn => txn.created_by === user.id?.toString() || txn.created_by_username === user.username
        );
      }

      setTransactions(filteredTransactions);

      // Recalculate stats for the filtered transactions
      if (isCashier && user) {
        const myStats = filteredTransactions.reduce((acc, txn) => {
          const amount = typeof txn.amount === 'number' ? txn.amount : parseFloat(String(txn.amount)) || 0;
          if (txn.type === 'Selling') acc.sales += amount;
          if (txn.type === 'Buying') acc.purchases += amount;
          if (txn.type === 'Expense') acc.expenses += amount;
          return acc;
        }, { sales: 0, purchases: 0, expenses: 0 });
        setStats(myStats);
      } else {
        setStats({
          sales: summary.sales,
          purchases: summary.purchases,
          expenses: summary.expenses
        });
      }
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load transactions",
        variant: "destructive",
      });
    }
  };

  const handleQuickDay = (direction: "prev" | "next") => {
    const currentDate = new Date(selectedDate);
    const newDate = direction === "prev" ? subDays(currentDate, 1) : addDays(currentDate, 1);
    setSelectedDate(format(newDate, "yyyy-MM-dd"));
  };

  const handleRowClick = (txn: Transaction) => {
    setSelectedTransaction(txn);
    setEditedTransaction(txn);
    setIsEditing(false);
    setIsEditOpen(true);
  };

  const handleCloseEdit = () => {
    setIsEditOpen(false);
    setIsEditing(false);
    setSelectedTransaction(null);
    setEditedTransaction(null);
  };

  const handleStartEdit = () => {
    setIsEditing(true);
  };

  const handleCancelEdit = () => {
    setEditedTransaction(selectedTransaction);
    setIsEditing(false);
  };

  const handleSaveEdit = async () => {
    if (!editedTransaction) return;

    try {
      const updatedTransaction = await updateTransaction(editedTransaction.id, editedTransaction);

      // Update local state
      setSelectedTransaction(updatedTransaction);
      setTransactions(transactions.map(t =>
        t.id === updatedTransaction.id ? updatedTransaction : t
      ));

      toast({
        title: "Success",
        description: "Transaction updated successfully",
      });
      setIsEditing(false);
    } catch (error) {
      toast({
        title: "Error",
        description: error instanceof Error ? error.message : "Failed to update transaction",
        variant: "destructive",
      });
    }
  };

  const handleDelete = async () => {
    if (!selectedTransaction) return;

    try {
      await deleteTransactionApi(selectedTransaction.id);
      toast({
        title: "Success",
        description: "Transaction deleted successfully",
      });
      setDeleteConfirm(false);
      setIsEditOpen(false);
      loadData();
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete transaction",
        variant: "destructive",
      });
    }
  };

  const handleReprint = () => {
    if (selectedTransaction?.type === 'Selling') {
      setShowReceipt(true);
    }
  };

  const handlePrint = () => {
    if (!selectedTransaction) return;

    // Create printable content
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;

    const itemsHtml = selectedTransaction.items?.map(item => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #ddd;">${item.item_code}</td>
        <td style="padding: 8px; border-bottom: 1px solid #ddd;">${item.item_name}</td>
        <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right;">${item.quantity} ${item.unit}</td>
        <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right;">Rs. ${item.unit_price.toFixed(2)}</td>
        <td style="padding: 8px; border-bottom: 1px solid #ddd; text-align: right;">Rs. ${item.line_total.toFixed(2)}</td>
      </tr>
    `).join('') || '';

    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Transaction ${selectedTransaction.code}</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; max-width: 800px; margin: 0 auto; }
            .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #333; padding-bottom: 20px; }
            .header h1 { margin: 0; font-size: 24px; }
            .header p { margin: 5px 0; color: #666; }
            .details { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 30px; }
            .detail-item { }
            .detail-label { font-weight: bold; font-size: 12px; color: #666; text-transform: uppercase; }
            .detail-value { font-size: 16px; margin-top: 4px; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
            th { background: #f5f5f5; padding: 12px; text-align: left; font-weight: 600; border-bottom: 2px solid #ddd; }
            .total-row { font-weight: bold; font-size: 18px; background: #f9f9f9; }
            .notes { background: #f9f9f9; padding: 15px; border-radius: 4px; margin-top: 20px; }
            .footer { margin-top: 40px; text-align: center; color: #666; font-size: 12px; border-top: 1px solid #ddd; padding-top: 20px; }
            @media print {
              body { padding: 0; }
              .no-print { display: none; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>ORDEXIA</h1>
            <p>Transaction Details</p>
          </div>
          
          <div class="details">
            <div class="detail-item">
              <div class="detail-label">Transaction Code</div>
              <div class="detail-value">${selectedTransaction.code}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Type</div>
              <div class="detail-value">${selectedTransaction.type}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Date & Time</div>
              <div class="detail-value">${format(new Date(selectedTransaction.date_time), "dd/MM/yyyy hh:mm a")}</div>
            </div>
            <div class="detail-item">
              <div class="detail-label">Payment Method</div>
              <div class="detail-value">${selectedTransaction.payment_method}</div>
            </div>
            ${selectedTransaction.customer_name ? `
            <div class="detail-item">
              <div class="detail-label">Customer</div>
              <div class="detail-value">${selectedTransaction.customer_name}${selectedTransaction.customer_phone ? ' • ' + selectedTransaction.customer_phone : ''}</div>
            </div>` : ''}
            ${selectedTransaction.supplier_name ? `
            <div class="detail-item">
              <div class="detail-label">Supplier</div>
              <div class="detail-value">${selectedTransaction.supplier_name}</div>
            </div>` : ''}
            ${selectedTransaction.card_txn_no ? `
            <div class="detail-item">
              <div class="detail-label">Card Transaction No</div>
              <div class="detail-value">${selectedTransaction.card_txn_no}</div>
            </div>` : ''}
            ${selectedTransaction.qr_ref ? `
            <div class="detail-item">
              <div class="detail-label">QR Reference</div>
              <div class="detail-value">${selectedTransaction.qr_ref}</div>
            </div>` : ''}
          </div>
          
          ${selectedTransaction.items && selectedTransaction.items.length > 0 ? `
          <h2 style="margin-top: 30px; margin-bottom: 15px;">Items</h2>
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Item Name</th>
                <th style="text-align: right;">Quantity</th>
                <th style="text-align: right;">Unit Price</th>
                <th style="text-align: right;">Total</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>` : ''}
          
          <div class="total-row" style="padding: 15px; text-align: right;">
            Total Amount: Rs. ${selectedTransaction.amount.toFixed(2)}
          </div>
          
          ${selectedTransaction.notes ? `
          <div class="notes">
            <div style="font-weight: bold; margin-bottom: 8px;">Notes</div>
            <div>${selectedTransaction.notes}</div>
          </div>` : ''}
          
          <div class="footer">
            <p>Thank you for your business!</p>
            <p>Printed on ${format(new Date(), "dd/MM/yyyy hh:mm a")}</p>
          </div>
          
          <div class="no-print" style="text-align: center; margin-top: 20px;">
            <button onclick="window.print()" style="padding: 10px 20px; font-size: 16px; cursor: pointer;">Print</button>
            <button onclick="window.close()" style="padding: 10px 20px; font-size: 16px; cursor: pointer; margin-left: 10px;">Close</button>
          </div>
        </body>
      </html>
    `;

    printWindow.document.write(html);
    printWindow.document.close();
  };

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString("en-LK", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
  };

  const salesTotal = stats.sales;
  const purchasesTotal = stats.purchases;
  const expensesTotal = stats.expenses;

  // Pagination calculations
  const totalPages = Math.ceil(transactions.length / itemsPerPage);
  const startIndex = (currentPage - 1) * itemsPerPage;
  const endIndex = startIndex + itemsPerPage;
  const paginatedTransactions = transactions.slice(startIndex, endIndex);

  const handlePageChange = (page: number) => {
    setCurrentPage(page);
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="shadow-lg bg-gradient-to-r from-primary to-primary/80 py-4 px-6 rounded-t-lg text-white">
        <div className="w-full flex justify-between items-center">
          <div className="w-10"></div> {/* Spacer for centering */}
          <h1 className="text-3xl font-bold text-white text-center">Transactions</h1>
          <Button
            variant="ghost"
            size="sm"
            className="text-white hover:bg-white/10"
            onClick={() => navigate('/tools/cash-transfer')}
          >
            <ArrowRightLeft className="w-4 h-4 mr-2" />
            Reconcile Float
          </Button>
        </div>
      </header>

      <div className="p-6 space-y-6 flex-1">
        <Card>
          <CardHeader>
            <CardTitle className="text-5xl font-bold">{pageTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Date Navigation */}
            <div className="flex items-center gap-2">
              <Button variant="outline" size="icon" onClick={() => handleQuickDay("prev")}>
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="w-48"
              />
              <Button variant="outline" size="icon" onClick={() => handleQuickDay("next")}>
                <ChevronRight className="w-4 h-4" />
              </Button>
              <Button variant="outline" onClick={() => setSelectedDate(getTodayFormatted())}>
                Today
              </Button>
            </div>

            {/* Filters */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search code, payment, party..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>

              {!isCashier && (
                <Select value={userFilter} onValueChange={setUserFilter}>
                  <SelectTrigger>
                    <SelectValue placeholder="Filter by User" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Users</SelectItem>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={u.id}>
                        {u.username} ({u.role})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}

              <Select value={typeFilter} onValueChange={(v: any) => setTypeFilter(v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Types</SelectItem>
                  <SelectItem value="Selling">Selling</SelectItem>
                  <SelectItem value="Buying">Buying</SelectItem>
                  <SelectItem value="Expense">Expense</SelectItem>
                  <SelectItem value="BankDeposit">Bank Deposit</SelectItem>
                </SelectContent>
              </Select>
              <Select value={paymentFilter} onValueChange={(v: any) => setPaymentFilter(v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Payment Method" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Payments</SelectItem>
                  <SelectItem value="Cash">Cash</SelectItem>
                  <SelectItem value="Card">Card</SelectItem>
                  <SelectItem value="QR">QR</SelectItem>
                  <SelectItem value="Cheque">Cheque</SelectItem>
                  <SelectItem value="Credit">Credit</SelectItem>
                </SelectContent>
              </Select>


              <div className="flex items-center space-x-2 border rounded-md p-2 px-3">
                <Switch
                  id="show-deleted"
                  checked={showDeleted}
                  onCheckedChange={setShowDeleted}
                />
                <Label htmlFor="show-deleted" className="cursor-pointer">Show Deleted</Label>
              </div>
            </div>

            {/* Totals Bar */}
            <div className="flex gap-4 p-4 bg-muted/50 rounded-lg">
              <div className="flex-1">
                <div className="text-lg text-muted-foreground">Sales</div>
                <div className="text-4xl font-bold text-success">{formatCurrency(salesTotal)}</div>
              </div>
              <div className="flex-1">
                <div className="text-lg text-muted-foreground">Purchases</div>
                <div className="text-4xl font-bold text-error">{formatCurrency(purchasesTotal)}</div>
              </div>
              <div className="flex-1">
                <div className="text-lg text-muted-foreground">Expenses</div>
                <div className="text-4xl font-bold text-warning">{formatCurrency(expensesTotal)}</div>
              </div>
            </div>

            {/* Table */}
            <div className="border rounded-md">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="text-lg">Type</TableHead>
                    <TableHead className="text-lg">Code</TableHead>
                    <TableHead className="text-lg">Payment</TableHead>
                    <TableHead className="text-lg">Date</TableHead>
                    <TableHead className="text-lg">Time</TableHead>
                    <TableHead className="text-lg">Created By</TableHead>
                    <TableHead className="text-right text-lg">Amount</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground py-8 text-lg">
                        No transactions found
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedTransactions.map((txn) => (
                      <TableRow
                        key={txn.id}
                        className={`cursor-pointer hover:bg-muted/50 ${txn.is_deleted ? 'opacity-70 bg-red-500/20 hover:bg-red-500/30 border-l-4 border-red-500' : ''}`}
                        onClick={() => handleRowClick(txn)}
                      >
                        <TableCell>
                          <Badge variant={
                            txn.is_deleted ? 'outline' :
                              txn.type === 'Selling' ? 'default' :
                                txn.type === 'Buying' ? 'secondary' :
                                  txn.type === 'BankDeposit' ? 'secondary' :
                                    'destructive'
                          } className={txn.is_deleted ? 'text-red-500 border-red-500' : txn.type === 'BankDeposit' ? 'bg-blue-500/20 text-blue-600 border-blue-500' : ''}>
                            {txn.is_deleted ? 'Deleted' : txn.type === 'BankDeposit' ? 'Bank Deposit' : txn.type}
                          </Badge>
                        </TableCell>
                        <TableCell className={`font-medium text-lg ${txn.is_deleted ? 'line-through text-red-400' : ''}`}>
                          {txn.code}
                        </TableCell>
                        <TableCell className="text-lg">{txn.payment_method}</TableCell>
                        <TableCell className="text-lg">{format(new Date(txn.date_time), "dd/MM/yyyy")}</TableCell>
                        <TableCell className="text-lg">{format(new Date(txn.date_time), "hh:mm a")}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {txn.created_by_username || txn.created_by_name || '-'}
                        </TableCell>
                        <TableCell className={`text-right font-semibold text-lg ${txn.type === 'Selling' ? 'text-success' :
                          txn.type === 'Buying' ? 'text-error' :
                            'text-warning'
                          }`}>
                          {formatCurrency(txn.amount)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination Controls */}
            {transactions.length > 0 && (
              <div className="flex items-center justify-between px-2">
                <div className="text-lg text-muted-foreground">
                  Showing {startIndex + 1}-{Math.min(endIndex, transactions.length)} of {transactions.length} transactions
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(currentPage - 1)}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="w-4 h-4" />
                    Previous
                  </Button>
                  <div className="flex items-center gap-1">
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((page) => (
                      <Button
                        key={page}
                        variant={currentPage === page ? "default" : "outline"}
                        size="sm"
                        onClick={() => handlePageChange(page)}
                        className="w-9"
                      >
                        {page}
                      </Button>
                    ))}
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handlePageChange(currentPage + 1)}
                    disabled={currentPage === totalPages}
                  >
                    Next
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Transaction Detail Sheet */}
      <Sheet open={isEditOpen} onOpenChange={setIsEditOpen}>
        <SheetContent className="w-full sm:max-w-3xl overflow-y-auto">
          <SheetHeader>
            <div className="flex items-center justify-between">
              <div>
                <SheetTitle className="text-xl">
                  {selectedTransaction?.type} • {selectedTransaction?.code}
                </SheetTitle>
                <div className="text-sm text-muted-foreground mt-1">
                  {selectedTransaction && format(new Date(selectedTransaction.date_time), "dd/MM/yyyy hh:mm a")}
                </div>
              </div>
              {!isEditing && (
                <Button onClick={handleStartEdit} variant="outline" size="sm">
                  <Edit className="w-4 h-4 mr-2" />
                  Edit
                </Button>
              )}
            </div>
          </SheetHeader>

          {selectedTransaction && editedTransaction && (
            <div className="mt-6 space-y-6">
              {/* Basic Information */}
              <div className="space-y-4">
                <h3 className="font-semibold text-lg border-b pb-2">Transaction Information</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Transaction Type</Label>
                    {isEditing ? (
                      <div>
                        <Select
                          value={editedTransaction.type}
                          onValueChange={(v: any) => setEditedTransaction({ ...editedTransaction, type: v })}
                          disabled
                        >
                          <SelectTrigger className="mt-1">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="Selling">Selling</SelectItem>
                            <SelectItem value="Buying">Buying</SelectItem>
                            <SelectItem value="Expense">Expense</SelectItem>
                          </SelectContent>
                        </Select>
                        <p className="text-xs text-muted-foreground mt-1 flex items-start gap-1">
                          <AlertCircle className="w-3 h-3 mt-0.5 flex-shrink-0" />
                          <span>Transaction type cannot be changed. To change type, delete this transaction and create a new one.</span>
                        </p>
                      </div>
                    ) : (
                      <p className="text-sm font-medium mt-1">
                        <Badge variant={
                          selectedTransaction.type === 'Selling' ? 'default' :
                            selectedTransaction.type === 'Buying' ? 'secondary' :
                              'destructive'
                        }>
                          {selectedTransaction.type}
                        </Badge>
                      </p>
                    )}
                  </div>

                  <div>
                    <Label>Transaction Code</Label>
                    <p className="text-sm font-medium mt-1 font-mono">{selectedTransaction.code}</p>
                  </div>

                  <div>
                    <Label>Payment Method</Label>
                    {isEditing ? (
                      <Select
                        value={editedTransaction.payment_method}
                        onValueChange={(v: any) => setEditedTransaction({ ...editedTransaction, payment_method: v })}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Cash">Cash</SelectItem>
                          <SelectItem value="Card">Card</SelectItem>
                          <SelectItem value="QR">QR</SelectItem>
                          <SelectItem value="Cheque">Cheque</SelectItem>
                          <SelectItem value="Credit">Credit</SelectItem>
                          <SelectItem value="Bank Transfer">Bank Transfer</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="text-sm font-medium mt-1">
                        <Badge variant="outline">{selectedTransaction.payment_method}</Badge>
                      </p>
                    )}
                  </div>

                  <div>
                    <Label>Total Amount</Label>
                    {isEditing ? (
                      <Input
                        type="number"
                        step="0.01"
                        value={editedTransaction.amount}
                        onChange={(e) => setEditedTransaction({ ...editedTransaction, amount: parseFloat(e.target.value) || 0 })}
                        className="mt-1"
                      />
                    ) : (
                      <p className="text-lg font-bold mt-1 text-primary">{formatCurrency(selectedTransaction.amount)}</p>
                    )}
                  </div>

                  <div>
                    <Label>Date</Label>
                    {isEditing ? (
                      <Input
                        type="date"
                        value={format(new Date(editedTransaction.date_time), "yyyy-MM-dd")}
                        onChange={(e) => {
                          const currentTime = format(new Date(editedTransaction.date_time), "HH:mm:ss");
                          setEditedTransaction({ ...editedTransaction, date_time: `${e.target.value}T${currentTime}Z` });
                        }}
                        className="mt-1"
                      />
                    ) : (
                      <p className="text-sm font-medium mt-1">{format(new Date(selectedTransaction.date_time), "dd/MM/yyyy")}</p>
                    )}
                  </div>

                  <div>
                    <Label>Time</Label>
                    {isEditing ? (
                      <Input
                        type="time"
                        value={format(new Date(editedTransaction.date_time), "HH:mm")}
                        onChange={(e) => {
                          const currentDate = format(new Date(editedTransaction.date_time), "yyyy-MM-dd");
                          setEditedTransaction({ ...editedTransaction, date_time: `${currentDate}T${e.target.value}:00Z` });
                        }}
                        className="mt-1"
                      />
                    ) : (
                      <p className="text-sm font-medium mt-1">{format(new Date(selectedTransaction.date_time), "hh:mm a")}</p>
                    )}
                  </div>

                  {(selectedTransaction.created_by_name || selectedTransaction.created_by_username) && (
                    <div>
                      <Label>Created By</Label>
                      <p className="text-sm font-medium mt-1">
                        {selectedTransaction.created_by_name || selectedTransaction.created_by_username}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              <Separator />

              {/* Party Information */}
              {(selectedTransaction.customer_name || selectedTransaction.supplier_name || isEditing) && (
                <>
                  <div className="space-y-4">
                    <h3 className="font-semibold text-lg border-b pb-2">Party Information</h3>
                    <div className="grid grid-cols-2 gap-4">
                      {/* Customer fields for Selling and Expense (Paid To) */}
                      {(selectedTransaction.customer_name || (isEditing && (editedTransaction.type === 'Selling' || editedTransaction.type === 'Expense'))) && (
                        <>
                          <div>
                            <Label>{selectedTransaction.type === 'Expense' ? 'Paid To' : 'Customer Name'}</Label>
                            {isEditing ? (
                              <Input
                                value={editedTransaction.customer_name || ''}
                                onChange={(e) => setEditedTransaction({ ...editedTransaction, customer_name: e.target.value })}
                                className="mt-1"
                              />
                            ) : (
                              <p className="text-sm font-medium mt-1">{selectedTransaction.customer_name || '-'}</p>
                            )}
                          </div>
                          {selectedTransaction.type === 'Selling' && (
                            <div>
                              <Label>Customer Phone</Label>
                              {isEditing ? (
                                <Input
                                  value={editedTransaction.customer_phone || ''}
                                  onChange={(e) => setEditedTransaction({ ...editedTransaction, customer_phone: e.target.value })}
                                  className="mt-1"
                                />
                              ) : (
                                <p className="text-sm font-medium mt-1">{selectedTransaction.customer_phone || '-'}</p>
                              )}
                            </div>
                          )}
                        </>
                      )}

                      {/* Supplier field for Buying */}
                      {(selectedTransaction.supplier_name || (isEditing && editedTransaction.type === 'Buying')) && (
                        <div className="col-span-2">
                          <Label>Supplier</Label>
                          <p className="text-sm font-medium mt-1">{selectedTransaction.supplier_name || '-'}</p>
                          {isEditing && (
                            <p className="text-xs text-muted-foreground mt-1">
                              <AlertCircle className="w-3 h-3 inline mr-1" />
                              To change supplier, please delete this transaction and create a new one in the Buying page
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <Separator />
                </>
              )}

              {/* Payment Details */}
              {(selectedTransaction.card_txn_no || selectedTransaction.qr_ref || selectedTransaction.payment_method === 'Card' || selectedTransaction.payment_method === 'QR' || selectedTransaction.payment_method === 'Cheque' || selectedTransaction.payment_method === 'Bank Transfer' || (isEditing && (editedTransaction.payment_method === 'Card' || editedTransaction.payment_method === 'QR' || editedTransaction.payment_method === 'Cheque' || editedTransaction.payment_method === 'Bank Transfer'))) && (
                <>
                  <div className="space-y-4">
                    <h3 className="font-semibold text-lg border-b pb-2">Payment Details</h3>
                    <div className="grid grid-cols-2 gap-4">
                      {/* Card Payment Details */}
                      {((isEditing && editedTransaction.payment_method === 'Card') || (!isEditing && selectedTransaction.payment_method === 'Card')) && (
                        <div>
                          <Label>Card Transaction No</Label>
                          {isEditing ? (
                            <Input
                              value={editedTransaction.card_txn_no || ''}
                              onChange={(e) => setEditedTransaction({ ...editedTransaction, card_txn_no: e.target.value })}
                              className="mt-1"
                              placeholder="Enter card transaction number"
                            />
                          ) : (
                            <p className="text-sm font-medium mt-1 font-mono">{selectedTransaction.card_txn_no || '-'}</p>
                          )}
                        </div>
                      )}

                      {/* QR Payment Details */}
                      {((isEditing && editedTransaction.payment_method === 'QR') || (!isEditing && selectedTransaction.payment_method === 'QR')) && (
                        <div>
                          <Label>QR Reference</Label>
                          {isEditing ? (
                            <Input
                              value={editedTransaction.qr_ref || ''}
                              onChange={(e) => setEditedTransaction({ ...editedTransaction, qr_ref: e.target.value })}
                              className="mt-1"
                              placeholder="Enter QR reference"
                            />
                          ) : (
                            <p className="text-sm font-medium mt-1 font-mono">{selectedTransaction.qr_ref || '-'}</p>
                          )}
                        </div>
                      )}

                      {/* Cheque Payment Details */}
                      {((isEditing && editedTransaction.payment_method === 'Cheque') || (!isEditing && selectedTransaction.payment_method === 'Cheque')) && (
                        <>
                          <div>
                            <Label>Bank Name</Label>
                            {isEditing ? (
                              <Input
                                value={editedTransaction.bank_name || ''}
                                onChange={(e) => setEditedTransaction({ ...editedTransaction, bank_name: e.target.value })}
                                className="mt-1"
                                placeholder="Enter bank name"
                              />
                            ) : (
                              <p className="text-sm font-medium mt-1">{selectedTransaction.bank_name || '-'}</p>
                            )}
                          </div>
                          <div>
                            <Label>Cheque Number</Label>
                            {isEditing ? (
                              <Input
                                value={editedTransaction.cheque_no || ''}
                                onChange={(e) => setEditedTransaction({ ...editedTransaction, cheque_no: e.target.value })}
                                className="mt-1"
                                placeholder="Enter cheque number"
                              />
                            ) : (
                              <p className="text-sm font-medium mt-1 font-mono">{selectedTransaction.cheque_no || '-'}</p>
                            )}
                          </div>
                          <div>
                            <Label>Cheque Date</Label>
                            {isEditing ? (
                              <Input
                                type="date"
                                value={editedTransaction.cheque_date ? format(new Date(editedTransaction.cheque_date), "yyyy-MM-dd") : ''}
                                onChange={(e) => setEditedTransaction({ ...editedTransaction, cheque_date: e.target.value ? `${e.target.value}T00:00:00Z` : null })}
                                className="mt-1"
                              />
                            ) : (
                              <p className="text-sm font-medium mt-1">{selectedTransaction.cheque_date ? format(new Date(selectedTransaction.cheque_date), "dd/MM/yyyy") : '-'}</p>
                            )}
                          </div>
                          <div>
                            <Label>Cheque Amount</Label>
                            {isEditing ? (
                              <Input
                                type="number"
                                step="0.01"
                                value={editedTransaction.cheque_amount || editedTransaction.amount}
                                onChange={(e) => setEditedTransaction({ ...editedTransaction, cheque_amount: parseFloat(e.target.value) || 0 })}
                                className="mt-1"
                                placeholder="Enter cheque amount"
                              />
                            ) : (
                              <p className="text-sm font-medium mt-1">{formatCurrency(selectedTransaction.cheque_amount || selectedTransaction.amount)}</p>
                            )}
                          </div>
                        </>
                      )}

                      {/* Bank Transfer Details */}
                      {((isEditing && editedTransaction.payment_method === 'Bank Transfer') || (!isEditing && selectedTransaction.payment_method === 'Bank Transfer')) && (
                        <div>
                          <Label>Bank Name</Label>
                          {isEditing ? (
                            <Input
                              value={editedTransaction.bank_name || ''}
                              onChange={(e) => setEditedTransaction({ ...editedTransaction, bank_name: e.target.value })}
                              className="mt-1"
                              placeholder="Enter bank name"
                            />
                          ) : (
                            <p className="text-sm font-medium mt-1">{selectedTransaction.bank_name || '-'}</p>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                  <Separator />
                </>
              )}

              {/* Items */}
              {selectedTransaction.items && selectedTransaction.items.length > 0 && (
                <>
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b pb-2">
                      <h3 className="font-semibold text-lg">Items ({selectedTransaction.items.length})</h3>
                      {isEditing && (
                        <div className="bg-blue-50 dark:bg-blue-950 px-3 py-1 rounded-md border border-blue-200 dark:border-blue-800">
                          <p className="text-xs text-blue-700 dark:text-blue-300 flex items-center gap-1">
                            <AlertCircle className="w-3 h-3" />
                            <span>To add/remove items, please delete this transaction and create a new one</span>
                          </p>
                        </div>
                      )}
                    </div>
                    <div className="border rounded-lg overflow-hidden">
                      <Table>
                        <TableHeader>
                          <TableRow className="bg-muted/50">
                            <TableHead className="w-24">Code</TableHead>
                            <TableHead>Item Name</TableHead>
                            <TableHead className="w-32">Category</TableHead>
                            <TableHead className="text-right w-24">Unit Price</TableHead>
                            <TableHead className="text-right w-24">Quantity</TableHead>
                            <TableHead className="text-right w-32">Line Total</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {selectedTransaction.items.map((item, idx) => (
                            <TableRow key={idx} className="hover:bg-muted/30">
                              <TableCell className="text-sm font-mono">{item.item_code}</TableCell>
                              <TableCell className="font-medium">{item.item_name}</TableCell>
                              <TableCell className="text-sm text-muted-foreground">{item.category_name || '-'}</TableCell>
                              <TableCell className="text-right font-mono">{formatCurrency(item.unit_price)}</TableCell>
                              <TableCell className="text-right">
                                <span className="font-mono">{item.quantity} {item.unit}</span>
                              </TableCell>
                              <TableCell className="text-right font-semibold">{formatCurrency(item.line_total)}</TableCell>
                            </TableRow>
                          ))}
                          <TableRow className="bg-muted/50 font-bold">
                            <TableCell colSpan={5} className="text-right">Total Amount:</TableCell>
                            <TableCell className="text-right text-lg text-primary">{formatCurrency(selectedTransaction.amount)}</TableCell>
                          </TableRow>
                        </TableBody>
                      </Table>
                    </div>
                  </div>
                  <Separator />
                </>
              )}

              {/* Discount Information */}
              <div className="space-y-4">
                <h3 className="font-semibold text-lg border-b pb-2">Discount</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label>Discount Type</Label>
                    {isEditing ? (
                      <Select
                        value={editedTransaction.invoice_discount_type || "none"}
                        onValueChange={(v: any) => setEditedTransaction({ ...editedTransaction, invoice_discount_type: v === "none" ? null : v })}
                      >
                        <SelectTrigger className="mt-1">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">No Discount</SelectItem>
                          <SelectItem value="amount">Fixed Amount</SelectItem>
                          <SelectItem value="percentage">Percentage</SelectItem>
                        </SelectContent>
                      </Select>
                    ) : (
                      <p className="text-sm font-medium mt-1">{selectedTransaction.invoice_discount_type || '-'}</p>
                    )}
                  </div>
                  <div>
                    <Label>Discount Value</Label>
                    {isEditing ? (
                      <Input
                        type="number"
                        step="0.01"
                        value={editedTransaction.invoice_discount_value || 0}
                        onChange={(e) => setEditedTransaction({ ...editedTransaction, invoice_discount_value: parseFloat(e.target.value) || 0 })}
                        className="mt-1"
                        placeholder="Enter discount value"
                      />
                    ) : (
                      <p className="text-sm font-medium mt-1">
                        {selectedTransaction.invoice_discount_type === 'percentage'
                          ? `${selectedTransaction.invoice_discount_value}%`
                          : formatCurrency(selectedTransaction.invoice_discount_value || 0)}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Delivery Charge (for Buying transactions) */}
              {selectedTransaction.type === 'Buying' && (
                <>
                  <Separator />
                  <div className="space-y-4">
                    <h3 className="font-semibold text-lg border-b pb-2">Delivery Charge</h3>
                    <div>
                      <Label>Delivery Charge</Label>
                      {isEditing ? (
                        <Input
                          type="number"
                          step="0.01"
                          value={editedTransaction.delivery_charge || 0}
                          onChange={(e) => setEditedTransaction({ ...editedTransaction, delivery_charge: parseFloat(e.target.value) || 0 })}
                          className="mt-1"
                          placeholder="Enter delivery charge"
                        />
                      ) : (
                        <p className="text-sm font-medium mt-1">
                          {formatCurrency(selectedTransaction.delivery_charge || 0)}
                        </p>
                      )}
                    </div>
                  </div>
                </>
              )}
              <Separator />

              {/* Notes */}
              <div className="space-y-4">
                <h3 className="font-semibold text-lg border-b pb-2">Notes</h3>
                {isEditing ? (
                  <Textarea
                    value={editedTransaction.notes || ''}
                    onChange={(e) => setEditedTransaction({ ...editedTransaction, notes: e.target.value })}
                    rows={3}
                    placeholder="Add notes..."
                    className="resize-none"
                  />
                ) : (
                  <div className="bg-muted/50 p-4 rounded-lg min-h-[80px]">
                    <p className="text-sm whitespace-pre-wrap">{selectedTransaction.notes || 'No notes added'}</p>
                  </div>
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-2 pt-4 border-t">
                {isEditing ? (
                  <>
                    <Button onClick={handleSaveEdit} className="flex-1">
                      <Save className="w-4 h-4 mr-2" />
                      Save Changes
                    </Button>
                    <Button onClick={handleCancelEdit} variant="outline" className="flex-1">
                      <X className="w-4 h-4 mr-2" />
                      Cancel
                    </Button>
                  </>
                ) : (
                  <>
                    <Button onClick={handlePrint} variant="outline" className="flex-1">
                      <Printer className="w-4 h-4 mr-2" />
                      Print
                    </Button>
                    {selectedTransaction.type === 'Selling' && (
                      <Button onClick={handleReprint} variant="outline" className="flex-1">
                        <Printer className="w-4 h-4 mr-2" />
                        Receipt
                      </Button>
                    )}
                    <Button
                      onClick={() => setDeleteConfirm(true)}
                      variant="destructive"
                      className="flex-1"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Delete
                    </Button>
                  </>
                )}
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>

      {/* Delete Confirmation */}
      <AlertDialog open={deleteConfirm} onOpenChange={setDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Transaction</AlertDialogTitle>
            <AlertDialogDescription>
              This will delete the transaction and restore stock. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Receipt Modal */}
      {
        selectedTransaction && selectedTransaction.type === 'Selling' && (
          <ReceiptModal
            open={showReceipt}
            onOpenChange={setShowReceipt}
            transaction={{
              id: selectedTransaction.id,
              code: selectedTransaction.code,
              type: selectedTransaction.type,
              paymentMethod: selectedTransaction.payment_method as PaymentMethod,
              dateTimeISO: selectedTransaction.date_time,
              amount: selectedTransaction.amount,
              items: selectedTransaction.items?.map(item => ({
                itemId: item.item_id,
                itemCode: item.item_code,
                itemName: item.item_name,
                categoryName: item.category_name,
                unitPriceOrCost: item.unit_price,
                qty: item.quantity,
                lineTotal: item.line_total,
                unit: item.unit
              })) || [],
              customer: selectedTransaction.customer_name ? {
                name: selectedTransaction.customer_name,
                phone: selectedTransaction.customer_phone
              } : undefined,
              cardTxnNo: selectedTransaction.card_txn_no,
              qrRef: selectedTransaction.qr_ref,
              notes: selectedTransaction.notes
            }}
          />
        )
      }
      <Footer />
    </div >
  );
};

export default Transactions;


