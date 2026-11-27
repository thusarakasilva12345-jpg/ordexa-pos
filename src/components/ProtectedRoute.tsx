import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { ReactNode, useEffect, useState } from 'react';
import Navigation from './Navigation';
import { SidebarToggle } from './SidebarToggle';
import { AppHeader } from './AppHeader';
import { hasPageAccess } from '@/lib/permissions';
import { Button } from '@/components/ui/button';
import { Keyboard } from 'lucide-react';
import { useVirtualKeyboard } from '@/contexts/VirtualKeyboardContext';
import { cn } from '@/lib/utils';

interface ProtectedRouteProps {
  children: ReactNode;
}

const ProtectedRoute = ({ children }: ProtectedRouteProps) => {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const { isKeyboardEnabled, setIsKeyboardEnabled } = useVirtualKeyboard();

  // Hide AppHeader - all pages now have their own headers
  const showAppHeader = false;

  // Listen for sidebar collapse state changes
  useEffect(() => {
    const handleSidebarChange = (e: CustomEvent) => {
      setSidebarCollapsed(e.detail.isCollapsed);
    };

    window.addEventListener('sidebar-collapse-change' as any, handleSidebarChange);
    return () => {
      window.removeEventListener('sidebar-collapse-change' as any, handleSidebarChange);
    };
  }, []);

  // Note: Previously had auto-redirect on refresh, removed as it caused navigation issues

  if (!isAuthenticated) {
    // Redirect to login but save the location they were trying to access
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Check if user has access to this page
  if (!hasPageAccess(user?.role, location.pathname, user?.allowedFeatures)) {
    // If already on /selling and access is denied, redirect to /access-denied to prevent infinite loop
    if (location.pathname === '/selling' || location.pathname === '/') {
      return <Navigate to="/access-denied" replace />;
    }

    // Silently redirect to selling page instead of showing "Access Denied"
    return <Navigate to="/selling" replace />;
  }

  return (
    <>
      {showAppHeader && <AppHeader />}
      <Navigation />
      <SidebarToggle />
      <main className={`transition-all duration-300 pl-0 ${showAppHeader ? 'pt-16' : 'pt-0'} ${sidebarCollapsed ? 'ml-20' : 'ml-64'}`}>
        {children}
      </main>

      {/* Global Virtual Keyboard Toggle (Floating) - Hidden on Selling Page */}
      {location.pathname !== '/selling' && location.pathname !== '/' && (
        <div className="fixed bottom-6 right-6 z-50">
          <Button
            size="icon"
            onClick={() => setIsKeyboardEnabled(!isKeyboardEnabled)}
            className={cn(
              "h-14 w-14 rounded-full shadow-xl transition-all duration-300",
              isKeyboardEnabled
                ? "bg-primary text-primary-foreground hover:bg-primary/90 ring-4 ring-primary/20"
                : "bg-card text-foreground hover:bg-accent border border-border"
            )}
            title={isKeyboardEnabled ? "Disable Virtual Keyboard" : "Enable Virtual Keyboard"}
          >
            <Keyboard className="h-6 w-6" />
          </Button>
        </div>
      )}
    </>
  );
};

export default ProtectedRoute;
