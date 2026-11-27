/**
 * Cash Register Button Component
 * 
 * Displayed in the selling page header.
 * Shows current register status and opens the cash register dialog.
 */

import { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Wallet, Clock, CheckCircle } from 'lucide-react';
import { cn } from '@/lib/utils';
import { CashRegisterDialog } from './CashRegisterDialog';

const STORAGE_KEY = 'cash_register_session';

interface CashSession {
    date: string;
    openingBalance: number;
    status: 'open' | 'closed';
    difference?: number;
}

interface Props {
    showHistory?: boolean;
}

export function CashRegisterButton({ showHistory = true }: Props) {
    const [dialogOpen, setDialogOpen] = useState(false);
    const [session, setSession] = useState<CashSession | null>(null);

    useEffect(() => {
        loadSession();
        // Listen for storage changes (in case dialog updates)
        window.addEventListener('storage', loadSession);
        return () => window.removeEventListener('storage', loadSession);
    }, []);

    const loadSession = () => {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored) as CashSession;
            const today = new Date().toISOString().split('T')[0];
            if (parsed.date === today) {
                setSession(parsed);
            } else {
                setSession(null);
            }
        } else {
            setSession(null);
        }
    };

    const handleSessionUpdate = (updatedSession: CashSession | null) => {
        setSession(updatedSession);
    };

    const getButtonStyle = () => {
        if (!session) {
            return "bg-amber-100 text-amber-800 border-amber-300 hover:bg-amber-200 dark:bg-amber-900/50 dark:text-amber-200 dark:border-amber-700";
        }
        if (session.status === 'open') {
            return "bg-green-100 text-green-800 border-green-300 hover:bg-green-200 dark:bg-green-900/50 dark:text-green-200 dark:border-green-700";
        }
        if (session.status === 'closed') {
            const isBalanced = Math.abs(session.difference || 0) < 1;
            return isBalanced
                ? "bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200 dark:bg-blue-900/50 dark:text-blue-200 dark:border-blue-700"
                : "bg-red-100 text-red-800 border-red-300 hover:bg-red-200 dark:bg-red-900/50 dark:text-red-200 dark:border-red-700";
        }
        return "";
    };

    const getStatusText = () => {
        if (!session) return "Start Shift";
        if (session.status === 'open') return `Open: Rs. ${session.openingBalance.toLocaleString()}`;
        return "Shift Closed";
    };

    const getIcon = () => {
        if (!session) return <Wallet className="h-4 w-4" />;
        if (session.status === 'open') return <Clock className="h-4 w-4" />;
        return <CheckCircle className="h-4 w-4" />;
    };

    return (
        <>
            <Button
                variant="outline"
                size="sm"
                onClick={() => setDialogOpen(true)}
                className={cn(
                    "gap-2 h-9 px-3 border font-medium",
                    getButtonStyle()
                )}
            >
                {getIcon()}
                <span className="hidden sm:inline text-xs">
                    {getStatusText()}
                </span>
                {!session && (
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px] bg-amber-500 text-white">
                        !
                    </Badge>
                )}
            </Button>

            <CashRegisterDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                onSessionUpdate={handleSessionUpdate}
                showHistory={showHistory}
            />
        </>
    );
}

export default CashRegisterButton;
