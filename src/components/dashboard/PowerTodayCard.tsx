import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Zap, ArrowUpRight, Clock, Target } from "lucide-react";

interface PowerTodayCardProps {
  avgTicket?: number;
  hourlyRate?: number;
  peakHour?: string;
}

const PowerTodayCard = ({ avgTicket = 87, hourlyRate = 218, peakHour = "12 PM" }: PowerTodayCardProps) => {
  const metrics = [
    { label: "Peak Hour", value: peakHour, icon: Clock, description: "Busiest time" },
    { label: "Avg. Ticket", value: `Rs. ${avgTicket.toFixed(0)}`, icon: Target, description: "Per transaction" },
    { label: "Hourly Rate", value: `Rs. ${hourlyRate.toFixed(0)}`, icon: ArrowUpRight, description: "Current pace" },
  ];

  return (
    <Card className="glass overflow-hidden">
      <CardHeader className="pb-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-primary shadow-glow-sm">
            <Zap className="h-5 w-5 text-primary-foreground" />
          </div>
          <div>
            <CardTitle className="text-2xl font-bold text-foreground">Power Today</CardTitle>
            <p className="text-base text-muted-foreground">Real-time performance</p>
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
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
                <Icon className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1">
                <p className="text-base text-muted-foreground">{metric.label}</p>
                <p className="text-lg font-semibold text-foreground">{metric.value}</p>
              </div>
              <span className="text-base text-muted-foreground">{metric.description}</span>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
};

export default PowerTodayCard;
