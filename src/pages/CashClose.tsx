import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import Footer from "@/components/Footer";
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Calculator, Save, TrendingUp, TrendingDown, History, Wallet, LayoutDashboard, Activity, RefreshCcw } from 'lucide-react';
import { apiRequest } from '@/config/api';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import { PageHeaderWithNotifications } from "@/components/PageHeaderWithNotifications";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { useNavigate } from 'react-router-dom';

// Types matching backend
interface CashCount {
  [denomination: number]: number;
}

interface LastClosedSession {
  closingBalance: number;
  closingTime: string;
  difference: number;
}

// Expanded interface for Active Sessions Monitor
interface ActiveSession {
  id: string;
  userId: string;
  username: string;
  fullName: string;
  openingBalance: number;
  openingTime: string;
  status: 'open';
  notes?: string;
  cashSales: number;
  cashExpenses: number;
  cashBuyings: number;
  expectedInDrawer: number;
}

interface CashSession {
  id: string;
  date: string;
  openingBalance: number;
  openingCounts: CashCount;
  openingTime: string;
  closingBalance?: number;
  closingCounts?: CashCount;
  closingTime?: string;
  cashSales?: number;
  cashExpenses?: number;
  cashBuyings?: number;
  expectedClosing?: number;
  difference?: number;
  status: 'open' | 'closed';
  userId: string;
  username: string;
  notes?: string;
  bankDeposit?: number;
}

const denominationValues = [5000, 2000, 1000, 500, 100, 50, 20, 10, 5, 2, 1];

