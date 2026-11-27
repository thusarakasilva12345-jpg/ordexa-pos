import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, Clock } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Item } from "@/types/pos";
import { getExpiryStatus } from "@/lib/dateUtils";
import { useEffect, useState } from "react";
import { getExpiringItems, ExpiringItem } from "@/lib/batchApi";

interface ExpiryAlertBannerProps {
  items: Item[];
  expiringBatches?: any[]; // Batch API data
}

export const ExpiryAlertBanner = ({ items, expiringBatches = [] }: ExpiryAlertBannerProps) => {
  const [expiringItems, setExpiringItems] = useState<ExpiringItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  useEffect(() => {
    // If batch data is provided from parent, use it
    if (expiringBatches && expiringBatches.length > 0) {
      setExpiringItems(expiringBatches as ExpiringItem[]);
      setIsLoading(false);
      return;
    }
    
    // Otherwise, fetch separately (fallback)
    loadExpiringBatches();
  }, [expiringBatches]);
  
  const loadExpiringBatches = async () => {
    try {
      const items = await getExpiringItems(7);
      setExpiringItems(items);
    } catch (error) {
      console.error('Failed to load expiring batches:', error);
      // Fall back to old logic if batch API fails
    } finally {
      setIsLoading(false);
    }
  };
  
  // Use batch data if available, otherwise fall back to old item-based logic
  let expiredCount = 0;
  let expiringSoonCount = 0;
  let criticalCount = 0;

  if (expiringItems.length > 0) {
    // New batch-based counting
    expiringItems.forEach(item => {
      expiredCount += item.expired_batches;
      criticalCount += item.critical_batches;
      expiringSoonCount += item.batches.filter(b => b.status === 'warning').length;
    });
  } else {
    // Old item-based counting (fallback)
    items.forEach(item => {
      const status = getExpiryStatus(item.expireDate, item.currentStock);
      if (status) {
        if (status.isExpired) {
          expiredCount++;
        } else if (status.isExpiringSoon) {
          expiringSoonCount++;
        }
      }
    });
  }

  if (expiredCount === 0 && expiringSoonCount === 0 && criticalCount === 0) {
    return null;
  }

  return (
    <Alert variant={expiredCount > 0 ? "destructive" : "default"} className="border-2">
      {expiredCount > 0 ? (
        <AlertTriangle className="h-4 w-4" />
      ) : (
        <Clock className="h-4 w-4" />
      )}
      <AlertTitle className="font-semibold">Expiry Alert</AlertTitle>
      <AlertDescription className="flex items-center justify-between gap-4">
        <span>
          {expiredCount > 0 && (
            <>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-destructive text-destructive-foreground text-sm font-semibold mr-2">
                {expiredCount}
              </span>
              <span className="mr-2">{expiringItems.length > 0 ? 'batch(es)' : 'item(s)'} expired</span>
            </>
          )}
          {criticalCount > 0 && (
            <>
              {expiredCount > 0 && <span className="mr-2">•</span>}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-600 text-white text-sm font-semibold mr-2">
                {criticalCount}
              </span>
              <span className="mr-2">batch(es) expiring ≤3 days</span>
            </>
          )}
          {expiringSoonCount > 0 && (
            <>
              {(expiredCount > 0 || criticalCount > 0) && <span className="mr-2">•</span>}
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500 text-white text-sm font-semibold mr-2">
                {expiringSoonCount}
              </span>
              <span>{expiringItems.length > 0 ? 'batch(es)' : 'item(s)'} expiring within 7 days</span>
            </>
          )}
        </span>
        <Link to="/inventory/edit-stock?filter=expiring">
          <Button variant="outline" size="sm">
            View details
          </Button>
        </Link>
      </AlertDescription>
    </Alert>
  );
};
