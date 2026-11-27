import { useState, useEffect } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { Bell, AlertCircle, Package, Clock, TrendingDown, Wallet } from "lucide-react";
import { getExpiringItems, ExpiringItem } from "@/lib/batchApi";
import { getLowStockItems } from "@/lib/inventoryApi";
import { format, parseISO, formatDistanceToNow } from "date-fns";
import { Link } from "react-router-dom";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { createTransaction } from "@/lib/api";

interface LowStockItem {
  item_id: number;
  item_code: string;
  item_name: string;
  current_stock: number;
  reorder_level: number;
  unit: string;
  category_name: string;
}

interface PageHeaderWithNotificationsProps {
  title: string;
}

export const PageHeaderWithNotifications = ({ title }: PageHeaderWithNotificationsProps) => {
  const { theme } = useTheme();
  const [expiringItems, setExpiringItems] = useState<ExpiringItem[]>([]);
  const [lowStockItems, setLowStockItems] = useState<LowStockItem[]>([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);
  const [pettyCashDialogOpen, setPettyCashDialogOpen] = useState(false);
  const [pettyCashAmount, setPettyCashAmount] = useState("");
  const [pettyCashReason, setPettyCashReason] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 5 * 60 * 1000);
    return () => clearInterval(interval);
  }, []);

  const loadNotifications = async () => {
    try {
      const [expiring, lowStock] = await Promise.all([
        getExpiringItems(7),
        getLowStockItems()
      ]);
      
      setExpiringItems(expiring);
      setLowStockItems(lowStock);
      
      const expiryCount = expiring.reduce((sum, item) => {
        return sum + item.batches.filter(b => 
          b.status === 'expired' || b.status === 'critical' || b.status === 'warning'
        ).length;
      }, 0);
      
      setNotificationCount(expiryCount + lowStock.length);
    } catch (error) {
      console.error('Failed to load notifications:', error);
    }
  };

  const getExpiryAlerts = () => {
    const alerts: any[] = [];
    
    expiringItems.forEach(item => {
      item.batches
        .filter(b => b.status === 'expired' || b.status === 'critical' || b.status === 'warning')
        .forEach(batch => {
          alerts.push({
            id: `expiry-${batch.batchId}`,
            type: batch.status,
            itemName: item.itemName,
            itemCode: item.itemCode,
            batchNo: batch.batchNo,
            expiryDate: batch.expiryDate,
            quantity: batch.quantity,
            unit: item.unit,
            category: item.categoryName,
            link: '/batches/expiry'
          });
        });
    });
    
    return alerts;
  };

  const getLowStockAlerts = () => {
    return lowStockItems.map(item => ({
      id: `stock-${item.item_id}`,
      type: 'low-stock',
      itemName: item.item_name,
      itemCode: item.item_code,
      currentStock: item.current_stock,
      reorderLevel: item.reorder_level,
      unit: item.unit,
      category: item.category_name,
      link: '/inventory/edit-stock?filter=low-stock'
    }));
  };

  const expiryAlerts = getExpiryAlerts();
  const lowStockAlerts = getLowStockAlerts();

  const handlePettyCashWithdraw = async () => {
    if (!pettyCashAmount || parseFloat(pettyCashAmount) <= 0) {
      toast({
        title: "Invalid Amount",
        description: "Please enter a valid amount",
        variant: "destructive"
      });
      return;
    }

    if (!pettyCashReason.trim()) {
      toast({
        title: "Reason Required",
        description: "Please provide a reason for the withdrawal",
        variant: "destructive"
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const amount = parseFloat(pettyCashAmount);
      
      // Create an Expense transaction
      await createTransaction({
        type: 'Expense',
        paymentMethod: 'Cash',
        amount: amount,
        dateTimeISO: new Date().toISOString(),
        notes: `Petty Cash Withdrawal: ${pettyCashReason}`,
        items: []
      });

      toast({
        title: "Success",
        description: `Petty cash withdrawal of Rs. ${amount.toFixed(2)} recorded successfully`
      });

      // Reset form and close dialog
      setPettyCashAmount("");
      setPettyCashReason("");
      setPettyCashDialogOpen(false);
    } catch (error: any) {
      console.error('Failed to record petty cash withdrawal:', error);
      toast({
        title: "Error",
        description: error.message || "Failed to record withdrawal",
        variant: "destructive"
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div 
      className="px-6 py-3 shadow-sm text-white flex-shrink-0 flex items-center justify-center relative bg-gradient-to-r from-primary to-primary/80"
    >
      {/* Center - Title */}
      <h1 className="text-2xl font-bold tracking-wide">{title}</h1>
      
      {/* Right - Actions (absolute positioned) */}
      <div className="absolute right-6 flex items-center gap-2">
        {/* Petty Cash Button */}
        <Dialog open={pettyCashDialogOpen} onOpenChange={setPettyCashDialogOpen}>
          <DialogTrigger asChild>
            <Button 
              variant="ghost" 
              size="icon"
              className="text-white hover:bg-white/10"
              title="Petty Cash Withdrawal"
            >
              <Wallet className="h-6 w-6" />
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Petty Cash Withdrawal</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="amount">Amount (Rs.)</Label>
                <Input
                  id="amount"
                  type="number"
                  placeholder="Enter amount"
                  value={pettyCashAmount}
                  onChange={(e) => setPettyCashAmount(e.target.value)}
                  step="0.01"
                  min="0"
                  disabled={isSubmitting}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="reason">Reason</Label>
                <Textarea
                  id="reason"
                  placeholder="Enter reason for withdrawal (e.g., Break rolls, Small change, etc.)"
                  value={pettyCashReason}
                  onChange={(e) => setPettyCashReason(e.target.value)}
                  rows={3}
                  disabled={isSubmitting}
                />
              </div>
              <div className="flex justify-end gap-2 pt-4">
                <Button
                  variant="outline"
                  onClick={() => setPettyCashDialogOpen(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  onClick={handlePettyCashWithdraw}
                  disabled={isSubmitting}
                >
                  {isSubmitting ? "Processing..." : "Withdraw"}
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>

        {/* Notification Bell */}
        <Popover open={isOpen} onOpenChange={setIsOpen}>
          <PopoverTrigger asChild>
            <Button 
              variant="ghost" 
              size="icon"
              className="relative text-white hover:bg-white/10"
            >
              <Bell className="h-6 w-6" />
              {notificationCount > 0 && (
                <Badge 
                  variant="destructive" 
                  className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
                >
                  {notificationCount}
                </Badge>
              )}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-96 p-0" align="end">
            <Tabs defaultValue="all" className="w-full">
              <div className="px-4 py-3 border-b">
                <h3 className="font-semibold text-lg">Notifications</h3>
                <TabsList className="grid w-full grid-cols-3 mt-2">
                  <TabsTrigger value="all">
                    All ({expiryAlerts.length + lowStockAlerts.length})
                  </TabsTrigger>
                  <TabsTrigger value="expiry">
                    Expiry ({expiryAlerts.length})
                  </TabsTrigger>
                  <TabsTrigger value="stock">
                    Stock ({lowStockAlerts.length})
                  </TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="all" className="max-h-96 overflow-y-auto m-0">
                {expiryAlerts.length === 0 && lowStockAlerts.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    <Bell className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No notifications</p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {expiryAlerts.map(alert => (
                      <Link
                        key={alert.id}
                        to={alert.link}
                        className="block p-4 hover:bg-accent transition-colors"
                        onClick={() => setIsOpen(false)}
                      >
                        <div className="flex items-start gap-3">
                          <div className={cn(
                            "w-2 h-2 rounded-full mt-2 flex-shrink-0",
                            alert.type === 'expired' ? 'bg-destructive' :
                            alert.type === 'critical' ? 'bg-orange-500' : 'bg-yellow-500'
                          )} />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{alert.itemName}</p>
                            <p className="text-xs text-muted-foreground">
                              Batch: {alert.batchNo} • Expires: {format(parseISO(alert.expiryDate), 'MMM dd, yyyy')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {alert.quantity} {alert.unit} • {alert.category}
                            </p>
                          </div>
                        </div>
                      </Link>
                    ))}
                    {lowStockAlerts.map(alert => (
                      <Link
                        key={alert.id}
                        to={alert.link}
                        className="block p-4 hover:bg-accent transition-colors"
                        onClick={() => setIsOpen(false)}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-2 h-2 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{alert.itemName}</p>
                            <p className="text-xs text-muted-foreground">
                              Stock: {alert.currentStock} {alert.unit} (Reorder: {alert.reorderLevel})
                            </p>
                            <p className="text-xs text-muted-foreground">{alert.category}</p>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="expiry" className="max-h-96 overflow-y-auto m-0">
                {expiryAlerts.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    <p>No expiring items</p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {expiryAlerts.map(alert => (
                      <Link
                        key={alert.id}
                        to={alert.link}
                        className="block p-4 hover:bg-accent transition-colors"
                        onClick={() => setIsOpen(false)}
                      >
                        <div className="flex items-start gap-3">
                          <div className={cn(
                            "w-2 h-2 rounded-full mt-2 flex-shrink-0",
                            alert.type === 'expired' ? 'bg-destructive' :
                            alert.type === 'critical' ? 'bg-orange-500' : 'bg-yellow-500'
                          )} />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{alert.itemName}</p>
                            <p className="text-xs text-muted-foreground">
                              Batch: {alert.batchNo} • Expires: {format(parseISO(alert.expiryDate), 'MMM dd, yyyy')}
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {alert.quantity} {alert.unit} • {alert.category}
                            </p>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="stock" className="max-h-96 overflow-y-auto m-0">
                {lowStockAlerts.length === 0 ? (
                  <div className="p-8 text-center text-muted-foreground">
                    <p>No low stock items</p>
                  </div>
                ) : (
                  <div className="divide-y">
                    {lowStockAlerts.map(alert => (
                      <Link
                        key={alert.id}
                        to={alert.link}
                        className="block p-4 hover:bg-accent transition-colors"
                        onClick={() => setIsOpen(false)}
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-2 h-2 rounded-full bg-blue-500 mt-2 flex-shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="font-medium text-sm truncate">{alert.itemName}</p>
                            <p className="text-xs text-muted-foreground">
                              Stock: {alert.currentStock} {alert.unit} (Reorder: {alert.reorderLevel})
                            </p>
                            <p className="text-xs text-muted-foreground">{alert.category}</p>
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </TabsContent>
            </Tabs>
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
};
