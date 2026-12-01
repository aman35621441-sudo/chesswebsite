import { useEffect, useState } from 'react';
import { Link, useOutletContext } from 'react-router-dom';
import {
  Calendar,
  CheckCircle2,
  Crown,
  GraduationCap,
  Handshake,
  HelpCircle,
  Image as ImageIcon,
  Newspaper,
  Shield,
  Trophy,
  Users,
} from 'lucide-react';
import { ckcService } from '../services/ckcService';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { CLUB_INFO } from '../data/clubData';
import { getAccountsUrl } from '../lib/domains';
import { ManagedTournament } from '../types/ckc';
import type { MainLayoutContext } from '../types/layoutContext';
import { TeamSection } from '../components/TeamSection';
import { AnnouncementsSection } from '../components/AnnouncementsSection';

export function PastEventsPage() {
  const [tournaments, setTournaments] = useState<ManagedTournament[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void ckcService
      .getPublicTournaments()
      .then((list) => {
        setTournaments(list.filter((t) => t.status === 'completed'));
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <p className="font-mono-id text-[11px] font-semibold uppercase tracking-[0.22em] text-[#d4af37]">
        Tournament Archive
      </p>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Past Events &amp; Official Results
      </h1>
      <p className="mt-2 max-w-2xl text-sm text-zinc-300">
        Completed Chess Knight Club championships, standings, and certified winners.
      </p>

      {loading ? (
        <div className="mt-8 grid gap-4 md:grid-cols-2">
          <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
          <div className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
        </div>
      ) : tournaments.length === 0 ? (
        <div className="liquid-glass mt-8 rounded-2xl p-8 text-center">
          <Trophy className="mx-auto h-8 w-8 text-[#d4af37]" />
          <p className="mt-3 text-sm font-semibold text-white">
            No archived tournaments yet — Season 2 is currently featured!
          </p>
          <Link
            to="/tournaments"
            className="mt-4 inline-block rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-zinc-200"
          >
            View Upcoming Tournaments
          </Link>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {tournaments.map((t) => (
            <div key={t.id} className="liquid-glass rounded-2xl p-6">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span>{t.startDateLabel}</span>
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300">
                  Completed
                </span>
              </div>
              <h2 className="mt-2 font-display text-xl font-bold text-white">{t.title}</h2>
              <p className="mt-1 text-xs text-zinc-300">
                {t.formatSummary} • {t.venue}
              </p>
              <Link
                to={`/tournaments/${t.id}`}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-bold text-[#d4af37] hover:underline"
              >
                View Standings &amp; Results →
              </Link>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function CoachesPage() {
  return (
    <div className="py-6">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <p className="font-mono-id text-[11px] font-semibold uppercase tracking-[0.22em] text-[#d4af37]">
          Leadership &amp; Faculty
        </p>
        <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
          CKC Coaches, Arbiters &amp; Organizers
        </h1>
      </div>
      <TeamSection />
    </div>
  );
}

export function RankingsPage() {
  const [rows, setRows] = useState<
    Array<{
      rank: number;
      ckcPlayerId: string;
      fullName: string;
      district: string;
      state: string;
      fideRating: number | null;
    }>
  >([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const limit = 25;

  useEffect(() => {
    setLoading(true);
    void ckcService
      .getPublicRankings(page, limit)
      .then((res) => {
        setRows(res.rankings);
        setTotal(res.total);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [page]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono-id text-[11px] font-semibold uppercase tracking-[0.22em] text-[#d4af37]">
            Official Leaderboard
          </p>
          <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
            CKC Player Rankings
          </h1>
        </div>
        <a
          href={getAccountsUrl('/register')}
          className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-zinc-200"
        >
          Get Your CKC Player ID
        </a>
      </div>

      <div className="liquid-glass mt-8 overflow-hidden rounded-2xl">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 bg-white/[0.04] text-[11px] uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">#</th>
                <th className="px-4 py-3">Player</th>
                <th className="px-4 py-3">CKC ID</th>
                <th className="px-4 py-3">Region</th>
                <th className="px-4 py-3 text-right">FIDE Rating</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-400">
                    Loading rankings...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-zinc-400">
                    No ranked players found yet.
                  </td>
                </tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.ckcPlayerId || r.rank} className="hover:bg-white/[0.03]">
                    <td className="px-4 py-3 font-mono-id font-bold text-[#d4af37]">{r.rank}</td>
                    <td className="px-4 py-3 font-semibold text-white">{r.fullName}</td>
                    <td className="px-4 py-3 font-mono-id text-zinc-300">{r.ckcPlayerId}</td>
                    <td className="px-4 py-3 text-zinc-400">
                      {[r.district, r.state].filter(Boolean).join(', ') || 'India'}
                    </td>
                    <td className="px-4 py-3 text-right font-mono-id font-bold text-white">
                      {r.fideRating ?? 'Unrated'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-zinc-400">
          <span>
            Page {page} of {totalPages} ({total} players)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-white/20 px-3 py-1 text-white disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-white/20 px-3 py-1 text-white disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export function NewsPage() {
  return (
    <div className="py-6">
      <div className="mx-auto max-w-6xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
          <Newspaper className="h-4 w-4" />
          Club Dispatches
        </div>
        <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
          News, Articles &amp; Announcements
        </h1>
      </div>
      <AnnouncementsSection refreshKey={0} />
    </div>
  );
}

export function GalleryPage() {
  const { siteConfig } = useSiteConfig();
  const photos = [
    { src: siteConfig.images?.gallery1Url || '/images/hero-chessboard.jpg', title: 'Mind Masters Main Arena' },
    { src: siteConfig.images?.gallery2Url || '/images/tournament-showcase.jpg', title: 'Championship Match Play' },
    { src: siteConfig.images?.gallery3Url || '/images/academy-bright-board.jpg', title: 'Academy Coaching Sessions' },
    { src: siteConfig.images?.gallery4Url || '/images/white-studio-gold-chess.jpg', title: 'CKC Trophy & Gold Edition' },
    { src: siteConfig.images?.gallery5Url || '/images/about-bg.jpg', title: 'Strategic Endgames' },
    { src: siteConfig.images?.gallery6Url || '/images/hero-editorial-daylight.jpg', title: 'Editorial Chess Showcase' },
  ];

  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <ImageIcon className="h-4 w-4" />
        Visual Archive
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Chess Knight Club Gallery
      </h1>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {photos.map((p) => (
          <figure key={p.src} className="liquid-glass overflow-hidden rounded-2xl">
            <img
              src={p.src}
              alt={p.title}
              loading="lazy"
              decoding="async"
              className="aspect-[4/3] w-full object-cover transition duration-300 hover:scale-105"
            />
            <figcaption className="px-4 py-3 text-xs font-semibold text-zinc-200">
              {p.title}
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

export function CommunityPage() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <Users className="h-4 w-4" />
        CKC Community
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Play, Compete &amp; Grow Together
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-relaxed text-zinc-300">
        Chess Knight Club connects rated players, school teams, coaches, and chess enthusiasts
        across India through structured online and over-the-board events.
      </p>

      <div className="mt-8 grid gap-5 md:grid-cols-3">
        <div className="liquid-glass rounded-2xl p-6">
          <Crown className="h-6 w-6 text-[#d4af37]" />
          <h2 className="mt-3 font-display text-lg font-bold text-white">Official Player IDs</h2>
          <p className="mt-2 text-xs text-zinc-300">
            Verify any player or get your permanent CKC-2026 ID for unified tournament tracking.
          </p>
          <a
            href={getAccountsUrl('/register')}
            className="mt-4 inline-block text-xs font-bold text-[#d4af37] hover:underline"
          >
            Create Player Account →
          </a>
        </div>
        <div className="liquid-glass rounded-2xl p-6">
          <Calendar className="h-6 w-6 text-[#d4af37]" />
          <h2 className="mt-3 font-display text-lg font-bold text-white">Weekly &amp; Seasonal Events</h2>
          <p className="mt-2 text-xs text-zinc-300">
            Compete in Open, U-19, U-15, and Women categories with transparent Swiss pairings.
          </p>
          <Link to="/tournaments" className="mt-4 inline-block text-xs font-bold text-[#d4af37] hover:underline">
            Browse Tournaments →
          </Link>
        </div>
        <div className="liquid-glass rounded-2xl p-6">
          <GraduationCap className="h-6 w-6 text-[#d4af37]" />
          <h2 className="mt-3 font-display text-lg font-bold text-white">Academy &amp; Puzzles</h2>
          <p className="mt-2 text-xs text-zinc-300">
            Train with structured batches, Lichess daily puzzles, and live coach-led classes.
          </p>
          <Link to="/academy" className="mt-4 inline-block text-xs font-bold text-[#d4af37] hover:underline">
            Explore Academy →
          </Link>
        </div>
      </div>
    </section>
  );
}

export function SponsorshipPage() {
  const { siteConfig } = useOutletContext<MainLayoutContext>();
  return (
    <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <Handshake className="h-4 w-4" />
        Sponsorships &amp; Institutional Partnerships
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Partner With Chess Knight Club
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-zinc-300">
        Support competitive chess across schools, colleges, and open national championships with
        transparent branding, prize-pool sponsorships, and campus chess programs.
      </p>

      {siteConfig.sponsors.length > 0 && (
        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {siteConfig.sponsors.map((sp, i) => (
            <div key={`${sp.name}-${i}`} className="liquid-glass rounded-2xl p-5">
              <span className="font-mono-id rounded-full border border-[#d4af37]/40 bg-[#d4af37]/10 px-2.5 py-0.5 text-[10px] uppercase text-[#d4af37]">
                {sp.tier}
              </span>
              <h2 className="mt-2 font-display text-lg font-bold text-white">{sp.name}</h2>
              {sp.note && <p className="mt-1 text-xs text-zinc-300">{sp.note}</p>}
            </div>
          ))}
        </div>
      )}

      <div className="liquid-glass mt-8 rounded-2xl p-7">
        <h2 className="font-display text-xl font-bold text-white">Interested in Sponsoring?</h2>
        <p className="mt-2 text-xs text-zinc-300">
          Reach out directly to{' '}
          <a href={`mailto:${CLUB_INFO.emails.business}`} className="font-semibold text-white underline">
            {CLUB_INFO.emails.business}
          </a>{' '}
          or submit an inquiry on our contact page.
        </p>
        <Link
          to="/contact"
          className="mt-4 inline-block rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-zinc-200"
        >
          Contact Partnership Desk
        </Link>
      </div>
    </section>
  );
}

export function FaqPage() {
  const { siteConfig } = useOutletContext<MainLayoutContext>();
  return (
    <section className="mx-auto max-w-5xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <HelpCircle className="h-4 w-4" />
        Help Center
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white sm:text-4xl">
        Frequently Asked Questions
      </h1>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {siteConfig.faqs.map((faq) => (
          <div key={faq.id} className="liquid-glass rounded-2xl p-5">
            <h2 className="font-display text-sm font-bold text-white">{faq.question}</h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-300">{faq.answer}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

export function TermsPage() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <CheckCircle2 className="h-4 w-4" />
        Governance
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white">Terms &amp; Conditions</h1>
      <div className="liquid-glass mt-6 space-y-4 rounded-2xl p-6 text-sm leading-relaxed text-zinc-300">
        <p>
          All players participating in {CLUB_INFO.name} tournaments and academy batches agree to
          abide by fair-play standards, anti-cheating protocols, and official arbiter decisions.
        </p>
        <p>
          Entry fees are verified against official payment references. Refunds and category
          transfers are governed by the specific tournament prospectus published on our website.
        </p>
        <p>
          Official CKC Player IDs are permanent and non-transferable. Duplicate accounts or
          falsified identity records may result in suspension.
        </p>
      </div>
    </section>
  );
}

export function PrivacyPage() {
  return (
    <section className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-[#d4af37]">
        <Shield className="h-4 w-4" />
        Data Protection
      </div>
      <h1 className="mt-2 font-display text-3xl font-bold text-white">Privacy Policy</h1>
      <div className="liquid-glass mt-6 space-y-4 rounded-2xl p-6 text-sm leading-relaxed text-zinc-300">
        <p>
          {CLUB_INFO.name} collects only the information necessary to issue official CKC Player IDs,
          verify tournament eligibility, process entry payments, and deliver academy certificates.
        </p>
        <p>
          Sensitive identity details are hashed and protected using role-based access controls and
          row-level security. We never sell player personal data to third parties.
        </p>
        <p>
          For data inquiries or deletion requests, contact{' '}
          <a href={`mailto:${CLUB_INFO.emails.general}`} className="text-white underline">
            {CLUB_INFO.emails.general}
          </a>.
        </p>
      </div>
    </section>
  );
}
