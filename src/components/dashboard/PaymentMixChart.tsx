import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip } from "recharts";
import { CreditCard, Banknote, Smartphone } from "lucide-react";

// Empty default data - shows zeros when no transactions exist
const defaultPaymentData = [
  { name: "Cash", value: 0, icon: Banknote },
  { name: "Card", value: 0, icon: CreditCard },
  { name: "Digital", value: 0, icon: Smartphone },
];

const COLORS = [
  "hsl(var(--chart-1))",
  "hsl(var(--chart-2))",
  "hsl(var(--chart-3))",
];

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass rounded-lg p-3 shadow-lg">
        <p className="text-base font-semibold text-foreground">{payload[0]?.name}</p>
        <p className="text-lg font-bold text-primary mt-1">
          Rs. {payload[0]?.value?.toLocaleString()}
        </p>
      </div>
    );
  }
  return null;
};

interface PaymentMixChartProps {
  data?: Array<{ name: string; value: number }>;
}

const PaymentMixChart = ({ data }: PaymentMixChartProps) => {
  const paymentData = data && data.length > 0 ? data.map((item, idx) => ({
    ...item,
    icon: defaultPaymentData[idx]?.icon || Banknote
  })) : defaultPaymentData;
  
  const total = paymentData.reduce((sum, item) => sum + item.value, 0);

  return (
    <Card className="glass overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-2xl font-bold text-foreground">Payment Mix</CardTitle>
            <p className="text-base text-muted-foreground">Payment methods breakdown</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="flex items-center gap-4">
          {/* Donut Chart */}
          <div className="relative h-[180px] w-[180px] shrink-0">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={paymentData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={4}
                  dataKey="value"
                  strokeWidth={0}
                >
                  {paymentData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip />} />
              </PieChart>
            </ResponsiveContainer>
            {/* Center text */}
            <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
              <p className="text-2xl font-bold text-foreground">Rs. {total.toLocaleString()}</p>
              <p className="text-sm text-muted-foreground">Total</p>
            </div>
          </div>

          {/* Legend */}
          <div className="flex-1 space-y-3">
            {paymentData.map((item, index) => {
              const Icon = item.icon;
              const percentage = total > 0 ? ((item.value / total) * 100).toFixed(1) : '0.0';
              
              return (
                <div
                  key={item.name}
                  className="flex items-center gap-3 rounded-xl bg-secondary/30 p-3 transition-colors hover:bg-secondary/50"
                >
                  <div
                    className="flex h-9 w-9 items-center justify-center rounded-lg"
                    style={{ backgroundColor: COLORS[index] + "20" }}
                  >
                    <Icon className="h-4 w-4" style={{ color: COLORS[index] }} />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-lg font-medium text-foreground">{item.name}</p>
                    <p className="text-base text-muted-foreground">
                      Rs. {item.value.toLocaleString()}
                    </p>
                  </div>
                  <span className="text-lg font-semibold text-foreground">{percentage}%</span>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PaymentMixChart;
