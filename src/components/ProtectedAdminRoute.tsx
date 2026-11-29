import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { PageLoader } from './PageLoader';

export function ProtectedAdminRoute() {
  const { session, authReady, isStaff } = useAuth();
  const location = useLocation();

  if (!authReady) return <PageLoader />;
  if (!session || !isStaff) {
    return <Navigate to="/login" state={{ from: location, adminRedirect: true }} replace />;
  }
  return <Outlet />;
}
