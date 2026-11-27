import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { TrendingUp, TrendingDown } from "lucide-react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

// Empty default data - shows zeros when no transactions exist
const defaultTrendData = [
  { time: "6AM", sales: 0, transactions: 0 },
  { time: "7AM", sales: 0, transactions: 0 },
  { time: "8AM", sales: 0, transactions: 0 },
  { time: "9AM", sales: 0, transactions: 0 },
  { time: "10AM", sales: 0, transactions: 0 },
  { time: "11AM", sales: 0, transactions: 0 },
  { time: "12PM", sales: 0, transactions: 0 },
  { time: "1PM", sales: 0, transactions: 0 },
  { time: "2PM", sales: 0, transactions: 0 },
  { time: "3PM", sales: 0, transactions: 0 },
  { time: "4PM", sales: 0, transactions: 0 },
  { time: "5PM", sales: 0, transactions: 0 },
];

const CustomTooltip = ({ active, payload, label }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass rounded-lg p-3 shadow-lg">
        <p className="text-base font-semibold text-foreground mb-2">{label}</p>
        <div className="space-y-1">
          <p className="text-base text-muted-foreground">
            Sales: <span className="font-semibold text-primary">Rs. {payload[0]?.value?.toLocaleString()}</span>
          </p>
          <p className="text-base text-muted-foreground">
            Transactions: <span className="font-semibold text-accent">{payload[1]?.value}</span>
          </p>
        </div>
      </div>
    );
  }
  return null;
};

interface TodaysTrendChartProps {
  data?: Array<{ time: string; sales: number; transactions: number }>;
}

const TodaysTrendChart = ({ data = defaultTrendData }: TodaysTrendChartProps) => {
  const trendData = data && data.length > 0 ? data : defaultTrendData;
  
  // Calculate trend percentage
  const isUp = trendData.length >= 2 
    ? trendData[trendData.length - 1].sales > trendData[trendData.length - 2].sales 
    : true;
  
  // Calculate actual percentage change from first to last data point
  const firstNonZero = trendData.find(d => d.sales > 0);
  const lastPoint = trendData[trendData.length - 1];
  const percentageChange = firstNonZero && firstNonZero.sales > 0
    ? ((lastPoint.sales - firstNonZero.sales) / firstNonZero.sales * 100).toFixed(1)
    : '0.0';

  return (
    <Card className="glass overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-2xl font-bold text-foreground">Today's Trend</CardTitle>
          <div className={`flex items-center gap-1 rounded-full px-3 py-1 text-base font-semibold ${
            isUp ? "bg-success/15 text-success" : "bg-destructive/15 text-destructive"
          }`}>
            {isUp ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
            <span>{isUp ? `+${percentageChange}%` : `${percentageChange}%`}</span>
          </div>
        </div>
        <p className="text-base text-muted-foreground">Hourly sales performance</p>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="h-[220px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={trendData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.4} />
                  <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                </linearGradient>
                <linearGradient id="transGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="hsl(var(--accent))" stopOpacity={0.3} />
                  <stop offset="100%" stopColor="hsl(var(--accent))" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" opacity={0.5} />
              <XAxis 
                dataKey="time" 
                tick={{ fontSize: 13, fill: "hsl(var(--muted-foreground))" }}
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
                strokeWidth={2}
                fill="url(#salesGradient)"
              />
              <Area
                type="monotone"
                dataKey="transactions"
                stroke="hsl(var(--accent))"
                strokeWidth={2}
                fill="url(#transGradient)"
                yAxisId={0}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        
        {/* Legend */}
        <div className="mt-4 flex items-center justify-center gap-6">
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-primary" />
            <span className="text-base text-muted-foreground">Sales (Rs.)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="h-2 w-2 rounded-full bg-accent" />
            <span className="text-base text-muted-foreground">Transactions</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default TodaysTrendChart;
