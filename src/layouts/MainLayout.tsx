import { useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { AuthModal } from '../components/AuthModal';
import { PolicyModal } from '../components/PolicyModal';
import { PlayerPortalModal } from '../components/PlayerPortalModal';
import { TournamentRegisterModal } from '../components/TournamentRegisterModal';
import { useAuth } from '../contexts/AuthContext';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { PolicyDocument, TournamentDetails } from '../types/ckc';

// Global background — shared by all public pages
function GlobalBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black"
      aria-hidden="true"
    >
      <div className="bg-chess-motion-grid absolute inset-0 opacity-65" />
      <img
        src="/images/playerid-bg.jpg"
        alt=""
        loading="lazy"
        className="animate-chrome-b absolute inset-0 h-full w-full object-cover opacity-30 grayscale contrast-150"
      />
      <div
        className="animate-chrome-a absolute -left-24 top-[-8%] h-[460px] w-[460px] rounded-full opacity-55 blur-[70px]"
        style={{
          background:
            'radial-gradient(circle at 35% 35%, rgba(255,255,255,0.85) 0%, rgba(161,161,170,0.35) 38%, rgba(24,24,27,0.05) 72%, transparent 80%)',
        }}
      />
      <div
        className="animate-chrome-b absolute -right-20 top-[24%] h-[520px] w-[520px] rounded-full opacity-50 blur-[80px]"
        style={{
          background:
            'radial-gradient(circle at 60% 40%, rgba(255,255,255,0.8) 0%, rgba(212,212,216,0.28) 40%, transparent 74%)',
        }}
      />
      <div
        className="animate-chrome-a absolute bottom-[-10%] left-[28%] h-[440px] w-[440px] rounded-full opacity-45 blur-[85px]"
        style={{
          background:
            'radial-gradient(circle, rgba(255,255,255,0.75) 0%, rgba(113,113,122,0.25) 45%, transparent 75%)',
        }}
      />
      <div className="animate-chess-float absolute right-[8%] top-[12%] select-none text-[180px] leading-none text-white/[0.08] blur-[1px] sm:text-[260px]">
        ♘
      </div>
      <div className="animate-chrome-b absolute left-[6%] top-[52%] select-none text-[160px] leading-none text-white/[0.06] blur-[2px] sm:text-[230px]">
        ♔
      </div>
      <div className="animate-chrome-a absolute bottom-[8%] right-[14%] select-none text-[140px] leading-none text-white/[0.07] blur-[1.5px] sm:text-[200px]">
        ♕
      </div>
    </div>
  );
}

interface RegModalState {
  isOpen: boolean;
  tournamentId?: string;
  categoryId: string;
  tournament?: TournamentDetails;
}

export function MainLayout() {
  const { session, setSession, signOut } = useAuth();
  const { siteConfig, refreshConfig } = useSiteConfig();
  const navigate = useNavigate();

  const [authModalState, setAuthModalState] = useState<{
    isOpen: boolean;
    mode: 'signin' | 'register';
  }>({ isOpen: false, mode: 'register' });

  const [isPlayerPortalOpen, setIsPlayerPortalOpen] = useState(false);
  const [policyModalId, setPolicyModalId] = useState<PolicyDocument['id'] | null>(null);
  const [regModalState, setRegModalState] = useState<RegModalState>({
    isOpen: false,
    categoryId: 'open',
  });

  const handleOpenAuth = (mode: 'signin' | 'register') =>
    setAuthModalState({ isOpen: true, mode });

  const handleAuthenticated = (newSession: typeof session) => {
    if (!newSession) return;
    setSession(newSession);
    // Navigate to admin if staff, else stay
    if (newSession.user.role === 'admin' || (newSession.user.panelPermissions && newSession.user.panelPermissions.length > 0)) {
      navigate('/admin');
    }
  };

  const handleOpenTournamentRegister = (categoryId = 'open', tournamentId?: string) => {
    setRegModalState({ isOpen: true, categoryId, tournamentId });
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-black text-white">
      <GlobalBackground />

      <div className="relative z-10">
        <Navbar
          session={session}
          siteConfig={siteConfig}
          onOpenAuth={(mode) => navigate(mode === 'signin' ? '/login' : '/register')}
          onOpenAdminPanel={() => navigate('/admin')}
          onOpenPlayerPortal={() => navigate('/profile')}
          onSignOut={signOut}
        />

        <main>
          {/* Child pages render here */}
          <Outlet
            context={{
              session,
              siteConfig,
              onOpenAuth: handleOpenAuth,
              onOpenTournamentRegister: handleOpenTournamentRegister,
              onOpenPolicy: (id: PolicyDocument['id']) => setPolicyModalId(id),
              onSiteConfigChanged: refreshConfig,
            }}
          />
        </main>

        <Footer
          siteConfig={siteConfig}
          onOpenPolicy={(id) => setPolicyModalId(id)}
        />
      </div>

      {/* Global Modals */}
      <AuthModal
        isOpen={authModalState.isOpen}
        initialMode={authModalState.mode}
        onClose={() => setAuthModalState((p) => ({ ...p, isOpen: false }))}
        onAuthenticated={handleAuthenticated}
      />

      <TournamentRegisterModal
        isOpen={regModalState.isOpen}
        initialCategoryId={regModalState.categoryId}
        tournament={regModalState.tournament}
        session={session}
        onClose={() => setRegModalState((p) => ({ ...p, isOpen: false }))}
      />

      <PolicyModal
        policyId={policyModalId}
        onClose={() => setPolicyModalId(null)}
      />

      {session && (
        <PlayerPortalModal
          isOpen={isPlayerPortalOpen}
          session={session}
          onClose={() => setIsPlayerPortalOpen(false)}
          onSignOut={signOut}
          onOpenTournamentRegister={(tournamentId, categoryId) => {
            setIsPlayerPortalOpen(false);
            setRegModalState({ isOpen: true, tournamentId, categoryId });
          }}
          onSessionUpdated={(next) => setSession(next)}
        />
      )}
    </div>
  );
}
