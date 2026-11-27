import { Link, useLocation, useNavigate } from "react-router-dom";
import { cn } from "@/lib/utils";
import { hasPageAccess } from "@/lib/permissions";
import {
  LayoutDashboard,
  ShoppingCart,
  ShoppingBag,
  Package,
  Users,
  Wrench,
  LogOut,
  ChevronDown,
  Receipt,
  Coffee,
  Settings,
  User,
  ChevronsUpDown,
  Search,
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  Lock,
  Truck,

  BarChart3 as BarChart,
  Landmark
} from "lucide-react";
import { useState, useEffect, useRef } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme, themeCategories } from "@/contexts/ThemeContext";
import { useSidebar } from "@/contexts/SidebarContext";
import { useCompanyName } from "@/hooks/useCompanyName";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const Navigation = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { theme } = useTheme();
  const { isOpen, close } = useSidebar();
  const { companyName } = useCompanyName();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [currentTime, setCurrentTime] = useState<Date>(new Date());
  const sidebarRef = useRef<HTMLElement>(null);

  // Derived states for backwards compatibility
  const inventoryOpen = openSection === 'inventory';

  const staffOpen = openSection === 'staff';
  const toolsOpen = openSection === 'tools';
  const transactionsOpen = openSection === 'transactions';

  // Handler to toggle sections (only one can be open at a time)
  const handleSectionToggle = (section: string) => {
    setOpenSection(prev => prev === section ? null : section);
  };

  // Update current time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);

    return () => clearInterval(timer);
  }, []);

  // Notify parent components when collapse state changes
  useEffect(() => {
    const event = new CustomEvent('sidebar-collapse-change', {
      detail: { isCollapsed }
    });
    window.dispatchEvent(event);
  }, [isCollapsed]);

  // Listen for toggle events from SidebarToggle button
  useEffect(() => {
    const handleToggle = () => {
      setIsCollapsed(prev => !prev);
    };

    window.addEventListener('toggle-sidebar-collapse', handleToggle);
    return () => {
      window.removeEventListener('toggle-sidebar-collapse', handleToggle);
    };
  }, []);

  // Close sidebar when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      const isToggleButton = target.closest('button[aria-label*="sidebar"]');
      const isInsideSidebar = sidebarRef.current?.contains(target);
      const isInsideDialog = target.closest('[role="dialog"]') || target.closest('[data-radix-dialog-content]');

      // On mobile, close the sidebar when clicking outside
      if (!isInsideSidebar && !isToggleButton && !isInsideDialog && isOpen && window.innerWidth < 1024) {
        close();
      }
    };

    if (isOpen) {
      const timer = setTimeout(() => {
        document.addEventListener('mousedown', handleClickOutside);
      }, 100);

      return () => {
        clearTimeout(timer);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
  }, [isOpen, close]);

  // Close sidebar when route changes (mobile)
  useEffect(() => {
    if (window.innerWidth < 1024) {
      close();
    }
  }, [location.pathname, close]);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const getUserInitials = (name: string) => {
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  };

  const isActive = (path: string) => {
    return location.pathname === path || location.pathname.startsWith(path + '/');
  };

  // Filter menu items based on search
  const matchesSearch = (text: string) => {
    if (!searchQuery) return true;
    return text.toLowerCase().includes(searchQuery.toLowerCase());
  };

  // Helper to check access with features
  const checkAccess = (path: string) => hasPageAccess(user?.role, path, user?.allowedFeatures);

  // Check if user has access to at least one item in a section
  const hasInventoryAccess = checkAccess("/inventory/add-item") ||
    checkAccess("/inventory/edit-stock") ||
    checkAccess("/inventory/returns") ||
    checkAccess("/inventory/scopes") ||
    checkAccess("/inventory/recipes") ||
    checkAccess("/inventory/discounts");

  const hasStaffAccess = checkAccess("/staff/profiles") ||
    checkAccess("/staff/payroll");

  const hasTransactionsAccess = checkAccess("/transactions") ||
    checkAccess("/tools/credits") ||
    checkAccess("/tools/cash-transfer") ||
    checkAccess("/tools/cash-close");

  const hasBankingAccess = checkAccess("/bank/accounts") ||
    checkAccess("/bank/deposits");

  const hasToolsAccess = checkAccess("/tools/expenses") ||
    checkAccess("/tools/expiry") ||
    checkAccess("/tools/consumption") ||
    checkAccess("/tools/categories") ||
    checkAccess("/tools/customers");

  // Auto-expand sections when searching (but don't apply accordion logic during search)
  useEffect(() => {
    if (searchQuery) {
      // During search, we don't use the accordion behavior
      // All sections can be open
    } else {
      // When search is cleared, close all sections
      setOpenSection(null);
    }
  }, [searchQuery]);

  // Get current theme object
  const currentTheme = themeCategories
    .flatMap((c) => c.themes)
    .find((t) => t.value === theme);
  const themeColor = currentTheme?.color || '#3b82f6';

  // Sidebar is ALWAYS visible on desktop, just collapsed or expanded
  const sidebarWidth = isCollapsed ? "w-20" : "w-64";
  const isBlackTheme = theme === 'black';

  // Dark theme styling
  const darkBg = isBlackTheme ? "bg-slate-950" : "bg-background";
  const darkBorder = isBlackTheme ? "border-slate-800" : "border-border";
  const darkText = isBlackTheme ? "text-slate-100" : "";
  const darkMuted = isBlackTheme ? "text-slate-400" : "text-muted-foreground";

  const displayName = (user?.full_name && user?.full_name !== '-') ? user.full_name : (user?.username || 'User');

  return (
    <TooltipProvider delayDuration={0}>
      <aside
        ref={sidebarRef}
        className={cn(
          "fixed left-0 top-0 h-screen flex flex-col z-50 transition-all duration-300 border-r",
          isCollapsed ? "w-16" : "w-60",
          darkBg,
          darkBorder
        )}
      >
        {/* Header with Logo & Version */}
        <div className={cn(
          "p-4 border-b flex items-center",
          darkBorder,
          isCollapsed ? "justify-center" : ""
        )}>
          {!isCollapsed && (
            <div className="flex items-center gap-3">
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center shadow-sm"
                style={{ backgroundColor: themeColor }}
              >
                <Coffee className="w-6 h-6 text-white" />
              </div>
              <div className="flex-1">
                <h2 className={cn("font-semibold text-base", darkText)}>{companyName}</h2>
                <p className={cn("text-xs", darkMuted)}>v1.0.0</p>
              </div>
            </div>
          )}

          {isCollapsed && (
            <div
              className="w-10 h-10 rounded-lg flex items-center justify-center shadow-sm"
              style={{ backgroundColor: themeColor }}
            >
              <Coffee className="w-6 h-6 text-white" />
            </div>
          )}
        </div>

        {/* Search - Only show when expanded */}
        {!isCollapsed && (
          <div className="p-3 pb-4">
            <div className="relative">
              <Search className={cn("absolute left-2 top-2.5 h-4 w-4", darkMuted)} />
              <Input
                placeholder="Search..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className={cn(
                  "pl-8 h-9",
                  isBlackTheme && "bg-slate-900 border-slate-800 text-slate-100 placeholder:text-slate-500 focus-visible:ring-slate-700"
                )}
              />
            </div>
          </div>
        )}

        {/* Navigation */}
        <nav className={cn(
          "flex-1 overflow-y-auto px-4 pb-4 space-y-4 scrollbar-thin",
          isBlackTheme
            ? "scrollbar-track-slate-950 scrollbar-thumb-slate-700 hover:scrollbar-thumb-slate-600"
            : "scrollbar-track-transparent scrollbar-thumb-gray-300 hover:scrollbar-thumb-gray-400"
        )}>
          {/* Main Menu Items */}
          {matchesSearch("Dashboard") && (
            <div>
              <NavItem
                icon={<LayoutDashboard className="h-5 w-5" />}
                label="Dashboard"
                to="/dashboard"
                active={isActive("/dashboard")}
                theme={theme}
                themeColor={themeColor}
                isCollapsed={isCollapsed}
                userRole={user?.role}
                isLocked={!checkAccess("/dashboard")}
              />
            </div>
          )}

          {matchesSearch("Selling") && (
            <div>
              <NavItem
                icon={<ShoppingCart className="h-5 w-5" />}
                label="Selling"
                to="/selling"
                active={isActive("/selling") || (isActive("/") && location.pathname === "/")}
                theme={theme}
                themeColor={themeColor}
                isCollapsed={isCollapsed}
              />
            </div>
          )}




          {matchesSearch("Buying") && (
            <div>
              <NavItem
                icon={<ShoppingBag className="h-5 w-5" />}
                label="Buying"
                to="/buying/add"
                active={isActive("/buying")}
                theme={theme}
                themeColor={themeColor}
                isCollapsed={isCollapsed}
                userRole={user?.role}
                isLocked={!checkAccess("/buying/add")}
              />
            </div>
          )}

          {matchesSearch("Supplier") && (
            <div>
              <NavItem
                icon={<Truck className="h-5 w-5" />}
                label="Supplier Manager"
                to="/inventory/suppliers"
                active={isActive("/inventory/suppliers")}
                theme={theme}
                themeColor={themeColor}
                isCollapsed={isCollapsed}
                userRole={user?.role}
                isLocked={!checkAccess("/inventory/suppliers")}
              />
            </div>
          )}

          {matchesSearch("Reports") && (
            <div>
              <NavItem
                icon={<BarChart className="h-5 w-5" />}
                label="Reports"
                to="/tools/reports"
                active={isActive("/tools/reports")}
                theme={theme}
                themeColor={themeColor}
                isCollapsed={isCollapsed}
                userRole={user?.role}
                isLocked={!checkAccess("/tools/reports")}
              />
            </div>
          )}

          {hasTransactionsAccess && (matchesSearch("Transactions") || matchesSearch("Cheque") || matchesSearch("Credit") || matchesSearch("Cash Balancing") || matchesSearch("Balance") || matchesSearch("Bank") || matchesSearch("Float")) && (
            <div>
              {isCollapsed ? (
                <NavItem
                  icon={<Receipt className="h-5 w-5" />}
                  label="Transactions"
                  to="/transactions"
                  active={isActive("/transactions")}
                  theme={theme}
                  themeColor={themeColor}
                  isCollapsed={isCollapsed}
                  userRole={user?.role}
                  isLocked={!hasTransactionsAccess}
                />
              ) : (
                <Collapsible open={transactionsOpen} onOpenChange={() => handleSectionToggle('transactions')}>
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className={cn(
                        "w-full justify-between h-10 px-3 font-normal rounded-lg transition-all duration-200",
                        "focus-visible:ring-0 focus-visible:ring-offset-0",
                        isActive("/transactions") && !transactionsOpen && "bg-accent",
                        isBlackTheme && "text-slate-300 hover:bg-slate-800 hover:text-slate-100",
                        !isBlackTheme && "hover:bg-accent"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Receipt className="h-5 w-5" />
                        <span className="text-base font-medium">Transactions</span>
                      </div>
                      <ChevronDown className={cn(
                        "h-4 w-4 transition-transform duration-200",
                        transactionsOpen && "rotate-180"
                      )} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-1 space-y-1 pt-1 pb-1">
                    {matchesSearch("Transactions") && (
                      <SubNavItem to="/transactions" label="All Transactions" active={location.pathname === "/transactions"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/transactions")} />
                    )}
                    {matchesSearch("Cheque") && (
                      <SubNavItem to="/tools/cheques" label="Cheque Management" active={location.pathname === "/tools/cheques"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/cheques")} />
                    )}
                    {matchesSearch("Credit") && (
                      <SubNavItem to="/tools/credits" label="Credit Management" active={location.pathname === "/tools/credits"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/credits")} />
                    )}
                    {(matchesSearch("Cash Balancing") || matchesSearch("Balance")) && (
                      <SubNavItem to="/tools/cash-close" label="Cash Balancing" active={location.pathname === "/tools/cash-close"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/cash-close")} />
                    )}
                    {matchesSearch("Float") && (
                      <SubNavItem to="/tools/cash-transfer" label="Manager Floats" active={location.pathname === "/tools/cash-transfer"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/cash-transfer")} />
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}
            </div>
          )}

          {/* Banking Section */}
          {hasBankingAccess && (matchesSearch("Bank") || matchesSearch("Account") || matchesSearch("Deposit")) && (
            <div>
              {isCollapsed ? (
                <NavItem
                  icon={<Landmark className="h-5 w-5" />}
                  label="Banking"
                  to="/bank/accounts"
                  active={isActive("/bank")}
                  theme={theme}
                  themeColor={themeColor}
                  isCollapsed={isCollapsed}
                  userRole={user?.role}
                  isLocked={!hasBankingAccess}
                />
              ) : (
                <Collapsible open={openSection === 'banking'} onOpenChange={() => handleSectionToggle('banking')}>
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className={cn(
                        "w-full justify-between h-10 px-3 font-normal rounded-lg transition-all duration-200",
                        "focus-visible:ring-0 focus-visible:ring-offset-0",
                        isActive("/bank") && openSection !== 'banking' && "bg-accent",
                        isBlackTheme && "text-slate-300 hover:bg-slate-800 hover:text-slate-100",
                        !isBlackTheme && "hover:bg-accent"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Landmark className="h-5 w-5" />
                        <span className="text-base font-medium">Banking</span>
                      </div>
                      <ChevronDown className={cn(
                        "h-4 w-4 transition-transform duration-200",
                        openSection === 'banking' && "rotate-180"
                      )} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-1 space-y-1 pt-1 pb-1">
                    {(matchesSearch("Bank") || matchesSearch("Account")) && (
                      <SubNavItem to="/bank/accounts" label="Add Account" active={location.pathname === "/bank/accounts"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/bank/accounts")} />
                    )}
                    {(matchesSearch("Bank") || matchesSearch("Deposit") || matchesSearch("Manager")) && (
                      <SubNavItem to="/bank/deposits" label="Bank Manager" active={location.pathname === "/bank/deposits"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/bank/deposits")} />
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}
            </div>
          )}

          {/* Inventory Collapsible - Only show if user has access to at least one item */}
          {hasInventoryAccess && (matchesSearch("Inventory") || matchesSearch("Add Item") || matchesSearch("Edit Stock") ||
            matchesSearch("Returns") || matchesSearch("Loss") || matchesSearch("Scope") ||
            matchesSearch("Recipe") || matchesSearch("Discount")) && (
              <div>
                {isCollapsed ? (
                  <NavItem
                    icon={<Package className="h-5 w-5" />}
                    label="Inventory"
                    to="/inventory/add-item"
                    active={isActive("/inventory")}
                    theme={theme}
                    themeColor={themeColor}
                    isCollapsed={isCollapsed}
                    userRole={user?.role}
                    isLocked={!checkAccess("/inventory")}
                  />
                ) : (
                  <Collapsible open={inventoryOpen} onOpenChange={() => handleSectionToggle('inventory')}>
                    <CollapsibleTrigger asChild>
                      <Button
                        variant="ghost"
                        className={cn(
                          "w-full justify-between h-10 px-3 font-normal rounded-lg transition-all duration-200",
                          "focus-visible:ring-0 focus-visible:ring-offset-0",
                          isActive("/inventory") && !inventoryOpen && "bg-accent",
                          isBlackTheme && "text-slate-300 hover:bg-slate-800 hover:text-slate-100",
                          !isBlackTheme && "hover:bg-accent"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <Package className="h-5 w-5" />
                          <span className="text-base font-medium">Inventory</span>
                        </div>
                        <ChevronDown className={cn(
                          "h-4 w-4 transition-transform duration-200",
                          inventoryOpen && "rotate-180"
                        )} />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-1 space-y-1 pt-1 pb-1">{matchesSearch("Add Item") && (
                      <SubNavItem to="/inventory/add-item" label="Add Item" active={location.pathname === "/inventory/add-item"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/inventory/add-item")} />
                    )}
                      {matchesSearch("Edit Stock") && (
                        <SubNavItem to="/inventory/edit-stock" label="Edit Stock" active={location.pathname === "/inventory/edit-stock"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/inventory/edit-stock")} />
                      )}
                      {matchesSearch("Discount") && (
                        <SubNavItem to="/inventory/discounts" label="🏷️ Discount Manager" active={location.pathname === "/inventory/discounts"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/inventory/discounts")} />
                      )}
                      {(matchesSearch("Returns") || matchesSearch("Loss")) && (
                        <SubNavItem to="/inventory/returns" label="Returns & Loss" active={location.pathname === "/inventory/returns"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/inventory/returns")} />
                      )}
                      {matchesSearch("Scope") && (
                        <SubNavItem to="/inventory/scopes" label="🍦 Scope Manager" active={location.pathname === "/inventory/scopes"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/inventory/scopes")} />
                      )}
                      {matchesSearch("Recipe") && (
                        <SubNavItem to="/inventory/recipes" label="Recipe Manager" active={location.pathname === "/inventory/recipes"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/inventory/recipes")} />
                      )}
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </div>
            )}

          {/* Staff Collapsible - Only show if user has access to at least one item */}
          {hasStaffAccess && (matchesSearch("Staff") || matchesSearch("Profiles") || matchesSearch("Payroll")) && (
            <div>
              {isCollapsed ? (
                <NavItem
                  icon={<Users className="h-5 w-5" />}
                  label="Staff"
                  to="/staff/profiles"
                  active={isActive("/staff")}
                  theme={theme}
                  themeColor={themeColor}
                  isCollapsed={isCollapsed}
                  userRole={user?.role}
                  isLocked={!checkAccess("/staff")}
                />
              ) : (
                <Collapsible open={staffOpen} onOpenChange={() => handleSectionToggle('staff')}>
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className={cn(
                        "w-full justify-between h-10 px-3 font-normal rounded-lg transition-all duration-200",
                        "focus-visible:ring-0 focus-visible:ring-offset-0",
                        isActive("/staff") && !staffOpen && "bg-accent",
                        isBlackTheme && "text-slate-300 hover:bg-slate-800 hover:text-slate-100",
                        !isBlackTheme && "hover:bg-accent"
                      )}
                    >
                      <div className="flex items-center gap-3">
                        <Users className="h-5 w-5" />
                        <span className="text-base font-medium">Staff</span>
                      </div>
                      <ChevronDown className={cn(
                        "h-4 w-4 transition-transform duration-200",
                        staffOpen && "rotate-180"
                      )} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-1 space-y-1 pt-1 pb-1">{matchesSearch("Profiles") && (
                    <SubNavItem to="/staff/profiles" label="Profiles" active={location.pathname === "/staff/profiles"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/staff/profiles")} />
                  )}
                    {matchesSearch("Payroll") && (
                      <SubNavItem to="/staff/payroll" label="Payroll" active={location.pathname === "/staff/payroll"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/staff/payroll")} />
                    )}
                  </CollapsibleContent>
                </Collapsible>
              )}
            </div>
          )}

          {/* Tools Collapsible - Only show if user has access to at least one item */}
          {hasToolsAccess && (matchesSearch("Tools") ||
            matchesSearch("Expenses") || matchesSearch("Expiry") ||
            matchesSearch("Consumption") ||
            matchesSearch("Category") || matchesSearch("Customer") || matchesSearch("Voucher")) && (
              <div>
                {isCollapsed ? (
                  <NavItem
                    icon={<Wrench className="h-5 w-5" />}
                    label="Tools"
                    to="/tools/reports"
                    active={isActive("/tools")}
                    theme={theme}
                    themeColor={themeColor}
                    isCollapsed={isCollapsed}
                    userRole={user?.role}
                    isLocked={!checkAccess("/tools")}
                  />
                ) : (
                  <Collapsible open={toolsOpen} onOpenChange={() => handleSectionToggle('tools')}>
                    <CollapsibleTrigger asChild>
                      <Button
                        variant="ghost"
                        className={cn(
                          "w-full justify-between h-10 px-3 font-normal rounded-lg transition-all duration-200",
                          "focus-visible:ring-0 focus-visible:ring-offset-0",
                          isActive("/tools") && !toolsOpen && "bg-accent",
                          isBlackTheme && "text-slate-300 hover:bg-slate-800 hover:text-slate-100",
                          !isBlackTheme && "hover:bg-accent"
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <Wrench className="h-5 w-5" />
                          <span className="text-base font-medium">Tools</span>
                        </div>
                        <ChevronDown className={cn(
                          "h-4 w-4 transition-transform duration-200",
                          toolsOpen && "rotate-180"
                        )} />
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent className="mt-1 space-y-1 pt-1 pb-1">{matchesSearch("Expenses") && (
                      <SubNavItem to="/tools/expenses" label="Expenses" active={location.pathname === "/tools/expenses"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/expenses")} />
                    )}
                      {matchesSearch("Expiry") && (
                        <SubNavItem to="/tools/expiry" label="Expiry Management" active={location.pathname === "/tools/expiry"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/expiry")} />
                      )}
                      {matchesSearch("Consumption") && (
                        <SubNavItem to="/tools/consumption" label="Consumption" active={location.pathname === "/tools/consumption"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/consumption")} />
                      )}
                      {matchesSearch("Category") && (
                        <SubNavItem to="/tools/categories" label="Category Manager" active={location.pathname === "/tools/categories"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/categories")} />
                      )}
                      {matchesSearch("Customer") && (
                        <SubNavItem to="/tools/customers" label="Customer Management" active={location.pathname === "/tools/customers"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/customers")} />
                      )}
                      {matchesSearch("Voucher") && (
                        <SubNavItem to="/tools/vouchers" label="🎫 Voucher Manager" active={location.pathname === "/tools/vouchers"} theme={theme} userRole={user?.role} isLocked={!checkAccess("/tools/vouchers")} />
                      )}
                    </CollapsibleContent>
                  </Collapsible>
                )}
              </div>
            )}
        </nav>

        {/* Footer */}
        <div className={cn(
          "p-3 border-t space-y-2",
          isBlackTheme && "border-slate-800"
        )}>
          {/* Theme Switcher - Only show when expanded */}
          {!isCollapsed && <ThemeSwitcher />}

          {/* Current Date & Time - Only show when expanded */}
          {!isCollapsed && (
            <div
              className={cn(
                "w-full px-3 py-2 text-xs rounded-lg border flex items-center gap-2",
                isBlackTheme
                  ? "border-slate-700 bg-slate-900 text-slate-300"
                  : "border-border bg-muted text-muted-foreground"
              )}
            >
              <CalendarIcon className="h-3 w-3" />
              <div className="flex-1">
                <div className="font-medium">{format(currentTime, "PPP")}</div>
                <div className="text-[10px] opacity-75">{format(currentTime, "p")}</div>
              </div>
            </div>
          )}

          {/* User Menu */}
          {isCollapsed ? (
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  className={cn(
                    "w-full h-10 p-0",
                    isBlackTheme && "hover:bg-slate-800"
                  )}
                  onClick={() => setIsCollapsed(false)}
                >
                  <Avatar className="h-8 w-8">
                    <AvatarFallback
                      className="text-xs font-semibold text-white"
                      style={{ backgroundColor: isBlackTheme ? '#2563eb' : themeColor }}
                    >
                      {user ? getUserInitials(displayName) : 'U'}
                    </AvatarFallback>
                  </Avatar>
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right">
                <p>{user?.full_name || user?.username}</p>
              </TooltipContent>
            </Tooltip>
          ) : (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  className={cn(
                    "w-full justify-start h-auto p-2",
                    isBlackTheme && "hover:bg-slate-800"
                  )}
                >
                  <div className="flex items-center gap-2 w-full">
                    <Avatar className="h-8 w-8">
                      <AvatarFallback
                        className="text-xs font-semibold text-white"
                        style={{ backgroundColor: isBlackTheme ? '#2563eb' : themeColor }}
                      >
                        {user ? getUserInitials(displayName) : 'U'}
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 text-left min-w-0">
                      <p className={cn(
                        "text-sm font-medium truncate",
                        isBlackTheme && "text-slate-100"
                      )}>{displayName}</p>
                      <p className={cn(
                        "text-xs truncate capitalize",
                        isBlackTheme ? "text-slate-400" : "text-muted-foreground"
                      )}>{user?.role.replace('_', ' ')}</p>
                    </div>
                    <ChevronsUpDown className={cn(
                      "h-4 w-4",
                      isBlackTheme ? "text-slate-400" : "text-muted-foreground"
                    )} />
                  </div>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className="w-56" align="end" side="top">
                <DropdownMenuLabel>My Account</DropdownMenuLabel>
                <DropdownMenuSeparator />
                <DropdownMenuItem>
                  <User className="mr-2 h-4 w-4" />
                  Profile
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => window.location.href = '/settings'}>
                  <Settings className="mr-2 h-4 w-4" />
                  Settings
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={handleLogout} className="text-red-600 focus:text-red-600">
                  <LogOut className="mr-2 h-4 w-4" />
                  Logout
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </aside>
    </TooltipProvider >
  );
};

// NavItem Component
interface NavItemProps {
  icon: React.ReactNode;
  label: string;
  to: string;
  active: boolean;
  theme: string;
  themeColor: string;
  isCollapsed: boolean;
  userRole?: string;
  isLocked?: boolean;
}

const NavItem = ({ icon, label, to, active, theme, themeColor, isCollapsed, userRole, isLocked = false }: NavItemProps) => {
  const isBlackTheme = theme === 'black';

  // Hide restricted pages entirely
  if (isLocked) {
    return null;
  }

  const button = (
    <Link to={to}>
      <Button
        variant="ghost"
        className={cn(
          "w-full h-9 px-2 font-normal rounded-md transition-all duration-200",
          isCollapsed ? "justify-center" : "justify-start",
          active && isBlackTheme && "bg-slate-800 text-blue-400 font-medium",
          !active && isBlackTheme && "text-slate-300 hover:bg-slate-800 hover:text-slate-100",
          !active && !isBlackTheme && "hover:bg-accent"
        )}
        style={active && !isBlackTheme ? {
          background: `linear-gradient(to right, ${themeColor}, ${themeColor})`,
          color: 'white',
          fontWeight: '500'
        } : undefined}
      >
        <div className="flex items-center gap-3">
          <span className="flex items-center justify-center">{icon}</span>
          {!isCollapsed && <span className="text-sm font-medium ml-1">{label}</span>}
        </div>
      </Button>
    </Link>
  );

  if (isCollapsed) {
    return (
      <Tooltip>
        <TooltipTrigger asChild>
          {button}
        </TooltipTrigger>
        <TooltipContent side="right">
          <p>{label}</p>
        </TooltipContent>
      </Tooltip>
    );
  }

  return button;
};

// SubNavItem Component
interface SubNavItemProps {
  to: string;
  label: string;
  active: boolean;
  theme: string;
  userRole?: string;
  isLocked?: boolean;
}

const SubNavItem = ({ to, label, active, theme, userRole, isLocked = false }: SubNavItemProps) => {
  const isBlackTheme = theme === 'black';

  // Hide restricted pages entirely
  if (isLocked) {
    return null;
  }

  return (
    <Link to={to}>
      <Button
        variant="ghost"
        size="sm"
        className={cn(
          "w-full justify-start h-9 px-3 text-sm font-normal rounded-md transition-all duration-200",
          active && !isBlackTheme && "bg-accent text-accent-foreground font-medium",
          active && isBlackTheme && "bg-slate-800/40 text-slate-200 font-medium",
          !active && isBlackTheme && "text-slate-400 hover:bg-slate-800/20 hover:text-slate-200",
          !active && !isBlackTheme && "text-muted-foreground hover:bg-accent/40 hover:text-foreground"
        )}
      >
        <span className="flex-1 text-left text-sm font-medium">{label}</span>
      </Button>
    </Link>
  );
};

export default Navigation;
