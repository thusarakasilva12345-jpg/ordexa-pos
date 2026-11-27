import { useState, FormEvent } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useTheme } from "@/contexts/ThemeContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogTrigger } from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import {
  Store, Lock, User, Eye, EyeOff, ShoppingCart, Pill, Shirt, Wrench,
  Coffee, Utensils, Hotel, Sparkles, Dumbbell, Stethoscope, Package,
  Settings, PawPrint, Fuel, Ticket, GraduationCap, Briefcase, Keyboard
} from "lucide-react";
import { useVirtualKeyboard } from "@/contexts/VirtualKeyboardContext";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ThemeSwitcher } from "@/components/ThemeSwitcher";
import { OrdexaLogo } from "@/components/OrdexaLogo";

const demoAccounts = [
  { id: 'grocery', name: 'Grocery & Supermarket', icon: ShoppingCart, username: 'grocery', color: 'bg-[#FF5C00]' },
  { id: 'pharmacy', name: 'Pharmacy', icon: Pill, username: 'pharmacy', color: 'bg-blue-500' },
  { id: 'fashion', name: 'Fashion & Lifestyle', icon: Shirt, username: 'fashion', color: 'bg-pink-500' },
  { id: 'parts', name: 'Specialty & Parts', icon: Wrench, username: 'parts', color: 'bg-orange-500' },
  { id: 'cafe', name: 'Café / Bakery / QSR', icon: Coffee, username: 'cafe', color: 'bg-amber-600' },
  { id: 'restaurant', name: 'Restaurant & Bar', icon: Utensils, username: 'restaurant', color: 'bg-red-500' },
  { id: 'hotel', name: 'Hotel / Guesthouse', icon: Hotel, username: 'hotel', color: 'bg-indigo-500' },
  { id: 'beauty', name: 'Beauty & Wellness', icon: Sparkles, username: 'beauty', color: 'bg-purple-500' },
  { id: 'fitness', name: 'Fitness & Sports', icon: Dumbbell, username: 'fitness', color: 'bg-teal-500' },
  { id: 'medical', name: 'Medical & Clinics', icon: Stethoscope, username: 'medical', color: 'bg-blue-600' },
  { id: 'wholesale', name: 'Wholesale / Distributor', icon: Package, username: 'wholesale', color: 'bg-slate-600' },
  { id: 'workshop', name: 'Workshops & Repair', icon: Settings, username: 'workshop', color: 'bg-yellow-600' },
  { id: 'pet', name: 'Pet & Veterinary', icon: PawPrint, username: 'pet', color: 'bg-green-500' },
  { id: 'fuel', name: 'Fuel Station', icon: Fuel, username: 'fuel', color: 'bg-red-600' },
  { id: 'entertainment', name: 'Entertainment & Ticketing', icon: Ticket, username: 'entertainment', color: 'bg-fuchsia-500' },
  { id: 'education', name: 'Education / Tuition', icon: GraduationCap, username: 'education', color: 'bg-blue-500' },
  { id: 'services', name: 'Other Services', icon: Briefcase, username: 'services', color: 'bg-gray-600' },
];

