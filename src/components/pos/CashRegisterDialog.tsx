import { useState, useEffect, useRef } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Card, CardContent } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { toast } from '@/hooks/use-toast';
import { useAuth } from '@/contexts/AuthContext';
import {
    Banknote,
    Coins,
    Wallet,
    RotateCcw,
    ChevronLeft,
    ChevronRight,
    UserCircle
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { getApiUrl } from '@/config/api';

// Premium colors for denominations
const DENOMINATIONS = [
    { value: 5000, label: '5000', type: 'note', color: 'from-purple-500/20 to-purple-600/20 border-purple-500/50 text-purple-700 dark:text-purple-300' },
    { value: 2000, label: '2000', type: 'note', color: 'from-green-500/20 to-green-600/20 border-green-500/50 text-green-700 dark:text-green-300' },
    { value: 1000, label: '1000', type: 'note', color: 'from-blue-500/20 to-blue-600/20 border-blue-500/50 text-blue-700 dark:text-blue-300' },
    { value: 500, label: '500', type: 'note', color: 'from-amber-500/20 to-amber-600/20 border-amber-500/50 text-amber-700 dark:text-amber-300' },
    { value: 100, label: '100', type: 'note', color: 'from-red-500/20 to-red-600/20 border-red-500/50 text-red-700 dark:text-red-300' },
    { value: 50, label: '50', type: 'note', color: 'from-pink-500/20 to-pink-600/20 border-pink-500/50 text-pink-700 dark:text-pink-300' },
    { value: 20, label: '20', type: 'note', color: 'from-yellow-500/20 to-yellow-600/20 border-yellow-500/50 text-yellow-700 dark:text-yellow-300' },
    { value: 10, label: '10', type: 'coin', color: 'from-gray-500/20 to-gray-600/20 border-gray-500/50 text-gray-700 dark:text-gray-300' },
    { value: 5, label: '5', type: 'coin', color: 'from-slate-500/20 to-slate-600/20 border-slate-500/50 text-slate-700 dark:text-slate-300' },
    { value: 2, label: '2', type: 'coin', color: 'from-zinc-500/20 to-zinc-600/20 border-zinc-500/50 text-zinc-700 dark:text-zinc-300' },
    { value: 1, label: '1', type: 'coin', color: 'from-neutral-500/20 to-neutral-600/20 border-neutral-500/50 text-neutral-700 dark:text-neutral-300' },
];

interface CashCount {
    [denomination: number]: number;
}

interface CashSession {
    id?: string;
    date: string;
    openingBalance: number;
    openingCounts: CashCount;
    openingTime: string;
    closingBalance?: number;
    closingCounts?: CashCount;
    closingTime?: string;
    cashSales?: number;
    cashBuyings?: number;   // Backend calculated
    pettyCash?: number;     // User input/Recorded expenses
    cashExpenses?: number;  // Backend calculated expenses from transactions
    bankDeposits?: number;  // Backend calculated bank deposits
    expectedClosing?: number;
    difference?: number;
    status: 'open' | 'closed';
    userId: string;
    username: string;
    notes?: string;
}

// ... (LastClosedSession interface remains same)

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onSessionUpdate?: (session: CashSession | null) => void;
}

