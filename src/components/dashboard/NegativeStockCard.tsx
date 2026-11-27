import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle } from "lucide-react";
import { Link } from "react-router-dom";

interface NegativeStockItem {
  item_id: string;
  item_code: string;
  item_name: string;
  category_name: string;
  current_stock: number;
  unit: string;
  reorder_level?: number;
}

interface NegativeStockCardProps {
  items: NegativeStockItem[];
}

export const NegativeStockCard = ({ items }: NegativeStockCardProps) => {
  const negativeItems = items
    .filter(item => item.current_stock < 0)
    .sort((a, b) => a.current_stock - b.current_stock) // Most negative first
    .slice(0, 10);

  if (negativeItems.length === 0) {
    return null; // Don't show the card if no negative stock
  }

  return (
    <Card className="border-2 border-destructive/50 bg-destructive/5">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="w-5 h-5" />
          Negative Stock Alert
          <Badge variant="destructive" className="ml-2">{negativeItems.length}</Badge>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-sm text-muted-foreground mb-4">
          Items sold with insufficient stock. Please restock immediately.
        </p>
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-xs text-muted-foreground border-b">
                  <th className="text-left pb-2">Item</th>
                  <th className="text-left pb-2">Category</th>
                  <th className="text-right pb-2">Stock</th>
                  <th className="text-right pb-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {negativeItems.map((item) => (
                  <tr 
                    key={item.item_id}
                    className="border-b last:border-0 hover:bg-destructive/10"
                  >
                    <td className="py-2 text-sm font-medium">
                      {item.item_name}
                      <div className="text-xs text-muted-foreground">{item.item_code}</div>
                    </td>
                    <td className="py-2 text-sm text-muted-foreground">{item.category_name}</td>
                    <td className="py-2 text-sm text-right font-semibold text-destructive">
                      {item.current_stock} {item.unit}
                    </td>
                    <td className="py-2 text-right">
                      <Badge variant="destructive" className="text-xs">
                        {Math.abs(item.current_stock)} short
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Link to="/inventory/edit-stock?filter=negative">
            <Button variant="destructive" className="w-full" size="sm">
              Restock These Items
            </Button>
          </Link>
        </div>
      </CardContent>
    </Card>
  );
};
