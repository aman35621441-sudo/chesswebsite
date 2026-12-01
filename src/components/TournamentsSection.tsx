import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  Calendar,
  Clock,
  Info,
  MapPin,
  Medal,
  ShieldAlert,
  Trophy,
} from 'lucide-react';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { ckcService } from '../services/ckcService';
import { MIND_MASTERS_SEASON_2 } from '../data/clubData';
import {
  ManagedTournament,
  TournamentDetails,
  TournamentPairingRecord,
  TournamentResultRecord,
  TournamentRoundRecord,
  TournamentStandingRow,
} from '../types/ckc';

interface TournamentsSectionProps {
  tournament?: TournamentDetails;
  featuredMeta?: ManagedTournament | null;
  additionalTournaments?: ManagedTournament[];
  onOpenRegister: (categoryId: string, tournamentId?: string) => void;
}

const DEFAULT_POSTER = '/images/tournament-showcase.jpg';

export const TournamentsSection: React.FC<TournamentsSectionProps> = ({
  tournament = MIND_MASTERS_SEASON_2,
  featuredMeta = null,
  additionalTournaments = [],
  onOpenRegister,
}) => {
  const [selectedFilter, setSelectedFilter] = useState<string>('all');
  const [publishedResults, setPublishedResults] = useState<TournamentResultRecord[]>([]);
  const [liveCategory, setLiveCategory] = useState<string>(
    tournament.categories[0]?.id ?? 'open'
  );
  const [liveRounds, setLiveRounds] = useState<TournamentRoundRecord[]>([]);
  const [livePairings, setLivePairings] = useState<TournamentPairingRecord[]>([]);
  const [liveStandings, setLiveStandings] = useState<TournamentStandingRow[]>([]);

  useEffect(() => {
    void ckcService
      .getPublicTournamentResults(tournament.id)
      .then(setPublishedResults)
      .catch(() => setPublishedResults([]));
  }, [tournament.id]);

  useEffect(() => {
    void ckcService
      .getPublicTournamentLive(tournament.id, liveCategory)
      .then((res) => {
        setLiveRounds(res.rounds);
        setLivePairings(res.pairings);
        setLiveStandings(res.standings);
      })
      .catch(() => {
        setLiveRounds([]);
        setLivePairings([]);
        setLiveStandings([]);
      });
  }, [tournament.id, liveCategory]);

  const filteredCategories =
    selectedFilter === 'all'
      ? tournament.categories
      : tournament.categories.filter((c) => c.id === selectedFilter);

  const { siteConfig } = useSiteConfig();
  const defaultPoster = siteConfig.images?.defaultTournamentPosterUrl || DEFAULT_POSTER;
  const openCategory =
    tournament.categories.find((c) => c.id === 'open') ?? tournament.categories[0];
  const openFirstPrize = openCategory?.top3Prizes[0]?.cashInr ?? 4000;
  const posterImage = featuredMeta?.posterUrl || defaultPoster;
  const eventStatusLabel = (featuredMeta?.status ?? 'registration_open').replaceAll('_', ' ');
  const regClosedOverall =
    featuredMeta &&
    !['upcoming', 'registration_open'].includes(featuredMeta.status);

  return (
    <section
      id="tournaments"
      className="border-t border-white/10 bg-transparent py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Top Frosted Monochrome Glass 2-Column Intro */}
        <div className="liquid-glass rounded-2xl p-6 shadow-2xl sm:p-10">
          <div className="text-center">
            <p className="font-mono-id text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
              Featured Tournament
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
              {tournament.title}{' '}
              {tournament.seasonLabel && (
                <span className="text-zinc-300">— {tournament.seasonLabel}</span>
              )}
            </h2>
          </div>

          <div className="mt-8 grid items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <div className="liquid-glass-subtle overflow-hidden rounded-xl p-2 shadow-xl">
                <img
                  key={posterImage}
                  src={posterImage}
                  alt={`${tournament.title} showcase`}
                  loading="lazy"
                  onError={(e) => {
                    if (e.currentTarget.getAttribute('src') !== defaultPoster) {
                      e.currentTarget.src = defaultPoster;
                    }
                  }}
                  className="aspect-[16/10] w-full rounded-lg object-cover"
                />
              </div>
            </div>

            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11px] font-semibold text-white">
                  Organizer: {tournament.organizer}
                </span>
                <span className="rounded-full border border-white/15 bg-black/40 px-3 py-1 font-mono-id text-[11px] font-semibold text-zinc-200">
                  Starts {tournament.startDateLabel}
                </span>
                <span className="rounded-full border border-white/20 bg-white/[0.06] px-3 py-1 font-mono-id text-[10px] font-semibold uppercase text-white">
                  {eventStatusLabel}
                </span>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-zinc-200">
                {tournament.formatSummary}.{' '}
                {featuredMeta?.description ||
                  'Open to eligible youth and Open category players, with Top 3 cash prizes + medals + certificates and Ranks 4th–10th recognized with medals + certificates in every category.'}
              </p>

              <div className="mt-5 grid gap-3 text-xs sm:grid-cols-3">
                <div className="liquid-glass-subtle rounded-lg p-3">
                  <span className="flex items-center gap-1.5 font-semibold text-white">
                    <MapPin className="h-3.5 w-3.5 text-zinc-200" />
                    Venue
                  </span>
                  <span className="mt-1 block text-zinc-300">
                    {tournament.venueStatus}
                  </span>
                </div>
                <div className="liquid-glass-subtle rounded-lg p-3">
                  <span className="flex items-center gap-1.5 font-semibold text-white">
                    <Clock className="h-3.5 w-3.5 text-zinc-200" />
                    Time Control
                  </span>
                  <span className="mt-1 block text-zinc-300">
                    {tournament.timeControlStatus}
                  </span>
                </div>
                <div className="liquid-glass-subtle rounded-lg p-3">
                  <span className="flex items-center gap-1.5 font-semibold text-white">
                    <Calendar className="h-3.5 w-3.5 text-zinc-200" />
                    Round Count
                  </span>
                  <span className="mt-1 block text-zinc-300">
                    {tournament.roundsStatus}
                  </span>
                </div>
              </div>

              {featuredMeta && featuredMeta.sponsors.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-zinc-300">
                  <span className="font-mono-id text-[10px] uppercase text-zinc-400">
                    Sponsors:
                  </span>
                  {featuredMeta.sponsors.map((sp) => (
                    <span
                      key={sp.name}
                      className="rounded-full border border-white/20 bg-white/[0.06] px-2.5 py-0.5 text-[11px] text-white"
                    >
                      {sp.name} {sp.tier ? `(${sp.tier})` : ''}
                    </span>
                  ))}
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  disabled={Boolean(regClosedOverall)}
                  onClick={() =>
                    onOpenRegister(openCategory?.id ?? 'open', tournament.id)
                  }
                  className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-colors hover:bg-zinc-200 disabled:opacity-50"
                >
                  {regClosedOverall ? 'Registration Closed' : 'Pre-Register Now'}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <span className="text-xs font-medium text-zinc-300">
                  Top Highlight Prize:{' '}
                  <strong className="text-white">
                    ₹{openFirstPrize.toLocaleString('en-IN')}
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Frosted Monochrome 2x2 Large Typographic Category Showcase */}
        <div className="editorial-taupe-frame mt-10 px-6 py-10 text-white shadow-[0_24px_60px_rgba(0,0,0,0.65)] sm:px-12 sm:py-14">
          <div className="mx-auto max-w-2xl text-center">
            <Trophy className="mx-auto h-9 w-9 text-white" />
            <h3 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Total Prize Pool Summary:{' '}
              <span className="text-white underline decoration-white/30 underline-offset-4">
                ₹{tournament.publishedTotalPrizeSummaryInr.toLocaleString('en-IN')}
              </span>
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300 sm:text-sm">
              <Info className="mr-1 inline h-3.5 w-3.5 text-white" />
              {tournament.categorySumNote}
            </p>
          </div>

          <div className="mx-auto mt-10 grid max-w-4xl gap-6 sm:grid-cols-2">
            {tournament.categories.map((cat) => (
              <div
                key={cat.id}
                className="liquid-glass-subtle flex items-start gap-5 rounded-xl p-5"
              >
                <div className="shrink-0">
                  <p className="font-display text-3xl font-extrabold leading-none text-white sm:text-4xl">
                    ₹{cat.entryFeeInr}
                  </p>
                  <span className="mt-1 block font-mono-id text-[10px] uppercase tracking-wider text-zinc-400">
                    Entry Fee
                  </span>
                </div>
                <div className="text-xs leading-relaxed text-zinc-300">
                  <p className="font-display text-sm font-bold text-white">
                    {cat.dayLabel} — {cat.name}
                  </p>
                  <p className="mt-1">
                    Pool:{' '}
                    <strong className="text-white">
                      ₹{cat.categoryPrizePoolInr.toLocaleString('en-IN')}
                    </strong>{' '}
                    • 1st ₹{cat.top3Prizes[0]?.cashInr?.toLocaleString('en-IN') ?? 0}, 2nd ₹
                    {cat.top3Prizes[1]?.cashInr?.toLocaleString('en-IN') ?? 0}, 3rd ₹
                    {cat.top3Prizes[2]?.cashInr?.toLocaleString('en-IN') ?? 0}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Detailed Category Filter Tabs & Prize Cards */}
        <div className="liquid-glass mt-10 rounded-2xl p-6 shadow-2xl sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <h3 className="font-display text-xl font-bold text-white">
                Category Prize &amp; Recognition Breakdown
              </h3>
              <p className="mt-1 text-xs text-zinc-400">
                {tournament.top10RuleSummary}
              </p>
            </div>

            <div
              className="flex flex-wrap gap-2"
              role="tablist"
              aria-label="Filter tournament categories"
            >
              <button
                type="button"
                role="tab"
                aria-selected={selectedFilter === 'all'}
                onClick={() => setSelectedFilter('all')}
                className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                  selectedFilter === 'all'
                    ? 'bg-white text-black'
                    : 'border border-white/15 bg-white/[0.05] text-zinc-300 hover:border-white/40 hover:text-white'
                }`}
              >
                All ({tournament.categories.length})
              </button>
              {tournament.categories.map((cat) => {
                const active = selectedFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedFilter(cat.id)}
                    className={`rounded-full px-3.5 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-white text-black'
                        : 'border border-white/15 bg-white/[0.05] text-zinc-300 hover:border-white/40 hover:text-white'
                    }`}
                  >
                    {cat.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`mt-6 grid gap-5 ${
              filteredCategories.length === 1
                ? 'mx-auto max-w-xl grid-cols-1'
                : 'md:grid-cols-2 xl:grid-cols-4'
            }`}
          >
            {filteredCategories.map((cat) => {
              const isOpen = cat.id === 'open';
              const catFull =
                cat.maxSeats !== undefined &&
                cat.maxSeats !== null &&
                (cat.registeredCount ?? 0) >= cat.maxSeats;
              const catDisabled =
                Boolean(regClosedOverall) || cat.registrationOpen === false || catFull;

              return (
                <article
                  key={cat.id}
                  className={`flex flex-col justify-between rounded-xl p-5 transition-all ${
                    isOpen
                      ? 'liquid-glass border-white/35 shadow-[0_14px_40px_rgba(255,255,255,0.08)]'
                      : 'liquid-glass-subtle'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-id text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                        {cat.dayLabel}
                      </span>
                      <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono-id text-[11px] font-bold text-white">
                        ₹{cat.entryFeeInr}
                      </span>
                    </div>

                    <h4 className="mt-2.5 font-display text-xl font-bold text-white">
                      {cat.name}
                    </h4>
                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                      {cat.eligibilityNote}
                    </p>
                    {cat.scheduleText && (
                      <p className="mt-1 font-mono-id text-[10px] text-zinc-300">
                        {cat.scheduleText}
                        {cat.maxSeats ? ` • Cap: ${cat.registeredCount ?? 0}/${cat.maxSeats}` : ''}
                      </p>
                    )}

                    <div className="mt-4 flex items-center justify-between rounded-lg border border-white/10 bg-black/35 px-3 py-2">
                      <span className="text-xs text-zinc-400">Category Pool</span>
                      <span className="font-display text-base font-extrabold text-white">
                        ₹{cat.categoryPrizePoolInr.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div className="mt-3 space-y-1.5">
                      {cat.top3Prizes.map((tier) => (
                        <div
                          key={tier.rankLabel}
                          className={`flex items-center justify-between rounded-lg px-3 py-2 text-xs ${
                            tier.highlighted
                              ? 'border border-white/35 bg-white/12'
                              : 'border border-white/10 bg-black/25'
                          }`}
                        >
                          <div>
                            <span className="font-semibold text-white">
                              {tier.rankLabel}
                            </span>
                            <span className="block text-[10px] text-zinc-400">
                              Cash + {tier.extras.join(' + ')}
                            </span>
                          </div>
                          <span className="font-mono-id font-bold text-white">
                            ₹{tier.cashInr?.toLocaleString('en-IN')}
                          </span>
                        </div>
                      ))}
                    </div>

                    <div className="mt-3 flex items-start gap-2 rounded-lg border border-dashed border-white/20 bg-black/25 p-2.5 text-[11px] text-zinc-300">
                      <Medal className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
                      <span>{cat.meritRecognition}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={catDisabled}
                    onClick={() => onOpenRegister(cat.id, tournament.id)}
                    className={`mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-xs font-bold transition-all disabled:opacity-45 ${
                      isOpen
                        ? 'bg-white text-black hover:bg-zinc-200'
                        : 'border border-white/25 bg-white/[0.06] text-white hover:border-white/50 hover:bg-white/15'
                    }`}
                  >
                    {catFull
                      ? 'Category Full'
                      : catDisabled
                        ? 'Registration Closed'
                        : `Pre-Register (${cat.name})`}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </article>
              );
            })}
          </div>

          <div className="liquid-glass-subtle mt-6 flex flex-col gap-3 rounded-xl p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2.5 text-xs text-zinc-300">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-white" />
              <span>
                <strong className="text-white">Registration Notice:</strong>{' '}
                Server-verified payments (Razorpay / Cashfree / PhonePe / PayU) activate
                once merchant gateway keys are enabled. Pre-Register saves your order in
                the database with no charge today.
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-white">
              <Award className="h-4 w-4" />
              <span>Top 10 Recognized Per Category</span>
            </div>
          </div>

          {/* Published Live Rounds, Pairings & Standings */}
          {liveRounds.length > 0 && (
            <div className="mt-8 border-t border-white/10 pt-7">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-mono-id text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                    Live Tournament Desk
                  </p>
                  <h3 className="font-display text-lg font-bold text-white">
                    Live Round Pairings &amp; Standings
                  </h3>
                </div>
                <select
                  value={liveCategory}
                  onChange={(e) => setLiveCategory(e.target.value)}
                  className="rounded-full border border-white/20 bg-zinc-950 px-3.5 py-1.5 text-xs font-semibold text-white"
                >
                  {tournament.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div className="liquid-glass-subtle overflow-x-auto rounded-xl p-4 text-xs">
                  <p className="mb-2 font-mono-id text-[11px] font-bold uppercase text-white">
                    Round {liveRounds[liveRounds.length - 1].round_number} Pairings
                  </p>
                  <table className="w-full text-left">
                    <thead className="border-b border-white/10 text-[10px] uppercase text-zinc-400">
                      <tr>
                        <th className="py-1.5 pr-2">Bd</th>
                        <th className="py-1.5 pr-2">White</th>
                        <th className="py-1.5 pr-2">Black</th>
                        <th className="py-1.5 text-right">Res</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {livePairings
                        .filter(
                          (p) =>
                            p.round_number ===
                            liveRounds[liveRounds.length - 1].round_number
                        )
                        .map((p) => (
                          <tr key={p.id}>
                            <td className="py-1.5 pr-2 font-mono-id text-zinc-400">
                              #{p.board_number}
                            </td>
                            <td className="py-1.5 pr-2 font-medium text-white">
                              {p.white_player_name}
                            </td>
                            <td className="py-1.5 pr-2 text-zinc-200">
                              {p.black_player_name || 'BYE'}
                            </td>
                            <td className="py-1.5 text-right font-mono-id font-bold text-white">
                              {p.result}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                <div className="liquid-glass-subtle overflow-x-auto rounded-xl p-4 text-xs">
                  <p className="mb-2 font-mono-id text-[11px] font-bold uppercase text-white">
                    Current Standings (Top 10)
                  </p>
                  <table className="w-full text-left">
                    <thead className="border-b border-white/10 text-[10px] uppercase text-zinc-400">
                      <tr>
                        <th className="py-1.5 pr-2">#</th>
                        <th className="py-1.5 pr-2">Player</th>
                        <th className="py-1.5 pr-2">Pts</th>
                        <th className="py-1.5 text-right">BH</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/10">
                      {liveStandings.slice(0, 10).map((s) => (
                        <tr key={s.registrationId}>
                          <td className="py-1.5 pr-2 font-mono-id font-bold text-white">
                            #{s.rank}
                          </td>
                          <td className="py-1.5 pr-2 text-white">{s.playerName}</td>
                          <td className="py-1.5 pr-2 font-mono-id font-bold text-white">
                            {s.points}
                          </td>
                          <td className="py-1.5 text-right font-mono-id text-zinc-300">
                            {s.buchholz}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Published Official Results Showcase (when published from Admin Panel) */}
          {publishedResults.length > 0 && (
            <div className="mt-8 border-t border-white/10 pt-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-mono-id text-[10px] uppercase tracking-[0.2em] text-zinc-400">
                    Official Final Standings
                  </p>
                  <h3 className="font-display text-lg font-bold text-white">
                    Published Winners &amp; Top-10 Merit List
                  </h3>
                </div>
                <span className="rounded-full border border-emerald-400/40 bg-emerald-950/40 px-3 py-1 font-mono-id text-[10px] font-semibold uppercase text-emerald-200">
                  Verified Official Results
                </span>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {publishedResults.map((res) => (
                  <div
                    key={res.id}
                    className="liquid-glass-subtle rounded-xl p-4 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-id rounded-full border border-white/25 bg-white/10 px-2.5 py-0.5 font-bold text-white">
                        #{res.rank_position} • {res.category_key.toUpperCase()}
                      </span>
                      {res.score_points && (
                        <span className="font-mono-id text-[11px] text-zinc-300">
                          Score: {res.score_points}
                        </span>
                      )}
                    </div>
                    <p className="mt-2 font-display text-sm font-bold text-white">
                      {res.player_name}
                    </p>
                    <p className="text-[11px] text-zinc-400">{res.award_title}</p>
                    {res.cash_prize_inr > 0 && (
                      <p className="mt-1 font-semibold text-emerald-300">
                        Prize: ₹{res.cash_prize_inr.toLocaleString('en-IN')}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Additional Published Club Tournaments */}
        {additionalTournaments.length > 0 && (
          <div className="mt-10 space-y-4">
            <h3 className="font-display text-xl font-bold text-white">
              More Club Tournaments
            </h3>
            <div className="grid gap-5 md:grid-cols-2">
              {additionalTournaments.map((t) => {
                const defaultCat = t.categories.find((c) => c.isEnabled)?.categoryKey ?? 'open';
                const closed = !['upcoming', 'registration_open'].includes(t.status);
                return (
                  <div key={t.id} className="liquid-glass rounded-2xl p-6">
                    {t.posterUrl && (
                      <img
                        key={t.posterUrl}
                        src={t.posterUrl}
                        alt={`${t.title} poster`}
                        loading="lazy"
                        onError={(e) => { e.currentTarget.hidden = true; }}
                        className="mb-4 aspect-[16/10] w-full rounded-xl object-cover"
                      />
                    )}
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-id rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-[10px] uppercase text-white">
                        {t.status.replaceAll('_', ' ')}
                      </span>
                      <span className="font-mono-id text-xs text-zinc-400">
                        {t.startDateLabel}
                      </span>
                    </div>
                    <h4 className="mt-3 font-display text-xl font-bold text-white">
                      {t.title} {t.seasonLabel ? `— ${t.seasonLabel}` : ''}
                    </h4>
                    <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                      {t.description}
                    </p>
                    <p className="mt-2 font-mono-id text-[11px] text-zinc-400">
                      Venue: {t.venue} • Fee: ₹{t.defaultFeeInr} • Prize Pool: ₹
                      {t.prizePoolInr.toLocaleString('en-IN')}
                    </p>
                    <button
                      type="button"
                      disabled={closed}
                      onClick={() => onOpenRegister(defaultCat, t.id)}
                      className="mt-4 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-45"
                    >
                      {closed ? 'Registration Closed' : 'Register'}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
