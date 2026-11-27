import { Bell, Search, Menu } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import ThemeSwitcher from "@/components/dashboard/ThemeSwitcher";
import NotificationDropdown from "@/components/dashboard/NotificationDropdown";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useCompanyName } from "@/hooks/useCompanyName";

interface DashboardLayoutProps {
  children: React.ReactNode;
  notifications?: any[];
}

const DashboardLayout = ({ children, notifications = [] }: DashboardLayoutProps) => {
  const [showNav, setShowNav] = useState(false);
  const { companyName } = useCompanyName();

  return (
    <div className="min-h-screen flex flex-col bg-background">
      {/* Top Header */}
      <header className="h-16 glass border-b border-border/50 flex items-center justify-between px-6 sticky top-0 z-40">
        <div className="flex items-center gap-4 ml-16">
          <div className="flex items-center">
            <h1 className="text-xl font-bold text-foreground">Dashboard</h1>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Notifications */}
          <NotificationDropdown notifications={notifications} />

          {/* Profile */}
          <div className="h-9 w-9 rounded-xl gradient-primary flex items-center justify-center shadow-glow-sm cursor-pointer hover:scale-105 transition-transform">
            <span className="text-sm font-bold text-primary-foreground">A</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-auto p-6">
        {children}
      </main>
    </div>
  );
};

export default DashboardLayout;
