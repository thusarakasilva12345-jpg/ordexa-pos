import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, XCircle } from "lucide-react";

interface AlertItem {
  type: "sales_mismatch" | "cash_variance" | "overdue_items";
  message: string;
}

interface AlertBannerProps {
  alerts: AlertItem[];
}

export const AlertBanner = ({ alerts }: AlertBannerProps) => {
  if (alerts.length === 0) return null;

  const getIcon = (type: AlertItem["type"]) => {
    if (type === "cash_variance") return <XCircle className="h-4 w-4" />;
    return <AlertTriangle className="h-4 w-4" />;
  };

  const getVariant = (type: AlertItem["type"]): "default" | "destructive" => {
    return type === "cash_variance" || type === "sales_mismatch" ? "destructive" : "default";
  };

  return (
    <div className="space-y-2 mb-6">
      {alerts.map((alert, idx) => (
        <Alert key={idx} variant={getVariant(alert.type)} className="border-2">
          {getIcon(alert.type)}
          <AlertTitle className="font-semibold">Alert</AlertTitle>
          <AlertDescription>{alert.message}</AlertDescription>
        </Alert>
      ))}
    </div>
  );
};
