import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, ArrowUpRight, ArrowDownRight } from "lucide-react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Area,
  AreaChart,
} from "recharts";

const defaultSalesData = [
  { day: "Mon", sales: 12500, orders: 45 },
  { day: "Tue", sales: 18200, orders: 62 },
  { day: "Wed", sales: 15800, orders: 54 },
  { day: "Thu", sales: 21400, orders: 78 },
  { day: "Fri", sales: 28600, orders: 95 },
  { day: "Sat", sales: 32100, orders: 112 },
  { day: "Sun", sales: 26800, orders: 89 },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass rounded-lg p-3 shadow-xl border border-border/50">
        <p className="text-base font-bold text-foreground mb-2">{label}</p>
        <div className="space-y-1">
          <p className="text-base">
            <span className="text-muted-foreground">Sales: </span>
            <span className="font-bold text-primary">Rs. {payload[0]?.value?.toLocaleString()}</span>
          </p>
          <p className="text-base">
            <span className="text-muted-foreground">Orders: </span>
            <span className="font-bold text-accent">{payload[1]?.value}</span>
          </p>
        </div>
      </div>
    );
  }
  return null;
};

interface SalesTrendChartProps {
  data?: Array<{ day: string; sales: number; orders: number }>;
}

const SalesTrendChart = ({ data = defaultSalesData }: SalesTrendChartProps) => {
  const salesData = data.length > 0 ? data : defaultSalesData;
  const totalSales = salesData.reduce((acc, item) => acc + item.sales, 0);
  const avgDaily = Math.round(totalSales / salesData.length);
  const growth = 18.5; // Calculate from data if needed

  return (
    <Card className="glass overflow-hidden border-border/50">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl gradient-primary shadow-glow-sm">
              <TrendingUp className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <CardTitle className="text-2xl font-bold text-foreground">Sales Trend</CardTitle>
              <p className="text-base text-muted-foreground">Weekly performance overview</p>
            </div>
          </div>
          <div className={`flex items-center gap-1 px-3 py-1.5 rounded-full text-base font-semibold ${
            growth > 0 
              ? "bg-success/15 text-success" 
              : "bg-destructive/15 text-destructive"
          }`}>
            {growth > 0 ? <ArrowUpRight className="h-3.5 w-3.5" /> : <ArrowDownRight className="h-3.5 w-3.5" />}
            <span>{growth > 0 ? "+" : ""}{growth}%</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        {/* Stats Row */}
        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="p-3 rounded-xl bg-secondary/50 text-center">
            <p className="text-3xl font-bold text-foreground">Rs. {(totalSales / 1000).toFixed(1)}K</p>
            <p className="text-sm text-muted-foreground uppercase tracking-wide">Total Sales</p>
          </div>
          <div className="p-3 rounded-xl bg-secondary/50 text-center">
            <p className="text-3xl font-bold text-foreground">Rs. {(avgDaily / 1000).toFixed(1)}K</p>
            <p className="text-sm text-muted-foreground uppercase tracking-wide">Daily Avg</p>
          </div>
          <div className="p-3 rounded-xl bg-secondary/50 text-center">
            <p className="text-3xl font-bold text-foreground">{salesData.reduce((acc, d) => acc + d.orders, 0)}</p>
            <p className="text-sm text-muted-foreground uppercase tracking-wide">Total Orders</p>
          </div>
        </div>

        {/* Chart */}
        <div className="h-[200px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={salesData} margin={{ top: 5, right: 5, left: -25, bottom: 0 }}>
              <defs>
                <linearGradient id="salesAreaGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                  <stop offset="50%" stopColor="hsl(var(--primary))" stopOpacity={0.1} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.4} />
              <XAxis 
                dataKey="day" 
                tick={{ fontSize: 14, fill: "hsl(var(--muted-foreground))" }}
                axisLine={{ stroke: "hsl(var(--border))" }}
                tickLine={false}
              />
              <YAxis 
                tick={{ fontSize: 15, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => `${value / 1000}k`}
              />
              <Tooltip content={<CustomTooltip />} />
              <Area
                type="monotone"
                dataKey="sales"
                stroke="hsl(var(--primary))"
                strokeWidth={2.5}
                fill="url(#salesAreaGradient)"
              />
              <Line
                type="monotone"
                dataKey="orders"
                stroke="hsl(var(--accent))"
                strokeWidth={2}
                dot={{ fill: "hsl(var(--accent))", strokeWidth: 0, r: 3 }}
                activeDot={{ r: 5, fill: "hsl(var(--accent))" }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* Legend */}
        <div className="mt-3 flex items-center justify-center gap-6">
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-primary shadow-glow-sm" />
            <span className="text-base text-muted-foreground font-medium">Sales (Rs.)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-3 w-3 rounded-full bg-accent" />
            <span className="text-base text-muted-foreground font-medium">Orders</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default SalesTrendChart;
