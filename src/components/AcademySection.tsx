import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  GraduationCap,
  Handshake,
  School,
  Video,
} from 'lucide-react';
import { CKC_ACADEMY_PROGRAM } from '../data/clubData';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { InquiryCategory } from '../types/ckc';

interface AcademySectionProps {
  onSelectInquiryShortcut: (category: InquiryCategory, prefillNote: string) => void;
}

export const AcademySection: React.FC<AcademySectionProps> = ({
  onSelectInquiryShortcut,
}) => {
  const { siteConfig } = useSiteConfig();
  const [activeWeek, setActiveWeek] = useState<number>(1);
  const selectedModule =
    CKC_ACADEMY_PROGRAM.modules.find((m) => m.week === activeWeek) ??
    CKC_ACADEMY_PROGRAM.modules[0];

  return (
    <section
      id="academy"
      className="border-t border-white/10 bg-transparent py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="text-center">
          <p className="font-mono-id text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-400">
            CKC Academy
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-white sm:text-4xl">
            Lessons Online —{' '}
            <span className="text-zinc-300">4-Week Beginner Concept</span>
          </h2>
        </div>

        <div className="liquid-glass mt-10 grid items-center gap-8 rounded-2xl p-6 shadow-2xl sm:p-10 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <div className="liquid-glass-subtle overflow-hidden rounded-xl p-1.5">
              <img
                src={siteConfig.images?.academyBannerUrl || '/images/academy-bg.jpg'}
                alt="Chess clock and pieces on study table"
                loading="lazy"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src =
                    '/images/academy-bright-board.jpg';
                }}
                className="aspect-[16/10] w-full rounded-lg object-cover"
              />
            </div>
          </div>

          <div className="lg:col-span-7">
            <p className="text-sm leading-relaxed text-zinc-200 sm:text-base">
              {CKC_ACADEMY_PROGRAM.summary}
            </p>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="liquid-glass-subtle rounded-lg p-3">
                <p className="font-mono-id text-[10px] uppercase text-zinc-400">
                  Duration
                </p>
                <p className="mt-1 font-display text-lg font-bold text-white">
                  {CKC_ACADEMY_PROGRAM.durationWeeks} Weeks
                </p>
              </div>
              <div className="rounded-lg border border-white/30 bg-white/10 p-3 backdrop-blur-md">
                <p className="font-mono-id text-[10px] uppercase text-zinc-200">
                  Sessions
                </p>
                <p className="mt-1 font-display text-lg font-bold text-white">
                  {CKC_ACADEMY_PROGRAM.totalSessions} Live
                </p>
              </div>
              <div className="liquid-glass-subtle rounded-lg p-3">
                <p className="font-mono-id text-[10px] uppercase text-zinc-400">
                  Cadence
                </p>
                <p className="mt-1 font-display text-lg font-bold text-white">
                  {CKC_ACADEMY_PROGRAM.sessionsPerWeek}x / Week
                </p>
              </div>
              <div className="liquid-glass-subtle rounded-lg p-3">
                <p className="font-mono-id text-[10px] uppercase text-zinc-400">
                  Length
                </p>
                <p className="mt-1 font-display text-base font-bold text-white">
                  {CKC_ACADEMY_PROGRAM.sessionDurationMinutes}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() =>
                  onSelectInquiryShortcut(
                    'CKC Academy Waitlist',
                    'I would like to join the waitlist for the 4-week (12-session) CKC Beginner Foundation Program once batch dates are confirmed.'
                  )
                }
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold text-black shadow-[0_0_24px_rgba(255,255,255,0.2)] transition-colors hover:bg-zinc-200"
              >
                Join Academy Waitlist
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-300">
                <CalendarClock className="h-4 w-4 text-white" />
                {CKC_ACADEMY_PROGRAM.batchDateStatus}
              </span>
            </div>
          </div>
        </div>

        {/* Interactive 4-Week Syllabus + Institutional Partnerships Grid */}
        <div className="mt-8 grid gap-6 lg:grid-cols-12">
          {/* Syllabus Explorer */}
          <div className="liquid-glass rounded-2xl p-6 lg:col-span-6">
            <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-white" />
                <h3 className="font-display text-lg font-bold text-white">
                  4-Week Syllabus Preview
                </h3>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-zinc-200">
                <Video className="h-3.5 w-3.5 text-white" />
                Live Online
              </span>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {CKC_ACADEMY_PROGRAM.modules.map((mod) => {
                const isActive = mod.week === activeWeek;
                return (
                  <button
                    key={mod.week}
                    type="button"
                    onClick={() => setActiveWeek(mod.week)}
                    className={`rounded-xl px-3 py-2 text-left text-xs font-semibold transition-colors ${
                      isActive
                        ? 'bg-white text-black'
                        : 'border border-white/15 bg-white/[0.05] text-zinc-300 hover:border-white/40 hover:text-white'
                    }`}
                  >
                    <span className="block font-mono-id text-[10px] opacity-80">
                      Week 0{mod.week}
                    </span>
                    <span className="block truncate">{mod.sessionsCount} Sessions</span>
                  </button>
                );
              })}
            </div>

            <div className="liquid-glass-subtle mt-4 rounded-xl p-4">
              <p className="font-mono-id text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Week 0{selectedModule.week}
              </p>
              <h4 className="mt-1 font-display text-base font-bold text-white">
                {selectedModule.title}
              </h4>
              <ul className="mt-3 space-y-2">
                {selectedModule.topics.map((topic) => (
                  <li
                    key={topic}
                    className="flex items-start gap-2 text-xs leading-relaxed text-zinc-200"
                  >
                    <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" />
                    <span>{topic}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Institutional Partnerships */}
          <div className="liquid-glass rounded-2xl p-6 lg:col-span-6">
            <div className="border-b border-white/10 pb-4">
              <p className="font-mono-id text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                Collaborations &amp; Sponsorships
              </p>
              <h3 className="mt-1 font-display text-lg font-bold text-white">
                Schools, Colleges &amp; Event Sponsors
              </h3>
            </div>

            <div className="mt-4 space-y-3">
              <div className="liquid-glass-subtle flex flex-col justify-between gap-2 rounded-xl p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <School className="h-4 w-4 text-white" />
                    <h4 className="font-display text-sm font-bold text-white">
                      School Chess Programs
                    </h4>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Youth participation blocks (U13 / U15 / U19) &amp; beginner drives.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSelectInquiryShortcut(
                      'School / College Partnership',
                      'We represent a school interested in collaborating with Chess Knight Club on student coaching or Mind Masters youth participation.'
                    )
                  }
                  className="shrink-0 rounded-full border border-white/25 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-white/50 hover:bg-white/15"
                >
                  Inquire
                </button>
              </div>

              <div className="liquid-glass-subtle flex flex-col justify-between gap-2 rounded-xl p-4 sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-white" />
                    <h4 className="font-display text-sm font-bold text-white">
                      College &amp; University Collaborations
                    </h4>
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Inter-collegiate tournaments &amp; campus venue partnerships.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSelectInquiryShortcut(
                      'School / College Partnership',
                      'We represent a college/university interested in hosting or partnering on Chess Knight Club events.'
                    )
                  }
                  className="shrink-0 rounded-full border border-white/25 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:border-white/50 hover:bg-white/15"
                >
                  Inquire
                </button>
              </div>

              <div className="flex flex-col justify-between gap-2 rounded-xl border border-white/25 bg-white/10 p-4 backdrop-blur-md sm:flex-row sm:items-center">
                <div>
                  <div className="flex items-center gap-2">
                    <Handshake className="h-4 w-4 text-white" />
                    <h4 className="font-display text-sm font-bold text-white">
                      Mind Masters S2 Sponsorships
                    </h4>
                  </div>
                  <p className="mt-1 text-xs text-zinc-200">
                    Prize backing, medals, or category sponsorship for 3 Jan 2027.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSelectInquiryShortcut(
                      'Sponsorship',
                      'We would like to discuss sponsorship opportunities for Chess Knight Club and Mind Masters Open Season 2.'
                    )
                  }
                  className="shrink-0 rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-zinc-200"
                >
                  Sponsor Inquiry
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
