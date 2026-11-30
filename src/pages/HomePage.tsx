import { lazy, Suspense, useEffect, useState } from 'react';
import { useOutletContext } from 'react-router-dom';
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

      {siteConfig.sections.showAbout && <AboutSection siteConfig={siteConfig} />}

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
