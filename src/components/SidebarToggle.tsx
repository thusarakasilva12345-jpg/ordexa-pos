import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useTheme, themeCategories } from "@/contexts/ThemeContext";
import { cn } from "@/lib/utils";
import { useState, useEffect } from "react";

export const SidebarToggle = () => {
  const { theme } = useTheme();
  const [isCollapsed, setIsCollapsed] = useState(false);
  
  const currentTheme = themeCategories
    .flatMap((c) => c.themes)
    .find((t) => t.value === theme);
  const themeColor = currentTheme?.color || '#3b82f6';

  // Listen for sidebar collapse state changes
  useEffect(() => {
    const handleSidebarChange = (e: CustomEvent) => {
      setIsCollapsed(e.detail.isCollapsed);
    };

    window.addEventListener('sidebar-collapse-change' as any, handleSidebarChange);
    return () => {
      window.removeEventListener('sidebar-collapse-change' as any, handleSidebarChange);
    };
  }, []);

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    // Dispatch event to toggle sidebar
    const event = new CustomEvent('toggle-sidebar-collapse');
    window.dispatchEvent(event);
  };

  return (
    <Button
      onClick={handleClick}
      size="icon"
      className={cn(
        "fixed top-6 z-50 shadow-lg transition-all duration-300 text-white hover:opacity-90 rounded-full",
        isCollapsed ? "left-[88px]" : "left-[272px]"
      )}
      style={{ backgroundColor: themeColor }}
      aria-label={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
    >
      {isCollapsed ? (
        <ChevronRight className="w-5 h-5" />
      ) : (
        <ChevronLeft className="w-5 h-5" />
      )}
    </Button>
  );
};
