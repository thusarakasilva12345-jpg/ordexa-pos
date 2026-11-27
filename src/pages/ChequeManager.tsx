import { useState, useEffect } from "react";
import Footer from "@/components/Footer";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Cheque, ChequeStatus } from "@/types/pos";
import { listCheques, clearCheque, updateChequeStatus } from "@/lib/chequeApi";
import { diffInDays, getTodayInTimezone } from "@/lib/dateUtils";
import { format } from "date-fns";
import { Search } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import { useSearchParams } from "react-router-dom";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";

const ChequeManager = () => {
  const { theme } = useTheme();
  const [searchParams] = useSearchParams();
  const [cheques, setCheques] = useState<Cheque[]>([]);
  const [filteredCheques, setFilteredCheques] = useState<Cheque[]>([]);
  const [selectedTab, setSelectedTab] = useState(searchParams.get('tab') || 'payables');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || "");
  const [filterStatus, setFilterStatus] = useState<ChequeStatus | 'all'>(searchParams.get('status') as ChequeStatus || 'all');
  const [filterBank, setFilterBank] = useState("all");
  const [confirmAction, setConfirmAction] = useState<{ cheque: Cheque; action: 'paid' | 'collected' | 'bounced' } | null>(null);

  useEffect(() => {
    loadCheques();
  }, []);

  useEffect(() => {
    filterChequeList();
  }, [cheques, selectedTab, searchQuery, filterStatus, filterBank]);

  const loadCheques = async () => {
    const result = await listCheques();
    setCheques(result);
  };

  const filterChequeList = () => {
    let filtered = cheques.filter(c =>
      selectedTab === 'payables' ? c.type === 'Issued' : c.type === 'Received'
    );

    if (filterStatus !== 'all') {
      filtered = filtered.filter(c => c.status === filterStatus);
    }

    if (filterBank !== 'all') {
      filtered = filtered.filter(c => c.bank === filterBank);
    }

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      filtered = filtered.filter(c =>
        c.chequeNo.toLowerCase().includes(query) ||
        c.bank.toLowerCase().includes(query) ||
        c.partyName.toLowerCase().includes(query)
      );
    }

    setFilteredCheques(filtered);
  };

  // Calculate totals
  const calculateTotals = (chequeList: Cheque[]) => {
    const pending = chequeList.filter(c => c.status === 'Pending').reduce((sum, c) => sum + Number(c.amount), 0);
    const cleared = chequeList.filter(c => c.status === 'Cleared').reduce((sum, c) => sum + Number(c.amount), 0);
    const bounced = chequeList.filter(c => c.status === 'Bounced').reduce((sum, c) => sum + Number(c.amount), 0);
    const total = chequeList.reduce((sum, c) => sum + Number(c.amount), 0);

    return { pending, cleared, bounced, total };
  };

  const payableTotals = calculateTotals(filteredCheques.filter(c => c.type === 'Issued'));
  const receivableTotals = calculateTotals(filteredCheques.filter(c => c.type === 'Received'));

  const handleAction = async () => {
    if (!confirmAction) return;

    const { cheque, action } = confirmAction;

    try {
      if (action === 'paid') {
        await clearCheque(cheque.id);
        toast({ title: "Success", description: `Cheque marked as paid and expense created` });
      } else if (action === 'collected') {
        await updateChequeStatus(cheque.id, 'Cleared');
        toast({ title: "Success", description: `Cheque marked as collected` });
      } else if (action === 'bounced') {
        await updateChequeStatus(cheque.id, 'Bounced');
        toast({ title: "Updated", description: `Cheque marked as bounced` });
      }

      await loadCheques();
    } catch (error) {
      toast({ title: "Error", description: "Failed to update cheque", variant: "destructive" });
    }

    setConfirmAction(null);
  };

  const formatCurrency = (amount: number) => `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`;

  const getStatusBadge = (cheque: Cheque) => {
    if (cheque.status === 'Cleared') {
      return <Badge className="bg-success text-success-foreground">Cleared</Badge>;
    }
    if (cheque.status === 'Bounced') {
      return <Badge className="bg-error text-error-foreground">Bounced</Badge>;
    }
    if (cheque.status === 'Cancelled') {
      return <Badge variant="secondary">Cancelled</Badge>;
    }

    const today = getTodayInTimezone();
    const daysLeft = diffInDays(cheque.dueDateISO, today);

    if (daysLeft < 0) {
      return <Badge className="bg-error text-error-foreground">Overdue ({Math.abs(daysLeft)}d)</Badge>;
    }
    if (daysLeft <= 15) {
      return <Badge className="bg-warning text-warning-foreground">Due in {daysLeft}d</Badge>;
    }
    return <Badge variant="outline">Pending</Badge>;
  };

  const uniqueBanks = Array.from(new Set(cheques.map(c => c.bank)));

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <PageHeaderWithNotifications title="Cheque Management" />
      <main className="px-4 py-4 flex-1">
        <Card>
          <CardHeader>
            <CardTitle className="text-5xl">Cheque Manager</CardTitle>
          </CardHeader>
          <CardContent>
            <Tabs value={selectedTab} onValueChange={setSelectedTab}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="payables">Payables (Given)</TabsTrigger>
                <TabsTrigger value="receivables">Receivables (Received)</TabsTrigger>
              </TabsList>

              <div className="flex gap-4 mt-4 mb-6">
                <div className="flex-1 relative">
                  <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search cheque no, bank, party..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={filterStatus} onValueChange={(v) => setFilterStatus(v as ChequeStatus | 'all')}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Status" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Status</SelectItem>
                    <SelectItem value="Pending">Pending</SelectItem>
                    <SelectItem value="Cleared">Cleared</SelectItem>
                    <SelectItem value="Bounced">Bounced</SelectItem>
                    <SelectItem value="Cancelled">Cancelled</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={filterBank} onValueChange={setFilterBank}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Bank" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Banks</SelectItem>
                    {uniqueBanks.map(bank => (
                      <SelectItem key={bank} value={bank}>{bank}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <TabsContent value="payables" className="space-y-4">
                {/* Payables Summary */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                  <Card className="bg-gradient-to-br from-red-50 to-red-100 dark:from-red-950 dark:to-red-900 border-red-200 dark:border-red-800">
                    <CardContent className="pt-6">
                      <div className="text-lg font-medium text-red-600 dark:text-red-300">Total Payable</div>
                      <div className="text-4xl font-bold text-red-700 dark:text-red-200 mt-2">
                        {formatCurrency(payableTotals.total)}
                      </div>
                      <div className="text-base text-red-600 dark:text-red-400 mt-1">All cheques given</div>
                    </CardContent>
                  </Card>

                  <Card className="bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-950 dark:to-orange-900 border-orange-200 dark:border-orange-800">
                    <CardContent className="pt-6">
                      <div className="text-lg font-medium text-orange-600 dark:text-orange-300">Pending</div>
                      <div className="text-4xl font-bold text-orange-700 dark:text-orange-200 mt-2">
                        {formatCurrency(payableTotals.pending)}
                      </div>
                      <div className="text-base text-orange-600 dark:text-orange-400 mt-1">Yet to be paid</div>
                    </CardContent>
                  </Card>

                  <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 border-green-200 dark:border-green-800">
                    <CardContent className="pt-6">
                      <div className="text-lg font-medium text-green-600 dark:text-green-300">Cleared</div>
                      <div className="text-4xl font-bold text-green-700 dark:text-green-200 mt-2">
                        {formatCurrency(payableTotals.cleared)}
                      </div>
                      <div className="text-base text-green-600 dark:text-green-400 mt-1">Already paid</div>
                    </CardContent>
                  </Card>

                  <Card className="bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-950 dark:to-gray-900 border-gray-200 dark:border-gray-800">
                    <CardContent className="pt-6">
                      <div className="text-lg font-medium text-gray-600 dark:text-gray-300">Bounced</div>
                      <div className="text-4xl font-bold text-gray-700 dark:text-gray-200 mt-2">
                        {formatCurrency(payableTotals.bounced)}
                      </div>
                      <div className="text-base text-gray-600 dark:text-gray-400 mt-1">Failed cheques</div>
                    </CardContent>
                  </Card>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="text-lg">Cheque No</TableHead>
                      <TableHead className="text-lg">Bank</TableHead>
                      <TableHead className="text-lg">Supplier</TableHead>
                      <TableHead className="text-right text-lg">Amount</TableHead>
                      <TableHead className="text-lg">Issue Date</TableHead>
                      <TableHead className="text-lg">Due Date</TableHead>
                      <TableHead className="text-lg">Status</TableHead>
                      <TableHead className="text-lg">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCheques.map((cheque) => (
                      <tr key={cheque.id}>
                        <TableCell className="font-medium text-lg">{cheque.chequeNo}</TableCell>
                        <TableCell className="text-lg">{cheque.bank}</TableCell>
                        <TableCell className="text-lg">{cheque.partyName}</TableCell>
                        <TableCell className="text-right font-semibold text-error text-lg">{formatCurrency(cheque.amount)}</TableCell>
                        <TableCell className="text-lg">{format(new Date(cheque.issueDateISO), 'yyyy-MM-dd')}</TableCell>
                        <TableCell className="text-lg">{format(new Date(cheque.dueDateISO), 'yyyy-MM-dd')}</TableCell>
                        <TableCell>{getStatusBadge(cheque)}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {cheque.status === 'Pending' && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => setConfirmAction({ cheque, action: 'paid' })}
                                >
                                  Mark as Paid
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setConfirmAction({ cheque, action: 'bounced' })}
                                >
                                  Bounced
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </tr>
                    ))}
                  </TableBody>
                </Table>
              </TabsContent>

              <TabsContent value="receivables" className="space-y-4">
                {/* Receivables Summary */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
                  <Card className="bg-gradient-to-br from-green-50 to-green-100 dark:from-green-950 dark:to-green-900 border-green-200 dark:border-green-800">
                    <CardContent className="pt-6">
                      <div className="text-sm font-medium text-green-600 dark:text-green-300">Total Receivable</div>
                      <div className="text-2xl font-bold text-green-700 dark:text-green-200 mt-2">
                        {formatCurrency(receivableTotals.total)}
                      </div>
                      <div className="text-xs text-green-600 dark:text-green-400 mt-1">All cheques received</div>
                    </CardContent>
                  </Card>

                  <Card className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-950 dark:to-blue-900 border-blue-200 dark:border-blue-800">
                    <CardContent className="pt-6">
                      <div className="text-sm font-medium text-blue-600 dark:text-blue-300">Pending</div>
                      <div className="text-2xl font-bold text-blue-700 dark:text-blue-200 mt-2">
                        {formatCurrency(receivableTotals.pending)}
                      </div>
                      <div className="text-xs text-blue-600 dark:text-blue-400 mt-1">Yet to collect</div>
                    </CardContent>
                  </Card>

                  <Card className="bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-950 dark:to-emerald-900 border-emerald-200 dark:border-emerald-800">
                    <CardContent className="pt-6">
                      <div className="text-sm font-medium text-emerald-600 dark:text-emerald-300">Collected</div>
                      <div className="text-2xl font-bold text-emerald-700 dark:text-emerald-200 mt-2">
                        {formatCurrency(receivableTotals.cleared)}
                      </div>
                      <div className="text-xs text-emerald-600 dark:text-emerald-400 mt-1">Already collected</div>
                    </CardContent>
                  </Card>

                  <Card className="bg-gradient-to-br from-gray-50 to-gray-100 dark:from-gray-950 dark:to-gray-900 border-gray-200 dark:border-gray-800">
                    <CardContent className="pt-6">
                      <div className="text-sm font-medium text-gray-600 dark:text-gray-300">Bounced</div>
                      <div className="text-2xl font-bold text-gray-700 dark:text-gray-200 mt-2">
                        {formatCurrency(receivableTotals.bounced)}
                      </div>
                      <div className="text-xs text-gray-600 dark:text-gray-400 mt-1">Failed cheques</div>
                    </CardContent>
                  </Card>
                </div>

                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cheque No</TableHead>
                      <TableHead>Bank</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead>Issue Date</TableHead>
                      <TableHead>Due Date</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCheques.map((cheque) => (
                      <tr key={cheque.id}>
                        <TableCell className="font-medium">{cheque.chequeNo}</TableCell>
                        <TableCell>{cheque.bank}</TableCell>
                        <TableCell>{cheque.partyName}</TableCell>
                        <TableCell className="text-right font-semibold text-success">{formatCurrency(cheque.amount)}</TableCell>
                        <TableCell>{format(new Date(cheque.issueDateISO), 'yyyy-MM-dd')}</TableCell>
                        <TableCell>{format(new Date(cheque.dueDateISO), 'yyyy-MM-dd')}</TableCell>
                        <TableCell>{getStatusBadge(cheque)}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {cheque.status === 'Pending' && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => setConfirmAction({ cheque, action: 'collected' })}
                                >
                                  Mark as Collected
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={() => setConfirmAction({ cheque, action: 'bounced' })}
                                >
                                  Bounced
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </tr>
                    ))}
                  </TableBody>
                </Table>
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </main>

      <AlertDialog open={!!confirmAction} onOpenChange={() => setConfirmAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {confirmAction?.action === 'paid' && 'Confirm Payment'}
              {confirmAction?.action === 'collected' && 'Confirm Collection'}
              {confirmAction?.action === 'bounced' && 'Mark as Bounced'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {confirmAction?.action === 'paid' &&
                `Pay ${formatCurrency(confirmAction.cheque.amount)} via Cheque ${confirmAction.cheque.chequeNo}? This will add an expense today.`
              }
              {confirmAction?.action === 'collected' &&
                `Mark cheque ${confirmAction.cheque.chequeNo} as collected?`
              }
              {confirmAction?.action === 'bounced' &&
                `Mark cheque ${confirmAction.cheque.chequeNo} as bounced?`
              }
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

export default ChequeManager;


