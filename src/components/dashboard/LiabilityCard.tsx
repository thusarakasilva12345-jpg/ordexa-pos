import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingDown, AlertCircle, DollarSign } from "lucide-react";

interface LiabilityCardProps {
  payableCheques?: { amount: number; count: number };
  payableCredits?: { amount: number; count: number };
  receivableCheques?: { amount: number; count: number };
  receivableCredits?: { amount: number; count: number };
}

const LiabilityCard = ({ 
  payableCheques = { amount: 0, count: 0 },
  payableCredits = { amount: 0, count: 0 },
  receivableCheques = { amount: 0, count: 0 },
  receivableCredits = { amount: 0, count: 0 }
}: LiabilityCardProps) => {
  const totalPayables = payableCheques.amount + payableCredits.amount;
  const totalReceivables = receivableCheques.amount + receivableCredits.amount;
  const netPosition = totalReceivables - totalPayables;

  const metrics = [
    { 
      label: "Payables", 
      value: `Rs. ${totalPayables.toLocaleString()}`,
      count: `${payableCheques.count + payableCredits.count} items`,
      icon: TrendingDown, 
      color: "text-destructive" 
    },
    { 
      label: "Receivables", 
      value: `Rs. ${totalReceivables.toLocaleString()}`,
      count: `${receivableCheques.count + receivableCredits.count} items`,
      icon: DollarSign, 
      color: "text-success" 
    },
    { 
      label: "Net Position", 
      value: `Rs. ${Math.abs(netPosition).toLocaleString()}`,
      count: netPosition >= 0 ? "Positive" : "Negative",
      icon: AlertCircle, 
      color: netPosition >= 0 ? "text-success" : "text-destructive" 
    },
  ];

  return (
    <Card className="glass overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-primary shadow-glow-sm">
            <TrendingDown className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <CardTitle className="text-2xl font-bold text-foreground">Liabilities</CardTitle>
            <p className="text-base text-muted-foreground">Financial obligations</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {metrics.map((metric, index) => {
          const Icon = metric.icon;
          return (
            <div
              key={metric.label}
              className="flex items-center gap-3 rounded-xl bg-secondary/30 p-3 transition-all hover:bg-secondary/50"
            >
              <div className={`flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10`}>
                <Icon className={`h-4 w-4 ${metric.color}`} />
              </div>
              <div className="flex-1">
                <p className="text-base text-muted-foreground">{metric.label}</p>
                <p className="text-lg font-semibold text-foreground">{metric.value}</p>
              </div>
              <span className="text-base text-muted-foreground">{metric.count}</span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
};

export default LiabilityCard;