export default function CashClose() {
  const { user } = useAuth();
  const navigate = useNavigate();
  // safely cast role to string to avoid literal type mismatch if 'manager' is missing from type definition
  const userRole = user?.role as string;
  const isAdminOrManager = ['admin', 'manager', 'super_admin'].includes(userRole);

  // Tabs: 'monitor' (for admins), 'current' (closing), 'history'
  const [activeTab, setActiveTab] = useState<'monitor' | 'current' | 'history'>(isAdminOrManager ? 'monitor' : 'current');

  const [session, setSession] = useState<CashSession | null>(null);
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<CashSession[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  // lastClosed removed as requested

  // Monitor State
  const [activeSessions, setActiveSessions] = useState<ActiveSession[]>([]);
  const [isLoadingMonitor, setIsLoadingMonitor] = useState(false);

  // Form State
  const [manualActualCash, setManualActualCash] = useState<string>('');
  const [bankDeposit, setBankDeposit] = useState<string>('0');
  const [note, setNote] = useState('');
  const [carryForward, setCarryForward] = useState(true);

  useEffect(() => {
    loadActiveSession();
    if (isAdminOrManager) {
      loadMonitor();
    }
  }, [isAdminOrManager]);

  useEffect(() => {
    if (activeTab === 'history') {
      loadHistory();
    } else if (activeTab === 'monitor' && isAdminOrManager) {
      loadMonitor();
    }
  }, [activeTab, isAdminOrManager]);

  const loadActiveSession = async () => {
    try {
      const response = await apiRequest<any>('/cash-register/status');
      const data = response.data || response;

      if (data && data.status === 'open') {
        setSession(data);
      } else {
        setSession(null); // No open session
      }
    } catch (error) {
      console.error("Failed to load session:", error);
    }
  };

  const loadMonitor = async () => {
    setIsLoadingMonitor(true);
    try {
      const response = await apiRequest<ActiveSession[]>('/cash-register/active');
      // Check if response is the array or if it's wrapped
      const data = (response as any).data || response;
      if (Array.isArray(data)) {
        setActiveSessions(data);
      }
    } catch (error) {
      console.error("Failed to load active sessions:", error);
    } finally {
      setIsLoadingMonitor(false);
    }
  };

  const loadHistory = async () => {
    setIsLoadingHistory(true);
    try {
      const response = await apiRequest<any>('/cash-register/history?limit=20');
      const data = response.data || response;
      if (data && data.items) {
        setHistory(data.items);
      }
    } catch (error) {
      console.error("Failed to load history", error);
    } finally {
      setIsLoadingHistory(false);
    }
  };

  const actualCash = parseFloat(manualActualCash) || 0;

  // Calculate Expected
  const opening = session ? parseFloat(session.openingBalance.toString()) : 0;
  const sales = session ? parseFloat((session.cashSales || 0).toString()) : 0;
  const expenses = session ? parseFloat((session.cashExpenses || 0).toString()) : 0; // pettyCash in backend
  const buyings = session ? parseFloat((session.cashBuyings || 0).toString()) : 0;
  const deposit = parseFloat(bankDeposit) || 0;

  const expectedClose = opening + sales - expenses - buyings - deposit;
  const variance = actualCash - expectedClose;

  const handleSave = async () => {
    if (!session || !session.id) return;
    setLoading(true);
    try {
      // 1. Close Session
      const closePayload = {
        sessionId: session.id,
        closingBalance: actualCash,
        closingCounts: {},
        cashSales: sales,
        pettyCash: expenses,
        cashBuyings: buyings,
        bankDeposit: deposit,
        notes: note,
        expectedClosing: expectedClose,
        difference: variance
      };

      const closeRes = await apiRequest('/cash-register/close', {
        method: 'POST',
        body: JSON.stringify(closePayload)
      });

      if (!closeRes) throw new Error("Failed to close");

      toast({ title: 'Shift Closed Successfully', description: `Variance: Rs. ${variance.toFixed(2)}` });

      // 2. Handle Carry Forward (Auto Open Next Day)
      if (carryForward) {
        const openPayload = {
          date: new Date().toISOString().split('T')[0],
          openingBalance: actualCash,
          openingCounts: {},
          openingTime: new Date().toISOString(),
          status: 'open',
          userId: user?.id,
          username: user?.username
        };

        await apiRequest('/cash-register/open', {
          method: 'POST',
          body: JSON.stringify(openPayload)
        });
        toast({ title: 'New Shift Opened', description: `Carried forward Rs. ${actualCash}` });
      }

      // Refresh
      loadActiveSession();
      setNote('');
      setManualActualCash('');
      setBankDeposit('0');
      if (isAdminOrManager) loadMonitor(); // Refresh monitor too
      setActiveTab('history');

    } catch (error) {
      console.error(error);
      toast({ title: 'Error closing shift', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (val: number) => `Rs. ${val.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`;

  const getVarianceColor = () => {
    const abs = Math.abs(variance);
    if (abs <= 10) return 'text-green-600 bg-green-500/10';
    if (abs <= 100) return 'text-amber-600 bg-amber-500/10';
    return 'text-red-600 bg-red-500/10';
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="shadow-lg bg-gradient-to-r from-primary to-primary/80 py-4 px-6 rounded-t-lg relative text-white">
        <PageHeaderWithNotifications title="Cash Control Center" />
      </header>

      <div className="p-6 space-y-6 flex-1">
        <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)} className="w-full">
          <TabsList className="grid w-full md:w-[600px] grid-cols-3 mb-6">
            {isAdminOrManager && <TabsTrigger value="monitor" className="gap-2"><LayoutDashboard className="h-4 w-4" /> Live Monitor</TabsTrigger>}
            <TabsTrigger value="current" className="gap-2"><Wallet className="h-4 w-4" /> My Shift</TabsTrigger>
            <TabsTrigger value="history" className="gap-2"><History className="h-4 w-4" /> History</TabsTrigger>
          </TabsList>

          {/* LIVE MONITOR TAB */}
          {isAdminOrManager && (
            <TabsContent value="monitor" className="space-y-6">
              <Card>
                <div className="p-6">
                  <div className="flex justify-between items-center mb-6">
                    <div>
                      <h2 className="text-xl font-bold flex items-center gap-2">
                        <Activity className="h-5 w-5 text-blue-500" />
                        Live Cash Flow Monitor
                      </h2>
                      <p className="text-sm text-muted-foreground">Real-time tracking of all active cashiers</p>
                    </div>
                    <Button variant="outline" size="sm" onClick={loadMonitor} disabled={isLoadingMonitor}>
                      <RefreshCcw className={cn("h-4 w-4 mr-2", isLoadingMonitor && "animate-spin")} />
                      Refresh
                    </Button>
                  </div>

                  {activeSessions.length === 0 ? (
                    <div className="text-center py-12 text-muted-foreground bg-muted/20 rounded-lg">
                      No active sessions found.
                    </div>
                  ) : (
                    <div className="rounded-md border overflow-hidden">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/50 border-b">
                          <tr className="text-left">
                            <th className="p-4 font-medium text-muted-foreground">Cashier</th>
                            <th className="p-4 font-medium text-muted-foreground">Opened At</th>
                            <th className="p-4 font-medium text-muted-foreground text-right">Opening</th>
                            <th className="p-4 font-medium text-green-600 text-right">+ Cash Sales</th>
                            <th className="p-4 font-medium text-red-600 text-right">- Expenses</th>
                            <th className="p-4 font-medium text-red-600 text-right">- Buyings</th>
                            <th className="p-4 font-medium text-blue-600 text-right font-bold bg-blue-50/50 dark:bg-blue-900/10">= Expected Cash</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y">
                          {activeSessions.map((s) => (
                            <tr key={s.id} className="hover:bg-muted/30">
                              <td className="p-4 font-medium">
                                <div className="flex items-center gap-2">
                                  <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary font-bold text-xs">
                                    {s.username.substring(0, 2).toUpperCase()}
                                  </div>
                                  <div>
                                    <div className="font-bold">{s.fullName}</div>
                                    <div className="text-xs text-muted-foreground">@{s.username}</div>
                                  </div>
                                </div>
                              </td>
                              <td className="p-4">
                                {new Date(s.openingTime).toLocaleTimeString()}
                                <div className="text-xs text-muted-foreground">{new Date(s.openingTime).toLocaleDateString()}</div>
                              </td>
                              <td className="p-4 text-right">{formatCurrency(s.openingBalance)}</td>
                              <td className="p-4 text-right text-green-600 font-medium">+ {s.cashSales.toLocaleString()}</td>
                              <td className="p-4 text-right text-red-600 font-medium">- {s.cashExpenses.toLocaleString()}</td>
                              <td className="p-4 text-right text-red-600 font-medium">- {s.cashBuyings.toLocaleString()}</td>
                              <td className="p-4 text-right font-bold text-lg bg-blue-50/50 dark:bg-blue-900/10 text-blue-700 dark:text-blue-400">
                                {formatCurrency(s.expectedInDrawer)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </Card>
            </TabsContent>
          )}

          <TabsContent value="current">
            {!session ? (
              <Card className="p-12 flex flex-col items-center justify-center text-center space-y-4">
                <div className="bg-slate-100 dark:bg-slate-800 p-4 rounded-full">
                  <Wallet className="h-12 w-12 text-slate-400" />
                </div>
                <h2 className="text-2xl font-bold">No Active Shift</h2>
                <p className="text-muted-foreground max-w-md">
                  There is no open cash register session for you at the moment. Please start a shift from the POS.
                </p>
                <Button onClick={() => navigate('/selling')}>Go to POS</Button>
              </Card>
            ) : (
              <div className="flex flex-col gap-6">

                <div className="grid lg:grid-cols-2 gap-6">
                  {/* Summary Card */}
                  <Card className="p-6">
                    <h2 className="text-xl font-semibold mb-4 flex items-center gap-2">
                      <Calculator className="h-5 w-5" />
                      Shift Summary
                    </h2>

                    <div className="space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground">Opening Balance:</span>
                        <span className="font-semibold">{formatCurrency(opening)}</span>
                      </div>

                      <div className="flex justify-between items-center text-green-600">
                        <span>+ Cash Sales:</span>
                        <span className="font-semibold">{formatCurrency(sales)}</span>
                      </div>

                      <div className="flex justify-between items-center text-red-600">
                        <span>− Expenses (Petty Cash):</span>
                        <span className="font-semibold">{formatCurrency(expenses)}</span>
                      </div>

                      <div className="flex justify-between items-center text-red-600">
                        <span>− Cash Buyings:</span>
                        <span className="font-semibold">{formatCurrency(buyings)}</span>
                      </div>

                      <div className="flex justify-between items-center text-red-600">
                        <span>− Bank Deposit:</span>
                        <div className="flex items-center gap-2">
                          <Input
                            type="number"
                            value={bankDeposit}
                            onChange={(e) => setBankDeposit(e.target.value)}
                            className="w-32 h-8 text-right"
                            min="0"
                          />
                        </div>
                      </div>

                      <div className="border-t pt-3 mt-3">
                        <div className="flex justify-between items-center">
                          <span className="font-semibold text-lg">Expected Cash Close:</span>
                          <span className="font-bold text-2xl">{formatCurrency(expectedClose)}</span>
                        </div>
                      </div>
                    </div>
                  </Card>

                  {/* Reconciliation Card */}
                  <Card className="p-6">
                    <h2 className="text-xl font-semibold mb-4">Reconciliation Result</h2>

                    <div className="space-y-4">
                      <div className="p-4 bg-accent rounded-lg border-2 border-primary/20">
                        <div className="text-sm text-foreground font-medium mb-2">Actual Cash in Drawer (Enter Total)</div>
                        <div className="relative">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-bold">Rs.</span>
                          <Input
                            type="number"
                            value={manualActualCash}
                            onChange={(e) => setManualActualCash(e.target.value)}
                            className="pl-12 text-2xl font-bold h-14 bg-background"
                            placeholder="0.00"
                          />
                        </div>
                      </div>

                      <div className={`p-4 rounded-lg ${getVarianceColor()}`}>
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-medium mb-1">Variance</div>
                            <div className="text-3xl font-bold flex items-center gap-2">
                              {variance >= 0 ? <TrendingUp className="h-6 w-6" /> : <TrendingDown className="h-6 w-6" />}
                              {variance >= 0 ? '+' : ''}{formatCurrency(variance)}
                            </div>
                          </div>
                          <Badge variant={Math.abs(variance) <= 10 ? 'default' : 'destructive'}>
                            {Math.abs(variance) <= 10 ? 'Balanced' : 'Mismatch'}
                          </Badge>
                        </div>
                      </div>

                      <div>
                        <Label>Notes (optional)</Label>
                        <Textarea
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          placeholder="Explain any discrepancies..."
                          rows={3}
                        />
                      </div>

                      <div className="flex items-center justify-between p-3 bg-muted rounded-lg">
                        <div>
                          <div className="font-medium">Set as Tomorrow Opening</div>
                          <div className="text-xs text-muted-foreground">Automatically open next shift with this balance</div>
                        </div>
                        <Switch
                          checked={carryForward}
                          onCheckedChange={setCarryForward}
                        />
                      </div>

                      <Button onClick={handleSave} disabled={loading} size="lg" className="w-full bg-primary text-white font-bold shadow-lg mt-4">
                        <Save className="h-4 w-4 mr-2" />
                        {loading ? 'Closing Shift...' : 'Close Shift'}
                      </Button>
                    </div>
                  </Card>
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="history">
            <Card className="p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-bold">Shift History</h2>
                <Button variant="outline" size="sm" onClick={() => loadHistory()} disabled={isLoadingHistory}>
                  <History className="h-4 w-4 mr-2" />
                  Refresh
                </Button>
              </div>

              {isLoadingHistory ? (
                <div className="h-32 flex items-center justify-center text-muted-foreground">Loading history...</div>
              ) : history.length === 0 ? (
                <div className="h-32 flex items-center justify-center text-muted-foreground">No shift history found.</div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Opened</TableHead>
                      <TableHead>Closed</TableHead>
                      <TableHead className="text-right">Opening</TableHead>
                      <TableHead className="text-right">Sales</TableHead>
                      <TableHead className="text-right">Deposit</TableHead>
                      <TableHead className="text-right">Closing</TableHead>
                      <TableHead className="text-right">Variance</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {history.map((hSession) => (
                      <TableRow key={hSession.id || Math.random()}>
                        <TableCell>{format(new Date(hSession.openingTime), 'MMM dd, yyyy')}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {format(new Date(hSession.openingTime), 'hh:mm a')}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {hSession.closingTime ? format(new Date(hSession.closingTime), 'hh:mm a') : '-'}
                        </TableCell>
                        <TableCell className="text-right">{formatCurrency(Number(hSession.openingBalance))}</TableCell>
                        <TableCell className="text-right text-green-600">+{formatCurrency(Number(hSession.cashSales || 0))}</TableCell>
                        <TableCell className="text-right text-red-600">
                          {Number(hSession.bankDeposit) > 0 ? `- ${formatCurrency(Number(hSession.bankDeposit))}` : '-'}
                        </TableCell>
                        <TableCell className="text-right font-bold">{hSession.closingBalance ? formatCurrency(Number(hSession.closingBalance)) : '-'}</TableCell>
                        <TableCell className={`text-right font-bold ${Number(hSession.difference) === 0 ? 'text-green-600' : 'text-red-500'}`}>
                          {hSession.difference ? formatCurrency(Number(hSession.difference)) : '-'}
                        </TableCell>
                        <TableCell className="max-w-[150px] truncate" title={hSession.notes}>
                          {hSession.notes || <span className="text-muted-foreground italic">None</span>}
                        </TableCell>
                        <TableCell>
                          <Badge variant={hSession.status === 'open' ? 'secondary' : 'outline'}>
                            {hSession.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </Card>
          </TabsContent>
        </Tabs>
      </div>
      <Footer />
    </div>
  );
}
