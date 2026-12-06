import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { Navbar } from '../components/Navbar';
import { Footer } from '../components/Footer';
import { useAuth } from '../contexts/AuthContext';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { getAccountsUrl, getAdminUrl, isProductionHost } from '../lib/domains';
import {
  getDraftOwnerScope,
  readActiveRegistrationModal,
} from '../lib/registrationDraftStorage';
import { ckcService } from '../services/ckcService';
import { ManagedTournament, PolicyDocument, TournamentDetails } from '../types/ckc';

const AuthModal = lazy(() =>
  import('../components/AuthModal').then((m) => ({ default: m.AuthModal }))
);
const PolicyModal = lazy(() =>
  import('../components/PolicyModal').then((m) => ({ default: m.PolicyModal }))
);
const PlayerPortalModal = lazy(() =>
  import('../components/PlayerPortalModal').then((m) => ({ default: m.PlayerPortalModal }))
);
const TournamentRegisterModal = lazy(() =>
  import('../components/TournamentRegisterModal').then((m) => ({ default: m.TournamentRegisterModal }))
);

// Global background — GPU-lightweight static backdrop (no continuous full-screen repaints)
function GlobalBackground() {
  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black"
      aria-hidden="true"
    >
      <div className="bg-chess-motion-grid absolute inset-0 opacity-60" />
      <div
        className="absolute inset-0 opacity-70"
        style={{
          background:
            'radial-gradient(circle at 12% 10%, rgba(255,255,255,0.09) 0%, transparent 42%), radial-gradient(circle at 86% 32%, rgba(212,175,55,0.07) 0%, transparent 40%), radial-gradient(circle at 42% 88%, rgba(255,255,255,0.06) 0%, transparent 45%)',
        }}
      />
      <div className="absolute right-[8%] top-[12%] select-none text-[180px] leading-none text-white/[0.04] sm:text-[260px]">
        ♘
      </div>
      <div className="absolute left-[6%] top-[52%] select-none text-[160px] leading-none text-white/[0.03] sm:text-[230px]">
        ♔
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

function managedToDetails(m: ManagedTournament): TournamentDetails {
  const categorySum = m.categories.reduce((sum, c) => sum + c.categoryPrizePoolInr, 0);
  return {
    id: m.id,
    title: m.title,
    seasonLabel: m.seasonLabel || '',
    organizer: m.organizer,
    startDateLabel: m.startDateLabel,
    startDateIso: m.startDateIso,
    formatSummary: m.formatSummary,
    publishedTotalPrizeSummaryInr: m.prizePoolInr,
    categorySumNote:
      m.prizeSummaryNote ||
      `Published total prize pool summary is ₹${m.prizePoolInr.toLocaleString('en-IN')} (individual category breakdowns sum to ₹${categorySum.toLocaleString('en-IN')}).`,
    venueStatus: m.venue,
    timeControlStatus: m.timeControl,
    roundsStatus: m.rounds,
    registrationPhaseStatus: m.status,
    top10RuleSummary: m.rulesText || 'Top 10 recognition in every category.',
    categories: m.categories
      .filter((c) => c.isEnabled)
      .map((c) => ({
        id: c.categoryKey,
        dayLabel: c.dayLabel,
        name: c.name,
        eligibilityNote: c.eligibilityNote,
        entryFeeInr: c.entryFeeInr,
        categoryPrizePoolInr: c.categoryPrizePoolInr,
        eventDate: c.eventDate,
        scheduleText: c.scheduleText,
        registrationDeadline: c.registrationDeadline,
        maxSeats: c.maxSeats,
        minAge: c.minAge,
        maxAge: c.maxAge,
        registrationOpen: c.registrationOpen,
        registeredCount: c.stats?.totalCount,
        top3Prizes: [
          { rankLabel: '1st Place', cashInr: c.firstPrizeInr, extras: ['Medal', 'Certificate'], highlighted: c.categoryKey === 'open' },
          { rankLabel: '2nd Place', cashInr: c.secondPrizeInr, extras: ['Medal', 'Certificate'] },
          { rankLabel: '3rd Place', cashInr: c.thirdPrizeInr, extras: ['Medal', 'Certificate'] },
        ],
        meritRecognition: c.meritRecognition,
      })),
  };
}

export function MainLayout() {
  const { session, authReady, setSession, signOut } = useAuth();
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
  const restoredModalRef = useRef(false);

  // Restore an open registration modal after Android Chrome reload / tab discard / reopen
  useEffect(() => {
    if (!authReady || restoredModalRef.current) return;
    restoredModalRef.current = true;
    const ownerScope = getDraftOwnerScope(session?.user.id);
    const active = readActiveRegistrationModal(ownerScope);
    if (active) {
      setRegModalState({
        isOpen: true,
        tournamentId: active.tournamentId,
        categoryId: active.categoryId,
      });
    }
  }, [authReady, session?.user.id]);

  // Resolve full tournament details when regModalState has tournamentId without tournament object
  useEffect(() => {
    if (!regModalState.isOpen || !regModalState.tournamentId || regModalState.tournament) return;
    const targetId = regModalState.tournamentId;
    void ckcService
      .getPublicTournaments()
      .then((list) => {
        const match = list.find((t) => t.id === targetId || t.slug === targetId);
        if (match) {
          setRegModalState((prev) =>
            prev.isOpen && prev.tournamentId === targetId
              ? { ...prev, tournament: managedToDetails(match) }
              : prev
          );
        }
      })
      .catch(() => undefined);
  }, [regModalState.isOpen, regModalState.tournamentId, regModalState.tournament]);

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

  const [downtime, setDowntime] = useState<{
    active: boolean;
    title?: string;
    message?: string;
    startsAt?: string;
    endsAt?: string;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const checkDowntime = () => {
      fetch(`${ckcService.getApiBaseUrl()}/api/downtime`, { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { downtime?: { active?: boolean; title?: string; message?: string; startsAt?: string; endsAt?: string } } | null) => {
          if (active && d?.downtime) {
            setDowntime({
              active: Boolean(d.downtime.active),
              title: d.downtime.title,
              message: d.downtime.message,
              startsAt: d.downtime.startsAt,
              endsAt: d.downtime.endsAt,
            });
          }
        })
        .catch(() => undefined);
    };
    checkDowntime();
    const timer = setInterval(checkDowntime, 60_000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const handleOpenTournamentRegister = (categoryId = 'open', tournamentId?: string) => {
    setRegModalState({ isOpen: true, categoryId, tournamentId });
  };

  if (downtime?.active && session?.user.role !== 'admin') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090B] px-6 py-12 text-white">
        <div className="w-full max-w-lg rounded-3xl border border-[#C8A45D]/35 bg-[#141418] p-8 text-center shadow-2xl">
          <img
            src="/images/ckc-logo.jpg"
            alt="Chess Knight Club"
            className="mx-auto mb-4 h-16 w-16 rounded-2xl object-cover ring-1 ring-[#C8A45D]/40"
          />
          <p className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#C8A45D]">
            Chess Knight Club • Maintenance
          </p>
          <h1 className="mt-2 text-2xl font-bold text-white">
            {downtime.title || 'Scheduled System Maintenance'}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-zinc-300">
            {downtime.message || 'We are upgrading our tournament & club systems. Normal access will resume shortly.'}
          </p>
          {(downtime.startsAt || downtime.endsAt) && (
            <div className="mt-5 rounded-2xl border border-white/10 bg-black/40 p-4 text-xs text-zinc-300">
              {downtime.startsAt && <p><strong>Started:</strong> {downtime.startsAt} IST</p>}
              {downtime.endsAt && <p className="mt-1"><strong>Expected Back:</strong> {downtime.endsAt} IST</p>}
            </div>
          )}
          <div className="mt-6 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-full bg-[#C8A45D] px-5 py-2.5 text-xs font-bold text-black hover:bg-[#DFBE7D]"
            >
              Check Status
            </button>
            <a
              href={isProductionHost() ? getAdminUrl('/') : '/admin'}
              className="rounded-full border border-white/20 px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
            >
              Admin Access
            </a>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-black text-white">
      <GlobalBackground />

      <div className="relative z-10">
        <Navbar
          session={session}
          siteConfig={siteConfig}
          onOpenAuth={(mode) => {
            const target = mode === 'signin' ? '/login' : '/register';
            if (isProductionHost()) {
              window.location.href = getAccountsUrl(target);
            } else {
              navigate(target);
            }
          }}
          onOpenAdminPanel={() => {
            if (isProductionHost()) {
              window.location.href = getAdminUrl('/');
            } else {
              navigate('/admin');
            }
          }}
          onOpenPlayerPortal={() => {
            if (session?.user.role === 'admin') {
              if (isProductionHost()) {
                window.location.href = getAdminUrl('/');
              } else {
                navigate('/admin');
              }
              return;
            }
            if (isProductionHost()) {
              window.location.href = getAccountsUrl('/dashboard');
            } else {
              navigate('/profile');
            }
          }}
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

      <Suspense fallback={null}>
        {authModalState.isOpen && (
          <AuthModal
            isOpen={authModalState.isOpen}
            initialMode={authModalState.mode}
            onClose={() => setAuthModalState((p) => ({ ...p, isOpen: false }))}
            onAuthenticated={handleAuthenticated}
          />
        )}

        {regModalState.isOpen && (
          <TournamentRegisterModal
            isOpen={regModalState.isOpen}
            initialCategoryId={regModalState.categoryId}
            tournament={regModalState.tournament}
            session={session}
            onClose={() => setRegModalState((p) => ({ ...p, isOpen: false }))}
          />
        )}

        {policyModalId && (
          <PolicyModal
            policyId={policyModalId}
            onClose={() => setPolicyModalId(null)}
          />
        )}

        {session && isPlayerPortalOpen && (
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
      </Suspense>
    </div>
  );
}
