import React from 'react';
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  CheckCircle2,
  Clock,
  CreditCard,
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
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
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
  const { metrics, registrationChart, categoryBreakdown } = overview;

  const maxDailyRegs = Math.max(
    1,
    ...registrationChart.map((d) => d.registrations)
  );
  const maxDailyRev = Math.max(
    1,
    ...registrationChart.map((d) => d.collectedInr + d.pendingInr)
  );
  const maxCategoryTotal = Math.max(
    1,
    ...categoryBreakdown.map((c) => c.total)
  );

  const kpiCards = [
    {
      label: 'Total Registered Players',
      value: metrics.totalRegisteredPlayers.toLocaleString('en-IN'),
      icon: Users,
      sub: 'Role: Player accounts',
    },
    {
      label: 'Total Website Users',
      value: metrics.totalWebsiteUsers.toLocaleString('en-IN'),
      icon: UserCheck,
      sub: 'Players + Staff panels',
    },
    {
      label: 'Tournament Registrations',
      value: metrics.totalTournamentRegistrations.toLocaleString('en-IN'),
      icon: Trophy,
      sub: 'All tournament entries',
    },
    {
      label: 'Confirmed Registrations',
      value: metrics.confirmedRegistrations.toLocaleString('en-IN'),
      icon: CheckCircle2,
      sub: 'Verified payment status',
      tone: 'text-emerald-300',
    },
    {
      label: 'Pending Registrations',
      value: metrics.pendingRegistrations.toLocaleString('en-IN'),
      icon: Clock,
      sub: 'Awaiting payment',
      tone: 'text-amber-300',
    },
    {
      label: 'Pending Payments',
      value: `₹${metrics.pendingRevenueInr.toLocaleString('en-IN')}`,
      icon: CreditCard,
      sub: 'Uncollected entry fees',
      tone: 'text-amber-300',
    },
    {
      label: 'Total Collected Revenue',
      value: `₹${metrics.verifiedRevenueInr.toLocaleString('en-IN')}`,
      icon: IndianRupee,
      sub: 'Server-verified ledger',
      tone: 'text-emerald-300',
    },
    {
      label: 'Total Expenses',
      value: `₹${metrics.totalExpensesInr.toLocaleString('en-IN')}`,
      icon: Receipt,
      sub: 'Verified club & event vouchers',
    },
    {
      label: 'Net Balance',
      value: `₹${metrics.netBalanceInr.toLocaleString('en-IN')}`,
      icon: TrendingUp,
      sub: 'Collected minus expenses',
      tone: 'text-white',
    },
    {
      label: 'Upcoming Tournaments',
      value: String(metrics.upcomingTournamentsCount),
      icon: Award,
      sub: 'Mind Masters Season 2',
    },
    {
      label: 'Active Courses',
      value: String(metrics.activeCoursesCount),
      icon: BookOpen,
      sub: `${metrics.totalWaitlist} on Academy waitlist`,
    },
    {
      label: 'Contact Messages',
      value: metrics.totalInquiries.toLocaleString('en-IN'),
      icon: MessageSquare,
      sub: 'Direct database inbox',
    },
  ];

  const quickActions = [
    {
      label: 'Create Tournament',
      icon: Trophy,
      onClick: () => onNavigateTab('tournaments'),
      visible: canAccess('tournaments'),
    },
    {
      label: 'Add Player',
      icon: UserPlus,
      onClick: onQuickAddPlayer,
      visible: canAccess('players'),
    },
    {
      label: 'Create Announcement',
      icon: Plus,
      onClick: onQuickCreateAnnouncement,
      visible: canAccess('announcements'),
    },
    {
      label: 'Send Email',
      icon: Mail,
      onClick: () => onNavigateTab('email_center'),
      visible: canAccess('announcements'),
    },
    {
      label: 'Add Expense',
      icon: Receipt,
      onClick: onQuickAddExpense,
      visible: canAccess('finance'),
    },
    {
      label: 'Add Staff',
      icon: ShieldCheck,
      onClick: onQuickAddStaff,
      visible: canAccess('team'),
    },
    {
      label: 'Export Data',
      icon: Download,
      onClick: onExportCsv,
      visible: canAccess('registrations') || canAccess('reports'),
    },
    {
      label: 'Edit Website',
      icon: Globe,
      onClick: () => onNavigateTab('cms'),
      visible: canAccess('cms'),
    },
  ].filter((a) => a.visible);

  return (
    <div className="space-y-6">
      {/* Live Quick Actions */}
      {quickActions.length > 0 && (
        <div className="liquid-glass rounded-2xl p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-mono-id text-[10px] font-semibold uppercase tracking-[0.2em] text-zinc-400">
              Quick Actions
            </p>
            <span className="font-mono-id text-[10px] text-zinc-400">
              Engine: {overview.storageEngine}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className="liquid-glass-subtle flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-xs font-semibold text-white transition-all hover:border-white/45 hover:bg-white/15"
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-white" />
                  <span className="truncate">{act.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Real-Database KPI Grid */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="liquid-glass rounded-2xl p-4">
              <div className="flex items-start justify-between gap-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
                  {card.label}
                </p>
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-white/[0.06] text-white">
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <p
                className={`mt-2 font-display text-2xl font-bold ${
                  card.tone ?? 'text-white'
                }`}
              >
                {card.value}
              </p>
              <p className="mt-1 text-[11px] text-zinc-400">{card.sub}</p>
            </div>
          );
        })}
      </div>

      {/* Real Database Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Registration Chart (Last 14 Days) */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Registration Trend (14 Days)
              </h3>
              <p className="text-[11px] text-zinc-400">
                Daily entries from live registrations table
              </p>
            </div>
            <BarChart3 className="h-4 w-4 text-zinc-300" />
          </div>
          <div className="mt-5 flex h-36 items-end gap-1.5 border-b border-white/10 pb-2">
            {registrationChart.map((point) => {
              const pct = Math.max(
                6,
                Math.round((point.registrations / maxDailyRegs) * 100)
              );
              return (
                <div
                  key={point.dateLabel}
                  title={`${point.dateLabel}: ${point.registrations} registration(s)`}
                  className="group flex flex-1 flex-col items-center justify-end gap-1"
                >
                  <span className="font-mono-id text-[9px] text-zinc-400 opacity-0 transition-opacity group-hover:opacity-100">
                    {point.registrations}
                  </span>
                  <div
                    style={{ height: `${point.registrations === 0 ? 4 : pct}%` }}
                    className={`w-full rounded-t-md transition-all ${
                      point.registrations > 0
                        ? 'bg-white shadow-[0_0_12px_rgba(255,255,255,0.25)]'
                        : 'bg-white/10'
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex justify-between font-mono-id text-[9px] text-zinc-500">
            <span>{registrationChart[0]?.dateLabel}</span>
            <span>{registrationChart[registrationChart.length - 1]?.dateLabel}</span>
          </div>
        </div>

        {/* Revenue Chart (Collected vs Pending INR) */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Revenue Trend (Collected vs Pending)
              </h3>
              <p className="text-[11px] text-zinc-400">
                Server-verified ₹{Number(metrics.verifiedRevenueInr ?? 0).toLocaleString('en-IN')} /
                Pending ₹{Number(metrics.pendingRevenueInr ?? 0).toLocaleString('en-IN')}
              </p>
            </div>
            <IndianRupee className="h-4 w-4 text-zinc-300" />
          </div>
          <div className="mt-5 flex h-36 items-end gap-1.5 border-b border-white/10 pb-2">
            {registrationChart.map((point) => {
              const collectedPct = Math.round((point.collectedInr / maxDailyRev) * 100);
              const pendingPct = Math.round((point.pendingInr / maxDailyRev) * 100);
              return (
                <div
                  key={point.dateLabel}
                  title={`${point.dateLabel}: Collected ₹${point.collectedInr}, Pending ₹${point.pendingInr}`}
                  className="flex flex-1 flex-col items-center justify-end gap-0.5"
                >
                  {point.pendingInr > 0 && (
                    <div
                      style={{ height: `${Math.max(4, pendingPct)}%` }}
                      className="w-full rounded-t-sm bg-zinc-400/75"
                    />
                  )}
                  <div
                    style={{
                      height: `${
                        point.collectedInr > 0
                          ? Math.max(4, collectedPct)
                          : point.pendingInr > 0
                            ? 0
                            : 4
                      }%`,
                    }}
                    className={`w-full rounded-t-sm ${
                      point.collectedInr > 0 ? 'bg-white' : 'bg-white/10'
                    }`}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[10px] text-zinc-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-white" /> Collected
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-xs bg-zinc-400/75" /> Pending
            </span>
          </div>
        </div>

        {/* Category-wise Registration Breakdown */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-white">
                Category-Wise Registrations
              </h3>
              <p className="text-[11px] text-zinc-400">
                Mind Masters Season 2 categories
              </p>
            </div>
            <Trophy className="h-4 w-4 text-zinc-300" />
          </div>
          <div className="mt-4 space-y-3">
            {categoryBreakdown.map((cat) => {
              const widthPct =
                cat.total === 0 ? 0 : Math.max(8, Math.round((cat.total / maxCategoryTotal) * 100));
              return (
                <div key={cat.categoryId}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-white">{cat.categoryName}</span>
                    <span className="font-mono-id text-[11px] text-zinc-300">
                      {cat.total ?? 0} entries • ₹{Number(cat.collectedInr ?? 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      style={{ width: `${widthPct}%` }}
                      className="h-full rounded-full bg-white transition-all"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3 Live Feeds: Recently Registered Players, Recent Transactions, Recent Admin Activity */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Recently Registered Players */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white">
              Recently Registered Players
            </h3>
            {canAccess('players') && (
              <button
                type="button"
                onClick={() => onNavigateTab('players')}
                className="text-xs font-semibold text-zinc-300 hover:text-white hover:underline"
              >
                View All →
              </button>
            )}
          </div>
          <div className="mt-3 space-y-2.5">
            {overview.recentlyRegisteredPlayers.length === 0 ? (
              <p className="text-xs text-zinc-400">No registered players yet.</p>
            ) : (
              overview.recentlyRegisteredPlayers.slice(0, 5).map((p) => (
                <div
                  key={p.id}
                  className="liquid-glass-subtle flex items-center justify-between gap-2 rounded-xl p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">{p.fullName}</p>
                    <p className="truncate text-[11px] text-zinc-400">
                      {p.district && p.state ? `${p.district}, ${p.state}` : p.email}
                    </p>
                  </div>
                  <span className="font-mono-id shrink-0 rounded-full border border-white/15 bg-black/40 px-2 py-0.5 text-[10px] text-zinc-200">
                    {p.ckcPlayerId}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Transactions */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-white">
              Recent Transactions
            </h3>
            {canAccess('registrations') && (
              <button
                type="button"
                onClick={() => onNavigateTab('registrations')}
                className="text-xs font-semibold text-zinc-300 hover:text-white hover:underline"
              >
                Registrations →
              </button>
            )}
          </div>
          <div className="mt-3 space-y-2.5">
            {overview.recentTransactions.length === 0 ? (
              <p className="text-xs text-zinc-400">No ledger transactions recorded yet.</p>
            ) : (
              overview.recentTransactions.slice(0, 5).map((tx) => (
                <div
                  key={tx.id}
                  className="liquid-glass-subtle flex items-center justify-between gap-2 rounded-xl p-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-white">
                      {tx.player_name}
                    </p>
                    <p className="truncate font-mono-id text-[10px] text-zinc-400">
                      {tx.category_name} • {String(tx.gateway ?? 'offline').toUpperCase()}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono-id font-bold text-white">
                      ₹{Number(tx.amount_inr ?? 0).toLocaleString('en-IN')}
                    </p>
                    <span
                      className={`font-mono-id text-[10px] ${
                        tx.status === 'paid_verified'
                          ? 'text-emerald-300'
                          : 'text-amber-300'
                      }`}
                    >
                      {tx.status}
                    </span>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Recent Admin Activity */}
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-1.5 font-display text-sm font-bold text-white">
              <Activity className="h-4 w-4 text-zinc-300" />
              Recent Admin Activity
            </h3>
            {canAccess('audit_logs') && (
              <button
                type="button"
                onClick={() => onNavigateTab('audit_logs')}
                className="text-xs font-semibold text-zinc-300 hover:text-white hover:underline"
              >
                Audit Logs →
              </button>
            )}
          </div>
          <div className="mt-3 space-y-2.5">
            {overview.recentAdminActivity.length === 0 ? (
              <p className="text-xs text-zinc-400">
                No audit events yet. Admin actions are automatically logged here.
              </p>
            ) : (
              overview.recentAdminActivity.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="liquid-glass-subtle rounded-xl p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-white">{log.actor_name}</span>
                    <span className="font-mono-id rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-zinc-200">
                      {log.action}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-[11px] text-zinc-300">
                    {log.summary}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
