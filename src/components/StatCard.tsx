import { LucideIcon } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string;
  icon: LucideIcon;
  subtitle?: string;
  trend?: {
    value: string;
    isPositive: boolean;
    label?: string;
  };
  variant?: "default" | "gradient" | "outline";
}

export function StatCard({ title, value, subtitle, icon: Icon, trend, variant = "default" }: StatCardProps) {
  const baseClasses = "relative overflow-hidden rounded-2xl p-4 transition-all duration-300 hover:scale-[1.02] group";

  const variants = {
    default: "glass stat-glow",
    gradient: "gradient-primary text-primary-foreground",
    outline: "border-2 border-primary/20 bg-card hover:border-primary/40",
  };

  return (
    <div className={`${baseClasses} ${variants[variant]}`}>
      {/* Background decoration */}
      <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full bg-primary/5 blur-2xl transition-all duration-500 group-hover:bg-primary/10" />

      <div className="relative flex items-start justify-between">
        <div className="space-y-1">
          <p className={`text-xs font-bold uppercase tracking-wider ${variant === "gradient" ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
            {title}
          </p>
          <p className={`text-3xl font-bold tracking-tight ${variant === "gradient" ? "text-primary-foreground" : "text-foreground"}`}>
            {value}
          </p>
          {trend && (
            <div className="flex items-center gap-2 pt-1">
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${trend.isPositive
                    ? "bg-success/15 text-success"
                    : "bg-destructive/15 text-destructive"
                  }`}
              >
                <span className="text-sm">{trend.isPositive ? "↑" : "↓"}</span>
                {trend.value}
              </span>
              {trend.label && (
                <span className={`text-xs ${variant === "gradient" ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
                  {trend.label}
                </span>
              )}
            </div>
          )}
          {subtitle && (
            <p className={`text-xs ${variant === "gradient" ? "text-primary-foreground/70" : "text-muted-foreground"}`}>
              {subtitle}
            </p>
          )}
        </div>

        <div className={`flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-300 group-hover:scale-110 ${variant === "gradient"
            ? "bg-primary-foreground/20"
            : "gradient-primary shadow-glow-sm"
          }`}>
          <Icon className={`h-5 w-5 ${variant === "gradient" ? "text-primary-foreground" : "text-primary-foreground"}`} />
        </div>
      </div>
    </div>
  );
}
