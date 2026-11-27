import { createContext, useContext, useState, useEffect, ReactNode } from 'react';

// Backend API configuration
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

interface AdminUser {
  id: number;
  username: string;
  role: 'super_admin';
  full_name: string;
  email: string | null;
  is_super_admin: true;
  company_id: null;
}

interface AdminAuthContextType {
  adminUser: AdminUser | null;
  adminToken: string | null;
  adminLogin: (username: string, password: string) => Promise<boolean>;
  adminLogout: () => Promise<void>;
  isAdminAuthenticated: boolean;
  isAdminLoading: boolean;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export const useAdminAuth = () => {
  const context = useContext(AdminAuthContext);
  if (!context) {
    throw new Error('useAdminAuth must be used within AdminAuthProvider');
  }
  return context;
};

interface AdminAuthProviderProps {
  children: ReactNode;
}

export const AdminAuthProvider = ({ children }: AdminAuthProviderProps) => {
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [isAdminLoading, setIsAdminLoading] = useState(true);

  // Check for existing admin session on mount
  useEffect(() => {
    const storedToken = localStorage.getItem('admin_token');
    const storedUser = localStorage.getItem('admin_user');

    if (storedToken && storedUser) {
      try {
        const user = JSON.parse(storedUser);
        // Verify it's actually a super admin
        if (user.is_super_admin === true) {
          setAdminToken(storedToken);
          setAdminUser(user);
          verifyAdminToken(storedToken);
        } else {
          // Not a super admin, clear session
          localStorage.removeItem('admin_token');
          localStorage.removeItem('admin_user');
        }
      } catch (error) {
        console.error('Error restoring admin session:', error);
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
      }
    }
    setIsAdminLoading(false);
  }, []);

  const verifyAdminToken = async (authToken: string) => {
    try {
      const response = await fetch(`${API_URL}/auth/me`, {
        headers: {
          'Authorization': `Bearer ${authToken}`
        }
      });

      if (!response.ok) {
        // Token is invalid, clear session
        setAdminUser(null);
        setAdminToken(null);
        localStorage.removeItem('admin_token');
        localStorage.removeItem('admin_user');
      } else {
        const data = await response.json();
        // Double check is_super_admin
        if (!data.is_super_admin) {
          setAdminUser(null);
          setAdminToken(null);
          localStorage.removeItem('admin_token');
          localStorage.removeItem('admin_user');
        }
      }
    } catch (error) {
      console.error('Admin token verification failed:', error);
    }
  };

  const adminLogin = async (username: string, password: string): Promise<boolean> => {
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
        console.error('Admin login failed:', error);
        throw new Error(error.error || 'Login failed');
      }

      const data = await response.json();

      // Verify this is a super admin
      if (!data.user.is_super_admin) {
        throw new Error('Access denied. Super admin credentials required.');
      }

      // Store admin user and token with different keys
      setAdminUser(data.user);
      setAdminToken(data.token);
      localStorage.setItem('admin_token', data.token);
      localStorage.setItem('admin_user', JSON.stringify(data.user));

      return true;
    } catch (error) {
      console.error('Admin login error:', error);
      throw error;
    }
  };

  const adminLogout = async () => {
    try {
      if (adminToken) {
        await fetch(`${API_URL}/auth/logout`, {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${adminToken}`
          }
        });
      }
    } catch (error) {
      console.error('Admin logout error:', error);
    } finally {
      // Clear admin state
      setAdminUser(null);
      setAdminToken(null);
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
    }
  };

  const value = {
    adminUser,
    adminToken,
    adminLogin,
    adminLogout,
    isAdminAuthenticated: !!adminUser && !!adminToken && adminUser.is_super_admin === true,
    isAdminLoading
  };

  if (isAdminLoading) {
    return (
      <div className="flex items-center justify-center h-screen bg-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-orange-500 mx-auto"></div>
          <p className="mt-4 text-slate-300">Loading Admin Panel...</p>
        </div>
      </div>
    );
  }

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
};
