import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import { ChevronRight, Handshake, MapPin, Trophy, Users } from 'lucide-react';
import { HeroSection } from '../components/HeroSection';
import { MarqueeStrip } from '../components/MarqueeStrip';
import { AboutSection } from '../components/AboutSection';
import { LazySection } from '../components/LazySection';
import { SeoHead } from '../components/SeoHead';
import { ckcService } from '../services/ckcService';
import { ManagedTournament, TournamentDetails, InquiryCategory } from '../types/ckc';
import { MIND_MASTERS_SEASON_2 } from '../data/clubData';
import type { MainLayoutContext } from '../types/layoutContext';

const TournamentsSection = lazy(() =>
  import('../components/TournamentsSection').then((m) => ({ default: m.TournamentsSection }))
);
const AcademySection = lazy(() =>
  import('../components/AcademySection').then((m) => ({ default: m.AcademySection }))
);
const TeamSection = lazy(() =>
  import('../components/TeamSection').then((m) => ({ default: m.TeamSection }))
);
const PlayerIdSection = lazy(() =>
  import('../components/PlayerIdSection').then((m) => ({ default: m.PlayerIdSection }))
);
const AnnouncementsSection = lazy(() =>
  import('../components/AnnouncementsSection').then((m) => ({ default: m.AnnouncementsSection }))
);
const ContactSection = lazy(() =>
  import('../components/ContactSection').then((m) => ({ default: m.ContactSection }))
);
const GallerySlideshow = lazy(() =>
  import('../components/GallerySlideshow').then((m) => ({ default: m.GallerySlideshow }))
);

function toTournamentDetails(m: ManagedTournament): TournamentDetails {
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
          { rankLabel: '1st Place', cashInr: c.firstPrizeInr, extras: ['Medal', 'Certificate'], highlighted: c.categoryKey === 'open' },
          { rankLabel: '2nd Place', cashInr: c.secondPrizeInr, extras: ['Medal', 'Certificate'] },
          { rankLabel: '3rd Place', cashInr: c.thirdPrizeInr, extras: ['Medal', 'Certificate'] },
        ],
        meritRecognition: c.meritRecognition,
      })),
  };
}

