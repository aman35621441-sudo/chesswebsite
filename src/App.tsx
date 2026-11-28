import { useEffect, useState } from 'react';
import { AboutSection } from './components/AboutSection';
import { AcademySection } from './components/AcademySection';
import { AdminPanelModal } from './components/AdminPanelModal';
import { AnnouncementsSection } from './components/AnnouncementsSection';
import { AuthModal } from './components/AuthModal';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { HeroSection } from './components/HeroSection';
import { MarqueeStrip } from './components/MarqueeStrip';
import { Navbar } from './components/Navbar';
import { PlayerIdSection } from './components/PlayerIdSection';
import { PlayerPortalModal } from './components/PlayerPortalModal';
import { PolicyModal } from './components/PolicyModal';
import { TournamentRegisterModal } from './components/TournamentRegisterModal';
import { TournamentsSection } from './components/TournamentsSection';
import { TeamSection } from './components/TeamSection';
import { ckcService, hasStaffPanelAccess } from './services/ckcService';
import {
  AuthSession,
  InquiryCategory,
  ManagedTournament,
  PolicyDocument,
  SiteCmsConfig,
  TournamentDetails,
} from './types/ckc';
import { DEFAULT_SITE_CMS_CONFIG } from './data/cmsDefaults';
import { MIND_MASTERS_SEASON_2 } from './data/clubData';

function toTournamentDetails(m: ManagedTournament): TournamentDetails {
  const categorySum = m.categories.reduce(
    (sum, c) => sum + c.categoryPrizePoolInr,
    0
  );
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
    top10RuleSummary:
      m.rulesText ||
      'Top 10 recognition in every category: 1st–3rd place receive Cash Prize + Medal + Certificate; 4th–10th place receive Medal + Certificate.',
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
          {
            rankLabel: '1st Place',
            cashInr: c.firstPrizeInr,
            extras: ['Medal', 'Certificate'],
            highlighted: c.categoryKey === 'open',
          },
          {
            rankLabel: '2nd Place',
            cashInr: c.secondPrizeInr,
            extras: ['Medal', 'Certificate'],
          },
          {
            rankLabel: '3rd Place',
            cashInr: c.thirdPrizeInr,
            extras: ['Medal', 'Certificate'],
          },
        ],
        meritRecognition: c.meritRecognition,
      })),
  };
}

