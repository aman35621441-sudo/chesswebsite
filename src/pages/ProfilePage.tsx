import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { PlayerPortalModal } from '../components/PlayerPortalModal';

export function ProfilePage() {
  const { session, setSession, signOut } = useAuth();
  const navigate = useNavigate();

  if (!session) {
    return <Navigate to="/login" state={{ from: { pathname: '/profile' } }} replace />;
  }

  return (
    <PlayerPortalModal
      isOpen={true}
      session={session}
      onClose={() => navigate('/')}
      onSignOut={() => {
        signOut();
        navigate('/');
      }}
      onOpenTournamentRegister={(tournamentId) => {
        navigate(`/tournaments/${tournamentId}`);
      }}
      onSessionUpdated={(next) => setSession(next)}
    />
  );
}