const Login = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const { theme } = useTheme();
  const { isKeyboardEnabled, setIsKeyboardEnabled } = useVirtualKeyboard();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");
  const [showDemoDialog, setShowDemoDialog] = useState(false);

  const from = (location.state as any)?.from?.pathname || "/selling";

  const handleDemoLogin = async (demo: typeof demoAccounts[0]) => {
    setUsername(demo.username);
    setPassword('demo123');
    setShowDemoDialog(false);
    setError("");
    setIsLoading(true);

    try {
      const success = await login(demo.username, 'demo123');

      if (success) {
        toast({
          title: `Welcome to ${demo.name}!`,
          description: "Exploring demo account...",
        });
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      setError(err.message || "An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");

    if (!username || !password) {
      setError("Please enter both username and password");
      return;
    }

    setIsLoading(true);

    try {
      const success = await login(username, password);

      if (success) {
        const storedUser = localStorage.getItem('cafe_user');
        if (storedUser) {
          const user = JSON.parse(storedUser);
          if (user.is_super_admin) {
            navigate('/adminpanel', { replace: true });
            return;
          }
        }

        toast({
          title: "Welcome back!",
          description: "Login successful",
        });
        navigate(from, { replace: true });
      }
    } catch (err: any) {
      setError(err.message || "An error occurred. Please try again.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 lg:p-8 bg-background font-['Poppins'] transition-colors duration-300">
      <style>{`
        input[type="password"]::-ms-reveal,
        input[type="password"]::-ms-clear {
          display: none;
        }
      `}</style>

      {/* Theme Switcher and Keyboard Toggle */}
      <div className="fixed top-6 right-6 z-50 flex gap-3">
        <Button
          variant="outline"
          size="icon"
          onClick={() => setIsKeyboardEnabled(!isKeyboardEnabled)}
          className={cn(
            "rounded-full w-10 h-10 transition-all duration-300 shadow-md",
            isKeyboardEnabled
              ? "bg-primary text-primary-foreground border-primary ring-2 ring-primary/30"
              : "bg-background hover:bg-muted"
          )}
          title={isKeyboardEnabled ? "Disable Virtual Keyboard" : "Enable Virtual Keyboard"}
        >
          <Keyboard className="h-4 w-4" />
        </Button>
        <ThemeSwitcher />
      </div>

      <div className="w-full max-w-md relative z-10">
        <div className="text-center mb-8">
          {/* Logo */}
          <div className="flex justify-center mb-6">
            <OrdexaLogo className="h-16 w-auto object-contain" variant="auto" />
          </div>

          <h1 className="text-3xl font-bold text-foreground mb-2 tracking-tight">
            Welcome Back
          </h1>
          <p className="text-muted-foreground text-sm font-medium">
            Sign in to access your business dashboard
          </p>
        </div>

        <Card className="border-border shadow-2xl dark:shadow-none bg-card rounded-[1.5rem] overflow-hidden p-1 ring-1 ring-border/50">
          <CardContent className="p-6 sm:p-8">
            <form onSubmit={handleSubmit} className="space-y-6">
              {error && (
                <Alert variant="destructive" className="animate-in fade-in slide-in-from-top-2 rounded-xl">
                  <AlertDescription className="font-medium ml-2 text-sm">{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-2">
                <Label htmlFor="username" className="text-sm font-semibold text-foreground ml-1">Username</Label>
                <div className="relative group">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <Input
                    id="username"
                    type="text"
                    placeholder="Enter your username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    className="pl-10 h-11 bg-muted/40 border border-transparent hover:bg-muted/60 focus-visible:ring-0 focus-visible:ring-offset-0 focus:bg-background focus:border-primary rounded-xl transition-all duration-300 text-sm font-medium placeholder:text-muted-foreground/70 text-foreground shadow-sm"
                    disabled={isLoading}
                    autoFocus
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between items-center ml-1">
                  <Label htmlFor="password" className="text-sm font-semibold text-foreground">Password</Label>
                  <a href="#" className="text-xs font-semibold text-primary hover:text-primary/90 transition-colors">Forgot password?</a>
                </div>
                <div className="relative group">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground group-focus-within:text-primary transition-colors" />
                  <Input
                    id="password"
                    type={showPassword ? "text" : "password"}
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="pl-10 pr-10 h-11 bg-muted/40 border border-transparent hover:bg-muted/60 focus-visible:ring-0 focus-visible:ring-offset-0 focus:bg-background focus:border-primary rounded-xl transition-all duration-300 text-sm font-medium placeholder:text-muted-foreground/70 text-foreground shadow-sm"
                    disabled={isLoading}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors rounded-full p-1 hover:bg-black/5 dark:hover:bg-white/5"
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={isLoading}
                className="w-full h-11 text-sm font-bold bg-[#FF5C00] hover:bg-[#FF5C00]/90 text-white shadow-lg shadow-[#FF5C00]/20 rounded-xl hover:scale-[1.01] transform transition-all duration-300 dark:bg-[#FF5C00] dark:text-white"
              >
                {isLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>


            </form>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="mt-8 text-center">
          <p className="text-xs text-muted-foreground font-medium">
            © 2025 Ordexia. All rights reserved.
          </p>
          <p className="text-[10px] text-muted-foreground/60 mt-4">
            Developed by Ordexia & Power By ThesisTechHub
          </p>
        </div>
      </div>
    </div>
  );
};

export default Login;