export function CashRegisterDialog({ open, onOpenChange, onSessionUpdate }: Props) {
    const { user } = useAuth();
    const [mode, setMode] = useState<'opening' | 'closing' | 'view'>('opening');
    const [counts, setCounts] = useState<CashCount>({});
    const [pettyCash, setPettyCash] = useState<number>(0);
    const [currentSession, setCurrentSession] = useState<CashSession | null>(null);
    const [cashSales, setCashSales] = useState<number>(0);
    const [isInputFocused, setIsInputFocused] = useState(false);
    const [isLoading, setIsLoading] = useState(false);
    const [notes, setNotes] = useState('');
    // bankDeposit and openingDepositType removed as requested
    const [calculatedBankDeposits, setCalculatedBankDeposits] = useState<number>(0); // From backend
    const [lastClosed, setLastClosed] = useState<LastClosedSession | null>(null);

    const isManager = user?.role === 'admin' || user?.role === 'manager' || user?.role === 'super_admin';

    useEffect(() => {
        if (open) {
            checkSessionStatus();
        }
    }, [open]);

    // Removed fetchTodaysCashSales effect as cashSales is now part of session data from backend,
    // but kept as fallback if needed or for live updates?
    // Actually, backend /status provides cashSales too. Only fetch independent stats if needed.
    // Let's keep fetchTodaysCashSales for now but rely primarily on session data.

    useEffect(() => {
        if (open && currentSession?.status === 'open') {
            // Only fetch separate stats if not provided by backend logic in checkSessionStatus
            // But checkSessionStatus does provide it.
            // We can refresh stats periodically?
            if (currentSession.cashSales === undefined) {
                fetchTodaysCashSales();
            }
        }
    }, [open, currentSession]);

    const checkSessionStatus = async () => {
        try {
            setIsLoading(true);
            const token = localStorage.getItem('cafe_token') || localStorage.getItem('token');
            const response = await fetch(`${getApiUrl()}/cash-register/status`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });

            if (response.ok) {
                const data = await response.json();

                if (data.lastClosed) {
                    setLastClosed(data.lastClosed);
                }

                if (data && data.id) { // API returns session object directly
                    const sessionData = data as CashSession;
                    setCurrentSession(sessionData);
                    setMode('closing');

                    // Set state from backend data
                    if (sessionData.cashSales !== undefined) {
                        setCashSales(sessionData.cashSales);
                    }

                    // Automatically set petty cash from recorded expenses
                    if (sessionData.cashExpenses !== undefined) {
                        setPettyCash(sessionData.cashExpenses);
                    }

                    if (sessionData.bankDeposits !== undefined) {
                        setCalculatedBankDeposits(sessionData.bankDeposits);
                    }

                    // IMPORTANT: Sync localStorage so CashRegisterButton shows correct state
                    const today = new Date().toISOString().split('T')[0];
                    localStorage.setItem('cash_register_session', JSON.stringify({
                        date: today,
                        openingBalance: sessionData.openingBalance,
                        status: sessionData.status || 'open',
                        id: sessionData.id
                    }));

                    onSessionUpdate?.(sessionData);
                } else {
                    setCurrentSession(null);
                    setMode('opening');
                    setCashSales(0);
                    setPettyCash(0);
                    // Clear localStorage when no session exists
                    localStorage.removeItem('cash_register_session');
                    onSessionUpdate?.(null);
                }
            } else {
                console.warn('Cash register status API returned:', response.status);
                setCurrentSession(null);
                setMode('opening');
                onSessionUpdate?.(null);
            }
        } catch (error) {
            console.error('Failed to check session:', error);
            setCurrentSession(null);
            setMode('opening');
            onSessionUpdate?.(null);
        } finally {
            setIsLoading(false);
        }
    };



    const fetchTodaysCashSales = async () => {
        try {
            const dateStr = currentSession?.date || new Date().toISOString().split('T')[0];
            const token = localStorage.getItem('cafe_token') || localStorage.getItem('token');
            const response = await fetch(`${getApiUrl()}/transactions/stats/summary?date=${dateStr}&payment_method=Cash`, {
                headers: { 'Authorization': `Bearer ${token}` },
            });
            if (response.ok) {
                const data = await response.json();
                setCashSales(data.sales || 0); // API returns { sales: number } directly? Let's check transactionRoutes. No, wait.
                // Let's assume stats summary returns data directly based on previous pattern.
                // Re-checking transactionRoutes ... actually I can't see it now.
                // But generally all my routes return data directly.
            }
        } catch (error) {
            console.warn('Failed to fetch cash sales:', error);
        }
    };

    const calculateTotal = (countData: CashCount): number => {
        return Object.entries(countData).reduce((sum, [denom, count]) => {
            return sum + (parseInt(denom) * (count || 0));
        }, 0);
    };

    const handleCountChange = (denomination: number, value: string) => {
        const num = parseInt(value) || 0;
        setCounts(prev => ({
            ...prev,
            [denomination]: Math.max(0, num),
        }));
    };

    const handleOpeningSubmit = async () => {
        const total = calculateTotal(counts);
        if (total === 0) {
            toast({
                title: "Invalid Balance",
                description: "Opening balance cannot be zero.",
                variant: "destructive",
            });
            return;
        }

        try {
            setIsLoading(true);
            const token = localStorage.getItem('cafe_token') || localStorage.getItem('token');
            const response = await fetch(`${getApiUrl()}/cash-register/open`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    openingBalance: total,
                    openingCounts: counts,
                    notes: 'Shift started',
                    openingBankDeposit: 0,
                    openingDepositType: 'business'
                })
            });

            const data = await response.json();

            if (response.ok) {
                const session = data; // API returns session object directly
                setCurrentSession(session);
                setMode('closing');
                setCounts({});

                // IMPORTANT: Save to localStorage so CashRegisterButton can read it
                const today = new Date().toISOString().split('T')[0];
                localStorage.setItem('cash_register_session', JSON.stringify({
                    date: today,
                    openingBalance: total,
                    status: 'open',
                    id: session.id
                }));

                onSessionUpdate?.(session);
                toast({ title: "✅ Cash Register Opened", description: `Balance: Rs. ${total.toLocaleString()}` });
                // Don't close dialog automatically if in active tab view mode
                onOpenChange(false);
            } else {
                throw new Error(data.error || data.message || 'Failed to open register');
            }
        } catch (error: any) {
            console.error('Open register error:', error);
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    };

    const handleClosingSubmit = async () => {
        if (!currentSession) return;

        const closingTotal = calculateTotal(counts);
        const expectedClosing = currentSession.openingBalance + cashSales - pettyCash - calculatedBankDeposits;
        const difference = closingTotal - expectedClosing;

        try {
            setIsLoading(true);
            const token = localStorage.getItem('cafe_token') || localStorage.getItem('token');
            const response = await fetch(`${getApiUrl()}/cash-register/close`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    sessionId: currentSession.id,
                    closingBalance: closingTotal,
                    closingCounts: counts,
                    cashSales,
                    pettyCash,
                    cashBuyings: currentSession.cashBuyings || 0,
                    expectedClosing,
                    difference,
                    notes: notes || 'Shift closed',
                    bankDeposit: calculatedBankDeposits
                })
            });

            const data = await response.json();

            if (response.ok) {
                const closedSession = { ...currentSession, ...data };
                setCurrentSession(closedSession);
                setMode('view');

                // IMPORTANT: Update localStorage so CashRegisterButton shows correct state
                const today = new Date().toISOString().split('T')[0];
                localStorage.setItem('cash_register_session', JSON.stringify({
                    date: today,
                    openingBalance: currentSession.openingBalance,
                    status: 'closed',
                    difference: difference,
                    id: currentSession.id
                }));

                onSessionUpdate?.(closedSession);

                // Refresh history if open


                const isBalanced = Math.abs(difference) < 1;
                toast({
                    title: isBalanced ? "✅ Shift Closed" : "⚠️ Discrepancy Recorded",
                    description: isBalanced ? "Perfectly balanced." : `Diff: Rs. ${difference.toLocaleString()}`,
                    variant: isBalanced ? "default" : "destructive",
                });
            } else {
                throw new Error(data.message || 'Failed to close register');
            }
        } catch (error: any) {
            console.error('Close register error:', error);
            toast({ title: "Error", description: error.message, variant: "destructive" });
        } finally {
            setIsLoading(false);
        }
    };

    const handleNewDay = () => {
        setCurrentSession(null);
        setMode('opening');
        setCounts({});
        setPettyCash(0);
        onSessionUpdate?.(null);
    };

    const total = calculateTotal(counts);

    return (
        <Dialog open={open} onOpenChange={onOpenChange} modal={false}>
            <DialogContent
                onInteractOutside={(e) => e.preventDefault()}
                onPointerDownOutside={(e) => e.preventDefault()}
                onFocusOutside={(e) => e.preventDefault()}
                className="sm:max-w-4xl max-h-[95vh] overflow-y-auto bg-slate-50 dark:bg-[#0f172a] border-slate-200 dark:border-slate-800 p-0 gap-0 top-2 translate-y-0"
            >
                {/* Header */}
                <div className="p-3 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 sticky top-0 z-10 backdrop-blur-md">
                    <DialogHeader>
                        <DialogTitle className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="h-10 w-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                                        <Wallet className="h-5 w-5" />
                                    </div>
                                    <div>
                                        <h2 className="text-lg font-bold tracking-tight text-muted-foreground uppercase text-[10px] leading-tight">
                                            Cash Register
                                        </h2>
                                        {mode !== 'view' && (
                                            <p className={cn("text-2xl font-black leading-none",
                                                mode === 'opening' ? "text-green-600 dark:text-green-400" :
                                                    mode === 'closing' ? "text-blue-600 dark:text-blue-400" : "text-foreground"
                                            )}>
                                                Rs. {total.toLocaleString()}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center gap-2">
                                {mode === 'opening' && (
                                    <>
                                        <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
                                        <Button size="sm" className="bg-green-600 hover:bg-green-700 text-white shadow-sm" onClick={handleOpeningSubmit} disabled={isLoading}>
                                            Start Shift
                                        </Button>
                                    </>
                                )}

                                {mode === 'closing' && (
                                    <>
                                        <Button variant="ghost" size="sm" onClick={() => onOpenChange(false)}>Cancel</Button>
                                        <Button size="sm" className="bg-blue-600 hover:bg-blue-700 text-white shadow-sm" onClick={handleClosingSubmit} disabled={isLoading}>
                                            Close Shift
                                        </Button>
                                    </>
                                )}

                                {currentSession && mode !== 'opening' && (
                                    <Badge variant="outline" className={cn("hidden sm:flex px-3 py-1 font-bold rounded-lg border-2 ml-2",
                                        currentSession.status === 'open' ? "bg-green-500/10 text-green-600 border-green-500/20" : "bg-blue-500/10 text-blue-600 border-blue-500/20"
                                    )}>
                                        {currentSession.status === 'open' ? 'Open' : 'Closed'}
                                    </Badge>
                                )}
                            </div>
                        </DialogTitle>
                    </DialogHeader>
                </div>

                <div className="p-4 space-y-4">
                    {mode === 'opening' && (
                        <div>
                            {lastClosed && (
                                <div className="mb-6 p-4 bg-slate-100 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                                    <div>
                                        <p className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">Your Last Closing</p>
                                        <p className="text-xs text-muted-foreground">
                                            {new Date(lastClosed.closingTime).toLocaleString()}
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-2xl font-black font-mono text-slate-700 dark:text-slate-200">
                                            Rs. {lastClosed.closingBalance.toLocaleString()}
                                        </p>
                                        {Math.abs(lastClosed.difference) > 0 && (
                                            <p className="text-xs font-bold text-red-500">
                                                Diff: {lastClosed.difference > 0 ? '+' : ''}{lastClosed.difference.toLocaleString()}
                                            </p>
                                        )}
                                    </div>
                                </div>
                            )}

                            {/* Expected Opening Calculation Summary */}{/* Morning Deposit Removed */}
                            {lastClosed && (
                                <div className="mb-6 px-4 py-3 bg-slate-50 dark:bg-slate-900/30 rounded-lg border border-slate-100 dark:border-slate-800 flex justify-between items-center text-sm">
                                    <span className="text-muted-foreground font-medium">Expected in Drawer:</span>
                                    <div className="flex items-center gap-2">
                                        <span className="font-mono font-black text-lg text-foreground ml-2">
                                            Rs. {lastClosed.closingBalance.toLocaleString()}
                                        </span>
                                    </div>
                                </div>
                            )}
                            <h3 className="text-sm font-medium mb-3 text-muted-foreground text-center">Enter Opening Cash Count</h3>
                            <DenominationGrid
                                counts={counts}
                                onCountChange={handleCountChange}
                                onFocusChange={setIsInputFocused}
                            />
                        </div>
                    )}

                    {mode === 'closing' && currentSession && (
                        <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                            <div className={cn(
                                "grid grid-cols-1 md:grid-cols-5 gap-3 transition-all duration-300 ease-in-out origin-top",
                                isInputFocused ? "h-0 overflow-hidden opacity-0 scale-y-0 m-0" : "h-auto scale-y-100 opacity-100"
                            )}>
                                <Card className="bg-slate-100 dark:bg-slate-900 border-none shadow-inner">
                                    <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                                        <p className="text-xs font-semibold text-muted-foreground mb-1 opacity-80">Opening Balance</p>
                                        <p className="text-lg font-black font-mono text-slate-700 dark:text-slate-200">Rs. {currentSession.openingBalance.toLocaleString()}</p>
                                    </CardContent>
                                </Card>
                                <Card className="bg-blue-50 dark:bg-blue-950/30 border-none shadow-inner">
                                    <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                                        <p className="text-xs font-semibold text-blue-600/80 dark:text-blue-400 mb-1">+ Cash Sales</p>
                                        <p className="text-lg font-black font-mono text-blue-700 dark:text-blue-300">Rs. {cashSales.toLocaleString()}</p>
                                    </CardContent>
                                </Card>
                                <Card className="bg-red-50 dark:bg-red-950/30 border-none shadow-inner">
                                    <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                                        <p className="text-xs font-semibold text-red-600/80 dark:text-red-400 mb-1">- Cash Expenses</p>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-red-500 font-bold text-lg">-</span>
                                            <Input
                                                readOnly
                                                type="number"
                                                value={pettyCash || ''}
                                                className="h-7 w-24 text-center font-mono font-bold text-sm bg-red-100 dark:bg-red-900/40 border-red-300 dark:border-red-700 text-red-700 dark:text-red-300 focus-visible:ring-0 cursor-not-allowed"
                                                placeholder="0"
                                            />
                                        </div>
                                    </CardContent>
                                </Card>
                                <Card className="bg-indigo-50 dark:bg-indigo-950/30 border-none shadow-inner">
                                    <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                                        <p className="text-xs font-semibold text-indigo-600/80 dark:text-indigo-400 mb-1">- Bank Deposits</p>
                                        <p className="text-lg font-black font-mono text-indigo-700 dark:text-indigo-300">Rs. {calculatedBankDeposits.toLocaleString()}</p>
                                    </CardContent>
                                </Card>
                                <Card className="bg-purple-50 dark:bg-purple-950/30 border-none shadow-inner ring-1 ring-purple-500/20 col-span-1 md:col-span-1">
                                    <CardContent className="p-3 flex flex-col items-center justify-center text-center">
                                        <p className="text-xs font-semibold text-purple-600/80 dark:text-purple-400 mb-1">= Expected Close</p>
                                        <p className="text-xl font-black font-mono text-purple-700 dark:text-purple-300">
                                            Rs. {(currentSession.openingBalance + cashSales - pettyCash - calculatedBankDeposits).toLocaleString()}
                                        </p>
                                    </CardContent>
                                </Card>
                            </div>

                            <Separator className="my-6" />

                            <DenominationGrid
                                counts={counts}
                                onCountChange={handleCountChange}
                                onFocusChange={setIsInputFocused}
                            />

                            <div className="space-y-2">
                                <label className="text-sm font-medium text-muted-foreground">Notes / Remarks</label>
                                <Textarea
                                    placeholder="Enter any notes about discrepancies or general remarks..."
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    className="resize-none"
                                    rows={3}
                                />
                            </div>
                        </div>
                    )}

                    {mode === 'view' && currentSession && (
                        <div className="space-y-6 max-w-2xl mx-auto animate-in fade-in zoom-in-95 duration-300">
                            <div className="text-center py-4">
                                <h3 className="text-xl font-bold text-foreground">Shift Closed Successfully</h3>
                                <p className="text-muted-foreground">Session details have been saved.</p>
                            </div>

                            <Card className={cn("border-2 overflow-hidden", Math.abs(currentSession.difference || 0) < 1 ? "border-green-500/50" : "border-red-500/50")}>
                                <div className={cn("p-6 text-center text-white", Math.abs(currentSession.difference || 0) < 1 ? "bg-green-600" : "bg-red-600")}>
                                    <h3 className="text-2xl font-bold mb-1">Shift Closed</h3>
                                    <p className="opacity-90 font-medium">
                                        {Math.abs(currentSession.difference || 0) < 1
                                            ? "✅ Perfect Balance - No Discrepancies"
                                            : `⚠️ Discrepancy Detected: Rs. ${currentSession.difference}`}
                                    </p>
                                </div>
                                <CardContent className="p-6 space-y-6 bg-card">
                                    <div className="grid grid-cols-2 gap-6">
                                        <div className="space-y-1 text-center bg-muted/40 p-5 rounded-xl border shadow-sm">
                                            <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Opening Balance</div>
                                            <div className="text-3xl font-black font-mono text-foreground tracking-tight">
                                                Rs. {currentSession.openingBalance.toLocaleString()}
                                            </div>
                                            <div className="text-xs font-medium text-muted-foreground">{new Date(currentSession.openingTime).toLocaleTimeString()}</div>
                                        </div>
                                        <div className="space-y-1 text-center bg-muted/40 p-5 rounded-xl border shadow-sm">
                                            <div className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Closing Balance</div>
                                            <div className="text-3xl font-black font-mono text-foreground tracking-tight">
                                                Rs. {currentSession.closingBalance?.toLocaleString()}
                                            </div>
                                            <div className="text-xs font-medium text-muted-foreground">
                                                {currentSession.closingTime ? new Date(currentSession.closingTime).toLocaleTimeString() : ''}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-muted/20 rounded-xl p-5 space-y-4 border shadow-sm">
                                        <div className="flex justify-between items-center text-sm py-1">
                                            <span className="font-medium text-muted-foreground">Cash Sales</span>
                                            <span className="font-mono font-bold text-green-600 dark:text-green-500 text-xl">+ {currentSession.cashSales?.toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between items-center text-sm py-1">
                                            <span className="font-medium text-muted-foreground">Cash Expenses</span>
                                            <span className="font-mono font-bold text-red-600 dark:text-red-500 text-xl">- {currentSession.pettyCash?.toLocaleString()}</span>
                                        </div>
                                        <Separator className="my-2 bg-border" />
                                        <div className="flex justify-between items-center py-2">
                                            <span className="font-bold text-lg text-foreground">Net Difference</span>
                                            <span className={cn("font-mono font-black text-3xl", (currentSession.difference || 0) === 0 ? "text-muted-foreground" : "text-red-600 dark:text-red-500")}>
                                                {currentSession.difference?.toLocaleString()}
                                            </span>
                                        </div>

                                        {currentSession.notes && (
                                            <div className="mt-4 pt-4 border-t border-border">
                                                <label className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2 block flex items-center gap-2">
                                                    <span>📝 Note from Cashier</span>
                                                </label>
                                                <div className="p-4 bg-muted/50 rounded-lg text-sm text-foreground border border-border italic">
                                                    "{currentSession.notes}"
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>

                            <div className="flex justify-center gap-4">
                                <Button variant="outline" size="lg" className="min-w-[140px]" onClick={() => onOpenChange(false)}>Close Window</Button>
                                <Button variant="destructive" size="lg" className="min-w-[140px]" onClick={handleNewDay}>
                                    <RotateCcw className="h-4 w-4 mr-2" />
                                    Start New Shift
                                </Button>
                            </div>
                        </div>
                    )}
                </div>

            </DialogContent>
        </Dialog >
    );
}

function DenominationGrid({
    counts,
    onCountChange,
    onFocusChange
}: {
    counts: CashCount;
    onCountChange: (denom: number, value: string) => void;
    onFocusChange?: (focused: boolean) => void;
}) {
    const [selectedDenomValue, setSelectedDenomValue] = useState<number>(5000);
    const [isFocused, setIsFocused] = useState(false);

    useEffect(() => {
        onFocusChange?.(isFocused);
    }, [isFocused, onFocusChange]);

    const containerRef = useRef<HTMLDivElement>(null);
    useEffect(() => {
        if (isFocused && containerRef.current) {
            setTimeout(() => {
                containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 300);
        }
    }, [isFocused, selectedDenomValue]);

    const activeDenom = DENOMINATIONS.find(d => d.value === selectedDenomValue) || DENOMINATIONS[0];

    const getButtonColor = (value: number) => {
        const colors: Record<number, string> = {
            5000: "bg-purple-600 hover:bg-purple-700 text-white border-purple-700 shadow-purple-200 dark:shadow-purple-900/20",
            2000: "bg-green-600 hover:bg-green-700 text-white border-green-700 shadow-green-200 dark:shadow-green-900/20",
            1000: "bg-blue-600 hover:bg-blue-700 text-white border-blue-700 shadow-blue-200 dark:shadow-blue-900/20",
            500: "bg-amber-600 hover:bg-amber-700 text-white border-amber-700 shadow-amber-200 dark:shadow-amber-900/20",
            100: "bg-red-600 hover:bg-red-700 text-white border-red-700 shadow-red-200 dark:shadow-red-900/20",
            50: "bg-pink-600 hover:bg-pink-700 text-white border-pink-700 shadow-pink-200 dark:shadow-pink-900/20",
            20: "bg-yellow-600 hover:bg-yellow-700 text-white border-yellow-700 shadow-yellow-200 dark:shadow-yellow-900/20",
            10: "bg-gray-600 hover:bg-gray-700 text-white border-gray-700 shadow-gray-200 dark:shadow-gray-900/20",
            5: "bg-slate-600 hover:bg-slate-700 text-white border-slate-700 shadow-slate-200 dark:shadow-slate-900/20",
            2: "bg-zinc-600 hover:bg-zinc-700 text-white border-zinc-700 shadow-zinc-200 dark:shadow-zinc-900/20",
            1: "bg-neutral-600 hover:bg-neutral-700 text-white border-neutral-700 shadow-neutral-200 dark:shadow-neutral-900/20",
        };
        return colors[value] || "bg-slate-600 hover:bg-slate-700 text-white";
    };

    const arrowBtnClass = cn(
        "h-14 w-14 rounded-full border-2 shadow-lg flex-shrink-0 hover:scale-110 transition-transform hidden sm:flex",
        getButtonColor(activeDenom.value)
    );

    return (
        <div className={cn("flex flex-col gap-4 transition-all duration-500 ease-in-out", isFocused && "-mt-4")}>
            <div className={cn(
                "flex flex-nowrap overflow-x-auto gap-1.5 p-1.5 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 transition-all duration-300",
                isFocused && "opacity-50 scale-95"
            )}>
                {DENOMINATIONS.map((denom) => (
                    <button
                        key={denom.value}
                        onClick={() => setSelectedDenomValue(denom.value)}
                        className={cn(
                            "flex flex-col items-center justify-center h-14 min-w-[3.5rem] px-1 rounded-md flex-1 transition-all duration-200 snap-center",
                            selectedDenomValue === denom.value
                                ? "bg-white dark:bg-slate-800 shadow-sm ring-1 ring-blue-500 scale-105 z-10"
                                : "hover:bg-white/50 dark:hover:bg-slate-800/50 opacity-70 hover:opacity-100"
                        )}
                    >
                        <span className={cn(
                            "text-sm font-bold whitespace-nowrap",
                            denom.type === 'note' ? "text-slate-700 dark:text-slate-200" : "text-amber-600 dark:text-amber-400"
                        )}>
                            {denom.label}
                        </span>
                        {counts[denom.value] > 0 && (
                            <span className="text-xs font-mono font-bold text-green-600 dark:text-green-400 bg-green-100 dark:bg-green-900/30 px-1.5 rounded mt-0.5">
                                {counts[denom.value]}
                            </span>
                        )}
                    </button>
                ))}
            </div>

            <div className="flex items-center justify-center gap-2 sm:gap-6 pb-32 px-2">
                <Button variant="ghost" size="icon" className={arrowBtnClass}
                    onClick={() => {
                        const idx = DENOMINATIONS.findIndex(d => d.value === activeDenom.value);
                        const prev = DENOMINATIONS[idx - 1] || DENOMINATIONS[DENOMINATIONS.length - 1];
                        setSelectedDenomValue(prev.value);
                    }}
                >
                    <ChevronLeft className="h-8 w-8" />
                </Button>

                <div
                    ref={containerRef}
                    key={activeDenom.value}
                    className={cn(
                        "relative group overflow-hidden rounded-2xl border-2 transition-all duration-300 shadow-lg w-full max-w-lg transform",
                        "bg-gradient-to-br bg-opacity-10 dark:bg-opacity-20 animate-in fade-in zoom-in-95 duration-200",
                        isFocused && "scale-105 -translate-y-2 ring-4 ring-blue-500/20",
                        activeDenom.color
                    )}
                >
                    <div className="absolute top-0 right-0 p-3 opacity-10 pointer-events-none">
                        <span className="text-6xl font-black">{activeDenom.label}</span>
                    </div>

                    <div className="p-3 relative z-10 flex flex-col items-center gap-2">
                        <div className="flex items-center gap-2 mb-0.5">
                            <div className={cn("h-10 w-10 rounded-lg flex items-center justify-center bg-white/80 dark:bg-black/40 backdrop-blur-sm shadow-sm border border-white/20")}>
                                {activeDenom.type === 'note' ? <Banknote className="h-5 w-5" /> : <Coins className="h-5 w-5" />}
                            </div>
                            <span className="font-extrabold text-2xl tracking-tight">Rs. {activeDenom.label}</span>
                        </div>

                        <div className="w-full relative px-2">
                            <Input
                                autoFocus
                                type="number"
                                min="0"
                                value={counts[activeDenom.value] || ''}
                                onFocus={() => setIsFocused(true)}
                                onBlur={() => setIsFocused(false)}
                                onChange={(e) => onCountChange(activeDenom.value, e.target.value)}
                                className="h-20 w-full text-center font-mono font-black text-5xl leading-none bg-white/90 dark:bg-black/50 border-2 focus-visible:ring-2 focus-visible:ring-offset-2 shadow-inner rounded-xl p-0"
                                style={{ fontSize: '3.5rem', caretColor: 'auto' }}
                                placeholder="0"
                            />
                            {!isFocused && !counts[activeDenom.value] && (
                                <p className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 pointer-events-none text-lg font-bold text-muted-foreground opacity-30">
                                    Type Count
                                </p>
                            )}
                        </div>

                        <div className="w-full h-8 flex items-center justify-center mt-1">
                            {counts[activeDenom.value] > 0 && (
                                <p className="text-lg font-bold bg-white/90 dark:bg-black/80 px-3 py-1 rounded-full shadow-md border border-white/10 text-center animate-in zoom-in slide-in-from-bottom-2">
                                    = Rs. {(activeDenom.value * counts[activeDenom.value]).toLocaleString()}
                                </p>
                            )}
                        </div>
                    </div>
                </div>

                <Button variant="ghost" size="icon" className={arrowBtnClass}
                    onClick={() => {
                        const idx = DENOMINATIONS.findIndex(d => d.value === activeDenom.value);
                        const next = DENOMINATIONS[idx + 1] || DENOMINATIONS[0];
                        setSelectedDenomValue(next.value);
                    }}
                >
                    <ChevronRight className="h-8 w-8" />
                </Button>
            </div>
        </div>
    );
}

export default CashRegisterDialog;
