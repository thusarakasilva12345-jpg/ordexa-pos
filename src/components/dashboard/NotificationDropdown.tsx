import { Bell, AlertTriangle, Package, Calendar, TrendingDown, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useState } from "react";
import { useNavigate } from "react-router-dom";

interface NotificationItem {
  id: string;
  type: 'low-stock' | 'negative-stock' | 'expiring' | 'cheque' | 'credit';
  title: string;
  message: string;
  severity: 'critical' | 'warning' | 'info';
  timestamp?: string;
  // Navigation metadata
  itemId?: string | number;
  itemCode?: string;
  chequeNo?: string;
  chequeType?: 'Issued' | 'Received';
  creditId?: string | number;
}

interface NotificationDropdownProps {
  notifications: NotificationItem[];
  onDismiss?: (id: string) => void;
}

const NotificationDropdown = ({ notifications, onDismiss }: NotificationDropdownProps) => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("all");
  const [isOpen, setIsOpen] = useState(false);

  // Categorize by type
  const expiryNotifications = notifications.filter(n => n.type === 'expiring');
  const stockNotifications = notifications.filter(n => ['low-stock', 'negative-stock'].includes(n.type));
  const financialNotifications = notifications.filter(n => ['cheque', 'credit'].includes(n.type));

  // Handle notification click - navigate to relevant page
  const handleNotificationClick = (notification: NotificationItem) => {
    setIsOpen(false); // Close dropdown

    switch (notification.type) {
      case 'low-stock':
      case 'negative-stock':
        // Navigate to edit stock page with item code as search parameter
        if (notification.itemCode) {
          navigate(`/inventory/edit-stock?search=${encodeURIComponent(notification.itemCode)}`);
        } else {
          navigate('/inventory/edit-stock?lowStock=true');
        }
        break;

      case 'expiring':
        // Navigate to expiry management page
        if (notification.itemCode) {
          navigate(`/tools/expiry?search=${encodeURIComponent(notification.itemCode)}`);
        } else {
          navigate('/tools/expiry');
        }
        break;

      case 'cheque':
        // Navigate to cheque manager with appropriate tab and search
        const chequeTab = notification.chequeType === 'Issued' ? 'payables' : 'receivables';
        if (notification.chequeNo) {
          navigate(`/tools/cheques?tab=${chequeTab}&search=${encodeURIComponent(notification.chequeNo)}`);
        } else {
          navigate(`/tools/cheques?tab=${chequeTab}&status=Pending`);
        }
        break;

      case 'credit':
        // Navigate to credit manager
        navigate('/tools/credits');
        break;

      default:
        break;
    }
  };

  const getIcon = (type: string) => {
    switch (type) {
      case 'low-stock':
        return <Package className="h-4 w-4" />;
      case 'negative-stock':
        return <TrendingDown className="h-4 w-4" />;
      case 'expiring':
        return <AlertTriangle className="h-4 w-4" />;
      case 'cheque':
        return <Calendar className="h-4 w-4" />;
      case 'credit':
        return <Calendar className="h-4 w-4" />;
      default:
        return <Bell className="h-4 w-4" />;
    }
  };

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-destructive/15 text-destructive border-destructive/20';
      case 'warning':
        return 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-500 border-yellow-500/20';
      case 'info':
        return 'bg-blue-500/15 text-blue-600 dark:text-blue-500 border-blue-500/20';
      default:
        return 'bg-secondary text-foreground';
    }
  };

  const renderNotification = (notification: NotificationItem) => (
    <div
      key={notification.id}
      className="p-4 hover:bg-secondary/50 transition-colors group cursor-pointer"
      onClick={() => handleNotificationClick(notification)}
    >
      <div className="flex items-start gap-3">
        <div className={`shrink-0 p-2 rounded-lg ${getSeverityColor(notification.severity)}`}>
          {getIcon(notification.type)}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <h4 className="text-sm font-semibold text-foreground">
              {notification.title}
            </h4>
            {onDismiss && (
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                onClick={(e) => {
                  e.stopPropagation(); // Prevent triggering navigation
                  onDismiss(notification.id);
                }}
              >
                <X className="h-3 w-3" />
              </Button>
            )}
          </div>
          <p className="text-sm text-muted-foreground mt-1 line-clamp-2">
            {notification.message}
          </p>
          {notification.timestamp && (
            <p className="text-xs text-muted-foreground/70 mt-2">
              {notification.timestamp}
            </p>
          )}
        </div>
      </div>
    </div>
  );


  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="relative text-muted-foreground hover:text-foreground hover:bg-secondary rounded-xl"
        >
          <Bell className="h-5 w-5" />
          {notifications.length > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 w-4 rounded-full gradient-primary text-[10px] font-bold text-primary-foreground flex items-center justify-center animate-pulse">
              {notifications.length > 9 ? '9+' : notifications.length}
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-96 p-0">
        <div className="p-4 border-b border-border">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-foreground">Notifications</h3>
            <Badge variant="secondary" className="text-xs">
              {notifications.length} alerts
            </Badge>
          </div>
        </div>

        <Tabs defaultValue="all" className="w-full">
          <TabsList className="w-full grid grid-cols-4 rounded-none border-b bg-transparent p-0">
            <TabsTrigger
              value="all"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"
            >
              All ({notifications.length})
            </TabsTrigger>
            <TabsTrigger
              value="expiry"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"
            >
              Expiry ({expiryNotifications.length})
            </TabsTrigger>
            <TabsTrigger
              value="stock"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"
            >
              Stock ({stockNotifications.length})
            </TabsTrigger>
            <TabsTrigger
              value="financial"
              className="rounded-none border-b-2 border-transparent data-[state=active]:border-primary data-[state=active]:bg-transparent"
            >
              Financial ({financialNotifications.length})
            </TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="m-0">
            <ScrollArea className="h-[400px]">
              {notifications.length === 0 ? (
                <div className="p-8 text-center">
                  <Bell className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No notifications</p>
                  <p className="text-xs text-muted-foreground/70 mt-1">You're all caught up!</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {notifications.map((notification) => renderNotification(notification))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="expiry" className="m-0">
            <ScrollArea className="h-[400px]">
              {expiryNotifications.length === 0 ? (
                <div className="p-8 text-center">
                  <AlertTriangle className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No expiry alerts</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {expiryNotifications.map((notification) => renderNotification(notification))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="stock" className="m-0">
            <ScrollArea className="h-[400px]">
              {stockNotifications.length === 0 ? (
                <div className="p-8 text-center">
                  <Package className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No stock alerts</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {stockNotifications.map((notification) => renderNotification(notification))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>

          <TabsContent value="financial" className="m-0">
            <ScrollArea className="h-[400px]">
              {financialNotifications.length === 0 ? (
                <div className="p-8 text-center">
                  <Calendar className="h-12 w-12 mx-auto mb-3 text-muted-foreground/50" />
                  <p className="text-sm text-muted-foreground">No financial alerts</p>
                </div>
              ) : (
                <div className="divide-y divide-border">
                  {financialNotifications.map((notification) => renderNotification(notification))}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        </Tabs>

        {notifications.length > 0 && (
          <div className="p-3 border-t border-border">
            <Button variant="ghost" className="w-full text-sm" size="sm">
              View all notifications
            </Button>
          </div>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default NotificationDropdown;
