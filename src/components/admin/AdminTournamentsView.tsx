import React, { useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  ImagePlus,
  Lock,
  LockOpen,
  Plus,
  Star,
  Tag,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { ckcService } from '../../services/ckcService';
import { AdminArbiterCentreView } from './AdminArbiterCentreView';
import { AdminTournamentCouponsPanel } from './AdminTournamentCouponsPanel';
import {
  AdminRegistrationRow,
  ManagedTournament,
  ManagedTournamentCategory,
  TournamentSponsorItem,
  TournamentStatus,
} from '../../types/ckc';

interface AdminTournamentsViewProps {
  tournaments: ManagedTournament[];
  registrations: AdminRegistrationRow[];
  onRefresh: () => Promise<void>;
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

const ALL_STATUSES: { value: TournamentStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'registration_open', label: 'Registration Open' },
  { value: 'registration_closed', label: 'Registration Closed' },
  { value: 'full', label: 'Full' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
  { value: 'postponed', label: 'Postponed' },
];

function readFileDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('Could not read image.'));
    reader.onerror = () => reject(new Error('Failed to read image.'));
    reader.readAsDataURL(file);
  });
}

export const AdminTournamentsView: React.FC<AdminTournamentsViewProps> = ({
  tournaments,
  registrations,
  onRefresh,
  onToast,
  onError,
}) => {
  const { session } = useAuth();
  const isSuperAdmin = session?.user.role === 'admin';
  const [subTab, setSubTab] = useState<'season2' | 'all' | 'coupons'>('season2');
  const [arbiterTournament, setArbiterTournament] = useState<ManagedTournament | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const [editingTournament, setEditingTournament] = useState<ManagedTournament | null>(null);
  const [posterUpload, setPosterUpload] = useState<File | null>(null);
  const [galleryUpload, setGalleryUpload] = useState<File | null>(null);
  const [savingTournament, setSavingTournament] = useState(false);
  const [tournamentSaveError, setTournamentSaveError] = useState('');
  const [sponsorDraft, setSponsorDraft] = useState({ name: '', tier: '' });

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showLichessModal, setShowLichessModal] = useState(false);
  const [lichessForm, setLichessForm] = useState({
    format: 'arena' as 'arena' | 'swiss',
    name: '',
    teamId: '',
    ckcTournamentId: '',
    clockMinutes: 5,
    clockIncrement: 3,
    durationMinutes: 60,
    nbRounds: 5,
  });
  const [lichessBusy, setLichessBusy] = useState(false);
  const [createForm, setCreateForm] = useState({
    title: '',
    seasonLabel: '',
    description: '',
    organizer: 'Chess Knight Club',
    contactEmail: 'chessknightc@gmail.com',
    contactPhone: '',
    startDateLabel: '',
    startDateIso: '',
    venue: 'To be confirmed',
    formatSummary: 'Rapid Swiss / Over-the-Board',
    timeControl: 'To be confirmed',
    rounds: 'To be confirmed',
    rulesText: '',
    eligibilityText: '',
    defaultFeeInr: 300,
    prizePoolInr: 10000,
    status: 'upcoming' as TournamentStatus,
    isPublished: true,
    isFeatured: false,
    posterDataUrl: '',
  });

  const [editingCategory, setEditingCategory] =
    useState<ManagedTournamentCategory | null>(null);
  const [viewingCatPlayers, setViewingCatPlayers] = useState<{
    tournament: ManagedTournament;
    category: ManagedTournamentCategory;
  } | null>(null);

  const [showAddCategory, setShowAddCategory] = useState<ManagedTournament | null>(null);
  const [newCatForm, setNewCatForm] = useState({
    categoryKey: '',
    name: '',
    dayLabel: 'Day 1',
    eventDate: '',
    scheduleText: '09:30 AM Reporting',
    entryFeeInr: 300,
    maxSeats: '',
    minAge: '',
    maxAge: '',
    eligibilityNote: 'Open to eligible players.',
    firstPrizeInr: 1500,
    secondPrizeInr: 1000,
    thirdPrizeInr: 500,
  });

  const season2Tournament = useMemo(
    () =>
      tournaments.find((t) => t.id === 'mind-masters-open-s2') ??
      tournaments.find((t) => t.isFeatured) ??
      tournaments[0] ??
      null,
    [tournaments]
  );

  const filteredTournaments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tournaments.filter((t) => {
      if (statusFilter === 'archived' && !t.isArchived) return false;
      if (statusFilter !== 'archived' && t.isArchived) return false;
      if (statusFilter !== 'all' && statusFilter !== 'archived' && t.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.venue.toLowerCase().includes(q) ||
        (t.seasonLabel ?? '').toLowerCase().includes(q)
      );
    });
  }, [tournaments, statusFilter, search]);

  const handleQuickTournamentPatch = async (
    t: ManagedTournament,
    updates: Parameters<typeof ckcService.adminApi.updateTournament>[1],
    label: string
  ) => {
    onError('');
    try {
      await ckcService.adminApi.updateTournament(t.id, updates);
      onToast(label);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Tournament update failed.');
    }
  };

  const handleDeleteTournament = async (t: ManagedTournament) => {
    if (
      !window.confirm(
        `Attempt permanent delete of "${t.title}"? (Blocked automatically if registrations exist.)`
      )
    ) {
      return;
    }
    onError('');
    try {
      await ckcService.adminApi.deleteTournament(t.id);
      onToast(`Deleted tournament "${t.title}".`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Delete blocked or failed.');
    }
  };

  const handleCloneTournament = async (t: ManagedTournament) => {
    onError('');
    try {
      const res = await ckcService.adminApi.cloneTournament(t.id);
      onToast(`Cloned "${t.title}" as draft (${res.categoriesCount} categories copied).`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to clone tournament.');
    }
  };

  const handleSaveCreateTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    try {
      await ckcService.adminApi.createTournament({
        ...createForm,
        posterDataUrl: createForm.posterDataUrl || undefined,
      });
      setShowCreateModal(false);
      onToast(`Created tournament "${createForm.title}".`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create tournament.');
    }
  };

  const handleSaveEditTournament = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTournament || savingTournament) return;
    onError('');
    setTournamentSaveError('');
    setSavingTournament(true);
    try {
      for (const image of [posterUpload, galleryUpload]) {
        if (image && (!image.size || image.size > 3 * 1024 * 1024)) {
          throw new Error('Choose a tournament image that is 3 MB or smaller.');
        }
      }
      await ckcService.adminApi.updateTournament(editingTournament.id, {
        title: editingTournament.title,
        seasonLabel: editingTournament.seasonLabel,
        description: editingTournament.description,
        organizer: editingTournament.organizer,
        contactEmail: editingTournament.contactEmail,
        contactPhone: editingTournament.contactPhone,
        startDateLabel: editingTournament.startDateLabel,
        startDateIso: editingTournament.startDateIso,
        registrationOpenAt: editingTournament.registrationOpenAt,
        registrationCloseAt: editingTournament.registrationCloseAt,
        venue: editingTournament.venue,
        formatSummary: editingTournament.formatSummary,
        timeControl: editingTournament.timeControl,
        rounds: editingTournament.rounds,
        rulesText: editingTournament.rulesText,
        eligibilityText: editingTournament.eligibilityText,
        capacity: editingTournament.capacity ?? null,
        defaultFeeInr: editingTournament.defaultFeeInr,
        prizePoolInr: editingTournament.prizePoolInr,
        prizeSummaryNote: editingTournament.prizeSummaryNote,
        sponsors: editingTournament.sponsors,
        status: editingTournament.status,
        isPublished: editingTournament.isPublished,
        isFeatured: editingTournament.isFeatured,
        posterDataUrl: posterUpload ? await readFileDataUrl(posterUpload) : undefined,
        galleryAddDataUrl: galleryUpload ? await readFileDataUrl(galleryUpload) : undefined,
      });
      await onRefresh();
      setEditingTournament(null);
      onToast('Tournament saved.');
    } catch (err) {
      setTournamentSaveError(err instanceof Error ? err.message : 'Failed to save tournament.');
    } finally {
      setSavingTournament(false);
    }
  };

  const openTournamentEditor = (tournament: ManagedTournament) => {
    setPosterUpload(null);
    setGalleryUpload(null);
    setTournamentSaveError('');
    setEditingTournament(tournament);
  };

  const handleSaveCategoryEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    onError('');
    try {
      await ckcService.adminApi.updateTournamentCategory(
        editingCategory.tournamentId,
        editingCategory.id,
        {
          name: editingCategory.name,
          dayLabel: editingCategory.dayLabel,
          eventDate: editingCategory.eventDate ?? null,
          scheduleText: editingCategory.scheduleText ?? null,
          registrationDeadline: editingCategory.registrationDeadline ?? null,
          entryFeeInr: editingCategory.entryFeeInr,
          maxSeats: editingCategory.maxSeats ?? null,
          minAge: editingCategory.minAge ?? null,
          maxAge: editingCategory.maxAge ?? null,
          eligibilityNote: editingCategory.eligibilityNote,
          firstPrizeInr: editingCategory.firstPrizeInr,
          secondPrizeInr: editingCategory.secondPrizeInr,
          thirdPrizeInr: editingCategory.thirdPrizeInr,
          meritRecognition: editingCategory.meritRecognition,
          isEnabled: editingCategory.isEnabled,
          registrationOpen: editingCategory.registrationOpen,
        }
      );
      setEditingCategory(null);
      onToast(`Updated ${editingCategory.name} — live on website.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to save category.');
    }
  };

  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAddCategory) return;
    onError('');
    try {
      await ckcService.adminApi.addTournamentCategory(showAddCategory.id, {
        categoryKey: newCatForm.categoryKey,
        name: newCatForm.name,
        dayLabel: newCatForm.dayLabel,
        eventDate: newCatForm.eventDate || undefined,
        scheduleText: newCatForm.scheduleText || undefined,
        entryFeeInr: newCatForm.entryFeeInr,
        maxSeats: newCatForm.maxSeats ? Number(newCatForm.maxSeats) : null,
        minAge: newCatForm.minAge ? Number(newCatForm.minAge) : null,
        maxAge: newCatForm.maxAge ? Number(newCatForm.maxAge) : null,
        eligibilityNote: newCatForm.eligibilityNote,
        firstPrizeInr: newCatForm.firstPrizeInr,
        secondPrizeInr: newCatForm.secondPrizeInr,
        thirdPrizeInr: newCatForm.thirdPrizeInr,
      });
      setShowAddCategory(null);
      onToast(`Added category "${newCatForm.name}".`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to add category.');
    }
  };

  const downloadCategoryCsv = (
    tournament: ManagedTournament,
    category: ManagedTournamentCategory
  ) => {
    const list = registrations.filter(
      (r) =>
        (r.tournament_id === tournament.id || (!r.tournament_id && tournament.id === 'mind-masters-open-s2')) &&
        r.category_id === category.categoryKey
    );
    const lines = [
      'Registration ID,CKC Player ID,Player Name,Email,Phone,City,Fee INR,Payment Status,Attendance,Waitlisted,Date',
      ...list.map((r) =>
        [
          r.id,
          r.ckc_player_id ?? '',
          r.player_name,
          r.email,
          r.phone,
          r.city,
          r.entry_fee_inr,
          r.payment_status,
          r.attendance_status ?? 'pending',
          r.is_waitlisted ? 'yes' : 'no',
          r.created_at,
        ]
          .map((c) => `"${String(c).replaceAll('"', '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${tournament.id}-${category.categoryKey}-players.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Downloaded ${list.length} player(s) for ${category.name}.`);
  };

  if (arbiterTournament) {
    return (
      <AdminArbiterCentreView
        tournament={arbiterTournament}
        onBack={() => setArbiterTournament(null)}
        onRefreshParent={onRefresh}
        onToast={onToast}
        onError={onError}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Top Sub-Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2 rounded-full border border-[#EAECF0] bg-[#F9FAFB] p-1">
          <button
            type="button"
            onClick={() => setSubTab('season2')}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              subTab === 'season2'
                ? 'bg-[#6D4AFF] text-white'
                : 'text-[#475467] hover:text-[#101828]'
            }`}
          >
            Mind Masters Season 2 Panel
          </button>
          <button
            type="button"
            onClick={() => setSubTab('all')}
            className={`rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
              subTab === 'all'
                ? 'bg-[#6D4AFF] text-white'
                : 'text-[#475467] hover:text-[#101828]'
            }`}
          >
            All Tournaments ({tournaments.length})
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setSubTab('coupons')}
              className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-bold transition-colors ${
                subTab === 'coupons'
                  ? 'bg-[#6D4AFF] text-white'
                  : 'text-[#475467] hover:text-[#101828]'
              }`}
            >
              <Tag className="h-3.5 w-3.5" />
              Coupon Generator
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowLichessModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-4 py-2 text-xs font-semibold text-[#101828] hover:bg-[#F2F4F7]"
          >
            <Trophy className="h-3.5 w-3.5" />
            Create Lichess Arena / Swiss
          </button>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-white hover:bg-[#5B35F5]"
          >
            <Plus className="h-3.5 w-3.5" />
            Create Tournament
          </button>
        </div>
      </div>

      {subTab === 'coupons' && isSuperAdmin && (
        <AdminTournamentCouponsPanel
          tournaments={tournaments}
          onToast={onToast}
          onError={onError}
        />
      )}

      {/* A. MIND MASTERS SEASON 2 DEDICATED CONTROL PANEL */}
      {subTab === 'season2' && season2Tournament && (
        <div className="space-y-6">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EAECF0] pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono-id rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-3 py-0.5 text-[10px] font-semibold uppercase text-[#101828]">
                    {season2Tournament.status.replaceAll('_', ' ')}
                  </span>
                  <span className="font-mono-id text-[11px] text-[#667085]">
                    Starts {season2Tournament.startDateLabel} • Prize Summary ₹
                    {season2Tournament.prizePoolInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-2xl font-bold text-[#101828]">
                  {season2Tournament.title} — {season2Tournament.seasonLabel}
                </h3>
                <p className="mt-1 text-xs text-[#475467]">
                  Venue: {season2Tournament.venue} • Time Control:{' '}
                  {season2Tournament.timeControl} • Rounds: {season2Tournament.rounds}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setArbiterTournament(season2Tournament)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/50 bg-amber-400 px-4 py-2 text-xs font-bold text-black hover:bg-amber-300"
                >
                  <Trophy className="h-3.5 w-3.5" />
                  Arbiter Control Centre &amp; Seating
                </button>
                <button
                  type="button"
                  onClick={() => openTournamentEditor(season2Tournament)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  Edit Season 2 Event Settings
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddCategory(season2Tournament)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-4 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Category
                </button>
                <button
                  type="button"
                  onClick={() => void handleCloneTournament(season2Tournament)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#EAECF0] bg-white/[0.06] px-4 py-2 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                >
                  <Copy className="h-3.5 w-3.5" />
                  Clone Event
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-50 px-4 py-2 text-xs font-semibold text-sky-700 hover:bg-sky-50">
                  Upload Prospectus PDF
                  <input
                    type="file"
                    accept="application/pdf"
                    className="hidden"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const buf = await file.arrayBuffer();
                        const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
                        await ckcService.uploadTournamentProspectus(season2Tournament.id, {
                          fileName: file.name,
                          dataBase64: b64,
                          enabled: true,
                        });
                        onToast(`Prospectus "${file.name}" uploaded and published.`);
                      } catch (err) {
                        onError(err instanceof Error ? err.message : 'Prospectus upload failed.');
                      }
                    }}
                  />
                </label>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('Delete all seating tables for this tournament? Existing player records are preserved.')) return;
                    try {
                      await ckcService.deleteSeatingPlan(season2Tournament.id);
                      onToast('Seating plan deleted.');
                    } catch (err) {
                      onError(err instanceof Error ? err.message : 'Unable to delete seating plan.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/40 bg-rose-50 px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Delete Seating Plan
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase text-[#667085]">
                  Total Entries
                </p>
                <p className="mt-1 font-display text-xl font-bold text-[#101828]">
                  {season2Tournament.stats?.totalRegistrations ?? 0}
                </p>
              </div>
              <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase text-[#667085]">
                  Paid Registrations
                </p>
                <p className="mt-1 font-display text-xl font-bold text-emerald-700">
                  {season2Tournament.stats?.paidRegistrations ?? 0}
                </p>
              </div>
              <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase text-[#667085]">
                  Collected Revenue
                </p>
                <p className="mt-1 font-display text-xl font-bold text-[#101828]">
                  ₹{(season2Tournament.stats?.collectedRevenueInr ?? 0).toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
                <p className="text-[10px] font-semibold uppercase text-[#667085]">
                  Public Sync Status
                </p>
                <p className="mt-1 flex items-center gap-1 text-xs font-bold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" />
                  Live Website Connected
                </p>
              </div>
            </div>
          </div>

          {/* 4 Category Control Cards */}
          <div className="grid gap-5 md:grid-cols-2">
            {season2Tournament.categories.map((cat) => (
              <div
                key={cat.id}
                className={`bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 transition-all ${
                  !cat.isEnabled ? 'opacity-60' : ''
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EAECF0] pb-3">
                  <div>
                    <span className="font-mono-id text-[10px] font-semibold uppercase tracking-wider text-[#667085]">
                      {cat.dayLabel} {cat.eventDate ? `• ${cat.eventDate}` : ''}
                    </span>
                    <h4 className="mt-0.5 font-display text-xl font-bold text-[#101828]">
                      {cat.name}
                    </h4>
                    <p className="text-[11px] text-[#667085]">
                      {cat.scheduleText || 'Schedule TBA'} • Fee:{' '}
                      <strong className="text-[#101828]">₹{cat.entryFeeInr}</strong> • Pool: ₹
                      {cat.categoryPrizePoolInr.toLocaleString('en-IN')}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void ckcService.adminApi
                          .updateTournamentCategory(season2Tournament.id, cat.id, {
                            registrationOpen: !cat.registrationOpen,
                          })
                          .then(() => {
                            onToast(
                              `${cat.name} registrations ${
                                !cat.registrationOpen ? 'opened' : 'closed'
                              }.`
                            );
                            return onRefresh();
                          })
                      }
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-bold ${
                        cat.registrationOpen
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-rose-50 text-rose-700'
                      }`}
                    >
                      {cat.registrationOpen ? (
                        <>
                          <LockOpen className="h-3 w-3" /> Reg Open
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" /> Reg Closed
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        void ckcService.adminApi
                          .updateTournamentCategory(season2Tournament.id, cat.id, {
                            isEnabled: !cat.isEnabled,
                          })
                          .then(() => {
                            onToast(
                              `${cat.name} ${!cat.isEnabled ? 'enabled' : 'disabled'}.`
                            );
                            return onRefresh();
                          })
                      }
                      className="rounded-full border border-[#EAECF0] bg-white/[0.06] px-2.5 py-1 text-[10px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                    >
                      {cat.isEnabled ? 'Enabled' : 'Disabled'}
                    </button>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 text-xs">
                  <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2.5">
                    <span className="text-[10px] text-[#667085]">1st / 2nd / 3rd</span>
                    <p className="font-mono-id mt-0.5 font-bold text-[#101828]">
                      ₹{cat.firstPrizeInr} / ₹{cat.secondPrizeInr} / ₹{cat.thirdPrizeInr}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2.5">
                    <span className="text-[10px] text-[#667085]">Entries / Seats</span>
                    <p className="font-mono-id mt-0.5 font-bold text-[#101828]">
                      {cat.stats?.totalCount ?? 0}
                      {cat.maxSeats ? ` / ${cat.maxSeats}` : ' / ∞'}
                    </p>
                  </div>
                  <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2.5">
                    <span className="text-[10px] text-[#667085]">Collected</span>
                    <p className="font-mono-id mt-0.5 font-bold text-emerald-700">
                      ₹{(cat.stats?.collectedInr ?? 0).toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingCategory(cat)}
                    className="inline-flex items-center gap-1 rounded-full bg-[#6D4AFF] px-3.5 py-1.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
                  >
                    <Edit3 className="h-3 w-3" />
                    Edit Fee, Prizes &amp; Schedule
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setViewingCatPlayers({
                        tournament: season2Tournament,
                        category: cat,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3.5 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                  >
                    <Users className="h-3 w-3" />
                    Players &amp; Attendance ({cat.stats?.totalCount ?? 0})
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadCategoryCsv(season2Tournament, cat)}
                    className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                  >
                    <Download className="h-3 w-3" />
                    CSV
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* B. ALL TOURNAMENTS MANAGER */}
      {subTab === 'all' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search tournament title, season, or venue..."
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full max-w-sm rounded-xl px-3.5 py-2 text-xs"
            />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2 text-xs"
            >
              <option value="all" className="bg-[#F9FAFB] text-[#101828]">
                All Active Statuses
              </option>
              {ALL_STATUSES.map((s) => (
                <option key={s.value} value={s.value} className="bg-[#F9FAFB] text-[#101828]">
                  {s.label}
                </option>
              ))}
              <option value="archived" className="bg-[#F9FAFB] text-[#101828]">
                Archived
              </option>
            </select>
          </div>

          <div className="grid gap-4">
            {filteredTournaments.map((t) => (
              <div key={t.id} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="flex items-start gap-4">
                    {t.posterUrl ? (
                      <img
                        src={t.posterUrl}
                        alt={t.title}
                        className="h-16 w-24 rounded-xl border border-[#EAECF0] object-cover"
                      />
                    ) : (
                      <div className="flex h-16 w-24 items-center justify-center rounded-xl border border-[#EAECF0] bg-[#F9FAFB] text-[#667085]">
                        <Trophy className="h-6 w-6" />
                      </div>
                    )}
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-id rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#101828]">
                          {t.status.replaceAll('_', ' ')}
                        </span>
                        {t.isFeatured && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#6D4AFF] px-2 py-0.5 text-[10px] font-bold text-[#101828]">
                            <Star className="h-3 w-3" /> Featured
                          </span>
                        )}
                        <span className="font-mono-id text-[10px] text-[#667085]">
                          {t.isPublished ? 'Published' : 'Unpublished Draft'}
                        </span>
                      </div>
                      <h4 className="mt-1.5 font-display text-lg font-bold text-[#101828]">
                        {t.title} {t.seasonLabel ? `— ${t.seasonLabel}` : ''}
                      </h4>
                      <p className="text-xs text-[#475467]">
                        {t.startDateLabel} • {t.venue} • Fee ₹{t.defaultFeeInr} • Prize Pool ₹
                        {t.prizePoolInr.toLocaleString('en-IN')} •{' '}
                        {t.stats?.totalRegistrations ?? 0} entries
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setArbiterTournament(t)}
                      className="rounded-full border border-amber-400/50 bg-amber-400 px-3.5 py-1.5 text-xs font-bold text-black hover:bg-amber-300"
                    >
                      Arbiter Centre
                    </button>
                    <button
                      type="button"
                      onClick={() => openTournamentEditor(t)}
                      className="rounded-full bg-[#6D4AFF] px-3.5 py-1.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
                    >
                      Edit All Fields
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCloneTournament(t)}
                      className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                      title="Clone tournament & categories as a new draft"
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Clone
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickTournamentPatch(
                          t,
                          {
                            status:
                              t.status === 'registration_open'
                                ? 'registration_closed'
                                : 'registration_open',
                          },
                          `Updated registration status for ${t.title}.`
                        )
                      }
                      className="rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                    >
                      {t.status === 'registration_open' ? 'Close Reg' : 'Open Reg'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickTournamentPatch(
                          t,
                          { isPublished: !t.isPublished },
                          `${t.title} ${!t.isPublished ? 'published' : 'unpublished'}.`
                        )
                      }
                      className="rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                    >
                      {t.isPublished ? 'Unpublish' : 'Publish'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickTournamentPatch(
                          t,
                          { isFeatured: true },
                          `Set "${t.title}" as Featured on Homepage.`
                        )
                      }
                      className="rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-[#101828] hover:border-[#D0D5DD]"
                    >
                      Make Featured
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickTournamentPatch(
                          t,
                          { isArchived: !t.isArchived },
                          `${t.title} ${!t.isArchived ? 'archived' : 'restored'}.`
                        )
                      }
                      className="rounded-full border border-[#EAECF0] bg-white/[0.06] p-1.5 text-[#475467] hover:border-[#D0D5DD] hover:text-[#101828]"
                      title={t.isArchived ? 'Restore' : 'Archive'}
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteTournament(t)}
                      className="rounded-full border border-rose-200 p-1.5 text-rose-700 hover:bg-rose-50"
                      title="Delete (safeguarded if registrations exist)"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Lichess Arena / Swiss Tournament Modal */}
      {showLichessModal && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setLichessBusy(true);
              onError('');
              try {
                const res = await ckcService.adminApi.createLichessTournament({
                  format: lichessForm.format,
                  name: lichessForm.name,
                  teamId: lichessForm.teamId || undefined,
                  ckcTournamentId: lichessForm.ckcTournamentId || undefined,
                  clockMinutes: lichessForm.clockMinutes,
                  clockIncrement: lichessForm.clockIncrement,
                  durationMinutes: lichessForm.durationMinutes,
                  nbRounds: lichessForm.nbRounds,
                });
                onToast(`Created Lichess ${lichessForm.format}: ${res.lichessUrl}`);
                setShowLichessModal(false);
                await onRefresh();
              } catch (err) {
                onError(err instanceof Error ? err.message : 'Failed to create Lichess tournament.');
              } finally {
                setLichessBusy(false);
              }
            }}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative w-full max-w-lg rounded-3xl p-6 space-y-3 text-xs text-[#101828]"
          >
            <button
              type="button"
              onClick={() => setShowLichessModal(false)}
              className="absolute right-4 top-4 rounded-lg p-1.5 text-[#667085] hover:bg-[#F2F4F7] hover:text-[#101828]"
            >
              <X className="h-4 w-4" />
            </button>
            <h4 className="font-display text-lg font-bold">Create Lichess Online Tournament</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Format</label>
                <select
                  value={lichessForm.format}
                  onChange={(e) => setLichessForm({ ...lichessForm, format: e.target.value as 'arena' | 'swiss' })}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                >
                  <option value="arena" className="bg-[#F9FAFB]">Arena Tournament</option>
                  <option value="swiss" className="bg-[#F9FAFB]">Team Swiss Tournament</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Link to CKC Event (Optional)</label>
                <select
                  value={lichessForm.ckcTournamentId}
                  onChange={(e) => setLichessForm({ ...lichessForm, ckcTournamentId: e.target.value })}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                >
                  <option value="" className="bg-[#F9FAFB]">Standalone Lichess Event</option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id} className="bg-[#F9FAFB]">{t.title}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Tournament Name (max 30 chars) *</label>
              <input
                required
                maxLength={30}
                placeholder="e.g. CKC Rapid Arena"
                value={lichessForm.name}
                onChange={(e) => setLichessForm({ ...lichessForm, name: e.target.value })}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
              />
            </div>
            {lichessForm.format === 'swiss' && (
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Lichess Team ID *</label>
                <input
                  required
                  placeholder="e.g. chess-knight-club"
                  value={lichessForm.teamId}
                  onChange={(e) => setLichessForm({ ...lichessForm, teamId: e.target.value })}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>
            )}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Clock (Min)</label>
                <input
                  type="number"
                  min={1}
                  value={lichessForm.clockMinutes}
                  onChange={(e) => setLichessForm({ ...lichessForm, clockMinutes: Number(e.target.value) })}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Increment (Sec)</label>
                <input
                  type="number"
                  min={0}
                  value={lichessForm.clockIncrement}
                  onChange={(e) => setLichessForm({ ...lichessForm, clockIncrement: Number(e.target.value) })}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                />
              </div>
              {lichessForm.format === 'swiss' ? (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Rounds</label>
                  <input
                    type="number"
                    min={3}
                    max={100}
                    value={lichessForm.nbRounds}
                    onChange={(e) => setLichessForm({ ...lichessForm, nbRounds: Number(e.target.value) })}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                  />
                </div>
              ) : (
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-[#475467]">Duration (Min)</label>
                  <input
                    type="number"
                    min={20}
                    value={lichessForm.durationMinutes}
                    onChange={(e) => setLichessForm({ ...lichessForm, durationMinutes: Number(e.target.value) })}
                    className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
                  />
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={lichessBusy}
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              {lichessBusy ? 'Creating on Lichess...' : 'Launch on Lichess'}
            </button>
          </form>
        </div>
      )}

      {/* CREATE TOURNAMENT MODAL */}
      {showCreateModal && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSaveCreateTournament}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-2xl space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">Create New Tournament</h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Tournament Title *"
                value={createForm.title}
                onChange={(e) => setCreateForm({ ...createForm, title: e.target.value })}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="Season Label (e.g. Season 3)"
                value={createForm.seasonLabel}
                onChange={(e) =>
                  setCreateForm({ ...createForm, seasonLabel: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                type="date"
                value={createForm.startDateIso}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    startDateIso: e.target.value,
                    startDateLabel: e.target.value,
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="Venue"
                value={createForm.venue}
                onChange={(e) => setCreateForm({ ...createForm, venue: e.target.value })}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="Format Summary"
                value={createForm.formatSummary}
                onChange={(e) =>
                  setCreateForm({ ...createForm, formatSummary: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                placeholder="Time Control"
                value={createForm.timeControl}
                onChange={(e) =>
                  setCreateForm({ ...createForm, timeControl: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="number"
                placeholder="Default Fee INR"
                value={createForm.defaultFeeInr}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    defaultFeeInr: Number(e.target.value),
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="number"
                placeholder="Prize Pool INR"
                value={createForm.prizePoolInr}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    prizePoolInr: Number(e.target.value),
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
            </div>

            <textarea
              required
              rows={3}
              placeholder="Tournament description (10+ characters) *"
              value={createForm.description}
              onChange={(e) =>
                setCreateForm({ ...createForm, description: e.target.value })
              }
              className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-full rounded-xl px-3 py-2"
            />

            <div className="grid gap-3 sm:grid-cols-3">
              <select
                value={createForm.status}
                onChange={(e) =>
                  setCreateForm({
                    ...createForm,
                    status: e.target.value as TournamentStatus,
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s.value} value={s.value} className="bg-[#F9FAFB] text-[#101828]">
                    {s.label}
                  </option>
                ))}
              </select>
              <label className="flex items-center gap-2 rounded-xl border border-[#EAECF0] px-3 py-2">
                <input
                  type="checkbox"
                  checked={createForm.isPublished}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, isPublished: e.target.checked })
                  }
                />
                <span>Publish to Website</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#EAECF0] px-3 py-2">
                <ImagePlus className="h-4 w-4" />
                <span>{createForm.posterDataUrl ? 'Poster Selected' : 'Upload Poster'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      void readFileDataUrl(f).then((url) =>
                        setCreateForm({ ...createForm, posterDataUrl: url })
                      );
                    }
                  }}
                />
              </label>
            </div>

            <button
              type="submit"
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
            >
              Create Tournament
            </button>
          </form>
        </div>
      )}

      {/* FULL EDIT TOURNAMENT MODAL */}
      {editingTournament && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSaveEditTournament}
            aria-busy={savingTournament}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 max-h-[88vh] w-full max-w-3xl space-y-3 overflow-y-auto rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setEditingTournament(null)}
              disabled={savingTournament}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              Edit Tournament: {editingTournament.title}
            </h4>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] text-[#667085]">Title</span>
                <input
                  required
                  value={editingTournament.title}
                  onChange={(e) =>
                    setEditingTournament({ ...editingTournament, title: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Season Label</span>
                <input
                  value={editingTournament.seasonLabel ?? ''}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      seasonLabel: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Display Date Label</span>
                <input
                  value={editingTournament.startDateLabel}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      startDateLabel: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Start Date (ISO)</span>
                <input
                  type="date"
                  value={editingTournament.startDateIso}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      startDateIso: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Venue</span>
                <input
                  value={editingTournament.venue}
                  onChange={(e) =>
                    setEditingTournament({ ...editingTournament, venue: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Format Summary</span>
                <input
                  value={editingTournament.formatSummary}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      formatSummary: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Time Control</span>
                <input
                  value={editingTournament.timeControl}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      timeControl: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Rounds</span>
                <input
                  value={editingTournament.rounds}
                  onChange={(e) =>
                    setEditingTournament({ ...editingTournament, rounds: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Published Prize Pool (INR)</span>
                <input
                  type="number"
                  value={editingTournament.prizePoolInr}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      prizePoolInr: Number(e.target.value),
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Status</span>
                <select
                  value={editingTournament.status}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      status: e.target.value as TournamentStatus,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                >
                  {ALL_STATUSES.map((s) => (
                    <option key={s.value} value={s.value} className="bg-[#F9FAFB] text-[#101828]">
                      {s.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] text-[#667085]">Description</span>
              <textarea
                rows={2}
                value={editingTournament.description}
                onChange={(e) =>
                  setEditingTournament({
                    ...editingTournament,
                    description: e.target.value,
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
              />
            </label>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] text-[#667085]">Organizer</span>
                <input
                  value={editingTournament.organizer}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      organizer: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Contact Email / Phone</span>
                <input
                  value={editingTournament.contactEmail ?? ''}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      contactEmail: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
            </div>

            {/* Sponsors Quick Add */}
            <div className="bg-[#F9FAFB] border border-[#EAECF0] text-[#101828] rounded-xl p-3">
              <p className="font-semibold text-[#101828]">Sponsors ({(editingTournament.sponsors ?? []).length})</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {(editingTournament.sponsors ?? []).map((sp: TournamentSponsorItem, idx: number) => (
                  <span
                    key={`${sp.name}-${idx}`}
                    className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[11px]"
                  >
                    {sp.name} {sp.tier ? `(${sp.tier})` : ''}
                    <button
                      type="button"
                      onClick={() =>
                        setEditingTournament({
                          ...editingTournament,
                          sponsors: (editingTournament.sponsors ?? []).filter((_, i) => i !== idx),
                        })
                      }
                    >
                      <X className="h-3 w-3 text-[#667085] hover:text-[#101828]" />
                    </button>
                  </span>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <input
                  placeholder="Sponsor name"
                  value={sponsorDraft.name}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, name: e.target.value })}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none flex-1 rounded-lg px-2.5 py-1"
                />
                <input
                  placeholder="Tier (e.g. Title)"
                  value={sponsorDraft.tier}
                  onChange={(e) => setSponsorDraft({ ...sponsorDraft, tier: e.target.value })}
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none w-28 rounded-lg px-2.5 py-1"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!sponsorDraft.name.trim()) return;
                    setEditingTournament({
                      ...editingTournament,
                      sponsors: [
                        ...(editingTournament.sponsors ?? []),
                        { name: sponsorDraft.name.trim(), tier: sponsorDraft.tier.trim() || undefined },
                      ],
                    });
                    setSponsorDraft({ name: '', tier: '' });
                  }}
                  className="rounded-lg bg-[#6D4AFF] px-3 py-1 font-bold text-[#101828]"
                >
                  Add
                </button>
              </div>
            </div>

            {editingTournament.posterUrl && (
              <img className="max-h-36 rounded-xl object-contain" src={editingTournament.posterUrl} alt="Current tournament poster" />
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#EAECF0] px-3 py-2">
                <ImagePlus className="h-4 w-4" />
                <span className="min-w-0 truncate">{posterUpload ? posterUpload.name : 'Upload / Replace Poster'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={savingTournament}
                  onChange={(e) => {
                    setPosterUpload(e.target.files?.[0] ?? null);
                    setTournamentSaveError('');
                  }}
                />
              </label>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-dashed border-[#EAECF0] px-3 py-2">
                <ImagePlus className="h-4 w-4" />
                <span className="min-w-0 truncate">{galleryUpload ? galleryUpload.name : 'Add Gallery Image'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  disabled={savingTournament}
                  onChange={(e) => {
                    setGalleryUpload(e.target.files?.[0] ?? null);
                    setTournamentSaveError('');
                  }}
                />
              </label>
            </div>

            <div className="flex flex-wrap gap-4 pt-1">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingTournament.isPublished}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      isPublished: e.target.checked,
                    })
                  }
                />
                <span>Published on Website</span>
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={editingTournament.isFeatured}
                  onChange={(e) =>
                    setEditingTournament({
                      ...editingTournament,
                      isFeatured: e.target.checked,
                    })
                  }
                />
                <span>Featured Tournament</span>
              </label>
            </div>

            {tournamentSaveError && <p role="alert" className="text-red-700">{tournamentSaveError}</p>}
            <button
              type="submit"
              disabled={savingTournament}
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-60"
            >
              {savingTournament ? 'Saving Tournament…' : 'Save Changes & Update Public Website'}
            </button>
          </form>
        </div>
      )}

      {/* EDIT CATEGORY MODAL */}
      {editingCategory && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleSaveCategoryEdit}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-xl space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setEditingCategory(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              Edit Category: {editingCategory.name}
            </h4>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="text-[10px] text-[#667085]">Category Name</span>
                <input
                  required
                  value={editingCategory.name}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, name: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Tournament Day Label</span>
                <input
                  required
                  value={editingCategory.dayLabel}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, dayLabel: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Event Date</span>
                <input
                  type="date"
                  value={editingCategory.eventDate ?? ''}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, eventDate: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Schedule / Reporting</span>
                <input
                  value={editingCategory.scheduleText ?? ''}
                  onChange={(e) =>
                    setEditingCategory({ ...editingCategory, scheduleText: e.target.value })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Entry Fee (₹)</span>
                <input
                  type="number"
                  required
                  value={editingCategory.entryFeeInr}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      entryFeeInr: Number(e.target.value),
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Max Seats (blank = unlimited)</span>
                <input
                  type="number"
                  value={editingCategory.maxSeats ?? ''}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      maxSeats: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">1st Prize (₹)</span>
                <input
                  type="number"
                  value={editingCategory.firstPrizeInr}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      firstPrizeInr: Number(e.target.value),
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">2nd Prize (₹)</span>
                <input
                  type="number"
                  value={editingCategory.secondPrizeInr}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      secondPrizeInr: Number(e.target.value),
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">3rd Prize (₹)</span>
                <input
                  type="number"
                  value={editingCategory.thirdPrizeInr}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      thirdPrizeInr: Number(e.target.value),
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
              <label className="block">
                <span className="text-[10px] text-[#667085]">Registration Deadline</span>
                <input
                  type="date"
                  value={editingCategory.registrationDeadline ?? ''}
                  onChange={(e) =>
                    setEditingCategory({
                      ...editingCategory,
                      registrationDeadline: e.target.value,
                    })
                  }
                  className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[10px] text-[#667085]">Eligibility Rule</span>
              <input
                value={editingCategory.eligibilityNote}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    eligibilityNote: e.target.value,
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
              />
            </label>

            <label className="block">
              <span className="text-[10px] text-[#667085]">Top 10 Awards Summary</span>
              <input
                value={editingCategory.meritRecognition}
                onChange={(e) =>
                  setEditingCategory({
                    ...editingCategory,
                    meritRecognition: e.target.value,
                  })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none mt-1 w-full rounded-xl px-3 py-2"
              />
            </label>

            <button
              type="submit"
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200"
            >
              Save Category Settings
            </button>
          </form>
        </div>
      )}

      {/* ADD CATEGORY MODAL */}
      {showAddCategory && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <form
            onSubmit={handleCreateCategory}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-3xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowAddCategory(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              Add Category to {showAddCategory.title}
            </h4>
            <div className="grid gap-3 sm:grid-cols-2">
              <input
                required
                placeholder="Category Key (e.g. u11)"
                value={newCatForm.categoryKey}
                onChange={(e) =>
                  setNewCatForm({ ...newCatForm, categoryKey: e.target.value })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                placeholder="Display Name (e.g. Under 11)"
                value={newCatForm.name}
                onChange={(e) => setNewCatForm({ ...newCatForm, name: e.target.value })}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                required
                placeholder="Day Label"
                value={newCatForm.dayLabel}
                onChange={(e) => setNewCatForm({ ...newCatForm, dayLabel: e.target.value })}
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="number"
                required
                placeholder="Entry Fee ₹"
                value={newCatForm.entryFeeInr}
                onChange={(e) =>
                  setNewCatForm({ ...newCatForm, entryFeeInr: Number(e.target.value) })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="number"
                placeholder="1st Prize ₹"
                value={newCatForm.firstPrizeInr}
                onChange={(e) =>
                  setNewCatForm({ ...newCatForm, firstPrizeInr: Number(e.target.value) })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
              <input
                type="number"
                placeholder="2nd Prize ₹"
                value={newCatForm.secondPrizeInr}
                onChange={(e) =>
                  setNewCatForm({ ...newCatForm, secondPrizeInr: Number(e.target.value) })
                }
                className="border border-[#D0D5DD] bg-white text-[#101828] placeholder:text-[#98A2B3] focus:border-[#6D4AFF] focus:outline-none rounded-xl px-3 py-2"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828]"
            >
              Add Category
            </button>
          </form>
        </div>
      )}

      {/* CATEGORY PLAYERS, ATTENDANCE & WAITLIST MODAL */}
      {viewingCatPlayers && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-md">
          <div className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 max-h-[85vh] w-full max-w-4xl overflow-y-auto rounded-3xl p-6 text-xs text-[#101828] shadow-2xl">
            <button
              type="button"
              onClick={() => setViewingCatPlayers(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <div className="flex flex-wrap items-center justify-between gap-3 pr-8">
              <div>
                <h4 className="font-display text-lg font-bold">
                  {viewingCatPlayers.category.name} — Player List &amp; Attendance
                </h4>
                <p className="text-[#667085]">{viewingCatPlayers.tournament.title}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  downloadCategoryCsv(
                    viewingCatPlayers.tournament,
                    viewingCatPlayers.category
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-1.5 font-bold text-[#101828]"
              >
                <Download className="h-3.5 w-3.5" />
                Download CSV
              </button>
            </div>

            <div className="mt-4 overflow-x-auto rounded-2xl border border-[#EAECF0]">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] text-[11px] uppercase text-[#667085]">
                  <tr>
                    <th className="px-3 py-2.5">Player</th>
                    <th className="px-3 py-2.5">CKC ID</th>
                    <th className="px-3 py-2.5">Payment</th>
                    <th className="px-3 py-2.5">Attendance</th>
                    <th className="px-3 py-2.5">Waitlist</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0]">
                  {registrations
                    .filter(
                      (r) =>
                        (r.tournament_id === viewingCatPlayers.tournament.id ||
                          (!r.tournament_id &&
                            viewingCatPlayers.tournament.id === 'mind-masters-open-s2')) &&
                        r.category_id === viewingCatPlayers.category.categoryKey
                    )
                    .map((r) => (
                      <tr key={r.id}>
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-[#101828]">{r.player_name}</p>
                          <p className="text-[11px] text-[#667085]">
                            {r.phone} • {r.email}
                          </p>
                        </td>
                        <td className="font-mono-id px-3 py-2.5 text-[#344054]">
                          {r.ckc_player_id ?? '—'}
                        </td>
                        <td className="font-mono-id px-3 py-2.5 text-[#475467]">
                          ₹{r.entry_fee_inr} ({r.payment_status})
                        </td>
                        <td className="px-3 py-2.5">
                          <select
                            value={r.attendance_status ?? 'pending'}
                            onChange={(e) =>
                              void ckcService.adminApi
                                .updateRegistrationAttendance(r.id, {
                                  attendanceStatus: e.target.value as
                                    | 'pending'
                                    | 'present'
                                    | 'absent',
                                })
                                .then(() => {
                                  onToast('Updated player attendance.');
                                  return onRefresh();
                                })
                            }
                            className="rounded border border-[#EAECF0] bg-[#F9FAFB] px-2 py-1 text-[#101828]"
                          >
                            <option value="pending">pending</option>
                            <option value="present">present</option>
                            <option value="absent">absent</option>
                          </select>
                        </td>
                        <td className="px-3 py-2.5">
                          <input
                            type="checkbox"
                            checked={Boolean(r.is_waitlisted)}
                            onChange={(e) =>
                              void ckcService.adminApi
                                .updateRegistrationAttendance(r.id, {
                                  isWaitlisted: e.target.checked,
                                })
                                .then(() => {
                                  onToast('Updated waitlist flag.');
                                  return onRefresh();
                                })
                            }
                          />
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
