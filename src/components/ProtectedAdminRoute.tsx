import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { PageLoader } from './PageLoader';

export function ProtectedAdminRoute() {
  const { session, isStaff } = useAuth();
  const location = useLocation();

  // Session might still be loading from localStorage/refreshSession
  // Give it a beat — if null after hydration, redirect
  if (session === undefined) return <PageLoader />;
  if (!session || !isStaff) {
    return <Navigate to="/login" state={{ from: location, adminRedirect: true }} replace />;
  }
  return <Outlet />;
}
