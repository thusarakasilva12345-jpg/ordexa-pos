import { useState } from 'react';
import { Palette, Check } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useTheme, themeCategories } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import { ScrollArea } from '@/components/ui/scroll-area';

export const ThemeSwitcher = () => {
  const { theme, setTheme } = useTheme();
  const [open, setOpen] = useState(false);

  const currentTheme = themeCategories
    .flatMap((c) => c.themes)
    .find((t) => t.value === theme);

  const allThemes = themeCategories.flatMap((c) => c.themes);

  console.log('🎨 ThemeSwitcher RENDER - theme:', theme, 'open:', open);

  const handleThemeChange = (themeValue: string) => {
    console.log('🖱️ ThemeSwitcher - handleThemeChange clicked:', themeValue);
    setTheme(themeValue);
    console.log('🖱️ ThemeSwitcher - setTheme executed');
    // Don't auto-close - let user see the changes and close manually
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className="w-full justify-start gap-2"
        >
          <Palette className="w-4 h-4" />
          <span>Change Theme</span>
        </Button>
      </DialogTrigger>
      {/* Changed: Added flex flex-col, overflow-hidden, and gap-0 to handle layout and clipping */}
      <DialogContent className="sm:max-w-[600px] h-[85vh] flex flex-col p-0 overflow-hidden gap-0 bg-background border-border shadow-2xl">
        <DialogHeader className="p-6 pb-4 shrink-0">
          <DialogTitle className="flex items-center gap-2 text-2xl">
            <Palette className="w-6 h-6" />
            Choose Your Theme
          </DialogTitle>
          <DialogDescription>
            Customize your POS system with 42 beautiful themes. Your selection is saved automatically.
          </DialogDescription>
        </DialogHeader>

        {/* Changed: Replaced fixed height with flex-1 min-h-0 to adapt to dialog size */}
        <ScrollArea className="flex-1 min-h-0 w-full px-6">
          <div className="pb-6"> {/* Added padding bottom for scrolling space */}
            {themeCategories.map((category) => (
              <div key={category.name} className="mb-6 first:mt-2">
                <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3 sticky top-0 bg-background/95 py-2 z-10 backdrop-blur-sm -mx-2 px-2 rounded-md">
                  {category.name}
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {category.themes.map((t) => (
                    <div
                      key={t.value}
                      onClick={() => handleThemeChange(t.value)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          handleThemeChange(t.value);
                        }
                      }}
                      className={cn(
                        "relative group rounded-xl overflow-hidden transition-all duration-300 cursor-pointer",
                        "border-2 p-3 hover:scale-105",
                        theme === t.value
                          ? "border-primary shadow-lg shadow-primary/50 scale-105"
                          : "border-border hover:border-primary/50 hover:shadow-md"
                      )}
                    >
                      {/* Color Circle */}
                      <div
                        className="w-full h-20 rounded-lg mb-2 flex items-center justify-center"
                        style={{ backgroundColor: t.color }}
                      >
                        {theme === t.value && (
                          <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center shadow-lg animate-in zoom-in duration-200">
                            <Check className="w-5 h-5 text-green-600" strokeWidth={3} />
                          </div>
                        )}
                      </div>

                      {/* Theme Name */}
                      <p className="font-semibold text-xs text-center text-foreground truncate">
                        {t.label}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="p-6 pt-4 border-t shrink-0 bg-background/80 backdrop-blur-sm z-20">
          <p className="text-sm text-muted-foreground text-center">
            <span className="font-medium">Currently using:</span>{" "}
            <span className="font-bold text-foreground">{currentTheme?.label || 'Coffee Shop'}</span>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
};
