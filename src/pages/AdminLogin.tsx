import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAdminAuth } from "@/contexts/AdminAuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Shield, Lock, User, AlertCircle, ArrowRight, Building2, Users, TrendingUp, Globe, Keyboard } from "lucide-react";
import { useVirtualKeyboard } from "@/contexts/VirtualKeyboardContext";
import { cn } from "@/lib/utils";
import ThemeSwitcher from "@/components/dashboard/ThemeSwitcher";
import { OrdexaLogo } from "@/components/OrdexaLogo";

const AdminLogin = () => {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { adminLogin } = useAdminAuth();
  const navigate = useNavigate();
  const { isKeyboardEnabled, setIsKeyboardEnabled } = useVirtualKeyboard();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setIsLoading(true);

    try {
      const success = await adminLogin(username, password);

      if (success) {
        navigate('/adminpanel', { replace: true });
      }
    } catch (err: any) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex">
      {/* Left Side - Branding & Info */}
      <div className="hidden lg:flex lg:w-1/2 flex-col justify-between p-12 text-white relative overflow-hidden">
        {/* Animated Background Pattern */}
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-96 h-96 bg-orange-500 rounded-full mix-blend-multiply filter blur-3xl animate-pulse"></div>
          <div className="absolute bottom-0 right-0 w-96 h-96 bg-blue-500 rounded-full mix-blend-multiply filter blur-3xl animate-pulse delay-700"></div>
        </div>

        <div className="relative z-10">
          <div className="flex items-center gap-3 mb-8">
            <OrdexaLogo className="h-12 w-auto" variant="dark" />
          </div>

          <h1 className="text-5xl font-bold mb-6 leading-tight">
            Multi-Tenant<br />
            Management<br />
            Platform
          </h1>

          <p className="text-xl text-slate-300 mb-12">
            Centralized control for all your restaurant and retail businesses
          </p>

          {/* Feature Grid */}
          <div className="grid grid-cols-2 gap-6">
            <div className="bg-white/5 backdrop-blur-sm p-6 rounded-xl border border-white/10">
              <Building2 className="w-8 h-8 mb-3 text-orange-400" />
              <h3 className="font-semibold mb-2">Company Management</h3>
              <p className="text-sm text-slate-400">Create and manage multiple businesses</p>
            </div>
            <div className="bg-white/5 backdrop-blur-sm p-6 rounded-xl border border-white/10">
              <Users className="w-8 h-8 mb-3 text-blue-400" />
              <h3 className="font-semibold mb-2">User Control</h3>
              <p className="text-sm text-slate-400">Manage users across all tenants</p>
            </div>
            <div className="bg-white/5 backdrop-blur-sm p-6 rounded-xl border border-white/10">
              <TrendingUp className="w-8 h-8 mb-3 text-green-400" />
              <h3 className="font-semibold mb-2">Revenue Tracking</h3>
              <p className="text-sm text-slate-400">Monitor subscriptions and payments</p>
            </div>
            <div className="bg-white/5 backdrop-blur-sm p-6 rounded-xl border border-white/10">
              <Globe className="w-8 h-8 mb-3 text-purple-400" />
              <h3 className="font-semibold mb-2">Full Isolation</h3>
              <p className="text-sm text-slate-400">Complete data separation per tenant</p>
            </div>
          </div>
        </div>

        <div className="relative z-10">
          <p className="text-sm text-slate-400">
            © 2025 Ordexia. All rights reserved.
          </p>
        </div>
      </div>

      {/* Right Side - Login Form */}
      <div className="flex-1 flex items-center justify-center p-8 bg-white lg:bg-slate-50">
        <div className="w-full max-w-xl">
          {/* Mobile Logo */}
          <div className="lg:hidden flex items-center gap-3 mb-8">
            <OrdexaLogo className="h-12 w-auto" variant="light" />
          </div>

          <div className="mb-12">
            <div className="inline-flex items-center gap-2 px-5 py-2.5 bg-orange-100 text-orange-700 rounded-full text-base font-medium mb-8">
              <Shield className="w-5 h-5" />
              <span>Super Admin Portal</span>
            </div>
            <h2 className="text-5xl font-bold text-slate-900 mb-4">Welcome Back</h2>
            <p className="text-slate-600 text-xl">Sign in to access the admin dashboard</p>
          </div>

          {error && (
            <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
              <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
              <div>
                <p className="text-sm font-medium text-red-800">{error}</p>
              </div>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-7">
            <div className="space-y-3">
              <label className="text-base font-semibold text-slate-700 flex items-center gap-2">
                <User className="w-5 h-5" />
                Username
              </label>
              <Input
                type="text"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoFocus
                className="h-16 text-lg border-slate-300 focus:border-orange-500 focus:ring-orange-500 rounded-xl"
              />
            </div>

            <div className="space-y-3">
              <label className="text-base font-semibold text-slate-700 flex items-center gap-2">
                <Lock className="w-5 h-5" />
                Password
              </label>
              <Input
                type="password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="h-16 text-lg border-slate-300 focus:border-orange-500 focus:ring-orange-500 rounded-xl"
              />
            </div>

            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-16 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-600 hover:to-orange-700 text-white text-lg font-semibold rounded-xl shadow-lg shadow-orange-500/30 transition-all duration-200 group mt-8"
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Authenticating...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  Sign In
                  <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </span>
              )}
            </Button>
          </form>

          <div className="mt-8 text-center">
            <p className="text-xs text-slate-500 font-medium">
              © 2025 Ordexia. All rights reserved.
            </p>
            <p className="text-[10px] text-slate-400 mt-4">
              Developed by Ordexia & Power By ThesisTechHub
            </p>
          </div>
        </div>
      </div>

      {/* Theme Switcher & Virtual Keyboard Toggle */}
      <div className="fixed bottom-6 right-6 z-50 flex flex-col gap-4">
        <div className="bg-white rounded-xl shadow-xl overflow-hidden">
          <ThemeSwitcher />
        </div>
        <Button
          size="icon"
          onClick={() => setIsKeyboardEnabled(!isKeyboardEnabled)}
          className={cn(
            "h-14 w-14 rounded-full shadow-xl transition-all duration-300 ml-auto",
            isKeyboardEnabled
              ? "bg-orange-500 text-white hover:bg-orange-600 ring-4 ring-orange-500/20"
              : "bg-white text-slate-800 hover:bg-slate-50 border border-slate-200"
          )}
          title={isKeyboardEnabled ? "Disable Virtual Keyboard" : "Enable Virtual Keyboard"}
        >
          <Keyboard className="h-6 w-6" />
        </Button>
      </div>
    </div>
  );
};

export default AdminLogin;
