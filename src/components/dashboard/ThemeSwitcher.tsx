import { useTheme, themeCategories } from "@/contexts/ThemeContext";
import { Palette, Check } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ScrollArea } from "@/components/ui/scroll-area";

const ThemeSwitcher = () => {
  const { theme, setTheme } = useTheme();

  const currentTheme = themeCategories
    .flatMap((c) => c.themes)
    .find((t) => t.value === theme);

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className="flex w-full items-center gap-2 rounded-xl bg-secondary/50 px-3 py-2 text-foreground transition-all hover:bg-secondary hover:scale-[1.02] active:scale-[0.98]">
          <div 
            className="flex h-6 w-6 items-center justify-center rounded-lg shadow-sm flex-shrink-0"
            style={{ backgroundColor: currentTheme?.color || "#3b82f6" }}
          >
            <Palette className="h-3 w-3 text-white drop-shadow" />
          </div>
          <div className="flex-1 text-left min-w-0">
            <p className="text-xs font-medium truncate">{currentTheme?.label || "Coffee Shop"}</p>
          </div>
        </button>
      </PopoverTrigger>
      <PopoverContent 
        side="bottom" 
        align="end" 
        className="w-80 p-0 glass border-border/50"
        sideOffset={8}
      >
        <div className="p-3 border-b border-border/50">
          <h3 className="font-semibold text-foreground text-sm">Choose Your Theme</h3>
          <p className="text-xs text-muted-foreground">42 beautiful themes available</p>
        </div>
        
        <ScrollArea className="h-[400px]">
          <div className="p-2">
            {themeCategories.map((category) => (
              <div key={category.name} className="mb-4">
                <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider px-2 mb-2">
                  {category.name}
                </h4>
                <div className="grid grid-cols-2 gap-2">
                  {category.themes.map((t) => (
                    <button
                      key={t.value}
                      onClick={() => setTheme(t.value)}
                      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-left transition-all ${
                        theme === t.value
                          ? "bg-primary/15 text-primary ring-1 ring-primary/30"
                          : "text-foreground hover:bg-secondary"
                      }`}
                    >
                      <div
                        className="h-5 w-5 rounded-full border-2 border-border/50 shadow-sm flex-shrink-0"
                        style={{ backgroundColor: t.color }}
                      />
                      <div className="flex-1 min-w-0">
                        <span className="text-xs font-medium truncate block">{t.label}</span>
                      </div>
                      {theme === t.value && <Check className="h-3 w-3 flex-shrink-0" />}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>
      </PopoverContent>
    </Popover>
  );
};

export default ThemeSwitcher;