export function HomePage() {
  const { session, siteConfig, onOpenAuth, onOpenTournamentRegister } =
    useOutletContext<MainLayoutContext>();

  const [publicTournaments, setPublicTournaments] = useState<ManagedTournament[]>([]);
  const [announcementsKey] = useState(0);
  const [inquiryPreset, setInquiryPreset] = useState<{ category?: InquiryCategory; message?: string }>({});

  useEffect(() => {
    void ckcService.getPublicTournaments().then((list) => {
      if (list.length > 0) setPublicTournaments(list);
    }).catch(() => {});
  }, []);

  const featuredManaged = publicTournaments.find((t) => t.isFeatured) ?? publicTournaments[0] ?? null;
  const featuredTournament = featuredManaged ? toTournamentDetails(featuredManaged) : MIND_MASTERS_SEASON_2;
  const additionalTournaments = publicTournaments.filter((t) => featuredManaged && t.id !== featuredManaged.id);

  const handleSelectInquiryShortcut = (category: InquiryCategory, prefillNote: string) => {
    setInquiryPreset({ category, message: prefillNote });
    document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <>
      <SeoHead
        title={siteConfig.seo.metaTitle || 'Chess Knight Club (CKC) — Chess Tournaments, Academy & Player ID'}
        description={
          siteConfig.seo.metaDescription ||
          'Chess Knight Club (CKC) — Official chess tournaments in India & Uttar Pradesh, Mind Masters Open, structured beginner chess academy, and CKC Player IDs.'
        }
        canonicalUrl="https://www.chessknightclub.in/"
      />
      <HeroSection
        session={session}
        featuredTournament={featuredTournament}
        siteConfig={siteConfig}
        onOpenTournamentRegister={onOpenTournamentRegister}
        onOpenAuth={onOpenAuth}
      />

      <MarqueeStrip items={siteConfig.marquee.items} />

      {/* UPCOMING — Find your next game (Reference Screenshot 1 UI) */}
      <section className="py-12 sm:py-16">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="font-mono-id text-[11px] font-bold uppercase tracking-[0.2em] text-[#0284c7]">
                UPCOMING
              </p>
              <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
                Find your next game
              </h2>
              <p className="mt-1.5 text-sm text-zinc-400">
                Register now for our upcoming chess tournaments and club events
              </p>
            </div>
            <Link
              to="/tournaments"
              className="inline-flex items-center gap-1 text-xs font-bold text-[#0284c7] hover:underline"
            >
              View all events
              <ChevronRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {(publicTournaments.length > 0
              ? publicTournaments.slice(0, 6).map((t) => ({
                  id: t.id,
                  title: t.title,
                  badge: t.rounds ? `Tournament • ${t.rounds}` : 'Tournament',
                  dateLabel: t.startDateLabel,
                  venue: t.venue,
                  format: t.timeControl || t.formatSummary,
                  minFee: Math.min(
                    ...((t.categories ?? []).filter((c) => c.isEnabled).map((c) => c.entryFeeInr).length > 0
                      ? (t.categories ?? []).filter((c) => c.isEnabled).map((c) => c.entryFeeInr)
                      : [t.defaultFeeInr || 300])
                  ),
                  tag: t.categories.length > 1 ? 'Open & Youth' : 'Beginner friendly',
                }))
              : [
                  {
                    id: featuredTournament.id,
                    title: `${featuredTournament.title}${featuredTournament.seasonLabel ? ` — ${featuredTournament.seasonLabel}` : ''}`,
                    badge: `Tournament • ${featuredTournament.roundsStatus}`,
                    dateLabel: featuredTournament.startDateLabel,
                    venue: featuredTournament.venueStatus,
                    format: featuredTournament.timeControlStatus,
                    minFee: Math.min(...featuredTournament.categories.map((c) => c.entryFeeInr)),
                    tag: 'Open & Youth',
                  },
                ]
            ).map((ev, idx) => {
              const dateTokens = (ev.dateLabel || 'TBA').split(/\s+/);
              const dayNum = dateTokens[0] || 'TBA';
              const monthShort = (dateTokens[1] || '').slice(0, 3).toUpperCase();
              return (
                <div
                  key={ev.id}
                  onClick={() => onOpenTournamentRegister('open', ev.id)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenTournamentRegister('open', ev.id);
                    }
                  }}
                  className="liquid-glass group relative cursor-pointer overflow-hidden rounded-2xl p-5 transition-all hover:-translate-y-1"
                >
                  <div className="pointer-events-none absolute -bottom-3 right-3 select-none text-6xl text-zinc-400/10">
                    {idx % 2 === 0 ? '♛' : '♞'}
                  </div>
                  <div className="flex items-start justify-between gap-3">
                    <span className="rounded-full bg-sky-500/10 px-3 py-1 text-[11px] font-semibold text-[#0284c7]">
                      {ev.badge}
                    </span>
                    <div className="flex flex-col items-center rounded-xl border border-white/15 bg-white/5 px-2.5 py-1 text-center leading-tight">
                      <span className="font-display text-sm font-extrabold text-white">{dayNum}</span>
                      {monthShort && (
                        <span className="font-mono-id text-[9px] font-bold uppercase text-zinc-400">
                          {monthShort}
                        </span>
                      )}
                    </div>
                  </div>

                  <h3 className="mt-4 font-display text-lg font-bold text-white group-hover:text-[#0284c7] transition-colors">
                    {ev.title}
                  </h3>
                  <div className="mt-2 space-y-1 text-xs text-zinc-400">
                    <p className="flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-rose-500" />
                      <span className="truncate">{ev.venue}</span>
                    </p>
                    <p className="truncate pl-5">{ev.format}</p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-3.5">
                    <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-500">
                      {ev.tag}
                    </span>
                    <span className="font-display text-base font-extrabold text-white">
                      From ₹{ev.minFee}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* BY THE NUMBERS — A growing community (Reference Screenshot 2 UI) */}
      <section className="py-8 sm:py-12">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <p className="font-mono-id text-[11px] font-bold uppercase tracking-[0.2em] text-[#0284c7]">
              BY THE NUMBERS
            </p>
            <h2 className="mt-1 font-display text-2xl font-extrabold tracking-tight text-white sm:text-4xl">
              A <span className="ckc-sky-gradient-text">growing</span> community
            </h2>
          </div>

          <div className="liquid-glass mt-8 grid divide-y divide-white/10 rounded-3xl p-2 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[
              { icon: Users, value: '500', label: 'Registered & Active Players' },
              { icon: Trophy, value: String(Math.max(10, publicTournaments.length || 10)), label: 'Events & Academy Batches' },
              { icon: Handshake, value: '15', label: 'Schools & Collaborations' },
            ].map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.label} className="flex flex-col items-center px-6 py-8 text-center">
                  <div className="ckc-btn-sky flex h-12 w-12 items-center justify-center rounded-2xl">
                    <Icon className="h-5 w-5" />
                  </div>
                  <p className="mt-4 font-display text-4xl font-extrabold tracking-tight text-white">
                    {stat.value}
                    <span className="text-[#0ea5e9]">+</span>
                  </p>
                  <p className="mt-1 text-xs font-medium text-zinc-400">{stat.label}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {siteConfig.sections.showAbout && <AboutSection siteConfig={siteConfig} />}

      <LazySection minHeight="300px" id="gallery-slideshow-lazy">
        <Suspense fallback={null}>
          <GallerySlideshow />
        </Suspense>
      </LazySection>

      {/* Quick-Access Directory Cards (Req 07) */}
      <section className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            { to: '/tournaments', title: 'Tournaments', sub: 'Season 2 & Events', accent: '#FFA00E' },
            { to: '/verify', title: 'Verify ID', sub: 'Certificates & Passes', accent: '#54A388' },
            { to: '/academy', title: 'Academy', sub: 'Coaching Cohorts', accent: '#C8A45D' },
            { to: '/results', title: 'Results', sub: 'Standings & Crosstables', accent: '#54A388' },
            { to: '/download-app', title: 'Mobile App', sub: 'Official Android APK', accent: '#FFA00E' },
            { to: '/gallery', title: 'Gallery', sub: 'Event Photography', accent: '#C8A45D' },
          ].map((card) => (
            <Link
              key={card.to}
              to={card.to}
              className="liquid-glass-subtle group rounded-2xl p-4 transition-transform duration-150 hover:-translate-y-0.5"
            >
              <span
                className="inline-block h-2 w-6 rounded-full"
                style={{ backgroundColor: card.accent }}
              />
              <p className="mt-2.5 font-display text-sm font-bold text-white">{card.title}</p>
              <p className="mt-0.5 text-[11px] text-zinc-400">{card.sub}</p>
            </Link>
          ))}
        </div>
      </section>

      {siteConfig.sections.showTournaments && (
        <LazySection minHeight="420px" id="tournaments-lazy">
          <Suspense fallback={null}>
            <TournamentsSection
              tournament={featuredTournament}
              featuredMeta={featuredManaged}
              additionalTournaments={additionalTournaments}
              onOpenRegister={onOpenTournamentRegister}
            />
          </Suspense>
        </LazySection>
      )}

      {siteConfig.sections.showAcademy && (
        <LazySection minHeight="380px" id="academy-lazy">
          <Suspense fallback={null}>
            <AcademySection onSelectInquiryShortcut={handleSelectInquiryShortcut} />
          </Suspense>
        </LazySection>
      )}

      <LazySection minHeight="340px" id="team-lazy">
        <Suspense fallback={null}>
          <TeamSection />
        </Suspense>
      </LazySection>

      {siteConfig.sections.showPlayerId && (
        <LazySection minHeight="340px" id="playerid-lazy">
          <Suspense fallback={null}>
            <PlayerIdSection session={session} onOpenAuth={onOpenAuth} />
          </Suspense>
        </LazySection>
      )}

      {siteConfig.sections.showAnnouncements && (
        <LazySection minHeight="280px" id="announcements-lazy">
          <Suspense fallback={null}>
            <AnnouncementsSection refreshKey={announcementsKey} />
          </Suspense>
        </LazySection>
      )}

      {/* Sponsors & FAQs */}
      {(siteConfig.sponsors.length > 0 ||
        (siteConfig.sections.showFaqs && siteConfig.faqs.length > 0)) && (
        <section className="border-t border-white/10 bg-transparent py-14">
          <div className="mx-auto max-w-6xl space-y-12 px-4 sm:px-6 lg:px-8">
            {siteConfig.sponsors.length > 0 && (
              <div>
                <p className="font-mono-id text-center text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
                  Official Partners & Sponsors
                </p>
                <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {siteConfig.sponsors.map((sp, idx) => (
                    <div key={`${sp.name}-${idx}`} className="liquid-glass rounded-2xl p-5 text-center">
                      <span className="font-mono-id rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] uppercase text-zinc-200">
                        {sp.tier}
                      </span>
                      <p className="mt-2 font-display text-lg font-bold text-white">{sp.name}</p>
                      {sp.note && <p className="mt-1 text-xs text-zinc-400">{sp.note}</p>}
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
                      <h3 className="font-display text-sm font-bold text-white">{faq.question}</h3>
                      <p className="mt-2 text-xs leading-relaxed text-zinc-300">{faq.answer}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {siteConfig.sections.showContact && (
        <LazySection minHeight="360px" id="contact-lazy">
          <Suspense fallback={null}>
            <ContactSection
              presetCategory={inquiryPreset.category}
              presetMessage={inquiryPreset.message}
            />
          </Suspense>
        </LazySection>
      )}
    </>
  );
}
