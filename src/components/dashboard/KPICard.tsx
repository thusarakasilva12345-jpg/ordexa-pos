import { Card, CardContent } from "@/components/ui/card";
import { TrendingUp, TrendingDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTheme } from "@/contexts/ThemeContext";

interface KPICardProps {
  title: string;
  value: string | number;
  delta?: number;
  icon?: React.ReactNode;
  subtitle?: string;
  className?: string;
}

export const KPICard = ({ title, value, delta, icon, subtitle, className }: KPICardProps) => {
  const { theme } = useTheme();

  return (
    <Card className={cn(
      "relative overflow-hidden transition-all duration-300 hover:shadow-lg group border-none shadow-md",
      "bg-gradient-to-br from-card to-card/50",
      className
    )}>
      {/* Dynamic Background Gradient based on theme */}
      <div className="absolute inset-0 opacity-0 group-hover:opacity-10 transition-opacity duration-500 bg-gradient-to-r from-primary to-primary/80" />

      {/* Top Border Accent */}
      <div className="absolute top-0 left-0 w-full h-1 opacity-80 bg-gradient-to-r from-primary to-primary/80" />

      <CardContent className="p-6 relative z-10">
        <div className="flex justify-between items-start mb-4">
          <div className={cn(
            "p-3 rounded-2xl transition-all duration-300 shadow-sm",
            "bg-primary/10 text-primary group-hover:scale-110 group-hover:rotate-3"
          )}>
            {icon}
          </div>
          {delta !== undefined && (
            <div className={cn(
              "flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold shadow-sm backdrop-blur-sm",
              delta >= 0
                ? "bg-emerald-100/80 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-400"
                : "bg-rose-100/80 text-rose-700 dark:bg-rose-500/20 dark:text-rose-400"
            )}>
              {delta >= 0 ? <TrendingUp className="w-3 h-3" /> : <TrendingDown className="w-3 h-3" />}
              <span>{Math.abs(delta).toFixed(1)}%</span>
            </div>
          )}
        </div>

        <div className="space-y-1">
          <h3 className="text-3xl font-extrabold tracking-tight text-foreground">
            {value}
          </h3>
          <p className="text-sm font-medium text-muted-foreground uppercase tracking-wide opacity-80">
            {title}
          </p>
          {subtitle && (
            <p className="text-xs text-muted-foreground/70 mt-1 font-medium">
              {subtitle}
            </p>
          )}
        </div>
      </CardContent>
    </Card>
  );
};
