import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { AuthProvider } from "@/contexts/AuthContext";
import { AdminAuthProvider } from "@/contexts/AdminAuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { SidebarProvider } from "@/contexts/SidebarContext";
import { VirtualKeyboardProvider } from "@/contexts/VirtualKeyboardContext";
import ProtectedRoute from "@/components/ProtectedRoute";
import AdminProtectedRoute from "@/components/AdminProtectedRoute";
import { disableNumberInputScroll } from "@/utils/disableNumberScroll";
import { useOfflineDb } from "@/hooks/useOfflineDb";

// Lazy load pages
const Index = lazy(() => import("./pages/Index"));
const Login = lazy(() => import("./pages/Login"));
const Selling = lazy(() => import("./pages/SellingNew"));
const BuyingAdd = lazy(() => import("./pages/BuyingAdd"));
const ChequeManager = lazy(() => import("./pages/ChequeManager"));
const CashClose = lazy(() => import("./pages/CashClose"));
const CashTransfer = lazy(() => import("./pages/CashTransfer"));
const Transactions = lazy(() => import("./pages/Transactions"));
const InventoryAddItem = lazy(() => import("./pages/InventoryAddItem"));
const InventoryEditStock = lazy(() => import("./pages/InventoryEditStock"));
const InventoryReturnsLoss = lazy(() => import("./pages/InventoryReturnsLoss"));
const Reports = lazy(() => import("./pages/Reports"));
const StaffProfiles = lazy(() => import("./pages/StaffProfiles"));
const StaffPayroll = lazy(() => import("./pages/StaffPayroll"));
const Expenses = lazy(() => import("./pages/Expenses"));
const Consumption = lazy(() => import("./pages/Consumption"));
const RecipeManager = lazy(() => import("./pages/RecipeManager"));
const CategoryManager = lazy(() => import("./pages/CategoryManager"));
const SupplierManager = lazy(() => import("./pages/SupplierManager"));
const ScopeStockManager = lazy(() => import("./pages/ScopeStockManager"));
const InventoryScopes = lazy(() => import("./pages/InventoryScopes"));
const DiscountManager = lazy(() => import("./pages/DiscountManager"));
const CreditManager = lazy(() => import("./pages/CreditManager"));
const CustomerManagement = lazy(() => import("./pages/CustomerManagement"));
const ExpiryManagement = lazy(() => import("./pages/ExpiryManagement"));
const PublicReceipt = lazy(() => import("./pages/PublicReceipt"));
const Settings = lazy(() => import("./pages/Settings"));
const BankManagement = lazy(() => import("./pages/BankManagement"));
const BankDeposits = lazy(() => import("./pages/BankDeposits"));
const AccessDenied = lazy(() => import("./pages/AccessDenied"));
const AdminPanel = lazy(() => import("./pages/AdminPanel"));
const AdminPackages = lazy(() => import("./pages/AdminPackages"));
const AdminLogin = lazy(() => import("./pages/AdminLogin"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Vouchers = lazy(() => import("./pages/Vouchers"));

const queryClient = new QueryClient();

const App = () => {
  console.log("🚀 App Version Check: 2.1 (Offline-First Enabled)");

  // Initialize offline database
  const { isReady: dbReady, error: dbError } = useOfflineDb();

  // Disable mouse scroll on number inputs globally
  useEffect(() => {
    const cleanup = disableNumberInputScroll();
    return cleanup;
  }, []);

  // Log database status
  useEffect(() => {
    if (dbReady) {
      console.log("✅ Offline database ready");
    } else if (dbError) {
      console.error("❌ Offline database error:", dbError);
    }
  }, [dbReady, dbError]);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <SidebarProvider>
          <VirtualKeyboardProvider>
            <AuthProvider>
              <AdminAuthProvider>
                <TooltipProvider>
                  <Toaster />
                  <Sonner />
                  <BrowserRouter>
                    <Suspense fallback={<div className="flex items-center justify-center h-screen">Loading...</div>}>
                      <Routes>
                        {/* Public routes */}
                        <Route path="/login" element={<Login />} />
                        <Route path="/admin-login" element={<AdminLogin />} />
                        <Route path="/receipt" element={<PublicReceipt />} />
                        <Route path="/access-denied" element={<AccessDenied />} />

                        {/* Protected routes - Selling is the default landing page */}
                        <Route path="/" element={<ProtectedRoute><Selling /></ProtectedRoute>} />
                        <Route path="/dashboard" element={<ProtectedRoute><Index /></ProtectedRoute>} />
                        <Route path="/selling" element={<ProtectedRoute><Selling /></ProtectedRoute>} />
                        <Route path="/buying/add" element={<ProtectedRoute><BuyingAdd /></ProtectedRoute>} />
                        <Route path="/transactions" element={<ProtectedRoute><Transactions /></ProtectedRoute>} />
                        <Route path="/my-transactions" element={<Navigate to="/transactions" replace />} />
                        <Route path="/inventory/add-item" element={<ProtectedRoute><InventoryAddItem /></ProtectedRoute>} />
                        <Route path="/inventory/edit-stock" element={<ProtectedRoute><InventoryEditStock /></ProtectedRoute>} />
                        <Route path="/inventory/returns" element={<ProtectedRoute><InventoryReturnsLoss /></ProtectedRoute>} />
                        <Route path="/inventory/scopes" element={<ProtectedRoute><InventoryScopes /></ProtectedRoute>} />
                        <Route path="/inventory/scope-stock" element={<ProtectedRoute><ScopeStockManager /></ProtectedRoute>} />
                        <Route path="/inventory/recipes" element={<ProtectedRoute><RecipeManager /></ProtectedRoute>} />
                        <Route path="/inventory/suppliers" element={<ProtectedRoute><SupplierManager /></ProtectedRoute>} />
                        <Route path="/inventory/discounts" element={<ProtectedRoute><DiscountManager /></ProtectedRoute>} />
                        <Route path="/staff/profiles" element={<ProtectedRoute><StaffProfiles /></ProtectedRoute>} />
                        <Route path="/staff/payroll" element={<ProtectedRoute><StaffPayroll /></ProtectedRoute>} />
                        <Route path="/tools/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
                        <Route path="/tools/expenses" element={<ProtectedRoute><Expenses /></ProtectedRoute>} />
                        <Route path="/tools/expiry" element={<ProtectedRoute><ExpiryManagement /></ProtectedRoute>} />
                        <Route path="/tools/cheques" element={<ProtectedRoute><ChequeManager /></ProtectedRoute>} />
                        <Route path="/tools/credits" element={<ProtectedRoute><CreditManager /></ProtectedRoute>} />
                        <Route path="/tools/cash-close" element={<ProtectedRoute><CashClose /></ProtectedRoute>} />
                        <Route path="/tools/cash-transfer" element={<ProtectedRoute><CashTransfer /></ProtectedRoute>} />
                        <Route path="/tools/consumption" element={<ProtectedRoute><Consumption /></ProtectedRoute>} />
                        <Route path="/tools/categories" element={<ProtectedRoute><CategoryManager /></ProtectedRoute>} />
                        <Route path="/tools/customers" element={<ProtectedRoute><CustomerManagement /></ProtectedRoute>} />
                        <Route path="/tools/vouchers" element={<ProtectedRoute><Vouchers /></ProtectedRoute>} />
                        <Route path="/bank/accounts" element={<ProtectedRoute><BankManagement /></ProtectedRoute>} />
                        <Route path="/bank/deposits" element={<ProtectedRoute><BankDeposits /></ProtectedRoute>} />
                        <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                        <Route path="/adminpanel" element={<AdminProtectedRoute><AdminPanel /></AdminProtectedRoute>} />
                        <Route path="/adminpanel/packages" element={<AdminProtectedRoute><AdminPackages /></AdminProtectedRoute>} />
                        {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                        <Route path="*" element={<ProtectedRoute><NotFound /></ProtectedRoute>} />
                      </Routes>
                    </Suspense>
                  </BrowserRouter>
                </TooltipProvider>
              </AdminAuthProvider>
            </AuthProvider>
          </VirtualKeyboardProvider>
        </SidebarProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}; export default App;
