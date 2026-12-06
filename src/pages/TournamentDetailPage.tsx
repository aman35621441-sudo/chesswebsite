import { useEffect, useState } from 'react';
import { Link, useOutletContext, useParams } from 'react-router-dom';
import { ArrowLeft, Calendar, FileText, MapPin, Trophy, Users } from 'lucide-react';
import { ckcService } from '../services/ckcService';
import { ManagedTournament, TournamentDetails } from '../types/ckc';
import { MIND_MASTERS_SEASON_2 } from '../data/clubData';
import { TournamentsSection } from '../components/TournamentsSection';
import { SeoHead } from '../components/SeoHead';
import type { MainLayoutContext } from '../types/layoutContext';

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

export function TournamentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { onOpenTournamentRegister } = useOutletContext<MainLayoutContext>();
  const [managed, setManaged] = useState<ManagedTournament | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    void ckcService
      .getPublicTournaments()
      .then((list) => {
        const match = list.find((t) => t.id === id) ?? list[0] ?? null;
        setManaged(match);
      })
      .catch(() => setManaged(null))
      .finally(() => setLoading(false));
  }, [id]);

  const details = managed ? toTournamentDetails(managed) : MIND_MASTERS_SEASON_2;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <SeoHead
        title={`${details.title} — Tournament Details & Registration | Chess Knight Club`}
        description={`${details.title} (${details.startDateLabel}). ${details.formatSummary}. Venue: ${details.venueStatus}. Register online at Chess Knight Club.`}
        canonicalUrl={`https://www.chessknightclub.in/tournaments/${encodeURIComponent(details.id)}`}
        ogType="event"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Tournaments', url: 'https://www.chessknightclub.in/tournaments' },
          { name: details.title, url: `https://www.chessknightclub.in/tournaments/${encodeURIComponent(details.id)}` },
        ]}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Event',
          name: details.title,
          startDate: details.startDateIso,
          eventStatus: 'https://schema.org/EventScheduled',
          location: {
            '@type': 'Place',
            name: details.venueStatus || 'Chess Knight Club',
            address: { '@type': 'PostalAddress', addressRegion: 'Uttar Pradesh', addressCountry: 'IN' },
          },
          organizer: { '@type': 'Organization', name: details.organizer || 'Chess Knight Club', url: 'https://www.chessknightclub.in' },
          offers: details.categories.slice(0, 1).map((c) => ({
            '@type': 'Offer',
            price: c.entryFeeInr,
            priceCurrency: 'INR',
            availability: 'https://schema.org/InStock',
            url: `https://www.chessknightclub.in/tournaments/${encodeURIComponent(details.id)}`,
          })),
          url: `https://www.chessknightclub.in/tournaments/${encodeURIComponent(details.id)}`,
        }}
      />
      <Link
        to="/tournaments"
        className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.06] px-4 py-2 text-xs font-semibold text-zinc-200 hover:border-white/40 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        All Tournaments
      </Link>

      {loading ? (
        <div className="py-16 text-center text-xs text-zinc-400 animate-pulse">
          Loading tournament details…
        </div>
      ) : (
        <>
          <div className="liquid-glass mb-8 rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="font-mono-id text-[11px] uppercase tracking-widest text-zinc-400">
                  {details.seasonLabel || 'Official CKC Event'}
                </p>
                <h1 className="mt-1 font-display text-2xl font-bold text-white sm:text-3xl">
                  {details.title}
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={`${ckcService.getApiBaseUrl()}/api/tournaments/${encodeURIComponent(details.id)}/prospectus`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <FileText className="h-3.5 w-3.5 text-[#FFA00E]" />
                  Download Prospectus
                </a>
                <button
                  type="button"
                  onClick={() => onOpenTournamentRegister(details.categories[0]?.id ?? 'open', details.id)}
                  className="rounded-xl bg-[#FFA00E] px-5 py-2.5 text-xs font-bold text-[#213034] hover:brightness-105"
                >
                  Register Now
                </button>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                {details.startDateLabel}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-zinc-400" />
                {details.venueStatus}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-zinc-400" />
                Prize Pool: ₹{details.publishedTotalPrizeSummaryInr.toLocaleString('en-IN')}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Users className="h-3.5 w-3.5 text-zinc-400" />
                {details.roundsStatus} • {details.timeControlStatus}
              </span>
            </div>
          </div>

          <TournamentsSection
            tournament={details}
            featuredMeta={managed}
            additionalTournaments={[]}
            onOpenRegister={onOpenTournamentRegister}
          />
        </>
      )}
    </div>
  );
}
