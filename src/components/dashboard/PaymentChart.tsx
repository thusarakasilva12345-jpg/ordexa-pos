import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Legend, Tooltip } from "recharts";
import { CheckCircle2, XCircle } from "lucide-react";

interface PaymentChartProps {
  data: Array<{ method: string; amount: number }>;
  total: number;
  isBalanced: boolean;
}

export const PaymentChart = ({ data, total, isBalanced }: PaymentChartProps) => {
  const formatCurrency = (value: number) => {
    return `Rs. ${value.toLocaleString('en-LK')}`;
  };

  const colors = {
    Cash: 'hsl(142 71% 45%)',
    Card: 'hsl(217 91% 60%)',
    QR: 'hsl(280 80% 60%)',
    Credit: 'hsl(38 92% 50%)',
    Cheque: 'hsl(25 45% 35%)',
  };

  return (
    <Card className="shadow-soft">
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg font-semibold">Payment Mix</CardTitle>
          {isBalanced ? (
            <div className="flex items-center gap-1 text-success text-sm">
              <CheckCircle2 className="w-4 h-4" />
              <span>Balanced</span>
            </div>
          ) : (
            <div className="flex items-center gap-1 text-error text-sm">
              <XCircle className="w-4 h-4" />
              <span>Mismatch</span>
            </div>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          Total: {formatCurrency(total)}
        </p>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={250}>
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              labelLine={false}
              label={({ method, percent }) => `${method}: ${(percent * 100).toFixed(0)}%`}
              outerRadius={80}
              fill="#8884d8"
              dataKey="amount"
            >
              {data.map((entry, index) => (
                <Cell key={`cell-${index}`} fill={colors[entry.method as keyof typeof colors] || 'hsl(var(--muted))'} />
              ))}
            </Pie>
            <Tooltip 
              formatter={(value: number) => formatCurrency(value)}
              contentStyle={{
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <p className="text-xs text-center text-muted-foreground mt-2 italic">
          Must total = Today's Sales
        </p>
      </CardContent>
    </Card>
  );
};
