import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, BookOpen, Calendar, CheckCircle2, GraduationCap, MapPin, ShieldCheck, Trophy } from 'lucide-react';
import { SeoHead } from '../components/SeoHead';
import { ckcService } from '../services/ckcService';
import { getAccountsUrl } from '../lib/domains';
import { ManagedTournament } from '../types/ckc';
import { MIND_MASTERS_SEASON_2 } from '../data/clubData';

interface RegionalMeta {
  slug: string;
  title: string;
  h1: string;
  description: string;
  regionName: string;
  intro: string;
  highlights: string[];
}

const REGION_CONFIG: Record<'india' | 'uttar-pradesh' | 'firozabad' | 'shikohabad', RegionalMeta> = {
  india: {
    slug: '/chess-tournaments',
    title: 'Chess Tournaments in India — Registration & Schedule | Chess Knight Club',
    h1: 'Chess Tournaments in India',
    description:
      'Register for official Chess Knight Club tournaments in India including Mind Masters Open, rapid & classical events, transparent Swiss pairings, and cash prizes.',
    regionName: 'India',
    intro:
      'Chess Knight Club (CKC) organizes structured over-the-board and online chess tournaments across India with transparent Swiss pairings, verified CKC Player IDs, and dedicated youth & open categories.',
    highlights: [
      'Open, Under-19, Under-15, Under-13 & Women categories',
      'Online registration & UPI/Gateway verification with digital receipts',
      'Published round-by-round Swiss pairings & official merit certificates',
    ],
  },
  'uttar-pradesh': {
    slug: '/chess-tournaments/uttar-pradesh',
    title: 'Chess Tournaments in Uttar Pradesh | Chess Knight Club (CKC)',
    h1: 'Chess Tournaments in Uttar Pradesh',
    description:
      'Discover upcoming chess tournaments in Uttar Pradesh organized by Chess Knight Club. Open & age-group chess events across Firozabad, Shikohabad, Agra, and UP.',
    regionName: 'Uttar Pradesh',
    intro:
      'Chess Knight Club connects players, schools, and academies across Uttar Pradesh with disciplined district and state-level chess championships.',
    highlights: [
      'Active circuit covering Firozabad, Shikohabad, Agra & neighboring UP districts',
      'FIDE-inspired tournament rules with impartial arbiter oversight',
      'Official CKC Player IDs for unified performance tracking across UP events',
    ],
  },
  firozabad: {
    slug: '/chess-tournaments/firozabad',
    title: 'Chess Tournaments in Firozabad | Chess Knight Club (CKC)',
    h1: 'Chess Tournaments in Firozabad',
    description:
      'Join official over-the-board and online chess tournaments in Firozabad with Chess Knight Club. Transparent pairings, youth categories, and CKC Player IDs.',
    regionName: 'Firozabad, Uttar Pradesh',
    intro:
      'Firozabad serves as a primary hub for Chess Knight Club activities, hosting competitive open events, inter-school championships, and weekend rapid tournaments.',
    highlights: [
      'Local Firozabad OTB & online tournament calendar',
      'School & college team participation support',
      'Beginner-friendly age categories alongside competitive Open sections',
    ],
  },
  shikohabad: {
    slug: '/chess-tournaments/shikohabad',
    title: 'Chess Tournaments in Shikohabad | Chess Knight Club (CKC)',
    h1: 'Chess Tournaments in Shikohabad',
    description:
      'Register for chess tournaments in Shikohabad, Uttar Pradesh. Chess Knight Club offers structured youth & open chess competitions and beginner coaching.',
    regionName: 'Shikohabad, Uttar Pradesh',
    intro:
      'Players from Shikohabad participate actively in Chess Knight Club championships, school chess festivals, and academy training batches.',
    highlights: [
      'Accessible tournament registration for Shikohabad students & club players',
      'Structured Under-13, Under-15, Under-19, and Open brackets',
      'Direct pathway to CKC Academy foundation & intermediate coaching',
    ],
  },
};