export function App() {
  const [session, setSession] = useState<AuthSession | null>(() =>
    ckcService.getSession()
  );
  const [authModalState, setAuthModalState] = useState<{
    isOpen: boolean;
    mode: 'signin' | 'register';
  }>({ isOpen: false, mode: 'register' });

  const [isAdminPanelOpen, setIsAdminPanelOpen] = useState(false);
  const [isPlayerPortalOpen, setIsPlayerPortalOpen] = useState(false);
  const [announcementsRefreshKey, setAnnouncementsRefreshKey] = useState(0);
  const [tournamentsRefreshKey, setTournamentsRefreshKey] = useState(0);
  const [siteConfigRefreshKey, setSiteConfigRefreshKey] = useState(0);
  const [publicTournaments, setPublicTournaments] = useState<ManagedTournament[]>([]);
  const [siteConfig, setSiteConfig] = useState<SiteCmsConfig>(DEFAULT_SITE_CMS_CONFIG);

  const [regModalState, setRegModalState] = useState<{
    isOpen: boolean;
    tournamentId?: string;
    categoryId: string;
  }>({ isOpen: false, categoryId: 'open' });

  const [policyModalId, setPolicyModalId] =
    useState<PolicyDocument['id'] | null>(null);

  const [inquiryPreset, setInquiryPreset] = useState<{
    category?: InquiryCategory;
    message?: string;
  }>({});

  useEffect(() => {
    void ckcService.refreshSession().then((refreshed) => {
      setSession(refreshed);
    });
  }, []);

  useEffect(() => {
    void ckcService
      .getPublicTournaments()
      .then((list) => {
        if (list.length > 0) {
          setPublicTournaments(list);
        }
      })
      .catch(() => {
        // Keep MIND_MASTERS_SEASON_2 static fallback if backend unreachable
      });
  }, [tournamentsRefreshKey]);

  useEffect(() => {
    void ckcService
      .getPublicSiteConfig()
      .then((cfg) => {
        setSiteConfig(cfg);
      })
      .catch(() => {
        // Keep DEFAULT_SITE_CMS_CONFIG static fallback
      });
  }, [siteConfigRefreshKey]);

  useEffect(() => {
    if (siteConfig.seo.metaTitle) {
      document.title = siteConfig.seo.metaTitle;
    }
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc && siteConfig.seo.metaDescription) {
      metaDesc.setAttribute('content', siteConfig.seo.metaDescription);
    }
  }, [siteConfig.seo.metaTitle, siteConfig.seo.metaDescription]);

  const featuredManaged =
    publicTournaments.find((t) => t.isFeatured) ?? publicTournaments[0] ?? null;
  const featuredTournament = featuredManaged
    ? toTournamentDetails(featuredManaged)
    : MIND_MASTERS_SEASON_2;
  const additionalTournaments = publicTournaments.filter(
    (t) => featuredManaged && t.id !== featuredManaged.id
  );
  const activeModalManaged =
    publicTournaments.find((t) => t.id === regModalState.tournamentId) ?? featuredManaged;
  const activeModalTournament = activeModalManaged
    ? toTournamentDetails(activeModalManaged)
    : MIND_MASTERS_SEASON_2;

  const handleOpenAuth = (mode: 'signin' | 'register') => {
    setAuthModalState({ isOpen: true, mode });
  };

  const handleAuthenticated = (newSession: AuthSession) => {
    setSession(newSession);
    if (hasStaffPanelAccess(newSession.user)) {
      setIsAdminPanelOpen(true);
    }
  };

  const handleSignOut = () => {
    ckcService.signOut();
    setSession(null);
    setIsAdminPanelOpen(false);
  };

  const handleOpenTournamentRegister = (
    categoryId = 'open',
    tournamentId?: string
  ) => {
    setRegModalState({ isOpen: true, categoryId, tournamentId });
  };

  const handleSelectInquiryShortcut = (
    category: InquiryCategory,
    prefillNote: string
  ) => {
    setInquiryPreset({ category, message: prefillNote });
    const contactEl = document.getElementById('contact');
    contactEl?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-black text-white">
      {/* Global Pure Black + Liquid Chrome Blur-Motion Background Stage */}
      <div
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-black"
        aria-hidden="true"
      >
        {/* Slowly panning monochrome chessboard reflection grid */}
        <div className="bg-chess-motion-grid absolute inset-0 opacity-65" />

        {/* Subtle monochrome chess knight photography drifting gently */}
        <img
          src="/images/playerid-bg.jpg"
          alt=""
          className="animate-chrome-b absolute inset-0 h-full w-full object-cover opacity-30 grayscale contrast-150"
        />

        {/* Sculpted Liquid-Chrome / Silver-White Motion Orbs visible through frosted glass */}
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

        {/* Drifting Metallic Chrome Chess Piece Silhouettes */}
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

      {/* Foreground Content Layer */}
      <div className="relative z-10">
        <Navbar
          session={session}
          siteConfig={siteConfig}
          onOpenAuth={handleOpenAuth}
          onOpenPanel={() => setIsAdminPanelOpen(true)}
          onOpenPlayerPortal={() => setIsPlayerPortalOpen(true)}
          onSignOut={handleSignOut}
        />

        <main>
          <HeroSection
            session={session}
            featuredTournament={featuredTournament}
            siteConfig={siteConfig}
            onOpenTournamentRegister={handleOpenTournamentRegister}
            onOpenAuth={handleOpenAuth}
          />

          <MarqueeStrip items={siteConfig.marquee.items} />

          {siteConfig.sections.showAbout && <AboutSection siteConfig={siteConfig} />}

          {siteConfig.sections.showTournaments && (
            <TournamentsSection
              tournament={featuredTournament}
              featuredMeta={featuredManaged}
              additionalTournaments={additionalTournaments}
              onOpenRegister={handleOpenTournamentRegister}
            />
          )}

          {siteConfig.sections.showAcademy && (
            <AcademySection onSelectInquiryShortcut={handleSelectInquiryShortcut} />
          )}

          <TeamSection />

          {siteConfig.sections.showPlayerId && (
            <PlayerIdSection session={session} onOpenAuth={handleOpenAuth} />
          )}

          {siteConfig.sections.showAnnouncements && (
            <AnnouncementsSection refreshKey={announcementsRefreshKey} />
          )}

          {(siteConfig.sponsors.length > 0 ||
            (siteConfig.sections.showFaqs && siteConfig.faqs.length > 0)) && (
            <section className="border-t border-white/10 bg-transparent py-14">
              <div className="mx-auto max-w-6xl space-y-12 px-4 sm:px-6 lg:px-8">
                {siteConfig.sponsors.length > 0 && (
                  <div>
                    <p className="font-mono-id text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
                      Official Partners &amp; Sponsors
                    </p>
                    <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {siteConfig.sponsors.map((sp, idx) => (
                        <div
                          key={`${sp.name}-${idx}`}
                          className="liquid-glass rounded-2xl p-5 text-center"
                        >
                          <span className="font-mono-id rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] uppercase text-zinc-200">
                            {sp.tier}
                          </span>
                          <p className="mt-2 font-display text-lg font-bold text-white">
                            {sp.name}
                          </p>
                          {sp.note && (
                            <p className="mt-1 text-xs text-zinc-400">{sp.note}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {siteConfig.sections.showFaqs && siteConfig.faqs.length > 0 && (
                  <div>
                    <h2 className="text-center font-display text-2xl font-bold text-white sm:text-3xl">
                      Frequently Asked Questions
                    </h2>
                    <div className="mt-6 grid gap-4 md:grid-cols-2">
                      {siteConfig.faqs.map((faq) => (
                        <div key={faq.id} className="liquid-glass rounded-2xl p-5">
                          <h3 className="font-display text-sm font-bold text-white">
                            {faq.question}
                          </h3>
                          <p className="mt-2 text-xs leading-relaxed text-zinc-300">
                            {faq.answer}
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {siteConfig.sections.showContact && (
            <ContactSection
              presetCategory={inquiryPreset.category}
              presetMessage={inquiryPreset.message}
            />
          )}
        </main>

        <Footer siteConfig={siteConfig} onOpenPolicy={(id) => setPolicyModalId(id)} />
      </div>

      <AuthModal
        isOpen={authModalState.isOpen}
        initialMode={authModalState.mode}
        onClose={() => setAuthModalState((prev) => ({ ...prev, isOpen: false }))}
        onAuthenticated={handleAuthenticated}
      />

      <TournamentRegisterModal
        isOpen={regModalState.isOpen}
        initialCategoryId={regModalState.categoryId}
        tournament={activeModalTournament}
        session={session}
        onClose={() => setRegModalState((prev) => ({ ...prev, isOpen: false }))}
      />

      <PolicyModal
        policyId={policyModalId}
        onClose={() => setPolicyModalId(null)}
      />

      <AdminPanelModal
        isOpen={isAdminPanelOpen}
        session={session}
        onClose={() => setIsAdminPanelOpen(false)}
        onSignOut={handleSignOut}
        onAnnouncementsChanged={() =>
          setAnnouncementsRefreshKey((prev) => prev + 1)
        }
        onTournamentsChanged={() =>
          setTournamentsRefreshKey((prev) => prev + 1)
        }
        onSiteConfigChanged={() =>
          setSiteConfigRefreshKey((prev) => prev + 1)
        }
      />

      {session && (
        <PlayerPortalModal
          isOpen={isPlayerPortalOpen}
          session={session}
          onClose={() => setIsPlayerPortalOpen(false)}
          onSignOut={handleSignOut}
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

export default App;
