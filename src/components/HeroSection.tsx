import React, { useEffect, useState } from 'react';
import { ArrowRight, BadgeCheck, Calendar, GraduationCap } from 'lucide-react';
import { DEFAULT_SITE_CMS_CONFIG } from '../data/cmsDefaults';
import { CLUB_INFO, MIND_MASTERS_SEASON_2 } from '../data/clubData';
import { AuthSession, SiteCmsConfig, TournamentDetails } from '../types/ckc';
import { CkcLogo } from './Logo';

interface HeroSectionProps {
  session: AuthSession | null;
  featuredTournament?: TournamentDetails;
  siteConfig?: SiteCmsConfig;
  onOpenTournamentRegister: (categoryId?: string, tournamentId?: string) => void;
  onOpenAuth: (mode: 'signin' | 'register') => void;
}

function getCountdownToEvent(targetIso: string) {
  const targetMs = new Date(`${targetIso}T09:00:00+05:30`).getTime();
  const diff = Math.max(0, targetMs - Date.now());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const mins = Math.floor((diff / (1000 * 60)) % 60);
  return {
    days: String(days).padStart(2, '0'),
    hours: String(hours).padStart(2, '0'),
    mins: String(mins).padStart(2, '0'),
  };
}

export const HeroSection: React.FC<HeroSectionProps> = ({
  session,
  featuredTournament = MIND_MASTERS_SEASON_2,
  siteConfig = DEFAULT_SITE_CMS_CONFIG,
  onOpenTournamentRegister,
  onOpenAuth,
}) => {
  const [countdown, setCountdown] = useState(() =>
    getCountdownToEvent(featuredTournament.startDateIso)
  );

  useEffect(() => {
    setCountdown(getCountdownToEvent(featuredTournament.startDateIso));
    const timer = window.setInterval(() => {
      setCountdown(getCountdownToEvent(featuredTournament.startDateIso));
    }, 60000);
    return () => window.clearInterval(timer);
  }, [featuredTournament.startDateIso]);

  return (
    <section id="home" className="relative bg-transparent">
      <div className="mx-auto max-w-7xl px-4 pb-10 pt-5 sm:px-6 lg:px-8">
        <div className="ckc-hero-card relative overflow-hidden rounded-[28px] px-6 py-10 sm:px-10 sm:py-14 lg:px-12">
          <div className="pointer-events-none absolute right-8 top-8 hidden select-none text-[120px] leading-none text-white/[0.04] lg:block">
            ♛
          </div>
          <div className="flex flex-col justify-between gap-10 lg:flex-row lg:items-center">
            {/* Left Hero Copy */}
            <div className="max-w-xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3.5 py-1.5 font-mono-id text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-200">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                <span>{siteConfig.hero.badgeText}</span>
              </div>

              <h1 className="mt-5 font-display text-3xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[3.4rem]">
                {siteConfig.hero.headlinePrefix}{' '}
                <span className="ckc-sky-gradient-text">
                  {siteConfig.hero.headlineHighlight}
                </span>{' '}
                {siteConfig.hero.headlineSuffix}
              </h1>
              <p className="mt-4 max-w-lg text-sm leading-relaxed text-zinc-300 sm:text-base">
                {siteConfig.hero.subtitle}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenTournamentRegister('open', featuredTournament.id)}
                  className="ckc-btn-sky inline-flex items-center gap-2 rounded-xl px-6 py-3.5 text-xs font-bold uppercase tracking-wider transition-all"
                >
                  {siteConfig.hero.primaryCtaLabel}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
                <a
                  href="#tournaments"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-3.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-white/20"
                >
                  {siteConfig.hero.secondaryCtaLabel}
                </a>
              </div>
            </div>

            {/* Right Interactive / Showcase Chessboard Card */}
            <div className="w-full max-w-md shrink-0">
              <div className="overflow-hidden rounded-3xl border border-sky-400/20 bg-[#0b1f38]/90 p-4 shadow-2xl">
                <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-black/50">
                  <img
                    src={siteConfig.images?.heroBannerUrl || siteConfig.hero.bannerImageUrl || '/images/hero-chessboard.jpg'}
                    alt="Chess Knight Club featured chessboard in studio light"
                    className="aspect-[16/9] w-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs">
                    <span className="font-display font-bold text-white">
                      {featuredTournament.title}
                      {featuredTournament.seasonLabel
                        ? ` • ${featuredTournament.seasonLabel}`
                        : ''}
                    </span>
                    {siteConfig.hero.showCountdown && (
                      <span className="font-mono-id rounded-md border border-white/20 bg-black/60 px-2.5 py-1 text-[11px] text-white backdrop-blur-md">
                        {countdown.days}d {countdown.hours}h {countdown.mins}m
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-b border-white/12 pb-3.5">
                  <div className="flex items-center gap-3">
                    <CkcLogo size="md" />
                    <div>
                      <p className="font-display text-sm font-bold text-white">
                        {siteConfig.branding.clubName}
                      </p>
                      <p className="font-mono-id text-[10px] uppercase tracking-wider text-zinc-400">
                        {siteConfig.branding.tagline}
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-sky-400/30 bg-sky-500/15 px-2.5 py-0.5 font-mono-id text-[10px] text-sky-300">
                    {session ? 'Verified' : 'Format'}
                  </span>
                </div>

                <div className="mt-3.5 space-y-2.5 text-xs">
                  <div className="rounded-xl border border-white/12 bg-white/[0.04] p-3">
                    <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        <BadgeCheck className="h-3.5 w-3.5 text-sky-400" />
                        CKC Player ID
                      </span>
                      <span className="text-zinc-200">
                        {session ? 'Active' : 'Specimen'}
                      </span>
                    </div>
                  <p className="font-mono-id mt-1 text-sm font-bold text-white">
                    {session ? session.user.ckcPlayerId : CLUB_INFO.playerIdExample}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1">
                  <a
                    href="#player-id"
                    className="text-xs font-semibold text-zinc-200 hover:text-white hover:underline"
                  >
                    Inspect ID Format →
                  </a>
                  {!session && (
                    <button
                      type="button"
                      onClick={() => onOpenAuth('register')}
                      className="text-xs font-semibold text-white underline underline-offset-4"
                    >
                      Register / Sign In
                    </button>
                  )}
                </div>
              </div>
              <div className="mt-3 flex justify-center">
                <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-1 text-[11px] font-medium text-zinc-200">
                  <span className="font-bold text-white">Play</span> • Compete • Learn • Conquer
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

      {/* 3 Floating Glass Info Tabs */}
      <div className="relative z-10 mx-auto -mt-8 max-w-6xl px-4 pb-10 sm:px-6 lg:px-8">
        <div className="grid gap-4 md:grid-cols-3">
          <a
            href="#tournaments"
            className="liquid-glass flex items-center justify-between gap-3 rounded-2xl px-5 py-4 transition-all hover:-translate-y-0.5 hover:border-white/35"
          >
            <div className="flex items-center gap-3">
              <Calendar className="h-4 w-4 shrink-0 text-white" />
              <span className="font-display text-xs font-semibold text-white sm:text-sm">
                {featuredTournament.seasonLabel || featuredTournament.title} •{' '}
                {featuredTournament.startDateLabel}
              </span>
            </div>
            <span className="font-mono-id text-[11px] font-semibold text-zinc-300">
              ₹{featuredTournament.publishedTotalPrizeSummaryInr.toLocaleString('en-IN')}*
            </span>
          </a>

          <a
            href="#player-id"
            className="liquid-glass flex items-center justify-between gap-3 rounded-2xl px-5 py-4 transition-all hover:-translate-y-0.5 hover:border-white/35"
          >
            <div className="flex items-center gap-3">
              <BadgeCheck className="h-4 w-4 shrink-0 text-white" />
              <span className="font-display text-xs font-semibold text-white sm:text-sm">
                Permanent CKC Player IDs
              </span>
            </div>
            <span className="font-mono-id text-[11px] font-semibold text-zinc-300">
              Active
            </span>
          </a>

          <a
            href="#academy"
            className="liquid-glass flex items-center justify-between gap-3 rounded-2xl px-5 py-4 transition-all hover:-translate-y-0.5 hover:border-white/35"
          >
            <div className="flex items-center gap-3">
              <GraduationCap className="h-4 w-4 shrink-0 text-white" />
              <span className="font-display text-xs font-semibold text-white sm:text-sm">
                4-Week Beginner Academy
              </span>
            </div>
            <span className="font-mono-id text-[11px] font-semibold text-zinc-300">
              12 Sessions
            </span>
          </a>
        </div>
      </div>
    </section>
  );
};
