import React, { useEffect, useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  Download,
  Edit3,
  Eye,
  Plus,
  RefreshCw,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { PlayerHistoryResponse, PlayerProfile } from '../../types/ckc';
import { PasswordInput } from '../PasswordInput';

interface AdminPlayersViewProps {
  players: PlayerProfile[];
  openAddTrigger?: number;
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

type PlayerFilter =
  | 'all'
  | 'players_only'
  | 'active'
  | 'suspended'
  | 'verified'
  | 'pending_verification';

export const AdminPlayersView: React.FC<AdminPlayersViewProps> = ({
  players,
  openAddTrigger = 0,
  onRefresh,
  onToast,
  onError,
}) => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<PlayerFilter>('all');

  const [selectedPlayer, setSelectedPlayer] = useState<PlayerProfile | null>(null);
  const [history, setHistory] = useState<PlayerHistoryResponse | null>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [profileTab, setProfileTab] = useState<'kyc' | 'registrations' | 'payments' | 'academy'>('kyc');
  const [failedImages, setFailedImages] = useState<{ player?: boolean; aadhaar?: boolean }>({});
  const [noteInput, setNoteInput] = useState('');

  const [editingPlayer, setEditingPlayer] = useState<PlayerProfile | null>(null);
  const [showAddPlayer, setShowAddPlayer] = useState(false);

  useEffect(() => {
    if (openAddTrigger > 0) {
      setShowAddPlayer(true);
    }
  }, [openAddTrigger]);
  const [newPlayerForm, setNewPlayerForm] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    phone: '',
    fatherName: '',
    motherName: '',
    dateOfBirth: '',
    district: '',
    state: '',
    address: '',
    playerPhotoDataUrl: '',
  });
  const [newPlayerPhotoName, setNewPlayerPhotoName] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return players.filter((p) => {
      if (filter === 'players_only' && p.role !== 'player') return false;
      if (filter === 'active' && p.isActive === false) return false;
      if (filter === 'suspended' && p.isActive !== false) return false;
      if (filter === 'verified' && p.playerIdStatus !== 'verified') return false;
      if (filter === 'pending_verification' && p.playerIdStatus !== 'pending_verification') {
        return false;
      }
      if (!q) return true;
      return (
        p.fullName.toLowerCase().includes(q) ||
        p.ckcPlayerId.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.phone ?? '').toLowerCase().includes(q) ||
        (p.district ?? '').toLowerCase().includes(q) ||
        (p.state ?? '').toLowerCase().includes(q)
      );
    });
  }, [players, search, filter]);

  const openProfile = async (p: PlayerProfile) => {
    setSelectedPlayer(p);
    setNoteInput(p.adminNotes ?? '');
    setProfileTab('kyc');
    setFailedImages({});
    setHistory(null);
    setLoadingHistory(true);
    try {
      const data = await ckcService.adminApi.getPlayerHistory(p.id);
      setHistory(data);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Could not load player history.');
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleToggleSuspend = async (p: PlayerProfile) => {
    const nextActive = p.isActive === false;
    const verb = nextActive ? 'Reactivate' : 'Suspend';
    if (!window.confirm(`${verb} account for ${p.fullName} (${p.ckcPlayerId})?`)) {
      return;
    }
    onError('');
    try {
      await ckcService.adminApi.updatePlayer(p.id, { isActive: nextActive });
      onToast(`${p.fullName} account ${nextActive ? 'reactivated' : 'suspended'}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Status update failed.');
    }
  };

  const handleVerifyAccount = async (p: PlayerProfile) => {
    onError('');
    try {
      await ckcService.adminApi.updatePlayer(p.id, { playerIdStatus: 'verified' });
      onToast(`Verified ${p.ckcPlayerId}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Verification failed.');
    }
  };

  const handleSaveNotes = async () => {
    if (!selectedPlayer) return;
    onError('');
    try {
      const updated = await ckcService.adminApi.updatePlayer(selectedPlayer.id, {
        adminNotes: noteInput,
      });
      setSelectedPlayer(updated);
      onToast('Saved administrative note.');
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save notes.');
    }
  };

  const handleSavePlayerEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPlayer) return;
    onError('');
    try {
      await ckcService.adminApi.updatePlayer(editingPlayer.id, {
        firstName: editingPlayer.firstName,
        lastName: editingPlayer.lastName,
        fatherName: editingPlayer.fatherName,
        motherName: editingPlayer.motherName,
        dateOfBirth: editingPlayer.dateOfBirth,
        district: editingPlayer.district,
        state: editingPlayer.state,
        address: editingPlayer.address,
        phone: editingPlayer.phone,
        playerIdStatus:
          editingPlayer.playerIdStatus === 'pending_verification'
            ? 'pending_verification'
            : 'verified',
        isActive: editingPlayer.isActive,
        adminNotes: editingPlayer.adminNotes,
      });
      setEditingPlayer(null);
      onToast(`Updated player ${editingPlayer.fullName}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update player.');
    }
  };

  const handleCreatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    try {
      const created = await ckcService.adminApi.createPlayer(newPlayerForm);
      setShowAddPlayer(false);
      setNewPlayerForm({
        firstName: '',
        lastName: '',
        email: '',
        password: '',
        phone: '',
        fatherName: '',
        motherName: '',
        dateOfBirth: '',
        district: '',
        state: '',
        address: '',
        playerPhotoDataUrl: '',
      });
      setNewPlayerPhotoName('');
      onToast(`Issued permanent ID ${created.ckcPlayerId} for ${created.fullName}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create player.');
    }
  };

  const exportPlayersCsv = () => {
    const header = [
      'CKC Player ID',
      'Full Name',
      'Role',
      'Status',
      'ID Verification',
      'DOB',
      'Father Name',
      'Mother Name',
      'District',
      'State',
      'Email',
      'Phone',
      'Admin Notes',
      'Registered At',
    ];
    const lines = [
      header.join(','),
      ...filtered.map((p) =>
        [
          p.ckcPlayerId,
          p.fullName,
          p.role,
          p.isActive === false ? 'Suspended' : 'Active',
          p.playerIdStatus,
          p.dateOfBirth ?? '',
          p.fatherName ?? '',
          p.motherName ?? '',
          p.district ?? '',
          p.state ?? '',
          p.email,
          p.phone ?? '',
          p.adminNotes ?? '',
          p.createdAtIso,
        ]
          .map((c) => `"${String(c).replaceAll('"', '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob(['\uFEFF' + lines.join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ckc-players-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Exported ${filtered.length} player record(s).`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search name, CKC ID, email, phone, district, state..."
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-72 rounded-xl px-3.5 py-2 text-xs"
          />
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value as PlayerFilter)}
            className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
          >
            <option value="all" className="bg-[#F9FAFB] text-[#101828]">All Accounts ({players.length})</option>
            <option value="players_only" className="bg-[#F9FAFB] text-[#101828]">Players Only</option>
            <option value="active" className="bg-[#F9FAFB] text-[#101828]">Active</option>
            <option value="suspended" className="bg-[#F9FAFB] text-[#101828]">Suspended</option>
            <option value="verified" className="bg-[#F9FAFB] text-[#101828]">ID Verified</option>
            <option value="pending_verification" className="bg-[#F9FAFB] text-[#101828]">Pending Verification</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={exportPlayersCsv}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
          >
            <Download className="h-3.5 w-3.5" />
            Export Players CSV
          </button>
          <button
            type="button"
            onClick={() => setShowAddPlayer(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Player
          </button>
        </div>
      </div>

      {/* Player Table */}
      <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] overflow-x-auto rounded-2xl">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] text-[11px] uppercase text-[#667085]">
            <tr>
              <th className="px-4 py-3">Permanent CKC ID</th>
              <th className="px-4 py-3">Player &amp; Account</th>
              <th className="px-4 py-3">Parents</th>
              <th className="px-4 py-3">DOB &amp; Aadhaar</th>
              <th className="px-4 py-3">District / State</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EAECF0]">
            {filtered.map((p) => (
              <tr
                key={p.id}
                className={`hover:bg-white/[0.04] ${
                  p.isActive === false ? 'opacity-65' : ''
                }`}
              >
                <td className="font-mono-id whitespace-nowrap px-4 py-3 font-bold text-[#101828]">
                  {p.ckcPlayerId}
                </td>
                <td className="px-4 py-3">
                  <p className="font-semibold text-[#101828]">{p.fullName}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="uppercase text-[#667085]">{p.role}</span>
                    <span
                      className={`rounded-full px-2 py-0.2 font-semibold ${
                        p.isActive === false
                          ? 'bg-rose-50 text-rose-700'
                          : 'bg-emerald-50 text-emerald-700'
                      }`}
                    >
                      {p.isActive === false ? 'Suspended' : 'Active'}
                    </span>
                    <span className="text-[#667085]">• {p.playerIdStatus}</span>
                  </div>
                </td>
                <td className="px-4 py-3 text-[11px] text-[#344054]">
                  <p>F: {p.fatherName || '—'}</p>
                  <p>M: {p.motherName || '—'}</p>
                </td>
                <td className="font-mono-id px-4 py-3 text-[11px]">
                  <p className="text-[#101828]">{p.dateOfBirth || '—'}</p>
                  <p className="text-[#667085]">{p.aadhaarMasked || '—'}</p>
                </td>
                <td className="px-4 py-3 text-[11px] text-[#344054]">
                  {p.district || p.state
                    ? `${p.district ?? ''}, ${p.state ?? ''}`
                    : p.city || '—'}
                </td>
                <td className="px-4 py-3 text-[11px]">
                  <p className="text-[#101828]">{p.email}</p>
                  <p className="text-[#667085]">{p.phone || '—'}</p>
                </td>
                <td className="px-4 py-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => void openProfile(p)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.06] px-2.5 py-1 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                    >
                      <Eye className="h-3 w-3" />
                      Profile
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPlayer(p)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#6D4AFF] px-2.5 py-1 text-[11px] font-bold text-[#101828] hover:bg-zinc-200"
                    >
                      <Edit3 className="h-3 w-3" />
                      Edit
                    </button>
                    {p.playerIdStatus !== 'verified' && (
                      <button
                        type="button"
                        onClick={() => void handleVerifyAccount(p)}
                        title="Verify Account"
                        className="rounded-full border border-emerald-200 bg-emerald-50 p-1 text-emerald-700"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleToggleSuspend(p)}
                      title={p.isActive === false ? 'Reactivate Player' : 'Suspend Player'}
                      className={`rounded-full border p-1 ${
                        p.isActive === false
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-rose-200 bg-rose-50 text-rose-700'
                      }`}
                    >
                      {p.isActive === false ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <Ban className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-xs text-[#667085]">
                  No player accounts match the selected filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* COMPLETE PLAYER PROFILE + HISTORY DRAWER/MODAL */}
      {selectedPlayer && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <div className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-3xl p-6 text-[#101828] shadow-2xl">
            <button
              type="button"
              onClick={() => setSelectedPlayer(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>

            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
              <div>
                <p className="font-mono-id text-xs font-semibold text-[#475467]">
                  Permanent Unique ID: {selectedPlayer.ckcPlayerId} (Immutable)
                </p>
                <h4 className="mt-1 font-display text-2xl font-bold text-[#101828]">
                  {selectedPlayer.fullName}
                </h4>
              </div>
              <span
                className={`rounded-full px-3 py-1 font-mono-id text-[10px] font-bold uppercase ${
                  selectedPlayer.isActive === false
                    ? 'bg-rose-50 text-rose-700'
                    : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {selectedPlayer.isActive === false ? 'Suspended' : 'Active'} •{' '}
                {selectedPlayer.playerIdStatus}
              </span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-b border-[#EAECF0] pb-3 text-xs">
              {(
                [
                  { id: 'kyc', label: 'KYC & Admin Notes' },
                  {
                    id: 'registrations',
                    label: `Tournaments (${history?.registrations?.length ?? '…'})`,
                  },
                  {
                    id: 'payments',
                    label: `Payments (${history?.transactions?.length ?? '…'})`,
                  },
                  {
                    id: 'academy',
                    label: `Courses / Waitlist (${history?.waitlist?.length ?? '…'})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setProfileTab(tab.id)}
                  className={`rounded-full px-3.5 py-1.5 font-semibold ${
                    profileTab === tab.id
                      ? 'bg-[#6D4AFF] text-white'
                      : 'border border-[#EAECF0] bg-white/[0.05] text-[#475467]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {profileTab === 'kyc' && (
              <div className="mt-4 space-y-4 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3 text-[#344054]">
                    <p><strong className="text-[#101828]">Father&apos;s Name:</strong> {selectedPlayer.fatherName || '—'}</p>
                    <p className="mt-1"><strong className="text-[#101828]">Mother&apos;s Name:</strong> {selectedPlayer.motherName || '—'}</p>
                    <p className="mt-1"><strong className="text-[#101828]">DOB:</strong> {selectedPlayer.dateOfBirth || '—'}</p>
                    <p className="mt-1"><strong className="text-[#101828]">Aadhaar:</strong> {selectedPlayer.aadhaarMasked || '—'}</p>
                  </div>
                  <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3 text-[#344054]">
                    <p><strong className="text-[#101828]">Email:</strong> {selectedPlayer.email}</p>
                    <p className="mt-1"><strong className="text-[#101828]">Phone:</strong> {selectedPlayer.phone || '—'}</p>
                    <p className="mt-1"><strong className="text-[#101828]">District / State:</strong> {selectedPlayer.district || '—'}, {selectedPlayer.state || '—'}</p>
                    <p className="mt-1"><strong className="text-[#101828]">Address:</strong> {selectedPlayer.address || '—'}</p>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                    <p className="mb-2 font-semibold text-[#101828]">Player Photo</p>
                    {selectedPlayer.photoUploaded && !failedImages.player ? (
                      <img
                        src={ckcService.adminApi.getUploadUrl(selectedPlayer.id, 'player_photo')}
                        alt="Uploaded player"
                        onError={() => setFailedImages((prev) => ({ ...prev, player: true }))}
                        className="h-40 w-full rounded bg-[#F9FAFB] object-contain"
                      />
                    ) : (
                      <p className="text-[#667085]">
                        {failedImages.player
                          ? 'Image file unavailable (uploaded before cloud image storage was enabled).'
                          : 'No photo uploaded.'}
                      </p>
                    )}
                  </div>
                  <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                    <p className="mb-2 font-semibold text-[#101828]">Aadhaar Card Document</p>
                    {selectedPlayer.aadhaarUploaded && !failedImages.aadhaar ? (
                      selectedPlayer.aadhaarPhotoPath?.startsWith('data:application/pdf') ||
                      selectedPlayer.aadhaarPhotoPath?.endsWith('.pdf') ? (
                        <a
                          href={ckcService.adminApi.getUploadUrl(selectedPlayer.id, 'aadhaar_photo')}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-block rounded-full bg-[#6D4AFF] px-3 py-2 font-bold text-[#101828]"
                        >
                          Open Uploaded Aadhaar PDF
                        </a>
                      ) : (
                        <img
                          src={ckcService.adminApi.getUploadUrl(selectedPlayer.id, 'aadhaar_photo')}
                          alt="Uploaded Aadhaar"
                          onError={() => setFailedImages((prev) => ({ ...prev, aadhaar: true }))}
                          className="h-40 w-full rounded bg-[#F9FAFB] object-contain"
                        />
                      )
                    ) : (
                      <p className="text-[#667085]">
                        {failedImages.aadhaar
                          ? 'Document file unavailable (uploaded before cloud image storage was enabled).'
                          : 'No Aadhaar document uploaded.'}
                      </p>
                    )}
                  </div>
                </div>

                <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                  <label className="block font-semibold text-[#101828]">
                    Administrative Notes
                  </label>
                  <textarea
                    rows={2}
                    value={noteInput}
                    onChange={(e) => setNoteInput(e.target.value)}
                    placeholder="Internal remarks about player eligibility, verification, or conduct..."
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1.5 w-full rounded-xl px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => void handleSaveNotes()}
                    className="mt-2 rounded-full bg-[#6D4AFF] px-4 py-1.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
                  >
                    Save Administrative Note
                  </button>
                </div>
              </div>
            )}

            {profileTab !== 'kyc' && loadingHistory && (
              <div className="flex items-center gap-2 py-8 text-xs text-[#667085]">
                <RefreshCw className="h-4 w-4 animate-spin" />
                Loading live database history...
              </div>
            )}

            {profileTab === 'registrations' && !loadingHistory && (
              <div className="mt-4 space-y-2.5 text-xs">
                {(history?.registrations?.length ?? 0) === 0 ? (
                  <p className="text-[#667085]">No tournament registrations for this player.</p>
                ) : (
                  (history?.registrations ?? []).map((r) => (
                    <div
                      key={r.id}
                      className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] flex flex-wrap items-center justify-between gap-2 rounded-xl p-3"
                    >
                      <div>
                        <p className="font-semibold text-[#101828]">
                          {r.tournament_id ?? 'mind-masters-open-s2'} — {r.category_name}
                        </p>
                        <p className="font-mono-id text-[10px] text-[#667085]">
                          {new Date(r.created_at).toLocaleString('en-IN')} • Status:{' '}
                          {r.registration_status ?? 'pending'}
                        </p>
                      </div>
                      <div className="text-right font-mono-id">
                        <p className="font-bold text-[#101828]">₹{r.entry_fee_inr}</p>
                        <p className="text-[10px] text-[#475467]">{r.payment_status}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {profileTab === 'payments' && !loadingHistory && (
              <div className="mt-4 space-y-2.5 text-xs">
                {(history?.transactions?.length ?? 0) === 0 ? (
                  <p className="text-[#667085]">No ledger transactions found for this player.</p>
                ) : (
                  (history?.transactions ?? []).map((tx) => (
                    <div
                      key={tx.id}
                      className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] flex flex-wrap items-center justify-between gap-2 rounded-xl p-3"
                    >
                      <div>
                        <p className="font-semibold text-[#101828]">{tx.category_name}</p>
                        <p className="font-mono-id text-[10px] text-[#667085]">
                          Order: {tx.order_id} • {(tx.gateway ?? 'razorpay').toUpperCase()}
                        </p>
                      </div>
                      <div className="text-right font-mono-id">
                        <p className="font-bold text-[#101828]">₹{tx.amount_inr}</p>
                        <p className="text-[10px] text-[#475467]">{tx.status}</p>
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {profileTab === 'academy' && !loadingHistory && (
              <div className="mt-4 space-y-2.5 text-xs">
                {(history?.waitlist?.length ?? 0) === 0 ? (
                  <p className="text-[#667085]">No Academy enrollments or waitlist entries.</p>
                ) : (
                  (history?.waitlist ?? []).map((w) => (
                    <div
                      key={w.id}
                      className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] flex items-center justify-between rounded-xl p-3"
                    >
                      <div>
                        <p className="font-semibold text-[#101828]">{w.program_id}</p>
                        <p className="text-[11px] text-[#667085]">{w.notes || 'Waitlist applicant'}</p>
                      </div>
                      <span className="font-mono-id rounded-full border border-[#EAECF0] px-2.5 py-0.5 text-[10px] uppercase">
                        {w.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* EDIT PLAYER MODAL */}
      {editingPlayer && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSavePlayerEdit}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setEditingPlayer(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              Edit Player • {editingPlayer.ckcPlayerId}
            </h4>
            <p className="text-[11px] text-[#667085]">
              Permanent CKC Player ID is locked by database constraints to prevent duplicates.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={editingPlayer.firstName ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, firstName: e.target.value })
                }
                placeholder="First Name"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="text"
                value={editingPlayer.lastName ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, lastName: e.target.value })
                }
                placeholder="Last Name"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="text"
                value={editingPlayer.fatherName ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, fatherName: e.target.value })
                }
                placeholder="Father's Name"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="text"
                value={editingPlayer.motherName ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, motherName: e.target.value })
                }
                placeholder="Mother's Name"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="text"
                value={editingPlayer.dateOfBirth ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, dateOfBirth: e.target.value })
                }
                placeholder="DD/MM/YYYY"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="text"
                value={editingPlayer.phone ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, phone: e.target.value })
                }
                placeholder="Phone"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="text"
                value={editingPlayer.district ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, district: e.target.value })
                }
                placeholder="District"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="text"
                value={editingPlayer.state ?? ''}
                onChange={(e) =>
                  setEditingPlayer({ ...editingPlayer, state: e.target.value })
                }
                placeholder="State"
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
            </div>
            <textarea
              rows={2}
              value={editingPlayer.address ?? ''}
              onChange={(e) =>
                setEditingPlayer({ ...editingPlayer, address: e.target.value })
              }
              placeholder="Address"
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
            />
            <textarea
              rows={2}
              value={editingPlayer.adminNotes ?? ''}
              onChange={(e) =>
                setEditingPlayer({ ...editingPlayer, adminNotes: e.target.value })
              }
              placeholder="Administrative Notes"
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editingPlayer.playerIdStatus}
                onChange={(e) =>
                  setEditingPlayer({
                    ...editingPlayer,
                    playerIdStatus: e.target.value as PlayerProfile['playerIdStatus'],
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              >
                <option value="verified" className="bg-[#F9FAFB] text-[#101828]">verified</option>
                <option value="pending_verification" className="bg-[#F9FAFB] text-[#101828]">pending_verification</option>
              </select>
              <label className="flex items-center gap-2 rounded-xl border border-[#EAECF0] px-3 py-2">
                <input
                  type="checkbox"
                  checked={editingPlayer.isActive !== false}
                  onChange={(e) =>
                    setEditingPlayer({ ...editingPlayer, isActive: e.target.checked })
                  }
                />
                <span>Account Active</span>
              </label>
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
            >
              Save Player Changes
            </button>
          </form>
        </div>
      )}

      {/* ADD PLAYER MODAL */}
      {showAddPlayer && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleCreatePlayer}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowAddPlayer(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">Add New Player</h4>
            <div className="grid grid-cols-2 gap-3">
              <input
                required
                placeholder="First Name *"
                value={newPlayerForm.firstName}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, firstName: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                placeholder="Last Name *"
                value={newPlayerForm.lastName}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, lastName: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                type="email"
                placeholder="Email *"
                value={newPlayerForm.email}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, email: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <PasswordInput
                required
                placeholder="Password (8+ chars) *"
                value={newPlayerForm.password}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, password: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
              />
              <input
                placeholder="Phone"
                value={newPlayerForm.phone}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, phone: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="DOB (DD/MM/YYYY)"
                value={newPlayerForm.dateOfBirth}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, dateOfBirth: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="District"
                value={newPlayerForm.district}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, district: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="State"
                value={newPlayerForm.state}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, state: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="Father's Name"
                value={newPlayerForm.fatherName}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, fatherName: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="Mother's Name"
                value={newPlayerForm.motherName}
                onChange={(e) =>
                  setNewPlayerForm({ ...newPlayerForm, motherName: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
            </div>
            <input
              placeholder="Address"
              value={newPlayerForm.address}
              onChange={(e) =>
                setNewPlayerForm({ ...newPlayerForm, address: e.target.value })
              }
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
            />
            <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl border border-dashed border-[#EAECF0] p-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="font-semibold text-[#101828]">Player Photo (Optional)</p>
                  <p className="text-[11px] text-[#667085]">JPG, PNG, or WEBP (max 2.5 MB)</p>
                </div>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1.5 font-semibold text-[#101828] hover:border-[#D0D5DD] hover:bg-[#F2F4F7]">
                  <Upload className="h-3.5 w-3.5" />
                  <span>{newPlayerForm.playerPhotoDataUrl ? 'Change' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      if (file.size > 2.5 * 1024 * 1024) {
                        onError('Player photo must be 2.5 MB or smaller.');
                        return;
                      }
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setNewPlayerForm((prev) => ({
                            ...prev,
                            playerPhotoDataUrl: reader.result as string,
                          }));
                          setNewPlayerPhotoName(file.name);
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
              {newPlayerForm.playerPhotoDataUrl && (
                <div className="mt-2 flex items-center gap-2">
                  <img
                    src={newPlayerForm.playerPhotoDataUrl}
                    alt="Player preview"
                    className="h-9 w-9 rounded border border-[#EAECF0] object-cover"
                  />
                  <span className="truncate text-[11px] text-[#344054]">{newPlayerPhotoName}</span>
                </div>
              )}
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
            >
              Create Player &amp; Issue Unique CKC ID
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
