import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DollarSign, TrendingDown, TrendingUp } from "lucide-react";

interface LiabilitiesCardProps {
  data: {
    payableCheques: { amount: number; count: number };
    payableCredits: { amount: number; count: number };
    receivableCheques: { amount: number; count: number };
    receivableCredits: { amount: number; count: number };
    total: number;
  };
}

export const LiabilitiesCard = ({ data }: LiabilitiesCardProps) => {
  const formatCurrency = (amount: number) => `Rs. ${amount.toLocaleString('en-LK', { minimumFractionDigits: 2 })}`;

  // Calculate totals for payables and receivables
  const totalPayables = data.payableCheques.amount + data.payableCredits.amount;
  const totalReceivables = data.receivableCheques.amount + data.receivableCredits.amount;

  return (
    <Card className="shadow-soft hover:shadow-medium transition-shadow col-span-2">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold flex items-center gap-2">
            <DollarSign className="w-5 h-5 text-primary" />
            Liabilities & Receivables
          </CardTitle>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 gap-6">
          {/* Liabilities to Pay */}
          <div className="border-l-4 border-error pl-4 space-y-3">
            <div className="flex items-center gap-2">
              <TrendingDown className="w-5 h-5 text-error" />
              <h3 className="font-semibold text-error text-lg">Liabilities (Unpaid)</h3>
            </div>
            <div className="text-3xl font-bold text-error">
              {formatCurrency(totalPayables)}
            </div>
            <div className="space-y-2">
              <div className="bg-error/5 rounded-lg p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Pending Cheques (Given)</span>
                  <span className="text-xs text-muted-foreground">{data.payableCheques.count} cheque(s)</span>
                </div>
                <div className="font-semibold text-error mt-1">
                  {formatCurrency(data.payableCheques.amount)}
                </div>
              </div>
              <div className="bg-error/5 rounded-lg p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Credit Purchases (To Pay)</span>
                  <span className="text-xs text-muted-foreground">{data.payableCredits.count} purchase(s)</span>
                </div>
                <div className="font-semibold text-error mt-1">
                  {formatCurrency(data.payableCredits.amount)}
                </div>
              </div>
            </div>
          </div>

          {/* Receivables to Collect */}
          <div className="border-l-4 border-success pl-4 space-y-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-success" />
              <h3 className="font-semibold text-success text-lg">Receivables (To Receive)</h3>
            </div>
            <div className="text-3xl font-bold text-success">
              {formatCurrency(totalReceivables)}
            </div>
            <div className="space-y-2">
              <div className="bg-success/5 rounded-lg p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Pending Cheques (Received)</span>
                  <span className="text-xs text-muted-foreground">{data.receivableCheques.count} cheque(s)</span>
                </div>
                <div className="font-semibold text-success mt-1">
                  {formatCurrency(data.receivableCheques.amount)}
                </div>
              </div>
              <div className="bg-success/5 rounded-lg p-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-muted-foreground">Credit Sales (To Receive)</span>
                  <span className="text-xs text-muted-foreground">{data.receivableCredits.count} sale(s)</span>
                </div>
                <div className="font-semibold text-success mt-1">
                  {formatCurrency(data.receivableCredits.amount)}
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};
