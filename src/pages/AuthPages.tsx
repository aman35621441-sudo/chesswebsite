import { useRef } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { AuthModal } from '../components/AuthModal';
import { SeoHead } from '../components/SeoHead';
import { ThemeToggle } from '../components/ThemeToggle';
import { getAdminUrl, getPublicUrl, isProductionHost } from '../lib/domains';
import { AuthSession } from '../types/ckc';

function handleCloseAuthModal(navigate: ReturnType<typeof useNavigate>) {
  const host = typeof window !== 'undefined' ? window.location.hostname.toLowerCase() : '';
  if (isProductionHost() && (host === 'accounts.chessknightclub.in' || host === 'admin.chessknightclub.in')) {
    window.location.href = getPublicUrl('/');
    return;
  }
  navigate('/', { replace: true });
}

export function LoginPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const didAuthenticateRef = useRef(false);
  const from = (location.state as { from?: { pathname?: string }; adminRedirect?: boolean } | null)?.from?.pathname ?? '/';
  const isAdminRedirect = (location.state as { adminRedirect?: boolean } | null)?.adminRedirect;

  const handleAuthenticated = (session: AuthSession) => {
    didAuthenticateRef.current = true;
    setSession(session);
    const hasStaffAccess =
      session.user.role === 'admin' ||
      session.user.role !== 'player' ||
      (Array.isArray(session.user.panelPermissions) && session.user.panelPermissions.length > 0);
    if (isAdminRedirect || hasStaffAccess) {
      if (isProductionHost() && window.location.hostname !== 'admin.chessknightclub.in') {
        window.location.href = getAdminUrl('/');
      } else {
        navigate(window.location.hostname === 'admin.chessknightclub.in' ? '/' : '/admin', { replace: true });
      }
    } else {
      navigate(from === '/login' || from === '/' ? '/profile' : from, { replace: true });
    }
  };

  return (
    <div className="relative flex min-h-[80vh] items-center justify-center px-4">
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <SeoHead
        title="Login | Chess Knight Club"
        description="Sign in to your Chess Knight Club player or staff account."
        canonicalUrl="https://accounts.chessknightclub.in/login"
        noindex={true}
      />
      <AuthModal
        isOpen={true}
        initialMode="signin"
        onClose={() => {
          if (didAuthenticateRef.current) return;
          handleCloseAuthModal(navigate);
        }}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}

export function RegisterPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const didAuthenticateRef = useRef(false);

  const handleAuthenticated = (session: AuthSession) => {
    didAuthenticateRef.current = true;
    setSession(session);
    navigate('/profile', { replace: true });
  };

  return (
    <div className="relative flex min-h-[80vh] items-center justify-center px-4">
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <SeoHead
        title="Login | Chess Knight Club"
        description="Sign in to your Chess Knight Club player or staff account."
        canonicalUrl="https://accounts.chessknightclub.in/login"
        noindex={true}
      />
      <AuthModal
        isOpen={true}
        initialMode="register"
        onClose={() => {
          if (didAuthenticateRef.current) return;
          handleCloseAuthModal(navigate);
        }}
        onAuthenticated={handleAuthenticated}
      />
    </div>
  );
}

export function ForgotPasswordPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const didAuthenticateRef = useRef(false);

  return (
    <div className="relative flex min-h-[80vh] items-center justify-center px-4">
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <SeoHead
        title="Login | Chess Knight Club"
        description="Sign in to your Chess Knight Club player or staff account."
        canonicalUrl="https://accounts.chessknightclub.in/login"
        noindex={true}
      />
      <AuthModal
        isOpen={true}
        initialMode="forgot_step1"
        onClose={() => {
          if (didAuthenticateRef.current) return;
          navigate('/login', { replace: true });
        }}
        onAuthenticated={(session) => {
          didAuthenticateRef.current = true;
          setSession(session);
          navigate('/profile', { replace: true });
        }}
      />
    </div>
  );
}

export function ResetPasswordPage() {
  const { setSession } = useAuth();
  const navigate = useNavigate();
  const didAuthenticateRef = useRef(false);

  return (
    <div className="relative flex min-h-[80vh] items-center justify-center px-4">
      <div className="fixed right-4 top-4 z-50">
        <ThemeToggle />
      </div>
      <SeoHead
        title="Login | Chess Knight Club"
        description="Sign in to your Chess Knight Club player or staff account."
        canonicalUrl="https://accounts.chessknightclub.in/login"
        noindex={true}
      />
      <AuthModal
        isOpen={true}
        initialMode="forgot_step3"
        onClose={() => {
          if (didAuthenticateRef.current) return;
          navigate('/login', { replace: true });
        }}
        onAuthenticated={(session) => {
          didAuthenticateRef.current = true;
          setSession(session);
          navigate('/profile', { replace: true });
        }}
      />
    </div>
  );
}
