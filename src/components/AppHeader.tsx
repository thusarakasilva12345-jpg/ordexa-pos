import { useState, useEffect } from "react";
import { useTheme } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { Bell, Coffee, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { getExpiringItems, ExpiringItem } from "@/lib/batchApi";
import { getLowStockItems } from "@/lib/inventoryApi";
import { format, parseISO } from "date-fns";
import { Link, useLocation } from "react-router-dom";
import { useSidebar } from "@/contexts/SidebarContext";
import { useCompanyName } from "@/hooks/useCompanyName";

interface LowStockItem {
  item_id: string;
  item_code: string;
  item_name: string;
  current_stock: string | number;
  reorder_level?: number;
  unit: string;
  category_name: string;
}

export const AppHeader = () => {
  const { theme } = useTheme();
  const { toggle } = useSidebar();
  const location = useLocation();
  const { companyName } = useCompanyName();
  const [expiringItems, setExpiringItems] = useState<ExpiringItem[]>([]);
  const [lowStockItems, setLowStockItems] = useState<LowStockItem[]>([]);
  const [notificationCount, setNotificationCount] = useState(0);
  const [isOpen, setIsOpen] = useState(false);

  // Get page title from route
  const getPageTitle = () => {
    const path = location.pathname;
    console.log('🔍 AppHeader - Current path:', path);
    const routes: Record<string, string> = {
      '/': 'Selling',  // Default page is Selling
      '/selling': 'Selling',
      '/buying': 'Buying',
      '/inventory/items': 'Inventory Items',
      '/inventory/add-item': 'Add Item',
      '/inventory/edit-stock': 'Edit Stock',
      '/inventory/discounts': 'Discount Manager',
      '/inventory/scopes': 'Scope Management',
      '/inventory/scope-stock': 'Scope Stock',
      '/inventory/returns-loss': 'Returns & Loss',
      '/inventory/suppliers': 'Suppliers',
      '/batches/expiry': 'Expiry Management',
      '/recipes': 'Recipe Manager',
      '/categories': 'Categories',
      '/transactions': 'Transactions',
      '/expenses': 'Expenses',
      '/cash-close': 'Cash Close',
      '/staff': 'Staff Profiles',
      '/staff/payroll': 'Staff Payroll',
      '/customers': 'Customers',
      '/cheques': 'Cheque Manager',
      '/credit': 'Credit Manager',
      '/consumption': 'Consumption',
      '/reports': 'Reports',
      '/index': 'Dashboard',
    };
    const title = routes[path] || companyName;
    console.log('🏷️ AppHeader - Page title:', title);

    // Special case for Dashboard
    if (path === '/dashboard' || path === '/index' || path === '/') {
      return companyName;
    }

    return title;
  };

  useEffect(() => {
    loadNotifications();
    // Refresh every 5 minutes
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

      // Count notifications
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
            id: `expiry-${batch.batch_code}`,
            type: batch.status,
            itemName: item.item_name,
            itemCode: item.item_code,
            batchCode: batch.batch_code,
            quantity: batch.quantity_remaining,
            unit: item.unit,
            expiryDate: batch.expiry_date,
            daysUntilExpiry: batch.days_until_expiry,
            link: '/tools/expiry'
          });
        });
    });

    return alerts.sort((a, b) => a.daysUntilExpiry - b.daysUntilExpiry);
  };

  const getLowStockAlerts = () => {
    return lowStockItems
      .filter(item => Number(item.current_stock) >= 0) // Only show low stock (positive but low)
      .map(item => ({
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

  const getNegativeStockAlerts = () => {
    return lowStockItems
      .filter(item => Number(item.current_stock) < 0) // Only show negative stock
      .map(item => ({
        id: `negative-${item.item_id}`,
        type: 'negative-stock',
        itemName: item.item_name,
        itemCode: item.item_code,
        currentStock: Number(item.current_stock),
        reorderLevel: item.reorder_level,
        unit: item.unit,
        category: item.category_name,
        link: '/inventory/edit-stock?filter=low-stock' // Or a specific filter if available
      }));
  };

  const expiryAlerts = getExpiryAlerts();
  const lowStockAlerts = getLowStockAlerts();
  const negativeStockAlerts = getNegativeStockAlerts();

  return (
    <header className="fixed top-0 left-0 right-0 z-40 h-16 shadow-md bg-gradient-to-r from-primary to-primary/80 text-white">
      <div className="h-full px-4 flex items-center justify-between">
        {/* Left section - Logo & Page Title */}
        <div className="flex items-center gap-3">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggle}
            className="lg:hidden text-white hover:bg-white/10"
          >
            <Menu className="h-5 w-5" />
          </Button>

          <Coffee className="w-7 h-7 text-white drop-shadow-md" />
          <h1 className="text-2xl font-bold text-white drop-shadow-md">
            {getPageTitle()}
          </h1>
        </div>

        {/* Right section - Notifications */}
        <div className="flex items-center gap-3">
          <Popover open={isOpen} onOpenChange={setIsOpen}>
            <PopoverTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="relative text-white hover:bg-white/10"
              >
                <Bell className="h-5 w-5" />
                {notificationCount > 0 && (
                  <Badge
                    variant="destructive"
                    className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
                  >
                    {notificationCount > 99 ? '99+' : notificationCount}
                  </Badge>
                )}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-96 p-0" align="end">
              <div className="p-4 border-b">
                <h3 className="font-semibold text-lg">Notifications</h3>
                <p className="text-sm text-muted-foreground">
                  {notificationCount} alert{notificationCount !== 1 ? 's' : ''}
                </p>
              </div>

              <Tabs defaultValue="all" className="w-full">
                <TabsList className="w-full grid grid-cols-4 rounded-none border-b">
                  <TabsTrigger value="all">
                    All ({notificationCount})
                  </TabsTrigger>
                  <TabsTrigger value="negative">
                    Neg ({negativeStockAlerts.length})
                  </TabsTrigger>
                  <TabsTrigger value="expiry">
                    Exp ({expiryAlerts.length})
                  </TabsTrigger>
                  <TabsTrigger value="stock">
                    Low ({lowStockAlerts.length})
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="all" className="m-0 max-h-96 overflow-y-auto">
                  {notificationCount === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      <Bell className="w-12 h-12 mx-auto mb-2 opacity-20" />
                      <p>No notifications</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {/* Negative stock alerts first (most critical) */}
                      {negativeStockAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          onClick={() => setIsOpen(false)}
                          className="block p-3 hover:bg-accent transition-colors bg-red-50 dark:bg-red-900/10"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-red-600 mt-2 flex-shrink-0 animate-pulse" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate text-red-700 dark:text-red-400">
                                {alert.itemName}
                              </p>
                              <p className="text-xs text-red-600/80 dark:text-red-400/80">
                                {alert.category} • {alert.itemCode}
                              </p>
                              <p className="text-xs font-bold text-red-600 dark:text-red-400 mt-1">
                                Negative Stock: {alert.currentStock} {alert.unit}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}

                      {/* Expiry alerts first (critical) */}
                      {expiryAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          onClick={() => setIsOpen(false)}
                          className="block p-3 hover:bg-accent transition-colors"
                        >
                          <div className="flex items-start gap-3">
                            <div className={cn(
                              "w-2 h-2 rounded-full mt-2 flex-shrink-0",
                              alert.type === 'expired' ? "bg-destructive" :
                                alert.type === 'critical' ? "bg-red-600" :
                                  "bg-amber-500"
                            )} />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">
                                {alert.itemName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Batch: {alert.batchCode} • {alert.quantity} {alert.unit}
                              </p>
                              <p className={cn(
                                "text-xs font-semibold mt-1",
                                alert.type === 'expired' ? "text-destructive" :
                                  alert.type === 'critical' ? "text-red-600" :
                                    "text-amber-600"
                              )}>
                                {alert.daysUntilExpiry < 0
                                  ? `Expired ${Math.abs(alert.daysUntilExpiry)}d ago`
                                  : alert.daysUntilExpiry === 0
                                    ? 'Expires today'
                                    : `Expires in ${alert.daysUntilExpiry}d`
                                }
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}

                      {/* Low stock alerts */}
                      {lowStockAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          onClick={() => setIsOpen(false)}
                          className="block p-3 hover:bg-accent transition-colors"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-orange-500 mt-2 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">
                                {alert.itemName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {alert.category} • {alert.itemCode}
                              </p>
                              <p className="text-xs font-semibold text-orange-600 mt-1">
                                Stock: {alert.currentStock} {alert.unit} (Reorder at {alert.reorderLevel})
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="negative" className="m-0 max-h-96 overflow-y-auto">
                  {negativeStockAlerts.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      <p>No negative stock alerts</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {negativeStockAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          onClick={() => setIsOpen(false)}
                          className="block p-3 hover:bg-accent transition-colors bg-red-50 dark:bg-red-900/10"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-red-600 mt-2 flex-shrink-0 animate-pulse" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate text-red-700 dark:text-red-400">
                                {alert.itemName}
                              </p>
                              <p className="text-xs text-red-600/80 dark:text-red-400/80">
                                {alert.category} • {alert.itemCode}
                              </p>
                              <p className="text-xs font-bold text-red-600 dark:text-red-400 mt-1">
                                Negative Stock: {alert.currentStock} {alert.unit}
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="expiry" className="m-0 max-h-96 overflow-y-auto">
                  {expiryAlerts.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      <p>No expiry alerts</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {expiryAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          onClick={() => setIsOpen(false)}
                          className="block p-3 hover:bg-accent transition-colors"
                        >
                          <div className="flex items-start gap-3">
                            <div className={cn(
                              "w-2 h-2 rounded-full mt-2 flex-shrink-0",
                              alert.type === 'expired' ? "bg-destructive" :
                                alert.type === 'critical' ? "bg-red-600" :
                                  "bg-amber-500"
                            )} />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">
                                {alert.itemName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Batch: {alert.batchCode} • {alert.quantity} {alert.unit}
                              </p>
                              <p className="text-xs text-muted-foreground mt-1">
                                Expiry: {alert.expiryDate ? format(parseISO(alert.expiryDate), 'MMM dd, yyyy') : 'N/A'}
                              </p>
                              <p className={cn(
                                "text-xs font-semibold mt-1",
                                alert.type === 'expired' ? "text-destructive" :
                                  alert.type === 'critical' ? "text-red-600" :
                                    "text-amber-600"
                              )}>
                                {alert.daysUntilExpiry < 0
                                  ? `Expired ${Math.abs(alert.daysUntilExpiry)}d ago`
                                  : alert.daysUntilExpiry === 0
                                    ? 'Expires today'
                                    : `Expires in ${alert.daysUntilExpiry}d`
                                }
                              </p>
                            </div>
                          </div>
                        </Link>
                      ))}
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="stock" className="m-0 max-h-96 overflow-y-auto">
                  {lowStockAlerts.length === 0 ? (
                    <div className="p-8 text-center text-muted-foreground">
                      <p>No low stock alerts</p>
                    </div>
                  ) : (
                    <div className="divide-y">
                      {lowStockAlerts.map(alert => (
                        <Link
                          key={alert.id}
                          to={alert.link}
                          onClick={() => setIsOpen(false)}
                          className="block p-3 hover:bg-accent transition-colors"
                        >
                          <div className="flex items-start gap-3">
                            <div className="w-2 h-2 rounded-full bg-orange-500 mt-2 flex-shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-sm truncate">
                                {alert.itemName}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                {alert.category} • {alert.itemCode}
                              </p>
                              <div className="flex items-center justify-between mt-1">
                                <p className="text-xs font-semibold text-orange-600">
                                  Current: {alert.currentStock} {alert.unit}
                                </p>
                                <p className="text-xs text-muted-foreground">
                                  Min: {alert.reorderLevel} {alert.unit}
                                </p>
                              </div>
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
    </header>
  );
};
