import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { PageLoader } from '../components/PageLoader';
import { PlayerPortalModal } from '../components/PlayerPortalModal';
import { getPublicUrl, isProductionHost } from '../lib/domains';

export function ProfilePage() {
  const { session, authReady, setSession, signOut } = useAuth();
  const navigate = useNavigate();

  if (!authReady) return <PageLoader />;
  if (!session) {
    return <Navigate to="/login" state={{ from: { pathname: '/profile' } }} replace />;
  }

  return (
    <PlayerPortalModal
      isOpen={true}
      session={session}
      onClose={() => {
        if (isProductionHost() && window.location.hostname === 'accounts.chessknightclub.in') {
          window.location.href = getPublicUrl('/');
        } else {
          navigate('/');
        }
      }}
      onSignOut={() => {
        signOut();
        navigate('/login', { replace: true });
      }}
      onOpenTournamentRegister={(tournamentId) => {
        if (isProductionHost() && window.location.hostname === 'accounts.chessknightclub.in') {
          window.location.href = getPublicUrl(`/tournaments/${tournamentId}`);
        } else {
          navigate(`/tournaments/${tournamentId}`);
        }
      }}
      onSessionUpdated={(next) => setSession(next)}
    />
  );
}
