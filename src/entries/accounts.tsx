import { lazy, StrictMode, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import '../index.css';
import { AuthProvider, useAuth } from '../contexts/AuthContext';
import { ThemeProvider } from '../contexts/ThemeContext';
import { PageLoader } from '../components/PageLoader';
import { ErrorBoundary } from '../components/ErrorBoundary';

const LoginPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.RegisterPage })));
const ForgotPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ForgotPasswordPage })));
const ResetPasswordPage = lazy(() => import('../pages/AuthPages').then((m) => ({ default: m.ResetPasswordPage })));
const ProfilePage = lazy(() => import('../pages/ProfilePage').then((m) => ({ default: m.ProfilePage })));
const NotFoundPage = lazy(() => import('../pages/NotFoundPage').then((m) => ({ default: m.NotFoundPage })));

function AccountsIndex() {
  const { session, authReady } = useAuth();
  if (!authReady) return <PageLoader />;
  return <Navigate to={session ? '/dashboard' : '/login'} replace />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
        <ErrorBoundary>
        <div className="min-h-screen bg-black text-white">
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route index element={<AccountsIndex />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="register" element={<RegisterPage />} />
              <Route path="forgot-password" element={<ForgotPasswordPage />} />
              <Route path="reset-password" element={<ResetPasswordPage />} />
              <Route path="dashboard" element={<ProfilePage />} />
              <Route path="profile" element={<ProfilePage />} />
              <Route path="tournaments" element={<ProfilePage />} />
              <Route path="academy" element={<ProfilePage />} />
              <Route path="certificates" element={<ProfilePage />} />
              <Route path="settings" element={<ProfilePage />} />
              <Route path="security" element={<ProfilePage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </div>
        </ErrorBoundary>
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  </StrictMode>
);
