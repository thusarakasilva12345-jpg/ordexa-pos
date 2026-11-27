import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";

// Empty default data - shows zeros when no transactions exist
const defaultCategoryData = [
  { name: "No Sales", sales: 0, color: "hsl(var(--chart-1))" },
];

const CustomTooltip = ({ active, payload }: any) => {
  if (active && payload && payload.length) {
    return (
      <div className="glass rounded-lg p-3 shadow-lg">
        <p className="text-base font-semibold text-foreground">{payload[0]?.payload?.name}</p>
        <p className="text-lg font-bold text-primary mt-1">
          Rs. {payload[0]?.value?.toLocaleString()}
        </p>
      </div>
    );
  }
  return null;
};

interface CategorySalesChartProps {
  data?: Array<{ name: string; sales: number; color?: string }>;
}

const CategorySalesChart = ({ data }: CategorySalesChartProps) => {
  const categoryData = data && data.length > 0 ? data.map((item, idx) => ({
    ...item,
    color: item.color || `hsl(var(--chart-${(idx % 5) + 1}))`
  })) : defaultCategoryData;
  
  const total = categoryData.reduce((sum, item) => sum + item.sales, 0);

  return (
    <Card className="glass overflow-hidden">
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-2xl font-bold text-foreground">Category Sales</CardTitle>
            <p className="text-base text-muted-foreground">Revenue by product category</p>
          </div>
          <div className="text-right">
            <p className="text-4xl font-bold text-foreground">Rs. {total.toLocaleString()}</p>
            <p className="text-base text-muted-foreground">Total</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-2">
        <div className="h-[200px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryData} layout="vertical" margin={{ top: 0, right: 20, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={true} vertical={false} opacity={0.5} />
              <XAxis 
                type="number" 
                tick={{ fontSize: 15, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => `${value / 1000}k`}
              />
              <YAxis 
                type="category" 
                dataKey="name" 
                tick={{ fontSize: 14, fill: "hsl(var(--muted-foreground))" }}
                axisLine={false}
                tickLine={false}
                width={70}
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: "hsl(var(--muted))", opacity: 0.3 }} />
              <Bar dataKey="sales" radius={[0, 6, 6, 0]} barSize={24}>
                {categoryData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Category pills */}
        <div className="mt-4 flex flex-wrap gap-2">
          {categoryData.map((item, index) => (
            <div
              key={index}
              className="flex items-center gap-2 rounded-full bg-secondary/50 px-3 py-1.5"
            >
              <div
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-base font-medium text-foreground">{item.name}</span>
              <span className="text-base text-muted-foreground">
                {total > 0 ? ((item.sales / total) * 100).toFixed(0) : '0'}%
              </span>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
};

export default CategorySalesChart;
