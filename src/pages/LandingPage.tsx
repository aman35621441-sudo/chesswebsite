import {
  ArrowRight,
  Award,
  Calendar,
  Compass,
  GraduationCap,
  Handshake,
  Mail,
  ShieldCheck,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import { CkcLogo } from '../components/Logo';
import { ThemeToggle } from '../components/ThemeToggle';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { CLUB_INFO, MIND_MASTERS_SEASON_2 } from '../data/clubData';
import { getAccountsUrl, getPublicUrl } from '../lib/domains';

export function LandingPage() {
  const { siteConfig } = useSiteConfig();
  const publicHome = getPublicUrl('/');
  const publicTournaments = getPublicUrl('/tournaments');
  const publicAcademy = getPublicUrl('/academy');
  const publicSponsorship = getPublicUrl('/sponsorship');
  const publicContact = getPublicUrl('/contact');
  const publicTerms = getPublicUrl('/terms');
  const publicPrivacy = getPublicUrl('/privacy');
  const accountsRegister = getAccountsUrl('/register');
  const accountsLogin = getAccountsUrl('/login');

  return (
    <div className="min-h-screen bg-black text-white">
      {/* Lightweight Static Backdrop */}
      <div
        className="pointer-events-none fixed inset-0 z-0"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle at 18% 12%, rgba(212,175,55,0.12) 0%, transparent 42%), radial-gradient(circle at 82% 28%, rgba(255,255,255,0.06) 0%, transparent 45%)',
        }}
      />

      {/* Minimal Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-black/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-3">
            <CkcLogo size="md" />
            <div>
              <span className="font-display block text-sm font-bold tracking-tight text-white">
                {CLUB_INFO.name}
              </span>
              <span className="font-mono-id block text-[10px] uppercase tracking-[0.2em] text-[#d4af37]">
                Official Brand Portal
              </span>
            </div>
          </a>

          <nav className="hidden items-center gap-6 text-xs font-medium text-zinc-300 md:flex">
            <a href="#mission" className="hover:text-white">Mission</a>
            <a href="#featured" className="hover:text-white">Featured Event</a>
            <a href="#academy" className="hover:text-white">Academy</a>
            <a href="#partnerships" className="hover:text-white">Sponsorships</a>
            <a href="#contact" className="hover:text-white">Contact</a>
          </nav>

          <div className="flex items-center gap-2.5">
            <ThemeToggle compact />
            <a
              href={accountsLogin}
              className="rounded-lg border border-white/20 px-4 py-1.5 text-xs font-semibold text-zinc-200 transition hover:border-white/50 hover:text-white"
            >
              Player Login
            </a>
            <a
              href={publicHome}
              className="ckc-btn-sky inline-flex items-center gap-1.5 rounded-lg px-4 py-1.5 text-xs font-bold transition"
            >
              Main Website
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main id="top" className="relative z-10">
        {/* Hero */}
        <section className="mx-auto max-w-7xl px-4 pb-12 pt-6 sm:px-6 lg:px-8">
          <div className="ckc-hero-card rounded-[28px] px-6 py-10 sm:px-10 sm:py-14 lg:px-12">
            <div className="grid items-center gap-10 lg:grid-cols-12">
              <div className="lg:col-span-7">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-200">
                  <span className="h-2 w-2 rounded-full bg-sky-400" />
                  Chess Knight Club • Est. India
                </div>
                <h1 className="mt-5 font-display text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                  Precision Competitive Chess,{' '}
                  <span className="ckc-sky-gradient-text">
                    Built for Champions.
                  </span>
                </h1>
                <p className="mt-5 max-w-2xl text-base leading-relaxed text-zinc-300 sm:text-lg">
                  {CLUB_INFO.name} (CKC) unites transparent tournament operations, structured
                  coaching programs, and permanent digital CKC Player IDs into one disciplined
                  chess ecosystem.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                  <a
                    href={publicHome}
                    className="ckc-btn-sky inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold transition"
                  >
                    Visit Main Website
                    <ArrowRight className="h-4 w-4" />
                  </a>
                  <a
                    href={accountsRegister}
                    className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-6 py-3 text-sm font-bold text-white transition hover:bg-white/20"
                  >
                    <ShieldCheck className="h-4 w-4 text-sky-400" />
                    Join CKC &amp; Get Player ID
                  </a>
                </div>

                <div className="mt-10 grid grid-cols-3 gap-4 border-t border-white/12 pt-6">
                  <div>
                    <p className="font-mono-id text-xl font-bold text-white sm:text-2xl">
                      ₹{MIND_MASTERS_SEASON_2.publishedTotalPrizeSummaryInr.toLocaleString('en-IN')}+
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-400">Flagship Prize Pool</p>
                  </div>
                  <div>
                    <p className="font-mono-id text-xl font-bold text-white sm:text-2xl">CKC-2026</p>
                    <p className="mt-0.5 text-xs text-zinc-400">Official Player IDs</p>
                  </div>
                  <div>
                    <p className="font-mono-id text-xl font-bold text-white sm:text-2xl">4 Pillars</p>
                    <p className="mt-0.5 text-xs text-zinc-400">Events • Academy • ID • Community</p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5">
                <div className="overflow-hidden rounded-3xl border border-sky-400/20 bg-[#0b1f38]/90 p-3 shadow-2xl">
                  <img
                    src={siteConfig.images?.heroBannerUrl || '/images/hero-chessboard.jpg'}
                    alt="Chess Knight Club luxury tournament board"
                    width={800}
                    height={600}
                    fetchPriority="high"
                    className="aspect-[4/3] w-full rounded-2xl object-cover"
                  />
                  <div className="flex items-center justify-between px-3 py-3 text-xs text-zinc-300">
                    <span className="font-mono-id uppercase tracking-wider text-sky-300">
                      {MIND_MASTERS_SEASON_2.title}
                    </span>
                    <a href={publicTournaments} className="font-semibold text-white hover:underline">
                      View Details →
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Mission, Vision & About */}
        <section id="mission" className="border-t border-white/10 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl">
              <p className="font-mono-id text-[11px] font-semibold uppercase tracking-[0.22em] text-[#d4af37]">
                About Chess Knight Club
              </p>
              <h2 className="mt-2 font-display text-3xl font-bold text-white">
                Mission, Vision &amp; Competitive Standards
              </h2>
            </div>

            <div className="mt-8 grid gap-5 md:grid-cols-3">
              <div className="rounded-2xl border border-white/10 bg-zinc-950/70 p-6">
                <Compass className="h-6 w-6 text-[#d4af37]" />
                <h3 className="mt-4 font-display text-lg font-bold text-white">Our Mission</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Deliver fair, transparent, FIDE-inspired tournament operations, verifiable
                  player identities, and accessible academy coaching across India.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-zinc-950/70 p-6">
                <Sparkles className="h-6 w-6 text-[#d4af37]" />
                <h3 className="mt-4 font-display text-lg font-bold text-white">Our Vision</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Build a modern chess community where schools, clubs, coaches, and rated
                  competitors thrive under clear rules and structured progression.
                </p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-zinc-950/70 p-6">
                <Award className="h-6 w-6 text-[#d4af37]" />
                <h3 className="mt-4 font-display text-lg font-bold text-white">CKC Identity</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  Every verified member receives a permanent CKC Player ID linking tournament
                  entries, standings, certificates, and academy progress.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Featured Tournament & Academy */}
        <section id="featured" className="border-t border-white/10 py-16">
          <div className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-2 lg:px-8">
            <div className="rounded-3xl border border-[#d4af37]/30 bg-gradient-to-br from-zinc-900/90 to-black p-8">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
                <Trophy className="h-4 w-4" />
                Featured Tournament
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                {MIND_MASTERS_SEASON_2.title}
              </h3>
              <p className="mt-2 text-sm text-zinc-300">
                {MIND_MASTERS_SEASON_2.formatSummary} • {MIND_MASTERS_SEASON_2.startDateLabel}
              </p>
              <div className="mt-5 flex flex-wrap gap-3 text-xs text-zinc-300">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1">
                  <Calendar className="h-3.5 w-3.5 text-[#d4af37]" />
                  {MIND_MASTERS_SEASON_2.startDateLabel}
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 px-3 py-1">
                  Prize Pool: ₹{MIND_MASTERS_SEASON_2.publishedTotalPrizeSummaryInr.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href={publicTournaments}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
                >
                  Explore Tournaments
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
                <a
                  href={accountsRegister}
                  className="rounded-full border border-white/25 px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                >
                  Register as Player
                </a>
              </div>
            </div>

            <div id="academy" className="rounded-3xl border border-white/15 bg-zinc-950/90 p-8">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                <GraduationCap className="h-4 w-4 text-[#d4af37]" />
                CKC Academy
              </div>
              <h3 className="mt-3 font-display text-2xl font-bold text-white">
                Structured Chess Coaching &amp; Batches
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                From Beginner Foundation programs to Intermediate Tactical &amp; Endgame mastery,
                learn with curated curriculum, live classes, puzzles, and verified CKC certificates.
              </p>
              <div className="mt-6">
                <a
                  href={publicAcademy}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                >
                  Explore Academy Programs
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Community, Sponsorship & Contact */}
        <section id="partnerships" className="border-t border-white/10 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-6 md:grid-cols-2">
              <div className="rounded-3xl border border-white/10 bg-zinc-950/75 p-8">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#d4af37]">
                  <Handshake className="h-4 w-4" />
                  Sponsorship &amp; Institutional Partnerships
                </div>
                <h3 className="mt-3 font-display text-2xl font-bold text-white">
                  Partner With Chess Knight Club
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-300">
                  We collaborate with schools, colleges, corporates, and title sponsors to host
                  disciplined, high-visibility chess championships and campus programs.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <a
                    href={publicSponsorship}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200"
                  >
                    Sponsorship Decks &amp; Tiers
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                  <a
                    href={getPublicUrl('/community')}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-5 py-2.5 text-xs font-semibold text-white hover:bg-white/10"
                  >
                    <Users className="h-3.5 w-3.5" />
                    Community
                  </a>
                </div>
              </div>

              <div id="contact" className="rounded-3xl border border-white/10 bg-zinc-950/75 p-8">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-zinc-300">
                  <Mail className="h-4 w-4 text-[#d4af37]" />
                  Direct Contact
                </div>
                <h3 className="mt-3 font-display text-2xl font-bold text-white">
                  Connect With Our Team
                </h3>
                <div className="mt-4 space-y-2 text-sm text-zinc-300">
                  <p>
                    <span className="text-zinc-400">Business &amp; Partnerships:</span>{' '}
                    <a href={`mailto:${CLUB_INFO.emails.business}`} className="font-semibold text-white hover:underline">
                      {CLUB_INFO.emails.business}
                    </a>
                  </p>
                  <p>
                    <span className="text-zinc-400">Player Support:</span>{' '}
                    <a href={`mailto:${CLUB_INFO.emails.general}`} className="font-semibold text-white hover:underline">
                      {CLUB_INFO.emails.general}
                    </a>
                  </p>
                </div>
                <div className="mt-6">
                  <a
                    href={publicContact}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-5 py-2.5 text-xs font-bold text-white hover:bg-white/20"
                  >
                    Open Contact Form
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-white/10 py-8 text-xs text-zinc-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <p>© {new Date().getFullYear()} {CLUB_INFO.name}. All rights reserved.</p>
          <div className="flex flex-wrap items-center gap-5">
            <a href={publicHome} className="hover:text-white">Main Website</a>
            <a href={accountsLogin} className="hover:text-white">Player Portal</a>
            <a href={publicTerms} className="hover:text-white">Terms</a>
            <a href={publicPrivacy} className="hover:text-white">Privacy</a>
          </div>
        </div>
      </footer>
    </div>
  );
}
