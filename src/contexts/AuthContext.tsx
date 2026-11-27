import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

// Backend API configuration
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

interface User {
  id: number;
  username: string;
  role: 'super_admin' | 'admin' | 'manager' | 'cashier' | 'user';
  full_name: string;
  email: string | null;
  is_super_admin?: boolean;
  company_id?: string | null;
  company_viewed_name?: string;
  allowedFeatures?: string[];
  settings?: Record<string, any>; // Company settings (e.g., allowSellingOverStock)
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (username: string, password: string) => Promise<boolean>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>; // Refresh user data from backend
  isAuthenticated: boolean;
  isLoading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider = ({ children }: AuthProviderProps) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  // Check for existing session on mount
  useEffect(() => {
    const storedToken = localStorage.getItem('cafe_token');
    const storedUser = localStorage.getItem('cafe_user');

    if (storedToken && storedUser) {
      try {
        setToken(storedToken);
        setUser(JSON.parse(storedUser));

        // Only verify token if we're online
        // If offline, trust the cached session
        if (navigator.onLine) {
          verifyToken(storedToken);
        } else {
          console.log('📴 Offline - using cached session without verification');
        }
      } catch (error) {
        console.error('Error restoring session:', error);
        localStorage.removeItem('cafe_token');
        localStorage.removeItem('cafe_user');
      }
    }
    setIsLoading(false);
  }, []);

  const verifyToken = async (authToken: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });

      if (response.status === 401) {
        // Token is explicitly rejected by server (401), clear session
        console.warn('⚠️ Token rejected by server (401), logging out');
        setUser(null);
        setToken(null);
        localStorage.removeItem('cafe_token');
        localStorage.removeItem('cafe_user');
      } else if (response.ok) {
        // Token is valid, update user data with fresh permissions
        const data = await response.json();
        // The API returns { data: { id... } } structure because of successResponse helper?
        // Let's check authRoutes.ts. successResponse(res, { ... }) wrapper.
        // Usually successResponse wraps data in { success: true, data: ... } or just returns it?
        // Looking at authRoutes.ts line 125: return successResponse(res, { ... })
        // I need to check utils/response.ts or assume standard format.
        // Previously in login it did: const data = await response.json(); setUser(data.user);
        // But login response structure might be different.
        // In authRoutes.ts /me returns: { id, ..., allowedFeatures } directly inside successResponse data?

        // Let's safe check the data structure.
        const responseData = data.data || data;

        // We need to preserve the token but update the user
        // The /me endpoint returns user info object
        setUser(responseData);
        localStorage.setItem('cafe_user', JSON.stringify(responseData));

        // Sync company name
        if (responseData.company_viewed_name) {
          localStorage.setItem('company_name', responseData.company_viewed_name);
          window.dispatchEvent(new CustomEvent('company-name-updated', {
            detail: { companyName: responseData.company_viewed_name }
          }));
        }

        console.log('✅ Session verified & permissions updated');
      } else if (response.status === 503) {
        // Service unavailable (database down) - DON'T logout
        console.log('🔌 Server database unavailable (503) - keeping cached session');
      } else {
        // Other errors (500, etc) - DON'T logout, might be temporary
        console.log(`⚠️ Token verification returned ${response.status} - keeping cached session`);
      }
    } catch (error) {
      // Network error (offline) - DON'T logout, keep using cached session
      console.log('🔌 Token verification skipped (offline mode) - using cached session');
      // User stays logged in with cached credentials
    }
  };

  const login = async (username: string, password: string): Promise<boolean> => {
    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password })
      });

      if (!response.ok) {
        const error = await response.json();
        console.error('Login failed:', error);
        // Throw error with backend message
        throw new Error(error.error || 'Login failed');
      }

      const data = await response.json();

      // Store user and token
      setUser(data.user);
      setToken(data.token);
      localStorage.setItem('cafe_token', data.token);
      localStorage.setItem('cafe_user', JSON.stringify(data.user));

      // Sync company name
      if (data.user.company_viewed_name) {
        localStorage.setItem('company_name', data.user.company_viewed_name);
        window.dispatchEvent(new CustomEvent('company-name-updated', {
          detail: { companyName: data.user.company_viewed_name }
        }));
      }

      return true;
    } catch (error) {
      console.error('Login error:', error);
      // Re-throw to let caller handle the error message
      throw error;
    }
  };

  const logout = async () => {
    try {
      if (token) {
        // Call backend logout endpoint
        await fetch(`${API_URL}/auth/logout`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
      }
    } catch (error) {
      console.error('Logout error:', error);
    } finally {
      // Clear local state regardless of backend response
      setUser(null);
      setToken(null);
      localStorage.removeItem('cafe_token');
      localStorage.removeItem('cafe_user');
    }
  };

  // Refresh user data from backend (call after changing settings)
  const refreshUser = async () => {
    const currentToken = localStorage.getItem('cafe_token');
    if (currentToken) {
      await verifyToken(currentToken);
      console.log('🔄 User data refreshed');
    }
  };

  const value = {
    user,
    token,
    login,
    logout,
    refreshUser,
    isAuthenticated: !!user && !!token,
    isLoading
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="mt-4 text-muted-foreground">Loading...</p>
        </div>
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};
