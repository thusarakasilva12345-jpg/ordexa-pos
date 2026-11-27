import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, Clock, Package } from "lucide-react";
import { Link } from "react-router-dom";
import { Item } from "@/types/pos";
import { getExpiryStatus } from "@/lib/dateUtils";
import { format, parseISO } from "date-fns";
import { useEffect, useState } from "react";
import { getExpiringItems, ExpiringItem } from "@/lib/batchApi";

interface ExpiryAlertsCardProps {
  items: Item[];
  expiringBatches?: any[]; // Batch API data
}

export const ExpiryAlertsCard = ({ items, expiringBatches = [] }: ExpiryAlertsCardProps) => {
  const [expiringBatchItems, setExpiringBatchItems] = useState<ExpiringItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  
  useEffect(() => {
    // If batch data is provided from parent, use it
    if (Array.isArray(expiringBatches) && expiringBatches.length > 0) {
      setExpiringBatchItems(expiringBatches as ExpiringItem[]);
      setIsLoading(false);
      return;
    }
    
    // Otherwise, fetch separately (fallback)
    loadExpiringBatches();
  }, [expiringBatches]);
  
  const loadExpiringBatches = async () => {
    try {
      const batchItems = await getExpiringItems(7);
      setExpiringBatchItems(batchItems);
    } catch (error) {
      console.error('Failed to load expiring batches:', error);
    } finally {
      setIsLoading(false);
    }
  };
  
  // Prepare display items with batch data if available
  let displayItems: any[] = [];
  
  if (expiringBatchItems.length > 0) {
    // New batch-based display
    displayItems = expiringBatchItems
      .flatMap(item => 
        item.batches
          .filter(b => b.status === 'expired' || b.status === 'critical' || b.status === 'warning')
          .filter(b => b.expiry_date) // Filter out batches without expiry dates
          .map(batch => ({
            item_name: item.item_name,
            item_code: item.item_code,
            unit: item.unit,
            quantity: batch.quantity_remaining,
            expiry_date: batch.expiry_date,
            batch_code: batch.batch_code,
            days_until_expiry: batch.days_until_expiry,
            status: batch.status
          }))
      )
      .sort((a, b) => a.days_until_expiry - b.days_until_expiry)
      .slice(0, 5);
  } else {
    // Old item-based display (fallback)
    displayItems = items
      .map(item => {
        const status = getExpiryStatus(item.expireDate, item.currentStock);
        return status ? { item, status } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .filter(({ status }) => status.isExpired || status.isExpiringSoon)
      .sort((a, b) => a.status.daysLeft - b.status.daysLeft)
      .slice(0, 5);
  }

  if (displayItems.length === 0 && !isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="w-5 h-5 text-success" />
            Expiry Alerts
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-center py-4">
            No items expiring soon. All good! ✓
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <AlertTriangle className="w-5 h-5 text-destructive" />
          Expiry Alerts {expiringBatchItems.length > 0 && <Badge variant="secondary" className="ml-2">Batch Tracking</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <p className="text-muted-foreground text-center py-4">Loading expiry alerts...</p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="text-xs text-muted-foreground border-b">
                    <th className="text-left pb-2">Item</th>
                    {expiringBatchItems.length > 0 && <th className="text-left pb-2">Batch</th>}
                    <th className="text-right pb-2">Qty</th>
                    <th className="text-right pb-2">Expiry</th>
                    <th className="text-right pb-2">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {expiringBatchItems.length > 0 ? (
                    // New batch-based display
                    displayItems.map((item, idx) => (
                      <tr 
                        key={`${item.batch_code}-${idx}`}
                        className={`border-b last:border-0 ${
                          item.status === 'expired' 
                            ? 'bg-destructive/10' 
                            : item.status === 'critical'
                            ? 'bg-red-600/10'
                            : 'bg-amber-500/10'
                        }`}
                      >
                        <td className="py-2 text-sm font-medium">{item.item_name}</td>
                        <td className="py-2 text-xs text-muted-foreground">
                          <div className="flex items-center gap-1">
                            <Package className="w-3 h-3" />
                            {item.batch_code}
                          </div>
                        </td>
                        <td className="py-2 text-sm text-right">
                          {item.quantity} {item.unit}
                        </td>
                        <td className="py-2 text-sm text-right">
                          {item.expiry_date ? format(parseISO(item.expiry_date), 'MMM dd') : 'N/A'}
                        </td>
                        <td className={`py-2 text-sm text-right font-semibold ${
                          item.status === 'expired' ? 'text-destructive' : 
                          item.status === 'critical' ? 'text-red-600' : 'text-amber-600'
                        }`}>
                          {item.days_until_expiry < 0 
                            ? `${Math.abs(item.days_until_expiry)}d ago` 
                            : item.days_until_expiry === 0 
                            ? 'Today'
                            : `${item.days_until_expiry}d`
                          }
                        </td>
                      </tr>
                    ))
                  ) : (
                    // Old item-based display (fallback)
                    displayItems.map(({ item, status }) => (
                      <tr 
                        key={item.itemId}
                        className={`border-b last:border-0 ${
                          status.isExpired 
                            ? 'bg-destructive/10' 
                            : 'bg-amber-500/10'
                        }`}
                      >
                        <td className="py-2 text-sm font-medium">{item.itemName}</td>
                        <td className="py-2 text-sm text-right">
                          {item.currentStock} {item.unit}
                        </td>
                        <td className="py-2 text-sm text-right">
                          {item.expireDate ? format(new Date(item.expireDate), 'MMM dd') : '-'}
                        </td>
                        <td className={`py-2 text-sm text-right font-semibold ${
                          status.isExpired ? 'text-destructive' : 'text-amber-600'
                        }`}>
                          {status.isExpired 
                            ? `${Math.abs(status.daysLeft)}d ago` 
                            : status.daysLeft === 0 
                            ? 'Today'
                            : `${status.daysLeft}d`
                          }
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <Link to="/inventory/edit-stock?filter=expiring">
              <Button variant="outline" className="w-full" size="sm">
                View all expiring items
              </Button>
            </Link>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