export function RegionalTournamentsPage({
  region,
}: {
  region: 'india' | 'uttar-pradesh' | 'firozabad' | 'shikohabad';
}) {
  const cfg = REGION_CONFIG[region];
  const [tournaments, setTournaments] = useState<ManagedTournament[]>([]);

  useEffect(() => {
    void ckcService.getPublicTournaments().then(setTournaments).catch(() => {});
  }, []);

  const canonical = `https://www.chessknightclub.in${cfg.slug}`;
  const eventJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: MIND_MASTERS_SEASON_2.title,
    startDate: MIND_MASTERS_SEASON_2.startDateIso,
    eventAttendanceMode: 'https://schema.org/MixedEventAttendanceMode',
    eventStatus: 'https://schema.org/EventScheduled',
    location: {
      '@type': 'Place',
      name: `Chess Knight Club — ${cfg.regionName}`,
      address: {
        '@type': 'PostalAddress',
        addressLocality: region === 'shikohabad' ? 'Shikohabad' : 'Firozabad',
        addressRegion: 'Uttar Pradesh',
        addressCountry: 'IN',
      },
    },
    organizer: {
      '@type': 'Organization',
      name: 'Chess Knight Club',
      url: 'https://www.chessknightclub.in',
    },
    url: canonical,
  };

  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <SeoHead
        title={cfg.title}
        description={cfg.description}
        canonicalUrl={canonical}
        ogType="event"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Chess Tournaments', url: 'https://www.chessknightclub.in/chess-tournaments' },
          ...(region !== 'india' ? [{ name: cfg.regionName, url: canonical }] : []),
        ]}
        jsonLd={eventJsonLd}
      />

      <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <MapPin className="h-4 w-4" />
        {cfg.regionName}
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">{cfg.h1}</h1>
      <p className="mt-3 max-w-3xl text-sm leading-relaxed text-zinc-300">{cfg.intro}</p>

      <div className="mt-6 grid gap-3 sm:grid-cols-3">
        {cfg.highlights.map((h) => (
          <div key={h} className="liquid-glass rounded-xl p-4 text-xs text-zinc-200">
            <CheckCircle2 className="mb-2 h-4 w-4 text-[#d4af37]" />
            {h}
          </div>
        ))}
      </div>

      {/* Regional Navigation */}
      <div className="mt-8 flex flex-wrap gap-2 text-xs">
        <Link to="/chess-tournaments" className="rounded-full border border-white/20 px-3.5 py-1.5 text-zinc-200 hover:bg-white/10">
          India Tournaments
        </Link>
        <Link to="/chess-tournaments/uttar-pradesh" className="rounded-full border border-white/20 px-3.5 py-1.5 text-zinc-200 hover:bg-white/10">
          Uttar Pradesh
        </Link>
        <Link to="/chess-tournaments/firozabad" className="rounded-full border border-white/20 px-3.5 py-1.5 text-zinc-200 hover:bg-white/10">
          Firozabad
        </Link>
        <Link to="/chess-tournaments/shikohabad" className="rounded-full border border-white/20 px-3.5 py-1.5 text-zinc-200 hover:bg-white/10">
          Shikohabad
        </Link>
      </div>

      {/* Live Tournaments List */}
      <div className="mt-10 grid gap-5 md:grid-cols-2">
        {(tournaments.length > 0 ? tournaments : []).map((t) => (
          <div key={t.id} className="liquid-glass rounded-2xl p-6">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3.5 w-3.5 text-[#d4af37]" /> {t.startDateLabel}
              </span>
              <span className="font-mono-id uppercase text-emerald-300">{t.status.replace('_', ' ')}</span>
            </div>
            <h2 className="mt-2 font-display text-xl font-bold text-white">{t.title}</h2>
            <p className="mt-1 text-xs text-zinc-300">{t.formatSummary} • {t.venue}</p>
            <div className="mt-4 flex items-center justify-between">
              <span className="font-mono-id text-xs font-bold text-[#d4af37]">
                Prize Pool: ₹{t.prizePoolInr.toLocaleString('en-IN')}
              </span>
              <Link
                to={`/tournaments/${t.id}`}
                className="rounded-full bg-white px-4 py-1.5 text-xs font-bold text-black hover:bg-zinc-200"
              >
                View &amp; Register →
              </Link>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function LearnChessPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <SeoHead
        title="Learn Chess Online & Coaching for Beginners | Chess Knight Club"
        description="Learn chess rules, opening strategy, tactics, and endgame fundamentals with Chess Knight Club Academy in India."
        canonicalUrl="https://www.chessknightclub.in/learn-chess"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Learn Chess', url: 'https://www.chessknightclub.in/learn-chess' },
        ]}
      />
      <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <BookOpen className="h-4 w-4" />
        Chess Education
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Learn Chess: Structured Guide for Beginners
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-zinc-300">
        Whether you are learning piece movement for the first time or preparing for your first
        rated tournament, CKC Academy teaches practical calculation, tactical pattern recognition,
        and endgame mastery.
      </p>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        <div className="liquid-glass rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-white">1. Foundation &amp; Rules</h2>
          <p className="mt-2 text-xs text-zinc-300">
            Board notation, piece values, castling, en passant, stalemate vs. checkmate, and blunder prevention.
          </p>
        </div>
        <div className="liquid-glass rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-white">2. Tactics &amp; Calculation</h2>
          <p className="mt-2 text-xs text-zinc-300">
            Forks, pins, skewers, discovered attacks, and daily Lichess tactical puzzle drills.
          </p>
        </div>
        <div className="liquid-glass rounded-2xl p-6">
          <h2 className="font-display text-lg font-bold text-white">3. Endgames &amp; Clock Play</h2>
          <p className="mt-2 text-xs text-zinc-300">
            King-and-pawn opposition, basic rook endgames, and tournament time-control discipline.
          </p>
        </div>
      </div>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/chess-academy" className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black">
          <GraduationCap className="h-4 w-4" /> Explore CKC Academy Programs
        </Link>
        <Link to="/blog" className="rounded-full border border-white/25 px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/10">
          Read Chess Strategy Articles
        </Link>
      </div>
    </section>
  );
}

