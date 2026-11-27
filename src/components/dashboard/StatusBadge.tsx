import { Badge } from "@/components/ui/badge";

export type StatusType = "success" | "warning" | "error" | "info";

interface StatusBadgeProps {
  status: StatusType;
  label: string;
}

export const StatusBadge = ({ status, label }: StatusBadgeProps) => {
  const variants: Record<StatusType, string> = {
    success: "bg-success text-success-foreground",
    warning: "bg-warning text-warning-foreground",
    error: "bg-error text-error-foreground",
    info: "bg-muted text-muted-foreground",
  };

  return (
    <Badge className={variants[status]} variant="secondary">
      {label}
    </Badge>
  );
};
