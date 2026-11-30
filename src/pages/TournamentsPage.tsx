import { useOutletContext } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { ckcService } from '../services/ckcService';
import { ManagedTournament, TournamentDetails } from '../types/ckc';
import { MIND_MASTERS_SEASON_2 } from '../data/clubData';
import { TournamentsSection } from '../components/TournamentsSection';
import { SeoHead } from '../components/SeoHead';
import type { MainLayoutContext } from '../types/layoutContext';

function toTournamentDetails(m: ManagedTournament): TournamentDetails {
  return {
    id: m.id, title: m.title, seasonLabel: m.seasonLabel || '', organizer: m.organizer,
    startDateLabel: m.startDateLabel, startDateIso: m.startDateIso, formatSummary: m.formatSummary,
    publishedTotalPrizeSummaryInr: m.prizePoolInr,
    categorySumNote: m.prizeSummaryNote || `₹${m.prizePoolInr.toLocaleString('en-IN')} total prize pool.`,
    venueStatus: m.venue, timeControlStatus: m.timeControl, roundsStatus: m.rounds,
    registrationPhaseStatus: m.status,
    top10RuleSummary: m.rulesText || 'Top 10 recognition in every category.',
    categories: m.categories.filter((c) => c.isEnabled).map((c) => ({
      id: c.categoryKey, dayLabel: c.dayLabel, name: c.name, eligibilityNote: c.eligibilityNote,
      entryFeeInr: c.entryFeeInr, categoryPrizePoolInr: c.categoryPrizePoolInr,
      eventDate: c.eventDate, scheduleText: c.scheduleText, registrationDeadline: c.registrationDeadline,
      maxSeats: c.maxSeats, minAge: c.minAge, maxAge: c.maxAge, registrationOpen: c.registrationOpen,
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

export function TournamentsPage() {
  const { onOpenTournamentRegister } = useOutletContext<MainLayoutContext>();
  const [publicTournaments, setPublicTournaments] = useState<ManagedTournament[]>([]);

  useEffect(() => {
    void ckcService.getPublicTournaments().then((list) => {
      if (list.length > 0) setPublicTournaments(list);
    }).catch(() => {});
  }, []);

  const featuredManaged = publicTournaments.find((t) => t.isFeatured) ?? publicTournaments[0] ?? null;
  const featuredTournament = featuredManaged ? toTournamentDetails(featuredManaged) : MIND_MASTERS_SEASON_2;
  const additionalTournaments = publicTournaments.filter((t) => featuredManaged && t.id !== featuredManaged.id);

  return (
    <div className="pt-4">
      <SeoHead
        title={`${featuredTournament.title} — Chess Tournaments in India | Chess Knight Club`}
        description={`Register for ${featuredTournament.title} and upcoming Chess Knight Club tournaments in India & Uttar Pradesh. ${featuredTournament.formatSummary}.`}
        canonicalUrl="https://www.chessknightclub.in/tournaments"
        ogType="event"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Tournaments', url: 'https://www.chessknightclub.in/tournaments' },
        ]}
        jsonLd={{
          '@context': 'https://schema.org',
          '@type': 'Event',
          name: featuredTournament.title,
          startDate: featuredTournament.startDateIso,
          eventStatus: 'https://schema.org/EventScheduled',
          location: {
            '@type': 'Place',
            name: featuredTournament.venueStatus || 'Chess Knight Club Arena',
            address: { '@type': 'PostalAddress', addressRegion: 'Uttar Pradesh', addressCountry: 'IN' },
          },
          organizer: { '@type': 'Organization', name: 'Chess Knight Club', url: 'https://www.chessknightclub.in' },
          url: 'https://www.chessknightclub.in/tournaments',
        }}
      />
      <TournamentsSection
        tournament={featuredTournament}
        featuredMeta={featuredManaged}
        additionalTournaments={additionalTournaments}
        onOpenRegister={onOpenTournamentRegister}
      />
    </div>
  );
}
