import { Navigate, useLocation } from 'react-router-dom';
import { useAdminAuth } from '@/contexts/AdminAuthContext';
import { ReactNode } from 'react';

interface AdminProtectedRouteProps {
  children: ReactNode;
}

const AdminProtectedRoute = ({ children }: AdminProtectedRouteProps) => {
  const { isAdminAuthenticated } = useAdminAuth();
  const location = useLocation();

  if (!isAdminAuthenticated) {
    // Redirect to admin login
    return <Navigate to="/admin-login" state={{ from: location }} replace />;
  }

  // Render without any navigation/sidebar wrapper
  return <>{children}</>;
};

export default AdminProtectedRoute;
