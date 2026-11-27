import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge, StatusType } from "./StatusBadge";
import { AlertCircle, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";

interface ReconciliationData {
  yesterdayClosingCash: number;
  cashSalesToday: number;
  expensesToday: number;
  cashPayoutsToday: number;
  bankDepositToday: number;
  actualCashInDrawer: number;
}

interface ReconciliationCardProps {
  data: ReconciliationData;
}

export const ReconciliationCard = ({ data }: ReconciliationCardProps) => {
  const expectedCashClose = 
    data.yesterdayClosingCash +
    data.cashSalesToday -
    data.expensesToday -
    data.cashPayoutsToday -
    data.bankDepositToday;

  const variance = data.actualCashInDrawer - expectedCashClose;
  
  const getStatus = (): { status: StatusType; label: string } => {
    const absVariance = Math.abs(variance);
    if (absVariance <= 10) return { status: "success", label: "Balanced" };
    if (absVariance <= 100) return { status: "warning", label: "Review" };
    return { status: "error", label: "Mismatch" };
  };

  const { status, label } = getStatus();

  const formatCurrency = (amount: number) => {
    return `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <Card className="shadow-medium border-2">
      <CardHeader className="bg-gradient-subtle pb-4">
        <div className="flex items-center justify-between">
          <CardTitle className="text-xl font-bold flex items-center gap-2">
            <AlertCircle className="w-5 h-5 text-primary" />
            Cash Reconciliation
          </CardTitle>
          <StatusBadge status={status} label={label} />
        </div>
      </CardHeader>
      <CardContent className="pt-6 space-y-4">
        <div className="grid gap-3 text-sm">
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Opening (Yesterday Closing):</span>
            <span className="font-semibold">{formatCurrency(data.yesterdayClosingCash)}</span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">+ Cash Sales Today:</span>
            <span className="font-semibold text-success">{formatCurrency(data.cashSalesToday)}</span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">− Expenses:</span>
            <span className="font-semibold text-error">{formatCurrency(data.expensesToday)}</span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">− Cash Payouts:</span>
            <span className="font-semibold text-error">{formatCurrency(data.cashPayoutsToday)}</span>
          </div>
          
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">− Bank Deposit:</span>
            <span className="font-semibold text-error">{formatCurrency(data.bankDepositToday)}</span>
          </div>
          
          <div className="border-t pt-3 mt-2">
            <div className="flex justify-between items-center">
              <span className="font-medium">Expected Cash Close:</span>
              <span className="font-bold text-lg">{formatCurrency(expectedCashClose)}</span>
            </div>
          </div>
          
          <div className="flex justify-between items-center bg-accent/30 p-3 rounded-lg">
            <span className="font-medium">Actual Cash in Drawer:</span>
            <span className="font-bold text-lg">{formatCurrency(data.actualCashInDrawer)}</span>
          </div>
          
          <div className={`flex justify-between items-center p-3 rounded-lg ${
            status === 'success' ? 'bg-success/10' : 
            status === 'warning' ? 'bg-warning/10' : 
            'bg-error/10'
          }`}>
            <span className="font-bold">Variance:</span>
            <span className={`font-bold text-xl ${
              status === 'success' ? 'text-success' : 
              status === 'warning' ? 'text-warning' : 
              'text-error'
            }`}>
              {variance >= 0 ? '+' : ''}{formatCurrency(variance)}
            </span>
          </div>
        </div>

        <div className="pt-2 border-t">
          <p className="text-xs text-muted-foreground italic mb-3">
            Formula: Opening + Cash Sales − Expenses − Payouts − Deposits = Expected Close
          </p>
          <Link to="/tools/cash-close">
            <Button 
              variant="outline" 
              className="w-full" 
              size="sm"
            >
              <ExternalLink className="w-4 h-4 mr-2" />
              Go to Denominations Tab
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
};
