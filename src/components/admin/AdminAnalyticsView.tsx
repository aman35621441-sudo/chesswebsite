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
        <h2 className="font-display text-2xl font-bold text-[#101828]">
          Platform Analytics &amp; Conversion
        </h2>
        <p className="text-xs text-[#667085]">
          Real-time financial health, tournament category conversion, and geographic player reach.
        </p>
      </div>

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#667085]">
            <span>Verified Revenue</span>
            <IndianRupee className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-[#101828]">
            ₹{(m?.verifiedRevenueInr ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            Net Balance: ₹{(m?.netBalanceInr ?? 0).toLocaleString('en-IN')}
          </p>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#667085]">
            <span>Registration Conversion</span>
            <TrendingUp className="h-4 w-4 text-[#d4af37]" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-[#101828]">{confirmRate}%</p>
          <p className="mt-1 text-[11px] text-[#667085]">
            {m?.confirmedRegistrations ?? 0} confirmed / {m?.totalTournamentRegistrations ?? 0} total
          </p>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#667085]">
            <span>Registered Players</span>
            <Users className="h-4 w-4 text-sky-700" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-[#101828]">
            {m?.totalRegisteredPlayers ?? players.length}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">Official CKC Player IDs</p>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
          <div className="flex items-center justify-between text-xs text-[#667085]">
            <span>Active Courses &amp; Events</span>
            <Trophy className="h-4 w-4 text-[#d4af37]" />
          </div>
          <p className="mt-2 font-mono-id text-2xl font-bold text-[#101828]">
            {(m?.upcomingTournamentsCount ?? 0) + (m?.activeCoursesCount ?? 0)}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            {m?.upcomingTournamentsCount ?? 0} events • {m?.activeCoursesCount ?? 0} academy courses
          </p>
        </div>
      </div>

      {/* Revenue vs Expense Bars & Category Breakdown */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#101828]">
            <BarChart3 className="h-4 w-4 text-[#d4af37]" />
            Revenue vs. Expenses
          </div>
          <div className="mt-5 space-y-4 text-xs">
            <div>
              <div className="flex justify-between text-[#475467]">
                <span>Verified Revenue</span>
                <span className="font-mono-id font-bold text-emerald-700">
                  ₹{(m?.verifiedRevenueInr ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#F9FAFB]">
                <div
                  className="h-full rounded-full bg-emerald-400"
                  style={{ width: `${Math.round(((m?.verifiedRevenueInr ?? 0) / maxRev) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[#475467]">
                <span>Pending Payments</span>
                <span className="font-mono-id font-bold text-amber-700">
                  ₹{(m?.pendingRevenueInr ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#F9FAFB]">
                <div
                  className="h-full rounded-full bg-amber-400"
                  style={{ width: `${Math.round(((m?.pendingRevenueInr ?? 0) / maxRev) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[#475467]">
                <span>Total Expenses</span>
                <span className="font-mono-id font-bold text-rose-700">
                  ₹{(m?.totalExpensesInr ?? 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[#F9FAFB]">
                <div
                  className="h-full rounded-full bg-rose-400"
                  style={{ width: `${Math.round(((m?.totalExpensesInr ?? 0) / maxRev) * 100)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Category Breakdown */}
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
          <h3 className="font-display text-sm font-bold text-[#101828]">
            Tournament Category Breakdown
          </h3>
          {!overview?.categoryBreakdown?.length ? (
            <p className="mt-4 text-xs text-[#667085]">No category registrations recorded yet.</p>
          ) : (
            <div className="mt-4 space-y-3 text-xs">
              {overview.categoryBreakdown.map((cat) => (
                <div key={cat.categoryId} className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-[#101828]">{cat.categoryName}</span>
                    <span className="font-mono-id text-[#475467]">{cat.total} entries</span>
                  </div>
                  <div className="mt-1 flex justify-between text-[11px] text-[#667085]">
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
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
        <h3 className="font-display text-sm font-bold text-[#101828]">
          Top States by Registered Players
        </h3>
        {stateBreakdown.length === 0 ? (
          <p className="mt-4 text-xs text-[#667085]">No player state data available yet.</p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {stateBreakdown.map(([stateName, count]) => (
              <div key={stateName} className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] flex items-center justify-between rounded-xl p-3.5 text-xs">
                <span className="font-semibold text-[#101828]">{stateName}</span>
                <span className="font-mono-id rounded-full bg-[#F9FAFB] px-2.5 py-0.5 font-bold text-[#d4af37]">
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
