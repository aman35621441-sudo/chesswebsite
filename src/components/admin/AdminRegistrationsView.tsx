import React, { useMemo, useState } from 'react';
import {
  Check,
  Download,
  Edit3,
  Eye,
  Plus,
  Printer,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import {
  AdminRegistrationRow,
  ManagedTournament,
  RegistrationStatus,
} from '../../types/ckc';

interface AdminRegistrationsViewProps {
  registrations: AdminRegistrationRow[];
  tournaments: ManagedTournament[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

type SortKey = 'newest' | 'oldest' | 'name_asc' | 'fee_desc' | 'fee_asc';

function exportToCsvBom(filename: string, rows: AdminRegistrationRow[], tournamentNameMap: Map<string, string>) {
  const header = [
    'Registration ID',
    'CKC Player ID',
    'Player Name',
    'Tournament',
    'Category',
    'Phone',
    'Email',
    'City',
    'Registration Date',
    'Fee INR',
    'Payment Status',
    'Registration Status',
    'Attendance',
    'Waitlisted',
    'Gateway',
    'Order ID',
    'Internal Notes',
  ];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.id,
        r.ckc_player_id ?? '',
        r.player_name,
        tournamentNameMap.get(r.tournament_id ?? 'mind-masters-open-s2') ??
          r.tournament_id ??
          'Mind Masters S2',
        r.category_name,
        r.phone,
        r.email,
        r.city,
        r.created_at,
        r.entry_fee_inr,
        r.payment_status,
        r.registration_status ?? 'pending',
        r.attendance_status ?? 'pending',
        r.is_waitlisted ? 'yes' : 'no',
        r.preferred_gateway,
        r.order_id ?? '',
        r.admin_notes ?? '',
      ]
        .map((c) => `"${String(c).replaceAll('"', '""')}"`)
        .join(',')
    ),
  ];
  // UTF-8 BOM makes Excel open ₹ and Unicode cleanly
  const blob = new Blob(['\uFEFF' + lines.join('\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

export const AdminRegistrationsView: React.FC<AdminRegistrationsViewProps> = ({
  registrations,
  tournaments,
  onRefresh,
  onToast,
  onError,
}) => {
  const [search, setSearch] = useState('');
  const [tournamentFilter, setTournamentFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [paymentFilter, setPaymentFilter] = useState('all');
  const [regStatusFilter, setRegStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [checkInQuery, setCheckInQuery] = useState('');
  const [checkingIn, setCheckingIn] = useState(false);

  const [inspectReg, setInspectReg] = useState<AdminRegistrationRow | null>(null);
  const [editingReg, setEditingReg] = useState<AdminRegistrationRow | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [offlinePayReg, setOfflinePayReg] = useState<AdminRegistrationRow | null>(null);
  const [offlineForm, setOfflineForm] = useState({
    amountInr: 400,
    paymentMethod: 'cash' as 'cash' | 'upi' | 'bank_transfer' | 'offline',
    transactionReference: '',
    paymentDate: new Date().toISOString().slice(0, 10),
    verificationStatus: 'paid_verified' as 'paid_verified' | 'under_verification' | 'pending_payment',
    receiptNote: '',
    autoApproveRegistration: true,
    allowUpdate: false,
  });
  const [savingOffline, setSavingOffline] = useState(false);
  const [showAddReg, setShowAddReg] = useState(false);

  const openOfflinePaymentModal = (reg: AdminRegistrationRow) => {
    setOfflinePayReg(reg);
    setOfflineForm({
      amountInr: Number(reg.entry_fee_inr ?? 0),
      paymentMethod: 'cash',
      transactionReference: `OFF-${reg.order_id ?? reg.id.slice(0, 8).toUpperCase()}`,
      paymentDate: new Date().toISOString().slice(0, 10),
      verificationStatus: 'paid_verified',
      receiptNote: '',
      autoApproveRegistration: true,
      allowUpdate: reg.payment_status === 'paid_verified',
    });
  };

  const handleSaveOfflinePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!offlinePayReg) return;
    setSavingOffline(true);
    onError('');
    try {
      await ckcService.adminApi.recordOfflinePayment(offlinePayReg.id, offlineForm);
      onToast(
        `Offline ${offlineForm.paymentMethod.toUpperCase()} payment recorded for ${offlinePayReg.player_name} (${offlineForm.verificationStatus}).`
      );
      setOfflinePayReg(null);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to record offline payment.');
    } finally {
      setSavingOffline(false);
    }
  };

  const defaultTid = tournaments[0]?.id ?? 'mind-masters-open-s2';
  const [newRegForm, setNewRegForm] = useState({
    tournamentId: defaultTid,
    categoryId: 'open',
    playerName: '',
    email: '',
    phone: '',
    city: '',
    ckcPlayerId: '',
    paymentStatus: 'pending_payment' as 'pending_payment' | 'paid_verified' | 'cancelled',
  });

  const tournamentNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const t of tournaments) {
      m.set(t.id, t.seasonLabel ? `${t.title} (${t.seasonLabel})` : t.title);
    }
    return m;
  }, [tournaments]);

  const uniqueCategories = useMemo(() => {
    const map = new Map<string, string>();
    for (const r of registrations) {
      if (!map.has(r.category_id)) map.set(r.category_id, r.category_name);
    }
    for (const t of tournaments) {
      for (const c of t.categories) {
        if (!map.has(c.categoryKey)) map.set(c.categoryKey, c.name);
      }
    }
    return Array.from(map.entries());
  }, [registrations, tournaments]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = registrations.filter((r) => {
      const tid = r.tournament_id || 'mind-masters-open-s2';
      if (tournamentFilter !== 'all' && tid !== tournamentFilter) return false;
      if (categoryFilter !== 'all' && r.category_id !== categoryFilter) return false;
      if (paymentFilter !== 'all' && r.payment_status !== paymentFilter) return false;
      const rs = r.registration_status ?? 'pending';
      if (regStatusFilter !== 'all' && rs !== regStatusFilter) return false;
      const day = String(r.created_at).slice(0, 10);
      if (dateFrom && day < dateFrom) return false;
      if (dateTo && day > dateTo) return false;
      if (!q) return true;
      return (
        r.player_name.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        (r.ckc_player_id ?? '').toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'oldest') return a.created_at.localeCompare(b.created_at);
      if (sortBy === 'name_asc') return a.player_name.localeCompare(b.player_name);
      if (sortBy === 'fee_desc') return b.entry_fee_inr - a.entry_fee_inr;
      if (sortBy === 'fee_asc') return a.entry_fee_inr - b.entry_fee_inr;
      return b.created_at.localeCompare(a.created_at);
    });
  }, [
    registrations,
    search,
    tournamentFilter,
    categoryFilter,
    paymentFilter,
    regStatusFilter,
    dateFrom,
    dateTo,
    sortBy,
  ]);

  const handlePatchRegistration = async (
    id: string,
    updates: Parameters<typeof ckcService.adminApi.updateRegistration>[1],
    toastMsg: string
  ) => {
    onError('');
    try {
      await ckcService.adminApi.updateRegistration(id, updates);
      onToast(toastMsg);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update registration.');
    }
  };

  const handleDeleteRegistration = async (reg: AdminRegistrationRow) => {
    const confirmed = window.confirm(
      `Permanently delete registration for ${reg.player_name} (${reg.category_name})? This cannot be undone.`
    );
    if (!confirmed) return;

    onError('');
    setDeletingId(reg.id);
    try {
      await ckcService.adminApi.deleteRegistration(reg.id);
      if (inspectReg?.id === reg.id) setInspectReg(null);
      if (editingReg?.id === reg.id) setEditingReg(null);
      onToast(`Deleted registration for ${reg.player_name}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to delete registration.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingReg) return;
    await handlePatchRegistration(
      editingReg.id,
      {
        playerName: editingReg.player_name,
        email: editingReg.email,
        phone: editingReg.phone,
        city: editingReg.city,
        registrationStatus: editingReg.registration_status ?? 'pending',
        attendanceStatus: editingReg.attendance_status ?? 'pending',
        isWaitlisted: Boolean(editingReg.is_waitlisted),
        adminNotes: editingReg.admin_notes ?? '',
        paymentStatus:
          editingReg.payment_status === 'refunded' ? undefined : editingReg.payment_status,
      },
      `Saved changes for ${editingReg.player_name}.`
    );
    setEditingReg(null);
  };

  const handleCreateManual = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    try {
      await ckcService.adminApi.createRegistration(newRegForm);
      setShowAddReg(false);
      setNewRegForm({
        tournamentId: defaultTid,
        categoryId: 'open',
        playerName: '',
        email: '',
        phone: '',
        city: '',
        ckcPlayerId: '',
        paymentStatus: 'pending_payment',
      });
      onToast('Manual registration created.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add registration.');
    }
  };

  const handlePrintPlayerList = () => {
    const win = window.open('', '_blank', 'width=980,height=720');
    if (!win) {
      onError('Popup blocked—please allow popups to print the player list.');
      return;
    }
    const rowsHtml = filtered
      .map(
        (r, i) => `
      <tr>
        <td>${i + 1}</td>
        <td>${r.ckc_player_id ?? '—'}</td>
        <td>${r.player_name}</td>
        <td>${r.category_name}</td>
        <td>${r.phone}</td>
        <td>${r.email}</td>
        <td>₹${r.entry_fee_inr}</td>
        <td>${r.payment_status}</td>
        <td>${r.registration_status ?? 'pending'}</td>
        <td>${r.attendance_status ?? 'pending'}</td>
      </tr>`
      )
      .join('');

    win.document.write(`
      <html>
        <head>
          <title>Chess Knight Club — Registration Player List</title>
          <style>
            body { font-family: Arial, sans-serif; color: #111; padding: 24px; }
            h1 { font-size: 18px; margin-bottom: 4px; }
            p { font-size: 12px; color: #555; margin-bottom: 16px; }
            table { width: 100%; border-collapse: collapse; font-size: 11px; }
            th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
            th { background: #f2f2f2; }
          </style>
        </head>
        <body>
          <h1>Chess Knight Club — Player Registration List</h1>
          <p>Printed ${new Date().toLocaleString('en-IN')} • Total Listed: ${filtered.length}</p>
          <table>
            <thead>
              <tr>
                <th>#</th><th>CKC ID</th><th>Player Name</th><th>Category</th>
                <th>Phone</th><th>Email</th><th>Fee</th><th>Payment</th><th>Reg Status</th><th>Attendance</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </body>
      </html>
    `);
    win.document.close();
    win.focus();
    win.print();
  };

  const selectedAddTournament =
    tournaments.find((t) => t.id === newRegForm.tournamentId) ?? tournaments[0];

  return (
    <div className="space-y-4">
      {/* Header + Action Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-lg font-bold text-[#101828]">
            Registration Control ({filtered.length} / {registrations.length})
          </h3>
          <p className="text-xs text-[#667085]">
            Search, filter, approve/reject/cancel, manage waitlists &amp; attendance, or
            export lists.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              exportToCsvBom(
                `ckc-registrations-${categoryFilter}-${new Date().toISOString().slice(0, 10)}.csv`,
                filtered,
                tournamentNameMap
              )
            }
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV / Excel
          </button>
          <button
            type="button"
            onClick={handlePrintPlayerList}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print List
          </button>
          <button
            type="button"
            onClick={() => setShowAddReg(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Manual Registration
          </button>
        </div>
      </div>

      {/* Venue QR / Event Pass Check-In Desk */}
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!checkInQuery.trim()) return;
          setCheckingIn(true);
          onError('');
          try {
            const res = await ckcService.adminApi.checkInRegistration({
              query: checkInQuery.trim(),
              tournamentId: tournamentFilter !== 'all' ? tournamentFilter : undefined,
            });
            onToast(
              `Checked in ${res.registration.player_name} (${res.registration.ckc_player_id || res.registration.id}) as PRESENT.`
            );
            setCheckInQuery('');
            await onRefresh();
          } catch (err) {
            onError(err instanceof Error ? err.message : 'Check-in failed.');
          } finally {
            setCheckingIn(false);
          }
        }}
        className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 text-xs"
      >
        <div>
          <p className="font-semibold text-[#101828]">Venue QR / Event Pass Check-In Desk</p>
          <p className="text-[11px] text-[#667085]">
            Scan or enter Registration ID (`reg_...`) or CKC Player ID (`CKC-YYYY-XXXX`) to mark player Present.
          </p>
        </div>
        <div className="flex flex-1 min-w-[260px] max-w-md items-center gap-2">
          <input
            type="text"
            value={checkInQuery}
            onChange={(e) => setCheckInQuery(e.target.value)}
            placeholder="Scan / enter reg_... or CKC-2026-0001"
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none flex-1 rounded-xl px-3 py-2 font-mono-id text-xs"
          />
          <button
            type="submit"
            disabled={checkingIn || !checkInQuery.trim()}
            className="rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
          >
            {checkingIn ? 'Checking...' : 'Check In Present'}
          </button>
        </div>
      </form>

      {/* Multi-Filter & Sort Bar */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-4">
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, phone, email, CKC ID..."
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs xl:col-span-2"
          />
          <select
            value={tournamentFilter}
            onChange={(e) => setTournamentFilter(e.target.value)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
          >
            <option value="all" className="bg-[#F9FAFB] text-[#101828]">
              All Tournaments
            </option>
            {tournaments.map((t) => (
              <option key={t.id} value={t.id} className="bg-[#F9FAFB] text-[#101828]">
                {t.title} {t.seasonLabel ? `(${t.seasonLabel})` : ''}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
          >
            <option value="all" className="bg-[#F9FAFB] text-[#101828]">
              All Categories
            </option>
            {uniqueCategories.map(([key, name]) => (
              <option key={key} value={key} className="bg-[#F9FAFB] text-[#101828]">
                {name}
              </option>
            ))}
          </select>
          <select
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
          >
            <option value="all" className="bg-[#F9FAFB] text-[#101828]">
              Payment: All
            </option>
            <option value="paid_verified" className="bg-[#F9FAFB] text-[#101828]">
              paid_verified
            </option>
            <option value="pending_payment" className="bg-[#F9FAFB] text-[#101828]">
              pending_payment
            </option>
            <option value="cancelled" className="bg-[#F9FAFB] text-[#101828]">
              cancelled
            </option>
          </select>
          <select
            value={regStatusFilter}
            onChange={(e) => setRegStatusFilter(e.target.value)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
          >
            <option value="all" className="bg-[#F9FAFB] text-[#101828]">
              Reg Status: All
            </option>
            <option value="pending" className="bg-[#F9FAFB] text-[#101828]">
              pending
            </option>
            <option value="approved" className="bg-[#F9FAFB] text-[#101828]">
              approved
            </option>
            <option value="waitlisted" className="bg-[#F9FAFB] text-[#101828]">
              waitlisted
            </option>
            <option value="rejected" className="bg-[#F9FAFB] text-[#101828]">
              rejected
            </option>
            <option value="cancelled" className="bg-[#F9FAFB] text-[#101828]">
              cancelled
            </option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
          >
            <option value="newest" className="bg-[#F9FAFB] text-[#101828]">
              Sort: Newest
            </option>
            <option value="oldest" className="bg-[#F9FAFB] text-[#101828]">
              Sort: Oldest
            </option>
            <option value="name_asc" className="bg-[#F9FAFB] text-[#101828]">
              Sort: Name A–Z
            </option>
            <option value="fee_desc" className="bg-[#F9FAFB] text-[#101828]">
              Sort: Fee High–Low
            </option>
            <option value="fee_asc" className="bg-[#F9FAFB] text-[#101828]">
              Sort: Fee Low–High
            </option>
          </select>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] text-[#667085]">
          <span>Date range:</span>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-lg px-2 py-1 text-[11px]"
          />
          <span>to</span>
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-lg px-2 py-1 text-[11px]"
          />
          {(search ||
            tournamentFilter !== 'all' ||
            categoryFilter !== 'all' ||
            paymentFilter !== 'all' ||
            regStatusFilter !== 'all' ||
            dateFrom ||
            dateTo) && (
            <button
              type="button"
              onClick={() => {
                setSearch('');
                setTournamentFilter('all');
                setCategoryFilter('all');
                setPaymentFilter('all');
                setRegStatusFilter('all');
                setDateFrom('');
                setDateTo('');
              }}
              className="ml-2 text-[#101828] underline underline-offset-4"
            >
              Reset Filters
            </button>
          )}
        </div>
      </div>

      {/* 11-Column Detailed Registrations Table */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] text-[10px] uppercase text-[#667085]">
            <tr>
              <th className="px-3 py-3">Reg ID</th>
              <th className="px-3 py-3">Player ID</th>
              <th className="px-3 py-3">Player Name</th>
              <th className="px-3 py-3">Category</th>
              <th className="px-3 py-3">Phone</th>
              <th className="px-3 py-3">Email</th>
              <th className="px-3 py-3">Reg Date</th>
              <th className="px-3 py-3">Fee</th>
              <th className="px-3 py-3">Payment Status</th>
              <th className="px-3 py-3">Reg Status</th>
              <th className="px-3 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0]">
            {filtered.map((r) => {
              const rs = r.registration_status ?? 'pending';
              return (
                <tr key={r.id} className="hover:bg-white/[0.04]">
                  <td className="font-mono-id whitespace-nowrap px-3 py-3 text-[10px] text-[#667085]">
                    {r.id.slice(0, 12)}
                  </td>
                  <td className="font-mono-id whitespace-nowrap px-3 py-3 text-[11px] font-semibold text-[#344054]">
                    {r.ckc_player_id ?? 'Guest'}
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-semibold text-[#101828]">{r.player_name}</p>
                    <p className="text-[10px] text-[#667085]">
                      {r.city} • Att: {r.attendance_status ?? 'pending'}
                      {r.is_waitlisted ? ' • WAITLIST' : ''}
                    </p>
                  </td>
                  <td className="px-3 py-3">
                    <p className="font-semibold text-[#101828]">{r.category_name}</p>
                    <p className="text-[10px] text-[#667085]">
                      {tournamentNameMap.get(r.tournament_id ?? 'mind-masters-open-s2') ??
                        'Mind Masters S2'}
                    </p>
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono-id text-[11px] text-[#475467]">
                    {r.phone}
                  </td>
                  <td className="px-3 py-3 text-[11px] text-[#475467]">{r.email}</td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono-id text-[10px] text-[#667085]">
                    {new Date(r.created_at).toLocaleDateString('en-IN')}
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 font-mono-id font-bold text-[#101828]">
                    ₹{r.entry_fee_inr}
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                        r.payment_status === 'paid_verified'
                          ? 'bg-emerald-50 text-emerald-700'
                          : r.payment_status === 'cancelled'
                            ? 'bg-rose-50 text-rose-700'
                            : 'bg-amber-50 text-amber-700'
                      }`}
                    >
                      {r.payment_status}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                        rs === 'approved'
                          ? 'bg-[#6D4AFF] text-white'
                          : rs === 'rejected' || rs === 'cancelled'
                            ? 'bg-rose-50 text-rose-700'
                            : 'border border-[#EAECF0] bg-[#F9FAFB] text-[#344054]'
                      }`}
                    >
                      {rs}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setInspectReg(r)}
                        title="View Details"
                        className="rounded-lg border border-[#EAECF0] bg-white/[0.06] p-1.5 text-[#101828] hover:border-[#D0D5DD]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingReg(r)}
                        title="Edit / Notes"
                        className="rounded-lg bg-[#6D4AFF] p-1.5 text-[#101828] hover:bg-zinc-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openOfflinePaymentModal(r)}
                        title="Record / Verify Offline Payment"
                        className="rounded-lg border border-amber-400/40 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700 hover:bg-amber-50"
                      >
                        ₹ Pay
                      </button>
                      {rs !== 'approved' && (
                        <button
                          type="button"
                          onClick={() =>
                            void handlePatchRegistration(
                              r.id,
                              { registrationStatus: 'approved', isWaitlisted: false },
                              `Approved registration for ${r.player_name}.`
                            )
                          }
                          title="Approve Registration"
                          className="rounded-lg border border-emerald-200 bg-emerald-50 p-1.5 text-emerald-700 hover:bg-emerald-50"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {rs !== 'rejected' && rs !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => {
                            const isPaidRzp =
                              r.payment_status === 'paid_verified' && r.preferred_gateway === 'razorpay';
                            const msg = isPaidRzp
                              ? `Reject registration for ${r.player_name} and issue automatic normal Razorpay refund (₹${r.entry_fee_inr})?`
                              : `Reject registration for ${r.player_name}?`;
                            if (window.confirm(msg)) {
                              void handlePatchRegistration(
                                r.id,
                                { registrationStatus: 'rejected' },
                                isPaidRzp
                                  ? `Rejected ${r.player_name} and initiated normal Razorpay refund.`
                                  : `Rejected registration for ${r.player_name}.`
                              );
                            }
                          }}
                          title="Reject Registration"
                          className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={deletingId === r.id || rs !== 'rejected'}
                        onClick={() => void handleDeleteRegistration(r)}
                        title={
                          rs !== 'rejected'
                            ? 'Reject registration first to enable delete'
                            : 'Delete Registration'
                        }
                        aria-label={`Delete registration for ${r.player_name}`}
                        className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={11} className="px-4 py-8 text-center text-xs text-[#667085]">
                  No tournament registrations match the active filters.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* INSPECT REGISTRATION DETAILS MODAL */}
      {inspectReg && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <div className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl">
            <button
              type="button"
              onClick={() => setInspectReg(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <p className="font-mono-id text-[11px] text-[#667085]">{inspectReg.id}</p>
            <h4 className="font-display text-lg font-bold">{inspectReg.player_name}</h4>
            <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] space-y-1.5 rounded-2xl p-4">
              <p><strong>CKC ID:</strong> {inspectReg.ckc_player_id ?? 'Guest'}</p>
              <p><strong>Category:</strong> {inspectReg.category_name} (₹{inspectReg.entry_fee_inr})</p>
              <p><strong>Email / Phone:</strong> {inspectReg.email} • {inspectReg.phone}</p>
              <p><strong>City:</strong> {inspectReg.city}</p>
              <p><strong>Order ID:</strong> <span className="font-mono-id">{inspectReg.order_id ?? '—'}</span> ({inspectReg.preferred_gateway})</p>
              <p><strong>Payment Status:</strong> {inspectReg.payment_status} ({inspectReg.verification_mode})</p>
              <p><strong>Registration Status:</strong> {inspectReg.registration_status ?? 'pending'}</p>
              <p><strong>Attendance:</strong> {inspectReg.attendance_status ?? 'pending'} {inspectReg.is_waitlisted ? '• Waitlisted' : ''}</p>
              <p><strong>Internal Notes:</strong> {inspectReg.admin_notes || 'None'}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                const target = inspectReg;
                setInspectReg(null);
                openOfflinePaymentModal(target);
              }}
              className="w-full rounded-full border border-amber-400/45 bg-amber-50 py-2.5 text-xs font-bold text-amber-700 hover:bg-amber-50"
            >
              Record / Verify Offline Payment
            </button>
          </div>
        </div>
      )}

      {/* RECORD / VERIFY OFFLINE PAYMENT MODAL */}
      {offlinePayReg && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSaveOfflinePayment}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setOfflinePayReg(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <p className="font-mono-id text-[11px] text-amber-700 uppercase">
              Offline Payment Verification
            </p>
            <h4 className="font-display text-lg font-bold">
              {offlinePayReg.player_name} • {offlinePayReg.category_name}
            </h4>
            <p className="text-[11px] text-[#667085]">
              Reg ID: <span className="font-mono-id text-[#344054]">{offlinePayReg.id}</span> • Expected Fee: ₹{offlinePayReg.entry_fee_inr}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] text-[#667085]">Amount Received (INR) *</span>
                <input
                  required
                  type="number"
                  min={0}
                  value={offlineForm.amountInr}
                  onChange={(e) =>
                    setOfflineForm({ ...offlineForm, amountInr: Number(e.target.value) })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Payment Method *</span>
                <select
                  value={offlineForm.paymentMethod}
                  onChange={(e) =>
                    setOfflineForm({
                      ...offlineForm,
                      paymentMethod: e.target.value as 'cash' | 'upi' | 'bank_transfer' | 'offline',
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                >
                  <option value="cash" className="bg-[#F9FAFB] text-[#101828]">Cash at Venue</option>
                  <option value="upi" className="bg-[#F9FAFB] text-[#101828]">Offline UPI</option>
                  <option value="bank_transfer" className="bg-[#F9FAFB] text-[#101828]">Bank Transfer / NEFT / IMPS</option>
                  <option value="offline" className="bg-[#F9FAFB] text-[#101828]">Other Offline</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Transaction / Receipt Ref *</span>
                <input
                  required
                  placeholder="UTR / Cash Receipt #"
                  value={offlineForm.transactionReference}
                  onChange={(e) =>
                    setOfflineForm({ ...offlineForm, transactionReference: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2 font-mono-id"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Payment Date *</span>
                <input
                  required
                  type="date"
                  value={offlineForm.paymentDate}
                  onChange={(e) =>
                    setOfflineForm({ ...offlineForm, paymentDate: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block sm:col-span-2">
                <span className="text-[10px] text-[#667085]">Verification Status</span>
                <select
                  value={offlineForm.verificationStatus}
                  onChange={(e) =>
                    setOfflineForm({
                      ...offlineForm,
                      verificationStatus: e.target.value as
                        | 'paid_verified'
                        | 'under_verification'
                        | 'pending_payment',
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                >
                  <option value="paid_verified" className="bg-[#F9FAFB] text-[#101828]">
                    Paid &amp; Verified (Finance Confirmed)
                  </option>
                  <option value="under_verification" className="bg-[#F9FAFB] text-[#101828]">
                    Under Verification (Screenshot / Ref Submitted)
                  </option>
                  <option value="pending_payment" className="bg-[#F9FAFB] text-[#101828]">
                    Pending Payment (Recorded Intent)
                  </option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className="text-[10px] text-[#667085]">Receipt / Desk Verification Note</span>
              <textarea
                rows={2}
                placeholder="Verified UPI screenshot / Desk receipt book page..."
                value={offlineForm.receiptNote}
                onChange={(e) =>
                  setOfflineForm({ ...offlineForm, receiptNote: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
              />
            </label>
            <label className="flex items-center gap-2 rounded-xl border border-[#EAECF0] px-3 py-2">
              <input
                type="checkbox"
                checked={offlineForm.autoApproveRegistration}
                onChange={(e) =>
                  setOfflineForm({ ...offlineForm, autoApproveRegistration: e.target.checked })
                }
              />
              <span>Auto-approve tournament entry upon verified payment</span>
            </label>
            <button
              type="submit"
              disabled={savingOffline}
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              {savingOffline ? 'Recording Payment...' : 'Save Offline Payment & Audit'}
            </button>
          </form>
        </div>
      )}

      {/* EDIT REGISTRATION & NOTES MODAL */}
      {editingReg && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setEditingReg(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              Edit Registration • {editingReg.player_name}
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Player Name"
                value={editingReg.player_name}
                onChange={(e) =>
                  setEditingReg({ ...editingReg, player_name: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                type="email"
                placeholder="Email"
                value={editingReg.email}
                onChange={(e) =>
                  setEditingReg({ ...editingReg, email: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                placeholder="Phone"
                value={editingReg.phone}
                onChange={(e) =>
                  setEditingReg({ ...editingReg, phone: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="City"
                value={editingReg.city}
                onChange={(e) =>
                  setEditingReg({ ...editingReg, city: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <label className="block">
                <span className="text-[10px] text-[#667085]">Registration Status</span>
                <select
                  value={editingReg.registration_status ?? 'pending'}
                  onChange={(e) =>
                    setEditingReg({
                      ...editingReg,
                      registration_status: e.target.value as RegistrationStatus,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                >
                  <option value="pending" className="bg-[#F9FAFB] text-[#101828]">pending</option>
                  <option value="approved" className="bg-[#F9FAFB] text-[#101828]">approved</option>
                  <option value="waitlisted" className="bg-[#F9FAFB] text-[#101828]">waitlisted</option>
                  <option value="rejected" className="bg-[#F9FAFB] text-[#101828]">rejected</option>
                  <option value="cancelled" className="bg-[#F9FAFB] text-[#101828]">cancelled</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Payment Reconciliation</span>
                <select
                  value={editingReg.payment_status}
                  onChange={(e) =>
                    setEditingReg({
                      ...editingReg,
                      payment_status: e.target.value as AdminRegistrationRow['payment_status'],
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                >
                  <option value="pending_payment" className="bg-[#F9FAFB] text-[#101828]">pending_payment</option>
                  <option value="paid_verified" className="bg-[#F9FAFB] text-[#101828]">paid_verified</option>
                  <option value="cancelled" className="bg-[#F9FAFB] text-[#101828]">cancelled</option>
                </select>
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Attendance</span>
                <select
                  value={editingReg.attendance_status ?? 'pending'}
                  onChange={(e) =>
                    setEditingReg({
                      ...editingReg,
                      attendance_status: e.target.value as 'pending' | 'present' | 'absent',
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                >
                  <option value="pending" className="bg-[#F9FAFB] text-[#101828]">pending</option>
                  <option value="present" className="bg-[#F9FAFB] text-[#101828]">present</option>
                  <option value="absent" className="bg-[#F9FAFB] text-[#101828]">absent</option>
                </select>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-[#EAECF0] px-3 py-2">
                <input
                  type="checkbox"
                  checked={Boolean(editingReg.is_waitlisted)}
                  onChange={(e) =>
                    setEditingReg({ ...editingReg, is_waitlisted: e.target.checked })
                  }
                />
                <span>Place on Waitlist</span>
              </label>
            </div>
            <textarea
              rows={2}
              placeholder="Internal admin notes..."
              value={editingReg.admin_notes ?? ''}
              onChange={(e) =>
                setEditingReg({ ...editingReg, admin_notes: e.target.value })
              }
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
            />
            <button
              type="submit"
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
            >
              Save Registration Changes
            </button>
          </form>
        </div>
      )}

      {/* ADD MANUAL REGISTRATION MODAL */}
      {showAddReg && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleCreateManual}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowAddReg(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">Add Manual Registration</h4>
            {tournaments.length > 0 && (
              <select
                value={newRegForm.tournamentId}
                onChange={(e) => {
                  const nextT = tournaments.find((t) => t.id === e.target.value);
                  setNewRegForm({
                    ...newRegForm,
                    tournamentId: e.target.value,
                    categoryId: nextT?.categories[0]?.categoryKey ?? 'open',
                  });
                }}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id} className="bg-[#F9FAFB] text-[#101828]">
                    {t.title} {t.seasonLabel ? `(${t.seasonLabel})` : ''}
                  </option>
                ))}
              </select>
            )}
            <select
              value={newRegForm.categoryId}
              onChange={(e) =>
                setNewRegForm({ ...newRegForm, categoryId: e.target.value })
              }
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
            >
              {(selectedAddTournament?.categories ?? []).length > 0 ? (
                selectedAddTournament!.categories.map((c) => (
                  <option
                    key={c.id}
                    value={c.categoryKey}
                    className="bg-[#F9FAFB] text-[#101828]"
                  >
                    {c.name} (₹{c.entryFeeInr})
                  </option>
                ))
              ) : (
                <>
                  <option value="u19" className="bg-[#F9FAFB] text-[#101828]">Under 19 (₹300)</option>
                  <option value="u15" className="bg-[#F9FAFB] text-[#101828]">Under 15 (₹300)</option>
                  <option value="u13" className="bg-[#F9FAFB] text-[#101828]">Under 13 (₹300)</option>
                  <option value="open" className="bg-[#F9FAFB] text-[#101828]">Open Category (₹400)</option>
                </>
              )}
            </select>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Player Full Name *"
                value={newRegForm.playerName}
                onChange={(e) =>
                  setNewRegForm({ ...newRegForm, playerName: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                type="email"
                placeholder="Email *"
                value={newRegForm.email}
                onChange={(e) =>
                  setNewRegForm({ ...newRegForm, email: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                placeholder="Phone *"
                value={newRegForm.phone}
                onChange={(e) =>
                  setNewRegForm({ ...newRegForm, phone: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="City"
                value={newRegForm.city}
                onChange={(e) =>
                  setNewRegForm({ ...newRegForm, city: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="CKC Player ID (Optional)"
                value={newRegForm.ckcPlayerId}
                onChange={(e) =>
                  setNewRegForm({ ...newRegForm, ckcPlayerId: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none font-mono-id rounded-xl px-3 py-2"
              />
              <select
                value={newRegForm.paymentStatus}
                onChange={(e) =>
                  setNewRegForm({
                    ...newRegForm,
                    paymentStatus: e.target.value as 'pending_payment' | 'paid_verified' | 'cancelled',
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              >
                <option value="pending_payment" className="bg-[#F9FAFB] text-[#101828]">pending_payment</option>
                <option value="paid_verified" className="bg-[#F9FAFB] text-[#101828]">paid_verified</option>
                <option value="cancelled" className="bg-[#F9FAFB] text-[#101828]">cancelled</option>
              </select>
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
            >
              Add Registration Record
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
