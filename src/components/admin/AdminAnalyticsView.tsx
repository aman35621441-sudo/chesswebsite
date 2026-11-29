import React, { useMemo } from 'react';
import {
  BarChart3,
  IndianRupee,
  TrendingUp,
  Trophy,
  Users,
} from 'lucide-react';
import {
  AdminOverviewResponse,
  PlayerProfile,
} from '../../types/ckc';

interface AdminAnalyticsViewProps {
  overview: AdminOverviewResponse | null;
  players: PlayerProfile[];
}

export const AdminAnalyticsView: React.FC<AdminAnalyticsViewProps> = ({
  overview,
  players,
}) => {
  const m = overview?.metrics;

  const stateBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of players) {
      const st = (p.state || 'Unspecified').trim() || 'Unspecified';
      map.set(st, (map.get(st) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [players]);

  const maxRev = Math.max(
    1,
    m?.verifiedRevenueInr ?? 0,
    m?.pendingRevenueInr ?? 0,
    m?.totalExpensesInr ?? 0
  );

  const regTotal = Math.max(1, m?.totalTournamentRegistrations ?? 0);
  const confirmRate = Math.round(((m?.confirmedRegistrations ?? 0) / regTotal) * 100);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          Platform Analytics &amp; Conversion
        </h2>
        <p className="text-xs text-zinc-400">
          Real-time financial health, tournament category conversion, and geographic player reach.
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Verified Revenue</span>
            <IndianRupee className="h-4 w-4 text-emerald-400" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-white">
            ₹{(m?.verifiedRevenueInr ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">
            Net Balance: ₹{(m?.netBalanceInr ?? 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Registration Conversion</span>
            <TrendingUp className="h-4 w-4 text-[#d4af37]" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-white">{confirmRate}%</p>
          <p className="mt-1 text-[11px] text-zinc-400">
            {m?.confirmedRegistrations ?? 0} confirmed / {m?.totalTournamentRegistrations ?? 0} total
          </p>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Registered Players</span>
            <Users className="h-4 w-4 text-sky-400" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-white">
            {m?.totalRegisteredPlayers ?? players.length}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">Official CKC Player IDs</p>
        </div>

        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Active Courses &amp; Events</span>
            <Trophy className="h-4 w-4 text-[#d4af37]" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-white">
            {(m?.upcomingTournamentsCount ?? 0) + (m?.activeCoursesCount ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-zinc-400">
            {m?.upcomingTournamentsCount ?? 0} events • {m?.activeCoursesCount ?? 0} academy courses
          </p>
        </div>
      </div>

      {/* Revenue vs Expense Bars & Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="liquid-glass rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-white">
            <BarChart3 className="h-4 w-4 text-[#d4af37]" />
            Revenue vs. Expenses
          </div>
          <div className="mt-5 space-y-4 text-xs">
            <div>
              <div className="flex justify-between text-zinc-300">
                <span>Verified Revenue</span>
                <span className="font-mono-id font-bold text-emerald-300">
                  ₹{(m?.verifiedRevenueInr ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-emerald-400"
                  style={{ width: `${Math.round(((m?.verifiedRevenueInr ?? 0) / maxRev) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-zinc-300">
                <span>Pending Payments</span>
                <span className="font-mono-id font-bold text-amber-300">
                  ₹{(m?.pendingRevenueInr ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-amber-400"
                  style={{ width: `${Math.round(((m?.pendingRevenueInr ?? 0) / maxRev) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-zinc-300">
                <span>Total Expenses</span>
                <span className="font-mono-id font-bold text-rose-300">
                  ₹{(m?.totalExpensesInr ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-rose-400"
                  style={{ width: `${Math.round(((m?.totalExpensesInr ?? 0) / maxRev) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="liquid-glass rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-white">
            Tournament Category Breakdown
          </h3>
          {!overview?.categoryBreakdown?.length ? (
            <p className="mt-4 text-xs text-zinc-400">No category registrations recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              {overview.categoryBreakdown.map((cat) => (
                <div key={cat.categoryId} className="liquid-glass-subtle rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-white">{cat.categoryName}</span>
                    <span className="font-mono-id text-zinc-300">{cat.total} entries</span>
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-zinc-400">
                    <span>Collected: ₹{cat.collectedInr.toLocaleString('en-IN')}</span>
                    <span>Pending: {cat.pending} • Expected: ₹{cat.expectedInr.toLocaleString('en-IN')}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Geographic Player Distribution */}
      <div className="liquid-glass rounded-2xl p-5">
        <h3 className="font-display text-sm font-bold text-white">
          Top States by Registered Players
        </h3>
        {stateBreakdown.length === 0 ? (
          <p className="mt-4 text-xs text-zinc-400">No player state data available yet.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stateBreakdown.map(([stateName, count]) => (
              <div key={stateName} className="liquid-glass-subtle flex items-center justify-between rounded-xl p-3.5 text-xs">
                <span className="font-semibold text-white">{stateName}</span>
                <span className="font-mono-id rounded-full bg-white/10 px-2.5 py-0.5 font-bold text-[#d4af37]">
                  {count}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
