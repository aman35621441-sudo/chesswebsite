import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Award,
  BookOpen,
  Calendar,
  Clock,
  Download,
  Globe,
  IndianRupee,
  Mail,
  MessageSquare,
  Plus,
  Receipt,
  ShieldCheck,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AdminOverviewResponse } from '../../types/ckc';

interface AdminDashboardOverviewProps {
  overview: AdminOverviewResponse;
  canAccess: (permission: string) => boolean;
  onNavigateTab: (tabId: string) => void;
  onQuickAddPlayer: () => void;
  onQuickCreateAnnouncement: () => void;
  onQuickAddExpense: () => void;
  onQuickAddStaff: () => void;
  onExportCsv: () => void;
}

function buildSplinePath(points: Array<{ x: number; y: number }>) {
  if (points.length === 0) return { line: '', area: '' };
  if (points.length === 1) {
    const p = points[0];
    return {
      line: `M ${p.x} ${p.y}`,
      area: `M ${p.x} 180 L ${p.x} ${p.y} L ${p.x} 180 Z`,
    };
  }
  let line = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const cx = (p0.x + p1.x) / 2;
    line += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  const first = points[0];
  const last = points[points.length - 1];
  const area = `${line} L ${last.x} 180 L ${first.x} 180 Z`;
  return { line, area };
}

