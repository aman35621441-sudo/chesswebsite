import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  IndianRupee,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AdminFinanceOverviewResponse,
  AdminRegistrationRow,
  ManagedTournament,
  PlayerProfile,
} from '../../types/ckc';

interface AdminReportsViewProps {
  players: PlayerProfile[];
  registrations: AdminRegistrationRow[];
  tournaments: ManagedTournament[];
  financeOverview: AdminFinanceOverviewResponse | null;
  onToast: (message: string) => void;
}

function downloadExcelCsv(
  filename: string,
  headers: string[],
  rows: (string | number)[][],
  onToast: (msg: string) => void
) {
  const lines = [
    headers.map((h) => `"${String(h).replaceAll('"', '""')}"`).join(','),
    ...rows.map((row) =>
      row.map((cell) => `"${String(cell ?? '').replaceAll('"', '""')}"`).join(',')
    ),
  ];
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
  onToast(`Exported ${rows.length} row(s) to ${filename}`);
}

export const AdminReportsView: React.FC<AdminReportsViewProps> = ({
  players,
  registrations,
  tournaments,
  financeOverview,
  onToast,
}) => {
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [tournamentFilter, setTournamentFilter] = useState('all');

  const filteredRegs = useMemo(() => {
    return registrations.filter((r) => {
      if (tournamentFilter !== 'all' && r.tournament_id !== tournamentFilter) return false;
      const day = String(r.created_at).slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      return true;
    });
  }, [registrations, tournamentFilter, dateFrom, dateTo]);

  const filteredPlayers = useMemo(() => {
    return players.filter((p) => {
      const day = String(p.createdAtIso).slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      return true;
    });
  }, [players, dateFrom, dateTo]);

  const paidRegs = filteredRegs.filter((r) => r.payment_status === 'paid_verified');
  const pendingOrFailed = filteredRegs.filter(
    (r) =>
      r.payment_status === 'pending_payment' ||
      r.payment_status === 'cancelled' ||
      r.payment_status === 'refunded'
  );
  const presentCount = filteredRegs.filter((r) => r.attendance_status === 'present').length;
  const verifiedPlayersCount = filteredPlayers.filter(
    (p) => p.playerIdStatus === 'verified'
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-[#101828]">
            Analytics &amp; CSV/Excel Reports
          </h3>
          <p className="text-xs text-[#667085]">
            Filterable player growth, registration conversion, attendance, revenue vs expenses, and payment failure reports with UTF-8 BOM Excel CSV exports.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] grid grid-cols-1 gap-3 rounded-2xl p-4 text-xs sm:grid-cols-4">
        <div>
          <label className="block font-mono-id text-[10px] uppercase text-[#667085]">
            Tournament Scope
          </label>
          <select
            value={tournamentFilter}
            onChange={(e) => setTournamentFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
          >
            <option value="all">All Tournaments</option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id}>
                {t.title}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block font-mono-id text-[10px] uppercase text-[#667085]">
            From Date
          </label>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
          />
        </div>
        <div>
          <label className="block font-mono-id text-[10px] uppercase text-[#667085]">
            To Date
          </label>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
          />
        </div>
        <div className="flex items-end">
          <button
            type="button"
            onClick={() => {
              setDateFrom('');
              setDateTo('');
              setTournamentFilter('all');
            }}
            className="w-full rounded-lg border border-[#EAECF0] bg-white/[0.06] py-2 font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            Reset Filters
          </button>
        </div>
      </div>

      {/* Summary Analytics Grid */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase text-[#667085]">
              Player Growth (Filtered)
            </span>
            <Users className="h-4 w-4 text-[#667085]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#101828]">
            {filteredPlayers.length}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            {verifiedPlayersCount} KYC verified
          </p>
        </div>
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase text-[#667085]">
              Confirmed Conversion
            </span>
            <CheckCircle2 className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-700">
            {paidRegs.length}{' '}
            <span className="text-sm font-normal text-[#667085]">/ {filteredRegs.length}</span>
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            Attendance present: {presentCount}
          </p>
        </div>
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase text-[#667085]">
              Pending / Cancelled / Refunded
            </span>
            <XCircle className="h-4 w-4 text-amber-700" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-amber-700">
            {pendingOrFailed.length}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">Uncollected or reversed entries</p>
        </div>
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase text-[#667085]">
              Net Financial Position
            </span>
            <IndianRupee className="h-4 w-4 text-[#101828]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#101828]">
            ₹{(financeOverview?.summary.netFinancialPositionInr ?? 0).toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            Income ₹{(financeOverview?.summary.totalIncomeInr ?? 0).toLocaleString('en-IN')} •
            Expenses ₹{(financeOverview?.summary.totalExpensesInr ?? 0).toLocaleString('en-IN')}
          </p>
        </div>
      </div>

      {/* Export Suite */}
      <div className="grid gap-4 md:grid-cols-2">
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-display text-base font-bold text-[#101828]">
              Registrations &amp; Attendance Report
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Includes Order ID, CKC ID, Category, Fee, Payment Status, Attendance, and Notes ({filteredRegs.length} rows).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadExcelCsv(
                `ckc-registrations-report-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  'Reg ID',
                  'Tournament ID',
                  'Category',
                  'Player Name',
                  'CKC Player ID',
                  'Email',
                  'Phone',
                  'City',
                  'Fee INR',
                  'Payment Status',
                  'Registration Status',
                  'Attendance',
                  'Order ID',
                  'Created At',
                ],
                filteredRegs.map((r) => [
                  r.id,
                  r.tournament_id ?? '',
                  r.category_name,
                  r.player_name,
                  r.ckc_player_id ?? '',
                  r.email,
                  r.phone,
                  r.city,
                  r.entry_fee_inr,
                  r.payment_status,
                  r.registration_status ?? 'pending',
                  r.attendance_status ?? 'pending',
                  r.order_id ?? '',
                  r.created_at,
                ]),
                onToast
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
          >
            <Download className="h-3.5 w-3.5" />
            Export Excel CSV
          </button>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-display text-base font-bold text-[#101828]">
              Player Directory &amp; KYC Report
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Complete registered players dataset with CKC Player IDs, districts, and KYC status ({filteredPlayers.length} rows).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadExcelCsv(
                `ckc-players-report-${new Date().toISOString().slice(0, 10)}.csv`,
                [
                  'CKC Player ID',
                  'Full Name',
                  'Email',
                  'Phone',
                  'District',
                  'State',
                  'KYC Status',
                  'Account Active',
                  'Joined Date',
                ],
                filteredPlayers.map((p) => [
                  p.ckcPlayerId,
                  p.fullName,
                  p.email,
                  p.phone ?? '',
                  p.district ?? '',
                  p.state ?? '',
                  p.playerIdStatus,
                  p.isActive !== false ? 'Active' : 'Suspended',
                  p.createdAtIso,
                ]),
                onToast
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Export Players CSV
          </button>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-display text-base font-bold text-[#101828]">
              Revenue, Sponsorship &amp; Expense Report
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Exports all verified ledger transactions and club expenses ({(financeOverview?.transactions.length ?? 0) + (financeOverview?.expenses.length ?? 0)} rows).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const txRows = (financeOverview?.transactions ?? []).map((t) => [
                'INCOME',
                t.created_at.slice(0, 10),
                t.category_name,
                `${t.player_name} (${t.order_id})`,
                t.gateway,
                t.amount_inr,
                t.status,
              ]);
              const expRows = (financeOverview?.expenses ?? []).map((e) => [
                'EXPENSE',
                e.expense_date,
                e.category,
                e.description,
                e.payment_method,
                -Math.abs(e.amount_inr),
                e.payment_status,
              ]);
              downloadExcelCsv(
                `ckc-finance-statement-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Type', 'Date', 'Category', 'Description', 'Method/Gateway', 'Amount INR', 'Status'],
                [...txRows, ...expRows],
                onToast
              );
            }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            Export Finance CSV
          </button>
        </div>

        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 flex items-center justify-between gap-4">
          <div>
            <p className="font-display text-base font-bold text-[#101828]">
              Pending &amp; Failed Payment Audit
            </p>
            <p className="mt-1 text-xs text-[#667085]">
              Isolates unpaid, cancelled, and refunded registrations for follow-up ({pendingOrFailed.length} rows).
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              downloadExcelCsv(
                `ckc-pending-failed-payments-${new Date().toISOString().slice(0, 10)}.csv`,
                ['Reg ID', 'Player', 'Email', 'Phone', 'Category', 'Fee INR', 'Status', 'Order ID'],
                pendingOrFailed.map((r) => [
                  r.id,
                  r.player_name,
                  r.email,
                  r.phone,
                  r.category_name,
                  r.entry_fee_inr,
                  r.payment_status,
                  r.order_id ?? '',
                ]),
                onToast
              )
            }
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.08] px-4 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Follow-up List
          </button>
        </div>
      </div>
    </div>
  );
};
