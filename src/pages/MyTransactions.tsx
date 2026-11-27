import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { toast } from "@/hooks/use-toast";
import { format, addDays, subDays, isSameDay } from "date-fns";
import { ChevronLeft, ChevronRight, Search, Printer, Trash2, Eye, WifiOff, Clock, TrendingDown, Package, Wallet } from "lucide-react";
import { PaymentMethod } from "@/types/pos";
import { listTransactions, getTransactionSummary, Transaction, deleteTransaction } from "@/lib/transactionApi";
import { getCachedTransactionsByDate, getCachedTransactionSummary } from "@/lib/db/transactionsCache";
import { getPendingTransactions, getSyncedTransactions, getAllLocalTransactionsByDate, deletePendingTransaction } from "@/lib/db/transactionStore";
import { ApprovalDialog } from "@/components/ApprovalDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ReceiptModal } from "@/components/pos/ReceiptModal";
import { getTodayFormatted } from "@/lib/dateUtils";
import { useTheme } from "@/contexts/ThemeContext";
import { useAuth } from "@/contexts/AuthContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const MyTransactions = () => {
  const { theme } = useTheme();
  const { user } = useAuth();
  const [selectedDate, setSelectedDate] = useState(getTodayFormatted());
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "Selling" | "Buying" | "Expense">("all");
  const [paymentFilter, setPaymentFilter] = useState<"all" | PaymentMethod>("all");
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [selectedTransaction, setSelectedTransaction] = useState<Transaction | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [stats, setStats] = useState({ sales: 0, purchases: 0, expenses: 0 });
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 10;
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null);
  const [showApprovalDialog, setShowApprovalDialog] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    loadData();
  }, [selectedDate, searchQuery, typeFilter, paymentFilter]);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedDate, searchQuery, typeFilter, paymentFilter]);

  // Auto-refresh when coming online (using both browser event and networkStatus service)
  useEffect(() => {
    let wasOffline = !navigator.onLine;

    const handleOnline = async () => {
      // Only process if we were actually offline
      if (!wasOffline) return;
      wasOffline = false;

      console.log('🌐 Internet restored - refreshing transactions...');

      toast({
        title: "🌐 Back Online!",
        description: "Syncing transactions...",
      });

      // Trigger sync first
      try {
        const { syncService } = await import('@/lib/sync/syncService');
        await syncService.syncAll();
        console.log('✅ Sync completed after coming online');
      } catch (err) {
        console.warn('Sync failed:', err);
      }

      // Then reload data - this will set isOfflineMode to false if API works
      loadData();
    };

    const handleOffline = () => {
      wasOffline = true;
    };

    // Browser events
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    // Also subscribe to networkStatus service for more accurate detection
    import('@/lib/sync/networkStatus').then(({ networkStatus }) => {
      const unsubscribe = networkStatus.subscribe((isOnline) => {
        if (isOnline && wasOffline) {
          console.log('🌐 NetworkStatus: Back online');
          handleOnline();
        } else if (!isOnline) {
          wasOffline = true;
          setIsOfflineMode(true);
        }
      });

      // Store unsubscribe for cleanup (in closure)
      return () => unsubscribe();
    });

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [selectedDate, typeFilter, paymentFilter]); // Re-subscribe when filters change

  // Helper: Convert pending transaction to Transaction format
  const pendingToTransaction = (pending: any): Transaction & { isPending?: boolean } => ({
    id: pending.localId,
    code: pending.serverCode || `LOCAL-${pending.localId.slice(-8)}`,
    type: pending.type as 'Selling' | 'Buying' | 'Expense',
    payment_method: pending.data.payment_method as any,
    date_time: pending.createdAt,
    amount: pending.data.total_amount || 0,
    customer_name: pending.data.customer_name,
    customer_phone: pending.data.customer_phone,
    notes: pending.data.notes,
    items: pending.data.items?.map((item: any) => ({
      item_id: item.item_id,
      item_code: item.item_code,
      item_name: item.item_name,
      category_name: item.category_name,
      unit: item.unit,
      unit_price: item.unit_price,
      quantity: item.quantity,
      line_total: item.line_total,
    })) || [],
    isPending: pending.status === 'pending' || pending.status === 'failed',
  });

  const loadData = async () => {
    setIsLoading(true);

    // Always load ALL local transactions (pending + synced) from IndexedDB first
    let localTxns: (Transaction & { isPending?: boolean; localId?: string })[] = [];
    try {
      const allLocal = await getAllLocalTransactionsByDate(selectedDate);
      // Filter by type and convert to Transaction format
      localTxns = allLocal
        .filter(p => typeFilter === 'all' || p.type === typeFilter)
        .map(local => ({
          id: local.localId,
          localId: local.localId,
          code: local.serverCode || `LOCAL-${local.localId.slice(-8)}`,
          type: local.type as 'Selling' | 'Buying' | 'Expense',
          payment_method: local.data.payment_method as any,
          date_time: local.createdAt,
          amount: local.data.total_amount || 0,
          customer_name: local.data.customer_name,
          customer_phone: local.data.customer_phone,
          notes: local.data.notes,
          items: local.data.items?.map((item: any) => ({
            item_id: item.item_id,
            item_code: item.item_code,
            item_name: item.item_name,
            category_name: item.category_name,
            unit: item.unit,
            unit_price: item.unit_price,
            quantity: item.quantity,
            line_total: item.line_total,
          })) || [],
          isPending: local.status === 'pending' || local.status === 'failed',
        }));

      console.log(`📋 Found ${localTxns.length} local transactions for ${selectedDate}`);
    } catch (err) {
      console.warn('Failed to load local transactions:', err);
    }

    try {
      // Try API first
      const [txnsResponse, summary] = await Promise.all([
        listTransactions({
          date: selectedDate,
          type: typeFilter,
          payment_method: paymentFilter,
          search: searchQuery || undefined,
          page: 1,
          limit: 100
        }),
        getTransactionSummary({ date: selectedDate })
      ]);

      // Filter transactions to only show current user's transactions
      const myTransactions = txnsResponse.transactions.filter(
        txn => txn.created_by_username === user?.username || txn.created_by === user?.id?.toString()
      );

      // Build a set of all server codes from API (these are authoritative)
      const apiCodes = new Set(myTransactions.map(t => t.code));

      // Only include local transactions that:
      // 1. Are truly pending (LOCAL- prefix, or no serverCode)
      // 2. AND don't already have a matching serverCode in API
      const uniqueLocal = localTxns.filter(local => {
        // If local transaction has a serverCode that matches API, skip it (already in API results)
        if (local.code && !local.code.startsWith('LOCAL-') && apiCodes.has(local.code)) {
          return false;
        }
        // Keep pending transactions (LOCAL- prefix)
        return true;
      });

      const allTransactions = [...uniqueLocal, ...myTransactions];

      // Sort by date descending
      allTransactions.sort((a, b) => new Date(b.date_time).getTime() - new Date(a.date_time).getTime());

      setTransactions(allTransactions);
      setIsOfflineMode(false);

      // Recalculate stats for current user only (include pending)
      const myStats = allTransactions.reduce((acc, txn) => {
        const amount = typeof txn.amount === 'number' ? txn.amount : parseFloat(txn.amount) || 0;
        if (txn.type === 'Selling') acc.sales += amount;
        if (txn.type === 'Buying') acc.purchases += amount;
        if (txn.type === 'Expense') acc.expenses += amount;
        return acc;
      }, { sales: 0, purchases: 0, expenses: 0 });

      setStats(myStats);
    } catch (error) {
      console.log('⚠️ API failed, trying cached transactions...');

      // Fall back to cached transactions
      try {
        const cachedTxns = await getCachedTransactionsByDate(
          selectedDate,
          selectedDate,
          typeFilter === 'all' ? undefined : typeFilter
        );

        // Convert cached format to Transaction format
        const convertedTxns: Transaction[] = cachedTxns.map(cached => ({
          id: cached.localId || cached.serverId || '',
          code: cached.serverCode || cached.localId || '',
          type: cached.type as 'Selling' | 'Buying' | 'Expense',
          payment_method: cached.data.payment_method as any,
          date_time: cached.createdAt,
          amount: cached.data.total_amount || 0,
          customer_name: cached.data.customer_name,
          customer_phone: cached.data.customer_phone,
          notes: cached.data.notes,
          items: cached.data.items?.map(item => ({
            item_id: item.item_id,
            item_code: item.item_code,
            item_name: item.item_name,
            category_name: item.category_name,
            unit: item.unit,
            unit_price: item.unit_price,
            quantity: item.quantity,
            line_total: item.line_total,
          })) || [],
        }));

        // Merge local with cached (local transactions always show first)
        const cachedCodes = new Set(convertedTxns.map(t => t.code));
        const uniqueLocalOffline = localTxns.filter(p => !cachedCodes.has(p.code));
        const allOfflineTxns = [...uniqueLocalOffline, ...convertedTxns];

        // Sort by date descending
        allOfflineTxns.sort((a, b) => new Date(b.date_time).getTime() - new Date(a.date_time).getTime());

        setTransactions(allOfflineTxns);
        setIsOfflineMode(true);

        // Calculate stats from all offline data
        const myStats = allOfflineTxns.reduce((acc, txn) => {
          const amount = typeof txn.amount === 'number' ? txn.amount : parseFloat(String(txn.amount)) || 0;
          if (txn.type === 'Selling') acc.sales += amount;
          if (txn.type === 'Buying') acc.purchases += amount;
          if (txn.type === 'Expense') acc.expenses += amount;
          return acc;
        }, { sales: 0, purchases: 0, expenses: 0 });

        setStats(myStats);

        const localCount = uniqueLocalOffline.length;
        const cachedCount = convertedTxns.length;

        if (allOfflineTxns.length > 0) {
          toast({
            title: "📴 Using Offline Data",
            description: `${localCount} local + ${cachedCount} cached transactions`,
          });
        } else {
          toast({
            title: "📴 Offline Mode",
            description: "No transactions for this date",
            variant: "destructive",
          });
        }
      } catch (cacheError) {
        console.error('Cache also failed:', cacheError);
        toast({
          title: "Error",
          description: "Failed to load transactions",
          variant: "destructive",
        });
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleQuickDay = (direction: "prev" | "next") => {
    const currentDate = new Date(selectedDate);
    const newDate = direction === "prev" ? subDays(currentDate, 1) : addDays(currentDate, 1);
    setSelectedDate(format(newDate, "yyyy-MM-dd"));
  };

  const handleRowClick = (txn: Transaction) => {
    setSelectedTransaction(txn);
    setIsDetailOpen(true);
  };

  const handleCloseDetail = () => {
    setIsDetailOpen(false);
    setSelectedTransaction(null);
  };

  const handlePrintReceipt = () => {
    setShowReceipt(true);
    setIsDetailOpen(false);
  };

  const handleDeleteClick = (txn: Transaction, e: React.MouseEvent) => {
    e.stopPropagation();
    console.log('Delete clicked for transaction:', txn.code);
    setTransactionToDelete(txn);

    const userRole = user?.role?.toLowerCase() || '';
    const isCashier = userRole === 'user' || userRole === 'cashier';

    console.log('User role:', userRole, 'Is cashier:', isCashier);

    if (isCashier) {
      // Cashier needs approval
      console.log('Showing approval dialog for cashier');
      setShowApprovalDialog(true);
    } else {
      // Admin/Manager can delete directly
      console.log('Showing delete confirmation for admin/manager');
      setShowDeleteConfirm(true);
    }
  };

  const handleApprovalGranted = async (approverUsername: string, approverPassword: string) => {
    // For cashiers, approval was granted, now show delete confirmation
    console.log('Approval granted, showing delete confirmation');
    setShowApprovalDialog(false);
    setShowDeleteConfirm(true);
  };

  const handleConfirmDelete = async () => {
    if (!transactionToDelete) {
      console.log('No transaction to delete');
      return;
    }

    const txn = transactionToDelete as any; // Cast to access isPending and localId
    console.log('Confirming delete for:', transactionToDelete.code, 'isPending:', txn.isPending);
    setIsDeleting(true);
    try {
      // Check if this is a pending local transaction (not yet synced to server)
      if (txn.isPending || transactionToDelete.code?.startsWith('LOCAL-')) {
        // Delete from local IndexedDB
        const localId = txn.localId || transactionToDelete.id;
        console.log('Deleting local pending transaction from IndexedDB:', localId);
        await deletePendingTransaction(localId);
        console.log('Local transaction deleted successfully');
      } else {
        // Delete from server API
        console.log('Calling deleteTransaction API...');
        await deleteTransaction(transactionToDelete.id);
        console.log('Server transaction deleted successfully');
      }

      toast({
        title: "Success",
        description: `Transaction ${transactionToDelete.code} deleted successfully`,
      });

      setShowDeleteConfirm(false);
      setTransactionToDelete(null);
      setIsDetailOpen(false);
      loadData(); // Reload transactions
    } catch (error: any) {
      console.error('Delete failed:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to delete transaction",
        variant: "destructive",
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCancelDelete = () => {
    setShowDeleteConfirm(false);
    setShowApprovalDialog(false);
    setTransactionToDelete(null);
  };

  const getPaymentMethodBadgeColor = (method: string) => {
    switch (method) {
      case "Cash": return "bg-green-500";
      case "Card": return "bg-blue-500";
      case "QR": return "bg-purple-500";
      case "Cheque": return "bg-orange-500";
      case "Credit": return "bg-red-500";
      case "Bank Transfer": return "bg-indigo-500";
      default: return "bg-gray-500";
    }
  };

  const getTypeBadgeColor = (type: string) => {
    switch (type) {
      case "Selling": return "bg-green-600";
      case "Buying": return "bg-blue-600";
      case "Expense": return "bg-red-600";
      default: return "bg-gray-600";
    }
  };

  // Pagination
  const totalPages = Math.ceil(transactions.length / itemsPerPage);
  const paginatedTransactions = transactions.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage
  );

  return (
    <div className="h-screen flex flex-col overflow-hidden bg-background transition-colors duration-300">
      <div className="flex-shrink-0">
        <PageHeaderWithNotifications title="My Transactions" />

        {/* Offline Mode Banner */}
        {isOfflineMode && (
          <div className="bg-amber-500/10 border-b border-amber-500/20 px-6 py-2 backdrop-blur-sm">
            <div className="flex items-center gap-3 text-amber-500 max-w-7xl mx-auto">
              <div className="p-1.5 bg-amber-500/20 rounded-full animate-pulse">
                <WifiOff className="h-4 w-4" />
              </div>
              <span className="text-sm font-semibold">
                You are currently offline. Showing cached transactions.
              </span>
            </div>
          </div>
        )}
      </div>

      <div className="flex-1 flex flex-col min-h-0 p-3 space-y-3 max-w-[1920px] mx-auto w-full">
        {/* Stats Cards Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 flex-shrink-0 animate-in fade-in slide-in-from-top-4 duration-500">
          {/* Sales Card */}
          <Card className="border-0 shadow-lg relative overflow-hidden group hover:shadow-xl transition-all duration-300 bg-card">
            <div className="absolute top-0 right-0 p-3 opacity-5 group-hover:opacity-10 transition-opacity transform group-hover:scale-110 duration-500">
              <TrendingDown className="h-16 w-16 text-emerald-500 rotate-180" />
            </div>
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-emerald-500"></div>
            <CardContent className="p-4 relative z-10">
              <div className="flex justify-between items-start mb-2">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-500">
                  <TrendingDown className="h-5 w-5 rotate-180" />
                </div>
                <Badge variant="outline" className="border-emerald-500/30 text-emerald-500 font-medium bg-emerald-500/5 text-[10px] h-5">
                  Total Sales
                </Badge>
              </div>
              <div>
                <p className="text-2xl font-black tracking-tighter text-foreground">
                  Rs. {Number(stats.sales || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5 font-medium uppercase tracking-wider">Recorded Sales</p>
              </div>
            </CardContent>
          </Card>

          {/* Purchases Card */}
          <Card className="border-0 shadow-lg relative overflow-hidden group hover:shadow-xl transition-all duration-300 bg-card">
            <div className="absolute top-0 right-0 p-3 opacity-5 group-hover:opacity-10 transition-opacity transform group-hover:scale-110 duration-500">
              <Package className="h-16 w-16 text-blue-500" />
            </div>
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-blue-500"></div>
            <CardContent className="p-4 relative z-10">
              <div className="flex justify-between items-start mb-2">
                <div className="p-2 rounded-xl bg-blue-500/10 text-blue-500">
                  <Package className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="border-blue-500/30 text-blue-500 font-medium bg-blue-500/5 text-[10px] h-5">
                  Total Purchases
                </Badge>
              </div>
              <div>
                <p className="text-2xl font-black tracking-tighter text-foreground">
                  Rs. {Number(stats.purchases || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5 font-medium uppercase tracking-wider">Recorded Purchases</p>
              </div>
            </CardContent>
          </Card>

          {/* Expenses Card */}
          <Card className="border-0 shadow-lg relative overflow-hidden group hover:shadow-xl transition-all duration-300 bg-card">
            <div className="absolute top-0 right-0 p-3 opacity-5 group-hover:opacity-10 transition-opacity transform group-hover:scale-110 duration-500">
              <Wallet className="h-16 w-16 text-orange-500" />
            </div>
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-orange-500"></div>
            <CardContent className="p-4 relative z-10">
              <div className="flex justify-between items-start mb-2">
                <div className="p-2 rounded-xl bg-orange-500/10 text-orange-500">
                  <Wallet className="h-5 w-5" />
                </div>
                <Badge variant="outline" className="border-orange-500/30 text-orange-500 font-medium bg-orange-500/5 text-[10px] h-5">
                  Total Expenses
                </Badge>
              </div>
              <div>
                <p className="text-2xl font-black tracking-tighter text-foreground">
                  Rs. {Number(stats.expenses || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5 font-medium uppercase tracking-wider">Recorded Expenses</p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Filters and Controls */}
        <Card className="border-0 shadow-md flex-shrink-0 transition-all hover:shadow-lg bg-card">
          <CardContent className="p-2">
            <div className="flex flex-col xl:flex-row gap-2 justify-between items-center">

              {/* Date Controls */}
              <div className="flex items-center gap-2 w-full xl:w-auto bg-muted/40 p-1 rounded-lg border border-border/50">
                <Button variant="ghost" size="icon" onClick={() => handleQuickDay("prev")} className="hover:bg-background rounded-md h-7 w-7">
                  <ChevronLeft className="h-3 w-3" />
                </Button>
                <div className="relative flex-1">
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className={cn(
                      "border-0 bg-transparent text-center font-semibold h-7 w-[130px] focus-visible:ring-0 px-0 text-xs",
                      "[&::-webkit-calendar-picker-indicator]:filter [&::-webkit-calendar-picker-indicator]:invert dark:[&::-webkit-calendar-picker-indicator]:invert-0"
                    )}
                  />
                </div>
                <Button variant="ghost" size="icon" onClick={() => handleQuickDay("next")} className="hover:bg-background rounded-md h-7 w-7">
                  <ChevronRight className="h-3 w-3" />
                </Button>
                <div className="h-3 w-[1px] bg-border mx-1"></div>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setSelectedDate(getTodayFormatted())}
                  className="mr-1 h-7 font-medium px-3 bg-background shadow-sm border border-border text-xs"
                >
                  Today
                </Button>
              </div>

              {/* Search and Filters */}
              <div className="flex flex-col sm:flex-row gap-2 w-full xl:w-auto">
                <div className="relative flex-1 sm:min-w-[200px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    placeholder="Search transaction code..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-8 h-8 bg-muted/40 border-border focus-visible:ring-primary/20 text-xs"
                  />
                </div>

                <Select value={typeFilter} onValueChange={(value: any) => setTypeFilter(value)}>
                  <SelectTrigger className="h-8 w-full sm:w-[120px] bg-muted/40 border-border text-xs">
                    <SelectValue placeholder="All Types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Types</SelectItem>
                    <SelectItem value="Selling">Selling</SelectItem>
                    <SelectItem value="Buying">Buying</SelectItem>
                    <SelectItem value="Expense">Expense</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={paymentFilter} onValueChange={(value: any) => setPaymentFilter(value)}>
                  <SelectTrigger className="h-8 w-full sm:w-[130px] bg-muted/40 border-border text-xs">
                    <SelectValue placeholder="All Payments" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Payments</SelectItem>
                    <SelectItem value="Cash">Cash</SelectItem>
                    <SelectItem value="Card">Card</SelectItem>
                    <SelectItem value="QR">QR</SelectItem>
                    <SelectItem value="Cheque">Cheque</SelectItem>
                    <SelectItem value="Credit">Credit</SelectItem>
                    <SelectItem value="Bank Transfer">Bank</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Transactions Table */}
        <Card className="border-0 shadow-xl flex-1 min-h-0 flex flex-col overflow-hidden bg-card">
          <CardHeader className="py-2 flex-shrink-0 border-b border-border/40 bg-muted/20">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="p-1.5 rounded-lg shadow-inner bg-primary/10">
                  <Clock className="h-4 w-4 text-primary" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold tracking-tight">Transaction History</CardTitle>
                  <p className="text-xs text-muted-foreground font-medium">
                    {transactions.length} record{transactions.length !== 1 ? 's' : ''} found
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <Button variant="outline" size="sm" className="hidden sm:flex gap-2 font-medium h-7 text-xs">
                  <Printer className="h-3.5 w-3.5" /> Print Report
                </Button>
              </div>
            </div>
          </CardHeader>
          <CardContent className="flex-1 overflow-hidden p-0 flex flex-col">
            <div className="flex-1 overflow-auto scrollbar-thin scrollbar-thumb-muted scrollbar-track-transparent">
              <Table>
                <TableHeader className="sticky top-0 z-10 shadow-sm backdrop-blur bg-background/90">
                  <TableRow className="hover:bg-transparent border-b border-border/50 h-9">
                    <TableHead className="font-semibold px-3 h-9 text-xs w-[100px]">Type</TableHead>
                    <TableHead className="font-semibold px-3 h-9 text-xs">Code</TableHead>
                    <TableHead className="font-semibold px-3 h-9 text-xs">Payment</TableHead>
                    <TableHead className="font-semibold px-3 h-9 text-xs">Date</TableHead>
                    <TableHead className="font-semibold px-3 h-9 text-xs">Time</TableHead>
                    <TableHead className="text-right font-semibold px-3 h-9 text-xs">Amount</TableHead>
                    <TableHead className="text-center font-semibold px-3 h-9 text-xs w-[80px]">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedTransactions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center text-muted-foreground h-32">
                        <div className="flex flex-col items-center justify-center p-6">
                          <Clock className="h-12 w-12 text-muted-foreground/30 mb-2" />
                          <p className="text-lg font-medium">No transactions found</p>
                          <p className="text-sm">Try changing the date or filters</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedTransactions.map((txn: any) => (
                      <TableRow
                        key={txn.id}
                        className={cn(
                          "hover:bg-muted/50 transition-all border-b border-border/50 cursor-pointer group h-10",
                          txn.isPending && "bg-amber-500/5 hover:bg-amber-500/10",
                          "data-[state=selected]:bg-muted"
                        )}
                        onClick={() => handleRowClick(txn)}
                      >
                        <TableCell className="px-3 py-1.5">
                          <div className="flex items-center gap-2">
                            <Badge className={cn("px-2 py-0.5 shadow-sm font-semibold capitalize border-0 text-[10px] h-5", getTypeBadgeColor(txn.type))}>
                              {txn.type}
                            </Badge>
                            {txn.isPending && (
                              <Badge variant="outline" className="text-amber-500 border-amber-500/50 text-[9px] px-1 py-0 uppercase tracking-wide">
                                Pending
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="px-3 py-1.5 font-mono text-xs">
                          <span className="font-bold opacity-80">{txn.code}</span>
                          {txn.isPending && (
                            <span className="text-[10px] text-amber-500 block font-normal mt-0.5">(Not synced)</span>
                          )}
                        </TableCell>
                        <TableCell className="px-3 py-1.5">
                          <Badge variant="secondary" className={cn("px-2 py-0 text-[10px] h-5 font-medium border text-white", getPaymentMethodBadgeColor(txn.payment_method))}>
                            {txn.payment_method}
                          </Badge>
                        </TableCell>
                        <TableCell className="px-3 py-1.5 text-muted-foreground font-medium text-xs">
                          {format(new Date(txn.date_time), "MMM dd, yyyy")}
                        </TableCell>
                        <TableCell className="px-3 py-1.5 text-muted-foreground text-xs font-mono">
                          {format(new Date(txn.date_time), "hh:mm a")}
                        </TableCell>
                        <TableCell className={cn(
                          "px-3 py-1.5 text-right font-bold text-sm tracking-tight",
                          txn.type === "Selling" ? "text-emerald-500" :
                            txn.type === "Buying" ? "text-blue-500" : "text-orange-500"
                        )}>
                          Rs. {Number(txn.amount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </TableCell>
                        <TableCell className="px-3 py-1.5">
                          <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 hover:bg-blue-500/10 hover:text-blue-500"
                              onClick={(e) => {
                                e.stopPropagation(); // Prevent row click
                                handleRowClick(txn);
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0 hover:bg-red-500/10 text-muted-foreground hover:text-red-500"
                              onClick={(e) => handleDeleteClick(txn, e)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination at bottom of card */}
            <div className="flex-shrink-0 p-3 border-t border-border/40 bg-muted/20">
              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="h-8"
                  >
                    Previous
                  </Button>
                  {Array.from({ length: totalPages }, (_, i) => i + 1).map(page => (
                    <Button
                      key={page}
                      variant={currentPage === page ? "default" : "outline"}
                      size="sm"
                      onClick={() => setCurrentPage(page)}
                      className={cn("h-8 w-8 p-0", currentPage !== page && "opacity-70 hover:opacity-100")}
                    >
                      {page}
                    </Button>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="h-8"
                  >
                    Next
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card >
      </div >

      {/* Transaction Detail Sheet */}
      < Sheet open={isDetailOpen} onOpenChange={setIsDetailOpen} >
        <SheetContent className="sm:max-w-2xl overflow-y-auto">
          <SheetHeader>
            <SheetTitle>Transaction Details</SheetTitle>
          </SheetHeader>

          {selectedTransaction && (
            <div className="space-y-6 py-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm text-muted-foreground">Code</p>
                  <p className="font-medium">{selectedTransaction.code}</p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Type</p>
                  <Badge className={cn("text-white", getTypeBadgeColor(selectedTransaction.type))}>
                    {selectedTransaction.type}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Date & Time</p>
                  <p className="font-medium">
                    {format(new Date(selectedTransaction.date_time), "MMM dd, yyyy hh:mm a")}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Payment Method</p>
                  <Badge className={cn("text-white", getPaymentMethodBadgeColor(selectedTransaction.payment_method))}>
                    {selectedTransaction.payment_method}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Amount</p>
                  <p className="text-xl font-bold text-primary">Rs. {Number(selectedTransaction.amount).toFixed(2)}</p>
                </div>
              </div>

              {selectedTransaction.notes && (
                <div>
                  <p className="text-sm text-muted-foreground mb-1">Notes</p>
                  <p className="text-sm">{selectedTransaction.notes}</p>
                </div>
              )}

              {selectedTransaction.items && selectedTransaction.items.length > 0 && (
                <div>
                  <p className="text-sm font-medium mb-2">Items</p>
                  <div className="border rounded-lg">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Item</TableHead>
                          <TableHead className="text-right">Qty</TableHead>
                          <TableHead className="text-right">Price</TableHead>
                          <TableHead className="text-right">Total</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {selectedTransaction.items.map((item, idx) => (
                          <TableRow key={idx}>
                            <TableCell>{item.item_name}</TableCell>
                            <TableCell className="text-right">{item.quantity}</TableCell>
                            <TableCell className="text-right">Rs. {Number(item.unit_price).toFixed(2)}</TableCell>
                            <TableCell className="text-right">Rs. {Number(item.line_total).toFixed(2)}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              <div className="flex gap-2">
                <Button onClick={handlePrintReceipt} className="flex-1">
                  <Printer className="h-4 w-4 mr-2" />
                  Print Receipt
                </Button>
                <Button variant="outline" onClick={handleCloseDetail} className="flex-1">
                  Close
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet >

      {/* Receipt Modal */}
      {
        selectedTransaction && showReceipt && (
          <ReceiptModal
            open={showReceipt}
            onOpenChange={setShowReceipt}
            transaction={{
              ...selectedTransaction,
              dateTimeISO: selectedTransaction.date_time,
              customer: selectedTransaction.customer_name ? {
                name: selectedTransaction.customer_name,
                phone: selectedTransaction.customer_phone || ''
              } : undefined
            } as any}
          />
        )
      }

      {/* Approval Dialog for Cashiers */}
      <ApprovalDialog
        open={showApprovalDialog}
        onOpenChange={setShowApprovalDialog}
        onApproved={handleApprovalGranted}
        title="Delete Transaction Approval"
        description="Manager or admin approval is required to delete this transaction."
        requiredRoles={['admin', 'super_admin', 'manager']}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Transaction</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete transaction <strong>{transactionToDelete?.code}</strong>?
              <br />
              Amount: <strong>Rs. {transactionToDelete ? Number(transactionToDelete.amount).toFixed(2) : '0.00'}</strong>
              <br />
              <span className="text-destructive font-semibold">This action cannot be undone.</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={handleCancelDelete} disabled={isDeleting}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              disabled={isDeleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Footer />
    </div>
  );
};

export default MyTransactions;
