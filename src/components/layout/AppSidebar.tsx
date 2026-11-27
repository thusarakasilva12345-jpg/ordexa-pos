import { useState } from "react";
import { useLocation, Link } from "react-router-dom";
import {
  LayoutDashboard,
  ShoppingCart,
  ShoppingBag,
  Receipt,
  Package,
  Users,
  Wrench,
  ChevronDown,
  Search,
  Calendar,
  User,
  ChevronLeft,
  Sparkles,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarMenuSubButton,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import ThemeSwitcher from "@/components/dashboard/ThemeSwitcher";
import { format } from "date-fns";

const menuItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Selling", url: "/selling", icon: ShoppingCart },
  { title: "Buying", url: "/buying", icon: ShoppingBag },
  { title: "Transactions", url: "/transactions", icon: Receipt },
  {
    title: "Inventory",
    icon: Package,
    children: [
      { title: "Products", url: "/inventory/products" },
      { title: "Categories", url: "/inventory/categories" },
      { title: "Stock", url: "/inventory/stock" },
    ],
  },
  {
    title: "Staff",
    icon: Users,
    children: [
      { title: "Employees", url: "/staff/employees" },
      { title: "Attendance", url: "/staff/attendance" },
    ],
  },
  {
    title: "Tools",
    icon: Wrench,
    children: [
      { title: "Reports", url: "/tools/reports" },
      { title: "Settings", url: "/tools/settings" },
    ],
  },
];

const AppSidebar = () => {
  const location = useLocation();
  const { state, toggleSidebar } = useSidebar();
  const isCollapsed = state === "collapsed";

  const isActive = (url: string) => location.pathname === url;
  const isParentActive = (children: { url: string }[]) =>
    children.some((child) => location.pathname === child.url);

  return (
    <Sidebar collapsible="icon" className="border-r-0 bg-sidebar">
      <SidebarHeader className="p-4">
        <div className="flex items-center justify-center">
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            className="h-10 w-10 text-sidebar-foreground hover:bg-sidebar-accent rounded-xl"
          >
            <ChevronLeft
              className={`h-5 w-5 transition-transform duration-300 ${isCollapsed ? "rotate-180" : ""
                }`}
            />
          </Button>
        </div>
        {!isCollapsed && (
          <div className="mt-4 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-sidebar-foreground/40" />
            <Input
              placeholder="Search..."
              className="pl-9 bg-sidebar-accent border-sidebar-border text-sidebar-foreground placeholder:text-sidebar-foreground/40 focus:ring-sidebar-primary"
            />
          </div>
        )}
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {menuItems.map((item) =>
                item.children ? (
                  <Collapsible
                    key={item.title}
                    defaultOpen={isParentActive(item.children)}
                  >
                    <SidebarMenuItem>
                      <CollapsibleTrigger asChild>
                        <SidebarMenuButton className="w-full justify-between text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground rounded-xl transition-all py-4">
                          <div className="flex items-center gap-4">
                            <item.icon style={{ width: '28px', height: '28px' }} />
                            {!isCollapsed && <span style={{ fontSize: '1.25rem', fontWeight: 600 }}>{item.title}</span>}
                          </div>
                          {!isCollapsed && (
                            <ChevronDown className="h-4 w-4 transition-transform duration-200 group-data-[state=open]:rotate-180" />
                          )}
                        </SidebarMenuButton>
                      </CollapsibleTrigger>
                      {!isCollapsed && (
                        <CollapsibleContent>
                          <SidebarMenuSub className="ml-0 mt-2 border-l-2 border-sidebar-border/50 pl-0">
                            {item.children.map((child) => (
                              <SidebarMenuSubItem key={child.url}>
                                <SidebarMenuSubButton
                                  asChild
                                  isActive={isActive(child.url)}
                                  className="pl-11 py-4 text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground rounded-lg transition-all"
                                >
                                  <Link to={child.url} className="flex items-center gap-3">
                                    <span style={{ fontSize: '1rem' }}>•</span>
                                    <span style={{ fontSize: '1.125rem', fontWeight: 500 }}>{child.title}</span>
                                  </Link>
                                </SidebarMenuSubButton>
                              </SidebarMenuSubItem>
                            ))}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      )}
                    </SidebarMenuItem>
                  </Collapsible>
                ) : (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      asChild
                      isActive={isActive(item.url)}
                      className="text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground data-[active=true]:bg-sidebar-primary data-[active=true]:text-sidebar-primary-foreground rounded-xl transition-all py-4"
                    >
                      <Link to={item.url} className="flex items-center gap-4">
                        <item.icon style={{ width: '28px', height: '28px' }} />
                        {!isCollapsed && <span style={{ fontSize: '1.25rem', fontWeight: 600 }}>{item.title}</span>}
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                )
              )}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 space-y-3">
        <ThemeSwitcher />
        {!isCollapsed && (
          <>
            <div className="flex items-center gap-2 text-xs text-sidebar-foreground/50 font-mono">
              <Calendar className="h-3.5 w-3.5" />
              <span>{format(new Date(), 'MMMM do, yyyy')}</span>
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl bg-sidebar-accent">
              <div className="h-9 w-9 rounded-lg gradient-primary flex items-center justify-center shadow-glow-sm">
                <User className="h-4 w-4 text-primary-foreground" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-semibold truncate text-sidebar-foreground">
                  Administrator
                </p>
                <p className="text-[10px] text-sidebar-foreground/50">Admin Role</p>
              </div>
            </div>
          </>
        )}
      </SidebarFooter>
    </Sidebar>
  );
};

export default AppSidebar;