export const AdminDashboardOverview: React.FC<AdminDashboardOverviewProps> = ({
  overview,
  canAccess,
  onNavigateTab,
  onQuickAddPlayer,
  onQuickCreateAnnouncement,
  onQuickAddExpense,
  onQuickAddStaff,
  onExportCsv,
}) => {
  const { session } = useAuth();
  const { metrics, registrationChart, categoryBreakdown } = overview;

  const [chartMode, setChartMode] = useState<'revenue' | 'registrations'>('revenue');
  const [mixWindow, setMixWindow] = useState<'7d' | '14d'>('14d');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [feedTab, setFeedTab] = useState<'transactions' | 'players' | 'activity'>('transactions');

  const firstName = useMemo(() => {
    const raw = session?.user.fullName || session?.user.username || 'Admin';
    return raw.trim().split(/\s+/)[0] || 'Admin';
  }, [session?.user.fullName, session?.user.username]);

  const todayLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        weekday: 'long',
        month: 'long',
        day: '2-digit',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  const shortDateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
      }).format(new Date()),
    []
  );

  const totalRegs = Math.max(1, metrics.totalTournamentRegistrations);
  const confirmRatePct = Math.round((metrics.confirmedRegistrations / totalRegs) * 100);
  const totalFeePool = Math.max(1, metrics.verifiedRevenueInr + metrics.pendingRevenueInr);
  const collectionRatePct = Math.round((metrics.verifiedRevenueInr / totalFeePool) * 100);

  const kpiCards = [
    {
      label: 'Total Revenue',
      value: `₹${metrics.verifiedRevenueInr.toLocaleString('en-IN')}`,
      trend: `${collectionRatePct}%`,
      footer: `₹${metrics.pendingRevenueInr.toLocaleString('en-IN')} pending collection`,
      icon: IndianRupee,
      iconBg: 'bg-[#F3EEFF] text-[#6D4AFF]',
      target: 'finance',
      allowed: canAccess('finance'),
    },
    {
      label: 'Registered Players',
      value: metrics.totalRegisteredPlayers.toLocaleString('en-IN'),
      trend: `${metrics.totalWebsiteUsers} total`,
      footer: `${metrics.totalWebsiteUsers.toLocaleString('en-IN')} total portal accounts`,
      icon: Users,
      iconBg: 'bg-[#EFF8FF] text-[#0EA5E9]',
      target: 'players',
      allowed: canAccess('players'),
    },
    {
      label: 'Tournament Entries',
      value: metrics.totalTournamentRegistrations.toLocaleString('en-IN'),
      trend: `${confirmRatePct}%`,
      footer: `${metrics.confirmedRegistrations.toLocaleString('en-IN')} confirmed entries`,
      icon: Trophy,
      iconBg: 'bg-[#ECFDF3] text-[#12B76A]',
      target: 'registrations',
      allowed: canAccess('registrations'),
    },
    {
      label: 'Net Balance',
      value: `₹${metrics.netBalanceInr.toLocaleString('en-IN')}`,
      trend: `₹${metrics.totalExpensesInr.toLocaleString('en-IN')} exp`,
      footer: 'Collected revenue minus expenses',
      icon: TrendingUp,
      iconBg: 'bg-[#FFFAEB] text-[#F59E0B]',
      target: 'finance',
      allowed: canAccess('finance'),
    },
  ];

  const chartSeries = useMemo(() => {
    const slice = registrationChart.slice(-12);
    const values = slice.map((d) =>
      chartMode === 'revenue' ? d.collectedInr + d.pendingInr : d.registrations
    );
    const maxVal = Math.max(1, ...values);
    const width = 620;
    const height = 180;
    const padX = 18;
    const padTop = 22;
    const padBottom = 16;
    const usableW = width - padX * 2;
    const usableH = height - padTop - padBottom;

    const coords = slice.map((item, idx) => {
      const val = chartMode === 'revenue' ? item.collectedInr + item.pendingInr : item.registrations;
      const x =
        slice.length <= 1 ? width / 2 : padX + (idx / (slice.length - 1)) * usableW;
      const y = height - padBottom - (val / maxVal) * usableH;
      return { x, y, val, item };
    });

    const { line, area } = buildSplinePath(coords);
    return { coords, line, area, maxVal };
  }, [registrationChart, chartMode]);

  const activePointIndex =
    hoveredIdx !== null && chartSeries.coords[hoveredIdx]
      ? hoveredIdx
      : Math.max(0, chartSeries.coords.length - 1);
  const activePoint = chartSeries.coords[activePointIndex];

  const mixMetrics = useMemo(() => {
    const windowDays = mixWindow === '7d' ? registrationChart.slice(-7) : registrationChart;
    const windowRegs = windowDays.reduce((acc, d) => acc + d.registrations, 0);
    const windowCollected = windowDays.reduce((acc, d) => acc + d.collectedInr, 0);
    const windowPending = windowDays.reduce((acc, d) => acc + d.pendingInr, 0);
    const totalMoney = Math.max(1, windowCollected + windowPending);
    const paidPct = Math.round((windowCollected / totalMoney) * 100);
    const pendingPct = Math.max(0, 100 - paidPct);
    const waitlistPct = Math.min(
      100,
      Math.round((metrics.totalWaitlist / Math.max(1, metrics.totalRegisteredPlayers)) * 100)
    );
    return [
      {
        label: 'Paid Verified',
        pct: paidPct,
        pillClass: 'bg-[#6D4AFF] text-white',
        barClass: 'bg-[#6D4AFF]',
        dotClass: 'border-[#6D4AFF]',
        sub: `${windowRegs} entries`,
      },
      {
        label: 'Pending Pay',
        pct: pendingPct,
        pillClass: 'bg-[#0EA5E9] text-white',
        barClass: 'bg-[#0EA5E9]',
        dotClass: 'border-[#0EA5E9]',
        sub: `₹${windowPending.toLocaleString('en-IN')}`,
      },
      {
        label: 'Academy Waitlist',
        pct: waitlistPct,
        pillClass: 'bg-[#F59E0B] text-white',
        barClass: 'bg-[#F59E0B]',
        dotClass: 'border-[#F59E0B]',
        sub: `${metrics.totalWaitlist} players`,
      },
    ];
  }, [mixWindow, registrationChart, metrics.totalWaitlist, metrics.totalRegisteredPlayers]);

  const maxCategoryTotal = Math.max(1, ...categoryBreakdown.map((c) => c.total));

  const quickActions = [
    { label: 'Create Tournament', icon: Trophy, onClick: () => onNavigateTab('tournaments'), visible: canAccess('tournaments') },
    { label: 'Add Player', icon: UserPlus, onClick: onQuickAddPlayer, visible: canAccess('players') },
    { label: 'Announcement', icon: Plus, onClick: onQuickCreateAnnouncement, visible: canAccess('announcements') },
    { label: 'Send Email', icon: Mail, onClick: () => onNavigateTab('email_center'), visible: canAccess('announcements') },
    { label: 'Add Expense', icon: Receipt, onClick: onQuickAddExpense, visible: canAccess('finance') },
    { label: 'Add Staff', icon: ShieldCheck, onClick: onQuickAddStaff, visible: canAccess('team') },
    { label: 'Edit Website', icon: Globe, onClick: () => onNavigateTab('cms'), visible: canAccess('cms') },
  ].filter((a) => a.visible);

  return (
    <div className="mx-auto max-w-[1440px] space-y-6">
      {/* Greeting + Action Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#667085]">{todayLabel}</p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#101828] sm:text-[28px]">
              Welcome Back, {firstName}!
            </h1>
            <span className="rounded-full bg-[#F3EEFF] px-2.5 py-0.5 text-[11px] font-semibold capitalize text-[#6D4AFF]">
              {session?.user.role === 'admin' ? 'Administrator' : 'Staff Workspace'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-2 rounded-xl border border-[#EAECF0] bg-white px-3.5 py-2 text-xs font-medium text-[#475467] shadow-2xs">
            <Calendar className="h-3.5 w-3.5 text-[#6D4AFF]" />
            <span>Live data as of {shortDateLabel}</span>
          </div>
          {(canAccess('registrations') || canAccess('reports')) && (
            <button
              type="button"
              onClick={onExportCsv}
              className="inline-flex items-center gap-2 rounded-xl bg-[#6D4AFF] px-4 py-2 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-[#5B35F5]"
            >
              <Download className="h-3.5 w-3.5" />
              Export Data
            </button>
          )}
        </div>
      </div>

      {/* 4-Column Salesly KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="flex flex-col justify-between rounded-2xl border border-[#EAECF0] bg-white shadow-[0_1px_3px_rgba(16,24,40,0.04)] transition-shadow hover:shadow-md"
            >
              <div className="p-4">
                <div className="flex items-start gap-3">
                  <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${card.iconBg}`}>
                    <Icon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#667085]">{card.label}</p>
                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <p className="font-display text-2xl font-bold text-[#101828]">{card.value}</p>
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[11px] font-semibold text-[#027A48]">
                        ↗ {card.trend}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <button
                type="button"
                disabled={!card.allowed}
                onClick={() => card.allowed && onNavigateTab(card.target)}
                className="flex w-full items-center justify-between border-t border-[#F2F4F7] px-4 py-2.5 text-left text-xs font-medium text-[#667085] transition-colors hover:bg-[#F9FAFB] hover:text-[#101828] disabled:cursor-default disabled:hover:bg-transparent"
              >
                <span className="truncate">{card.footer}</span>
                {card.allowed && <ArrowRight className="h-3.5 w-3.5 shrink-0 text-[#98A2B3]" />}
              </button>
            </div>
          );
        })}
      </div>

      {/* Secondary Operational Pills & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white px-4 py-3 shadow-[0_1px_3px_rgba(16,24,40,0.04)]">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FFFAEB] px-3 py-1 font-semibold text-[#B54708]">
            <Clock className="h-3.5 w-3.5" />
            {metrics.pendingRegistrations} Pending Payments
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F3EEFF] px-3 py-1 font-semibold text-[#6D4AFF]">
            <Award className="h-3.5 w-3.5" />
            {metrics.upcomingTournamentsCount} Active Tournaments
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EFF8FF] px-3 py-1 font-semibold text-[#026AA2]">
            <BookOpen className="h-3.5 w-3.5" />
            {metrics.activeCoursesCount} Academy Courses
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F2F4F7] px-3 py-1 font-semibold text-[#344054]">
            <MessageSquare className="h-3.5 w-3.5" />
            {metrics.totalInquiries} Inquiries
          </span>
        </div>

        {quickActions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1.5 text-[11px] font-semibold text-[#344054] transition-colors hover:border-[#6D4AFF]/40 hover:bg-[#F3EEFF] hover:text-[#6D4AFF]"
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{act.label}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Analytics Row: Smooth Area Spline Chart (8 cols) + Stem Mix Card (4 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] lg:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#101828]">
                {chartMode === 'revenue' ? 'Revenue Analytics' : 'Registration Analytics'}
              </h2>
              <p className="text-xs text-[#667085]">
                {chartMode === 'revenue'
                  ? `Collected ₹${metrics.verifiedRevenueInr.toLocaleString('en-IN')} • Pending ₹${metrics.pendingRevenueInr.toLocaleString('en-IN')}`
                  : 'Daily tournament entries across the last 12 days'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <div className="inline-flex rounded-xl bg-[#F2F4F7] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setChartMode('revenue')}
                  className={`rounded-lg px-3 py-1 transition-colors ${
                    chartMode === 'revenue' ? 'bg-white text-[#101828] shadow-2xs' : 'text-[#667085]'
                  }`}
                >
                  Revenue
                </button>
                <button
                  type="button"
                  onClick={() => setChartMode('registrations')}
                  className={`rounded-lg px-3 py-1 transition-colors ${
                    chartMode === 'registrations' ? 'bg-white text-[#101828] shadow-2xs' : 'text-[#667085]'
                  }`}
                >
                  Entries
                </button>
              </div>
              <span className="hidden items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3 py-1.5 text-xs font-medium text-[#475467] sm:inline-flex">
                <Calendar className="h-3.5 w-3.5 text-[#667085]" />
                {shortDateLabel}
              </span>
            </div>
          </div>

          <div className="relative mt-4">
            <svg viewBox="0 0 620 190" className="h-52 w-full overflow-visible">
              <defs>
                <linearGradient id="ckcPurpleArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6D4AFF" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#6D4AFF" stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {[35, 80, 125, 170].map((y) => (
                <line
                  key={y}
                  x1="12"
                  y1={y}
                  x2="608"
                  y2={y}
                  stroke="#F2F4F7"
                  strokeDasharray="4 4"
                />
              ))}

              {chartSeries.area && <path d={chartSeries.area} fill="url(#ckcPurpleArea)" />}
              {chartSeries.line && (
                <path
                  d={chartSeries.line}
                  fill="none"
                  stroke="#6D4AFF"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
              )}

              {chartSeries.coords.map((pt, idx) => {
                const isActive = idx === activePointIndex;
                return (
                  <g
                    key={pt.item.dateLabel}
                    className="cursor-pointer"
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onMouseLeave={() => setHoveredIdx(null)}
                  >
                    <circle cx={pt.x} cy={pt.y} r="14" fill="transparent" />
                    {isActive && (
                      <>
                        <line
                          x1={pt.x}
                          y1={pt.y}
                          x2={pt.x}
                          y2={175}
                          stroke="#6D4AFF"
                          strokeOpacity="0.25"
                          strokeDasharray="3 3"
                        />
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r="5"
                          fill="#FFFFFF"
                          stroke="#6D4AFF"
                          strokeWidth="2.5"
                        />
                      </>
                    )}
                  </g>
                );
              })}
            </svg>

            {activePoint && (
              <div
                className="pointer-events-none absolute top-2 rounded-xl border border-[#EAECF0] bg-white px-3 py-1.5 shadow-lg"
                style={{
                  left: `min(calc(${(activePoint.x / 620) * 100}% - 40px), calc(100% - 140px))`,
                }}
              >
                <p className="font-display text-xs font-bold text-[#6D4AFF]">
                  {chartMode === 'revenue'
                    ? `₹${activePoint.val.toLocaleString('en-IN')}`
                    : `${activePoint.val} entries`}
                </p>
                <p className="text-[10px] text-[#667085]">{activePoint.item.dateLabel}</p>
              </div>
            )}

            <div className="mt-1 flex justify-between px-2 text-[11px] font-medium text-[#98A2B3]">
              {chartSeries.coords
                .filter((_, idx) => idx % 2 === 0 || idx === chartSeries.coords.length - 1)
                .map((pt) => (
                  <span key={pt.item.dateLabel}>{pt.item.dateLabel}</span>
                ))}
            </div>
          </div>
        </div>

        {/* Right Card: Payment & Channel Mix (Traffic card style) */}
        <div className="flex flex-col justify-between rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] lg:col-span-4">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-[#101828]">Payment Mix</h2>
              <div className="inline-flex rounded-xl bg-[#F2F4F7] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setMixWindow('7d')}
                  className={`rounded-lg px-3 py-1 transition-colors ${
                    mixWindow === '7d' ? 'bg-white text-[#101828] shadow-2xs' : 'text-[#667085]'
                  }`}
                >
                  Week
                </button>
                <button
                  type="button"
                  onClick={() => setMixWindow('14d')}
                  className={`rounded-lg px-3 py-1 transition-colors ${
                    mixWindow === '14d' ? 'bg-white text-[#101828] shadow-2xs' : 'text-[#667085]'
                  }`}
                >
                  14 Days
                </button>
              </div>
            </div>

            <div className="mt-6 grid h-48 grid-cols-3 items-end gap-3 border-b border-[#F2F4F7] pb-3">
              {mixMetrics.map((m) => {
                const heightPct = Math.max(24, Math.min(100, m.pct));
                return (
                  <div key={m.label} className="flex h-full flex-col items-center justify-end">
                    <span className={`mb-2 rounded-full px-2.5 py-0.5 text-[11px] font-bold shadow-2xs ${m.pillClass}`}>
                      {m.pct}%
                    </span>
                    <div
                      style={{ height: `${heightPct}%` }}
                      className="flex flex-col items-center justify-between"
                    >
                      <span className={`h-2.5 w-2.5 rounded-full border-2 bg-white ${m.dotClass}`} />
                      <div className="h-full w-0.5 bg-[#EAECF0]" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2">
            {mixMetrics.map((m) => (
              <div key={m.label} className="text-center">
                <div className={`mx-auto mb-1.5 h-2 w-full rounded-full ${m.barClass}`} />
                <p className="truncate text-[11px] font-semibold text-[#344054]">{m.label}</p>
                <p className="truncate text-[10px] text-[#667085]">{m.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Live Table Feed (7 cols) + Category Progress Bars (5 cols) */}
      <div className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-[#F2F4F7] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setFeedTab('transactions')}
                className={`rounded-lg px-3 py-1 transition-colors ${
                  feedTab === 'transactions' ? 'bg-white text-[#101828] shadow-2xs' : 'text-[#667085]'
                }`}
              >
                Recent Transactions
              </button>
              <button
                type="button"
                onClick={() => setFeedTab('players')}
                className={`rounded-lg px-3 py-1 transition-colors ${
                  feedTab === 'players' ? 'bg-white text-[#101828] shadow-2xs' : 'text-[#667085]'
                }`}
              >
                New Players
              </button>
              <button
                type="button"
                onClick={() => setFeedTab('activity')}
                className={`rounded-lg px-3 py-1 transition-colors ${
                  feedTab === 'activity' ? 'bg-white text-[#101828] shadow-2xs' : 'text-[#667085]'
                }`}
              >
                Activity Log
              </button>
            </div>

            {feedTab === 'transactions' && canAccess('registrations') && (
              <button
                type="button"
                onClick={() => onNavigateTab('registrations')}
                className="rounded-xl border border-[#EAECF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                View All →
              </button>
            )}
            {feedTab === 'players' && canAccess('players') && (
              <button
                type="button"
                onClick={() => onNavigateTab('players')}
                className="rounded-xl border border-[#EAECF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                All Players →
              </button>
            )}
            {feedTab === 'activity' && canAccess('audit_logs') && (
              <button
                type="button"
                onClick={() => onNavigateTab('audit_logs')}
                className="rounded-xl border border-[#EAECF0] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                Audit Logs →
              </button>
            )}
          </div>

          <div className="mt-4 overflow-x-auto">
            {feedTab === 'transactions' && (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F2F4F7] text-[11px] font-semibold text-[#667085]">
                    <th className="pb-2.5">Player</th>
                    <th className="pb-2.5">Category</th>
                    <th className="pb-2.5">Status</th>
                    <th className="pb-2.5">Gateway</th>
                    <th className="pb-2.5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F2F4F7]">
                  {overview.recentTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[#667085]">
                        No ledger transactions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    overview.recentTransactions.slice(0, 5).map((tx) => {
                      const paid = tx.status === 'paid_verified';
                      return (
                        <tr key={tx.id} className="hover:bg-[#F9FAFB]">
                          <td className="py-3 font-semibold text-[#101828]">{tx.player_name}</td>
                          <td className="py-3 text-[#475467]">{tx.category_name}</td>
                          <td className="py-3">
                            <span
                              className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${
                                paid
                                  ? 'bg-[#ECFDF3] text-[#027A48]'
                                  : 'bg-[#FFFAEB] text-[#B54708]'
                              }`}
                            >
                              {paid ? 'Paid Verified' : tx.status}
                            </span>
                          </td>
                          <td className="py-3 font-mono-id text-[11px] uppercase text-[#667085]">
                            {String(tx.gateway ?? 'offline')}
                          </td>
                          <td className="py-3 text-right font-mono-id font-bold text-[#101828]">
                            ₹{Number(tx.amount_inr ?? 0).toLocaleString('en-IN')}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}

            {feedTab === 'players' && (
              <div className="space-y-2.5">
                {overview.recentlyRegisteredPlayers.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#667085]">No registered players yet.</p>
                ) : (
                  overview.recentlyRegisteredPlayers.slice(0, 5).map((p) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#F2F4F7] bg-[#F9FAFB] p-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#101828]">{p.fullName}</p>
                        <p className="truncate text-[11px] text-[#667085]">
                          {p.district && p.state ? `${p.district}, ${p.state}` : p.email}
                        </p>
                      </div>
                      <span className="font-mono-id shrink-0 rounded-full bg-[#F3EEFF] px-2.5 py-0.5 text-[11px] font-semibold text-[#6D4AFF]">
                        {p.ckcPlayerId}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}

            {feedTab === 'activity' && (
              <div className="space-y-2.5">
                {overview.recentAdminActivity.length === 0 ? (
                  <p className="py-6 text-center text-xs text-[#667085]">
                    No audit events yet. Actions are automatically logged here.
                  </p>
                ) : (
                  overview.recentAdminActivity.slice(0, 5).map((log) => (
                    <div
                      key={log.id}
                      className="rounded-xl border border-[#F2F4F7] bg-[#F9FAFB] p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#101828]">{log.actor_name}</span>
                        <span className="font-mono-id rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#6D4AFF] shadow-2xs">
                          {log.action}
                        </span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[11px] text-[#475467]">{log.summary}</p>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>

        {/* Category Progress Breakdown (Product Sales card style) */}
        <div className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-[0_1px_3px_rgba(16,24,40,0.04)] lg:col-span-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#101828]">
                Category Breakdown
              </h2>
              <p className="text-xs text-[#667085]">Entries &amp; verified collections</p>
            </div>
            <span className="inline-flex items-center gap-1 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1 text-[11px] font-medium text-[#475467]">
              <Activity className="h-3.5 w-3.5 text-[#6D4AFF]" />
              Live
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {categoryBreakdown.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#667085]">No category entries yet.</p>
            ) : (
              categoryBreakdown.map((cat) => {
                const widthPct =
                  cat.total === 0 ? 4 : Math.max(10, Math.round((cat.total / maxCategoryTotal) * 100));
                const catSharePct = Math.round((cat.total / totalRegs) * 100);
                return (
                  <div key={cat.categoryId} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#101828]">{cat.categoryName}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono-id font-bold text-[#101828]">
                          {cat.total ?? 0} entries
                        </span>
                        <span className="rounded-full bg-[#ECFDF3] px-2 py-0.5 text-[10px] font-semibold text-[#027A48]">
                          ↗ {catSharePct}%
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#F3EEFF]">
                        <div
                          style={{ width: `${widthPct}%` }}
                          className="h-full rounded-full bg-[#6D4AFF] transition-all"
                        />
                      </div>
                      <span className="w-20 text-right font-mono-id text-[11px] font-medium text-[#667085]">
                        ₹{Number(cat.collectedInr ?? 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
