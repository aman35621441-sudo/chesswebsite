import React from 'react';
import {
  Compass,
  Fingerprint,
  GraduationCap,
  Layers,
  Scale,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { DEFAULT_SITE_CMS_CONFIG } from '../data/cmsDefaults';
import { PHASE_2_MODULES } from '../data/clubData';
import type { SiteCmsConfig } from '../types/ckc';

interface AboutSectionProps {
  siteConfig?: SiteCmsConfig;
}

const BLOB_CARDS = [
  {
    blobClass: 'blob-frame-1',
    imgSrc: '/images/tournament-showcase.jpg',
    fallbackSrc: '/images/hero-chessboard.jpg',
    title: 'Discover Competitive Chess',
    body: 'Experience structured 4-day over-the-board play in Mind Masters Open Season 2 with clear entry fees and published prize rules.',
  },
  {
    blobClass: 'blob-frame-2',
    imgSrc: '/images/academy-bg.jpg',
    fallbackSrc: '/images/academy-bright-board.jpg',
    title: 'Develop Skills and Confidence',
    body: 'Build board vision and practical understanding through our 4-week, 12-session beginner live online academy concept.',
  },
  {
    blobClass: 'blob-frame-3',
    imgSrc: '/images/playerid-bg.jpg',
    fallbackSrc: '/images/hero-bg.jpg',
    title: 'Put Your Skills to the Test',
    body: 'Progress with one permanent CKC Player ID (CKC-2026-000001 format) connecting tournaments, recognition, and coaching records.',
  },
];

const FOUR_PILLARS = [
  { icon: Trophy, label: 'Mind Masters S2' },
  { icon: GraduationCap, label: '4-Week Academy' },
  { icon: Fingerprint, label: 'Permanent Player ID' },
  { icon: ShieldCheck, label: 'Transparent Rules' },
];

export const AboutSection: React.FC<AboutSectionProps> = ({
  siteConfig = DEFAULT_SITE_CMS_CONFIG,
}) => {
  return (
    <div id="about">
      {/* 1. Transparent Frosted Glass Showcase Band */}
      <section className="relative overflow-hidden bg-transparent py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="editorial-taupe-frame relative px-6 py-10 shadow-[0_24px_70px_rgba(0,0,0,0.65)] sm:px-12 sm:py-14">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1/3 top-4 hidden text-2xl text-white/30 sm:block"
            >
              ♙
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-10 top-1/3 hidden text-2xl text-white/25 sm:block"
            >
              ♟
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 right-14 hidden text-3xl text-white/30 sm:block"
            >
              ♖
            </span>

            <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-12">
              {/* Left Studio Image */}
              <div className="lg:col-span-5">
                <div className="liquid-glass-subtle overflow-hidden rounded-2xl p-2.5 shadow-2xl">
                  <img
                    src={siteConfig.images?.aboutImageUrl || '/images/hero-chessboard.jpg'}
                    alt="Chessboard and pieces in studio lighting"
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src =
                        '/images/tournament-showcase.jpg';
                    }}
                    className="aspect-square w-full rounded-xl object-cover"
                  />
                </div>
              </div>

              {/* Right Editorial Story & Architecture */}
              <div className="text-white lg:col-span-7">
                <p className="font-mono-id text-[11px] font-bold uppercase tracking-[0.22em] text-[#0284c7]">
                  {siteConfig.about.eyebrow}
                </p>
                <h2 className="mt-1 font-display text-3xl font-extrabold tracking-tight text-white sm:text-4xl">
                  We Are <span className="ckc-sky-gradient-text">{siteConfig.about.title}</span>
                </h2>
                <p className="mt-4 text-sm leading-relaxed text-zinc-200 sm:text-base">
                  {siteConfig.about.leadParagraph}
                </p>
                <p className="mt-3 text-xs leading-relaxed text-zinc-400 sm:text-sm">
                  {siteConfig.about.secondaryParagraph}
                </p>

                <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  {PHASE_2_MODULES.map((mod) => (
                    <div
                      key={mod.title}
                      className="liquid-glass-subtle rounded-xl p-3.5"
                    >
                      <p className="text-xs font-bold text-white">{mod.title}</p>
                      <p className="mt-1 text-[11px] leading-snug text-zinc-400">
                        {mod.description}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="mt-6">
                  <a
                    href="#tournaments"
                    className="inline-flex items-center justify-center rounded-full border border-white/25 bg-white/[0.08] px-6 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:bg-white hover:text-black"
                  >
                    {siteConfig.about.ctaLabel}
                  </a>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Transparent Monochrome Glass 3-Column Organic Feature Band */}
      <section className="bg-transparent py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Discover. <span className="text-zinc-400">Develop.</span> Compete.
            </h2>
          </div>

          <div className="mt-12 grid gap-8 md:grid-cols-3">
            {BLOB_CARDS.map((card, idx) => {
              const dynamicSrc =
                idx === 0
                  ? siteConfig.images?.aboutCard1Url || card.imgSrc
                  : idx === 1
                    ? siteConfig.images?.aboutCard2Url || card.imgSrc
                    : siteConfig.images?.aboutCard3Url || card.imgSrc;
              return (
              <article
                key={card.title}
                className="liquid-glass rounded-2xl p-6 text-center transition-all hover:-translate-y-1 hover:border-white/30 md:text-left"
              >
                <div className="mx-auto mb-6 h-44 w-48 overflow-hidden border border-white/20 bg-black/40 shadow-xl md:mx-0">
                  <img
                    src={dynamicSrc}
                    alt={card.title}
                    loading="lazy"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = card.fallbackSrc;
                    }}
                    className={`h-full w-full object-cover ${card.blobClass}`}
                  />
                </div>
                <h3 className="font-display text-lg font-bold text-white">
                  {card.title}
                </h3>
                <p className="mt-2 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                  {card.body}
                </p>
              </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* 3. Transparent Frosted 4-Icon Feature Strip */}
      <section className="border-y border-white/10 bg-black/25 py-14 backdrop-blur-xl">
        <div className="mx-auto max-w-5xl px-4 text-center sm:px-6 lg:px-8">
          <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Structured Club Pathways
          </h2>
          <div className="mt-10 grid grid-cols-2 gap-6 sm:grid-cols-4">
            {FOUR_PILLARS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.label} className="flex flex-col items-center">
                  <div className="liquid-glass flex h-12 w-12 items-center justify-center rounded-xl text-white">
                    <Icon className="h-6 w-6 stroke-[1.75]" />
                  </div>
                  <p className="mt-3 font-display text-xs font-semibold text-zinc-100 sm:text-sm">
                    {item.label}
                  </p>
                </div>
              );
            })}
          </div>
          <div className="mt-8">
            <a
              href="#contact"
              className="inline-flex items-center justify-center rounded-full border border-white/25 bg-white/[0.06] px-6 py-2.5 text-xs font-semibold text-white backdrop-blur-md transition-colors hover:border-white/50 hover:bg-white/15"
            >
              Connect With CKC
            </a>
          </div>
        </div>
      </section>

      {/* 4. Monochrome Transparent Split Bento Trio */}
      <section className="bg-transparent py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="liquid-glass grid overflow-hidden rounded-2xl shadow-2xl md:grid-cols-12">
            <a
              href="#tournaments"
              className="flex flex-col justify-between bg-white/[0.03] p-6 text-white transition-colors hover:bg-white/[0.08] md:col-span-3"
            >
              <div>
                <Scale className="h-6 w-6 text-white" />
                <h3 className="mt-4 font-display text-base font-bold">
                  Fair Play &amp; Clear Rules
                </h3>
                <p className="mt-1.5 text-xs text-zinc-400">
                  Published fees, prize tiers, and honest pending schedules.
                </p>
              </div>
              <span className="mt-5 font-mono-id text-[11px] uppercase tracking-wider text-zinc-200">
                Season 2 →
              </span>
            </a>

            <a
              href="#player-id"
              className="flex flex-col justify-between border-y border-white/10 bg-white/[0.06] p-6 text-white transition-colors hover:bg-white/[0.11] md:col-span-3 md:border-x md:border-y-0"
            >
              <div>
                <Compass className="h-6 w-6 text-white" />
                <h3 className="mt-4 font-display text-base font-bold">
                  CKC Player ID System
                </h3>
                <p className="mt-1.5 text-xs text-zinc-300">
                  Unified identity in the CKC-2026-000001 format.
                </p>
              </div>
              <span className="mt-5 font-mono-id text-[11px] font-semibold uppercase tracking-wider text-white">
                Inspect ID →
              </span>
            </a>

            <a
              href="#academy"
              className="flex flex-col justify-between bg-gradient-to-r from-white/15 via-white/10 to-white/[0.04] p-6 text-white transition-colors hover:from-white/20 hover:to-white/10 md:col-span-6"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div className="max-w-xs">
                  <Layers className="h-6 w-6 text-white" />
                  <h3 className="mt-4 font-display text-lg font-bold text-white">
                    Partnerships for Schools, Colleges &amp; Sponsors
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-300">
                    Collaborate with Chess Knight Club on student participation blocks,
                    campus events, or Mind Masters Season 2 sponsorships.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-white px-4 py-2.5 text-center text-xs font-bold text-black">
                  Partner With Us
                </span>
              </div>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