export function CkcIdInfoPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <SeoHead
        title="CKC Player ID — Official Registration & Verification | Chess Knight Club"
        description="Get your permanent CKC Player ID (CKC-2026-XXXXXX) to register for Chess Knight Club tournaments, track standings, and earn verified certificates."
        canonicalUrl="https://www.chessknightclub.in/ckc-id"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'CKC Player ID', url: 'https://www.chessknightclub.in/ckc-id' },
        ]}
      />
      <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <ShieldCheck className="h-4 w-4" />
        Official Digital Identity
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        CKC Player ID — One Permanent ID for Every Event
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-zinc-300">
        Every verified player at Chess Knight Club receives a permanent CKC Player ID
        (<span className="font-mono-id text-white">CKC-2026-XXXXXX</span>). Use your ID for rapid
        tournament registration, verified payment receipts, official rankings, and academy certificates.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a
          href={getAccountsUrl('/register')}
          className="rounded-full bg-white px-6 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
        >
          Register for CKC Player ID
        </a>
        <Link
          to="/membership"
          className="rounded-full border border-white/25 px-6 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
        >
          Verify an Existing CKC ID
        </Link>
      </div>
    </section>
  );
}

export function ResultsDirectoryPage() {
  return (
    <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <SeoHead
        title="Chess Tournament Results, Standings & Certificates | Chess Knight Club"
        description="View official Chess Knight Club tournament results, final Swiss standings, prize winners, and verify tournament certificates online."
        canonicalUrl="https://www.chessknightclub.in/results"
        breadcrumbs={[
          { name: 'Home', url: 'https://www.chessknightclub.in/' },
          { name: 'Results', url: 'https://www.chessknightclub.in/results' },
        ]}
      />
      <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <Trophy className="h-4 w-4" />
        Official Results &amp; Standings
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Tournament Results &amp; Rankings
      </h1>
      <p className="mt-3 text-sm text-zinc-300">
        Browse completed events, final Swiss standings, and official CKC player rankings.
      </p>
      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <Link to="/past-events" className="liquid-glass rounded-2xl p-6 hover:border-white/30">
          <Award className="h-6 w-6 text-[#d4af37]" />
          <h2 className="mt-3 font-display text-lg font-bold text-white">Past Events Archive</h2>
          <p className="mt-1 text-xs text-zinc-300">View completed tournaments and round-by-round results.</p>
        </Link>
        <Link to="/rankings" className="liquid-glass rounded-2xl p-6 hover:border-white/30">
          <Trophy className="h-6 w-6 text-[#d4af37]" />
          <h2 className="mt-3 font-display text-lg font-bold text-white">CKC Player Rankings</h2>
          <p className="mt-1 text-xs text-zinc-300">Check official club leaderboard and FIDE-rated standings.</p>
        </Link>
      </div>
    </section>
  );
}
