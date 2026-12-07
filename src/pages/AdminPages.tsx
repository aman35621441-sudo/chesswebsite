// Admin route pages — each lazy-loads its view component so every /admin/* route gets its own split chunk
import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { useNavigate, useOutletContext } from 'react-router-dom';
import { Plus, Trash2 } from 'lucide-react';
import { ckcService } from '../services/ckcService';
import {
  AdminFinanceOverviewResponse,
  AdminInquiryRow,
  AdminOverviewResponse,
  AdminRegistrationRow,
  AnnouncementCategory,
  AnnouncementItem,
  AuditLogRow,
  ManagedTournament,
  PanelPermission,
  PlayerProfile,
} from '../types/ckc';
import { PageLoader } from '../components/PageLoader';
import { useAuth } from '../contexts/AuthContext';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { getAdminRoutePath } from '../lib/domains';

const AdminMarketingView = lazy(() =>
  import('../components/admin/AdminMarketingView').then((m) => ({ default: m.AdminMarketingView }))
);
const AdminNotificationsView = lazy(() =>
  import('../components/admin/AdminNotificationsView').then((m) => ({ default: m.AdminNotificationsView }))
);
const AdminAnalyticsView = lazy(() =>
  import('../components/admin/AdminAnalyticsView').then((m) => ({ default: m.AdminAnalyticsView }))
);
const AdminBlogView = lazy(() =>
  import('../components/admin/AdminBlogView').then((m) => ({ default: m.AdminBlogView }))
);
const AdminAppReleasesView = lazy(() =>
  import('../components/admin/AdminAppReleasesView').then((m) => ({ default: m.AdminAppReleasesView }))
);
const AdminAppControlView = lazy(() =>
  import('../components/admin/AdminAppControlView').then((m) => ({ default: m.AdminAppControlView }))
);

const AdminDashboardOverview = lazy(() =>
  import('../components/admin/AdminDashboardOverview').then((m) => ({ default: m.AdminDashboardOverview }))
);
const AdminPlayersView = lazy(() =>
  import('../components/admin/AdminPlayersView').then((m) => ({ default: m.AdminPlayersView }))
);
const AdminTeamView = lazy(() =>
  import('../components/admin/AdminTeamView').then((m) => ({ default: m.AdminTeamView }))
);
const AdminFinanceView = lazy(() =>
  import('../components/admin/AdminFinanceView').then((m) => ({ default: m.AdminFinanceView }))
);
const AdminTournamentsView = lazy(() =>
  import('../components/admin/AdminTournamentsView').then((m) => ({ default: m.AdminTournamentsView }))
);
const AdminRegistrationsView = lazy(() =>
  import('../components/admin/AdminRegistrationsView').then((m) => ({ default: m.AdminRegistrationsView }))
);
const AdminResultsAwardsView = lazy(() =>
  import('../components/admin/AdminResultsAwardsView').then((m) => ({ default: m.AdminResultsAwardsView }))
);
const AdminAcademyView = lazy(() =>
  import('../components/admin/AdminAcademyView').then((m) => ({ default: m.AdminAcademyView }))
);
const AdminEmailCenterView = lazy(() =>
  import('../components/admin/AdminEmailCenterView').then((m) => ({ default: m.AdminEmailCenterView }))
);
const AdminCmsView = lazy(() =>
  import('../components/admin/AdminCmsView').then((m) => ({ default: m.AdminCmsView }))
);
const AdminReportsView = lazy(() =>
  import('../components/admin/AdminReportsView').then((m) => ({ default: m.AdminReportsView }))
);
const AdminSettingsView = lazy(() =>
  import('../components/admin/AdminSettingsView').then((m) => ({ default: m.AdminSettingsView }))
);
const AdminAuditLogsView = lazy(() =>
  import('../components/admin/AdminAuditLogsView').then((m) => ({ default: m.AdminAuditLogsView }))
);

interface AdminOutletContext {
  overview: AdminOverviewResponse | null;
  canAccess: (perm: PanelPermission) => boolean;
  showToast: (msg: string) => void;
  reloadOverview: () => Promise<void>;
}

function useAdminCtx() {
  return useOutletContext<AdminOutletContext>();
}

function useAdminData(needs: PanelPermission[]) {
  const { session } = useAuth();
  const { canAccess } = useAdminCtx();
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [registrations, setRegistrations] = useState<AdminRegistrationRow[]>([]);
  const [inquiries, setInquiries] = useState<AdminInquiryRow[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<PlayerProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [tournaments, setTournaments] = useState<ManagedTournament[]>([]);
  const [financeOverview, setFinanceOverview] = useState<AdminFinanceOverviewResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    setError('');
    try {
      const tasks: Promise<void>[] = [];
      if (needs.includes('players') && canAccess('players'))
        tasks.push(ckcService.adminApi.getPlayers().then(setPlayers));
      if (needs.includes('registrations') && canAccess('registrations'))
        tasks.push(ckcService.adminApi.getRegistrations().then(setRegistrations));
      if (needs.includes('inquiries') && canAccess('inquiries'))
        tasks.push(ckcService.adminApi.getInquiries().then(setInquiries));
      if (needs.includes('announcements') && canAccess('announcements'))
        tasks.push(ckcService.getAnnouncements().then(setAnnouncements));
      if (needs.includes('tournaments') && canAccess('tournaments'))
        tasks.push(ckcService.adminApi.getTournaments().then(setTournaments));
      if (needs.includes('finance') && canAccess('finance'))
        tasks.push(ckcService.adminApi.getFinanceOverview().then(setFinanceOverview));
      if (needs.includes('audit_logs') && canAccess('audit_logs'))
        tasks.push(ckcService.adminApi.getAuditLogs(150).then(setAuditLogs));
      if (needs.includes('team') && canAccess('team'))
        tasks.push(ckcService.adminApi.getTeamMembers().then(setTeamMembers));
      await Promise.all(tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load data.');
    } finally {
      setLoading(false);
    }
  }, [session, canAccess]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    void load();
  }, [load]);

  return {
    players,
    registrations,
    inquiries,
    announcements,
    teamMembers,
    auditLogs,
    tournaments,
    financeOverview,
    loading,
    error,
    reload: load,
  };
}

function ErrBanner({ msg }: { msg: string }) {
  if (!msg) return null;
  return (
    <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
      {msg}
    </div>
  );
}

// ─── PAGE: Overview ──────────────────────────────────────────────────────────
export function AdminOverviewPage() {
  const { overview, canAccess } = useAdminCtx();
  const navigate = useNavigate();

  if (!overview) {
    return (
      <div className="py-10 text-center text-xs text-[#667085] animate-pulse">
        Loading overview…
      </div>
    );
  }

  return (
    <Suspense fallback={<PageLoader />}>
      <AdminDashboardOverview
        overview={overview}
        canAccess={(perm) => canAccess(perm as PanelPermission)}
        onNavigateTab={(tabId) => navigate(getAdminRoutePath(`/${tabId.replace('_', '-')}`))}
        onQuickAddPlayer={() => navigate(getAdminRoutePath('/players'))}
        onQuickCreateAnnouncement={() => navigate(getAdminRoutePath('/announcements'))}
        onQuickAddExpense={() => navigate(getAdminRoutePath('/finance'))}
        onQuickAddStaff={() => navigate(getAdminRoutePath('/team'))}
        onExportCsv={() => {}}
      />
    </Suspense>
  );
}

// ─── PAGE: Players ───────────────────────────────────────────────────────────
export function AdminPlayersPage() {
  const { showToast } = useAdminCtx();
  const { players, error, reload } = useAdminData(['players']);
  const onError = (msg: string) => console.error(msg);

  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminPlayersView
        players={players}
        openAddTrigger={0}
        onRefresh={reload}
        onToast={showToast}
        onError={onError}
      />
    </Suspense>
  );
}

// ─── PAGE: Team ──────────────────────────────────────────────────────────────
export function AdminTeamPage() {
  const { showToast } = useAdminCtx();
  const { session } = useAuth();
  const { teamMembers, error, reload } = useAdminData(['team']);
  const onError = (msg: string) => console.error(msg);

  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminTeamView
        teamMembers={teamMembers}
        currentUserId={session?.user.id ?? ''}
        openAddTrigger={0}
        onRefresh={reload}
        onToast={showToast}
        onError={onError}
      />
    </Suspense>
  );
}

// ─── PAGE: Finance ───────────────────────────────────────────────────────────
export function AdminFinancePage() {
  const { showToast } = useAdminCtx();
  const { financeOverview, tournaments, error, reload } = useAdminData(['finance', 'tournaments']);
  const onError = (msg: string) => console.error(msg);

  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminFinanceView
        financeOverview={financeOverview}
        tournaments={tournaments}
        openAddExpenseTrigger={0}
        onRefresh={reload}
        onToast={showToast}
        onError={onError}
      />
    </Suspense>
  );
}

// ─── PAGE: Tournaments ───────────────────────────────────────────────────────
export function AdminTournamentsPage() {
  const { showToast } = useAdminCtx();
  const { tournaments, registrations, error, reload } = useAdminData(['tournaments', 'registrations']);
  const onError = (msg: string) => console.error(msg);

  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminTournamentsView
        tournaments={tournaments}
        registrations={registrations}
        onRefresh={reload}
        onToast={showToast}
        onError={onError}
      />
    </Suspense>
  );
}

// ─── PAGE: Registrations ─────────────────────────────────────────────────────
export function AdminRegistrationsPage() {
  const { showToast } = useAdminCtx();
  const { registrations, tournaments, error, reload } = useAdminData(['registrations', 'tournaments']);
  const onError = (msg: string) => console.error(msg);

  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminRegistrationsView
        registrations={registrations}
        tournaments={tournaments}
        onRefresh={reload}
        onToast={showToast}
        onError={onError}
      />
    </Suspense>
  );
}

// ─── PAGE: Results & Awards ──────────────────────────────────────────────────
export function AdminResultsPage() {
  const { showToast } = useAdminCtx();
  const { tournaments, registrations, error } = useAdminData(['tournaments', 'registrations', 'certificates']);
  const onError = (msg: string) => console.error(msg);

  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminResultsAwardsView
        tournaments={tournaments}
        registrations={registrations}
        onToast={showToast}
        onError={onError}
      />
    </Suspense>
  );
}

// ─── PAGE: Academy ───────────────────────────────────────────────────────────
export function AdminAcademyPage() {
  const { showToast } = useAdminCtx();
  const onError = (msg: string) => console.error(msg);

  return (
    <Suspense fallback={<PageLoader />}>
      <AdminAcademyView onToast={showToast} onError={onError} />
    </Suspense>
  );
}

// ─── PAGE: Inquiries ─────────────────────────────────────────────────────────
export function AdminInquiriesPage() {
  const { showToast } = useAdminCtx();
  const { inquiries, loading, error, reload } = useAdminData(['inquiries']);

  return (
    <div className="space-y-4">
      <ErrBanner msg={error} />
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-[#101828]">Contact Inquiries</h2>
        <span className="font-mono-id rounded-full border border-[#EAECF0] bg-white px-3 py-1 text-xs font-semibold text-[#475467]">
          {inquiries.length} total
        </span>
      </div>
      <div className="space-y-2.5">
        {loading && <p className="text-xs text-[#667085] animate-pulse">Loading…</p>}
        {!loading && inquiries.length === 0 && (
          <div className="rounded-2xl border border-[#EAECF0] bg-white py-10 text-center text-xs text-[#667085]">
            No inquiries yet.
          </div>
        )}
        {inquiries.map((inq) => (
          <div key={inq.id} className="rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-2xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-sm font-bold text-[#101828]">{inq.name}</p>
                <p className="text-xs text-[#667085]">
                  {inq.email} {inq.phone ? `• ${inq.phone}` : ''}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#344054]">{inq.message}</p>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <span
                  className={`font-mono-id rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                    (inq.status ?? 'new') === 'new'
                      ? 'border-amber-200 bg-amber-50 text-amber-700'
                      : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {inq.status ?? 'new'}
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    await ckcService.adminApi.updateInquiry(inq.id, { status: 'resolved', adminNote: '' });
                    showToast('Marked resolved.');
                    await reload();
                  }}
                  className="text-xs font-semibold text-[#6D4AFF] hover:underline"
                >
                  Mark Resolved
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!confirm('Delete inquiry?')) return;
                    await ckcService.adminApi.deleteInquiry(inq.id);
                    showToast('Deleted.');
                    await reload();
                  }}
                  className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
                  title="Delete inquiry"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: Announcements ─────────────────────────────────────────────────────
export function AdminAnnouncementsPage() {
  const { showToast } = useAdminCtx();
  const { announcements, loading, error, reload } = useAdminData(['announcements']);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState({
    category: 'Tournaments' as AnnouncementCategory,
    title: '',
    dateLabel: 'Official Notice',
    statusTag: 'Active',
    summary: '',
    detailsText: '',
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const details = form.detailsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      if (editingId) {
        await ckcService.adminApi.updateAnnouncement(editingId, { ...form, details });
        showToast('Announcement updated.');
      } else {
        await ckcService.adminApi.createAnnouncement({ ...form, details });
        showToast('Announcement published.');
      }
      setShowForm(false);
      setEditingId(null);
      setForm({
        category: 'Tournaments',
        title: '',
        dateLabel: 'Official Notice',
        statusTag: 'Active',
        summary: '',
        detailsText: '',
      });
      await reload();
    } catch (_) {}
  };

  return (
    <div className="space-y-4">
      <ErrBanner msg={error} />
      <div className="flex items-center justify-between">
        <h2 className="font-display text-lg font-bold text-[#101828]">Announcements</h2>
        <button
          type="button"
          onClick={() => {
            setShowForm(true);
            setEditingId(null);
          }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#6D4AFF] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs hover:bg-[#5B35F5]"
        >
          <Plus className="h-3.5 w-3.5" /> New Announcement
        </button>
      </div>
      {showForm && (
        <form onSubmit={handleSave} className="space-y-3 rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-2xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#475467]">Category *</label>
              <select
                value={form.category}
                onChange={(e) => setForm((p) => ({ ...p, category: e.target.value as AnnouncementCategory }))}
                className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
              >
                {['Tournaments', 'Academy', 'Club', 'Results', 'General'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#475467]">Status Tag</label>
              <input
                value={form.statusTag}
                onChange={(e) => setForm((p) => ({ ...p, statusTag: e.target.value }))}
                className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
                placeholder="Active"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475467]">Title *</label>
            <input
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
              placeholder="Announcement title"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475467]">Date Label</label>
            <input
              value={form.dateLabel}
              onChange={(e) => setForm((p) => ({ ...p, dateLabel: e.target.value }))}
              className="w-full rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
              placeholder="Official Notice"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475467]">Summary *</label>
            <textarea
              required
              value={form.summary}
              onChange={(e) => setForm((p) => ({ ...p, summary: e.target.value }))}
              rows={2}
              className="w-full resize-none rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#475467]">Details (one bullet per line)</label>
            <textarea
              value={form.detailsText}
              onChange={(e) => setForm((p) => ({ ...p, detailsText: e.target.value }))}
              rows={4}
              className="w-full resize-none rounded-xl border border-[#D0D5DD] bg-white px-3 py-2 text-xs text-[#101828] focus:border-[#6D4AFF] focus:outline-none"
            />
          </div>
          <div className="flex gap-2">
            <button type="submit" className="rounded-xl bg-[#6D4AFF] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B35F5]">
              {editingId ? 'Update' : 'Publish'}
            </button>
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="rounded-xl border border-[#D0D5DD] bg-white px-4 py-2 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      <div className="space-y-3">
        {loading && <p className="text-xs text-[#667085] animate-pulse">Loading…</p>}
        {!loading && announcements.length === 0 && (
          <div className="rounded-2xl border border-[#EAECF0] bg-white py-10 text-center text-xs text-[#667085]">
            No announcements yet.
          </div>
        )}
        {announcements.map((ann) => (
          <div key={ann.id} className="flex items-start justify-between gap-3 rounded-2xl border border-[#EAECF0] bg-white p-5 shadow-2xs">
            <div>
              <div className="mb-1.5 flex items-center gap-2">
                <span className="font-mono-id text-[10px] font-semibold uppercase text-[#667085]">{ann.category}</span>
                <span className="font-mono-id rounded-full bg-[#F3EEFF] px-2 py-0.5 text-[10px] font-semibold text-[#6D4AFF]">
                  {ann.statusTag}
                </span>
              </div>
              <p className="font-display text-sm font-bold text-[#101828]">{ann.title}</p>
              <p className="mt-1 text-xs text-[#475467]">{ann.summary}</p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => {
                  setEditingId(ann.id);
                  setForm({
                    category: ann.category as AnnouncementCategory,
                    title: ann.title,
                    dateLabel: ann.dateLabel,
                    statusTag: ann.statusTag,
                    summary: ann.summary,
                    detailsText: (ann.details ?? []).join('\n'),
                  });
                  setShowForm(true);
                }}
                className="rounded-xl border border-[#D0D5DD] bg-white px-3 py-1.5 text-xs font-semibold text-[#344054] hover:bg-[#F9FAFB]"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (!confirm('Delete this announcement?')) return;
                  await ckcService.adminApi.deleteAnnouncement(ann.id);
                  await reload();
                  showToast('Deleted.');
                }}
                className="rounded-xl border border-rose-200 bg-rose-50 p-1.5 text-rose-600 hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ─── PAGE: Email Center ──────────────────────────────────────────────────────
export function AdminEmailCenterPage() {
  const { showToast } = useAdminCtx();
  const { tournaments, error } = useAdminData(['tournaments']);
  const onError = (msg: string) => console.error(msg);
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminEmailCenterView tournaments={tournaments} onToast={showToast} onError={onError} />
    </Suspense>
  );
}

// ─── PAGE: CMS ───────────────────────────────────────────────────────────────
export function AdminCmsPage() {
  const { showToast } = useAdminCtx();
  const { refreshConfig } = useSiteConfig();
  const onError = (msg: string) => console.error(msg);
  return (
    <Suspense fallback={<PageLoader />}>
      <AdminCmsView onPublishedChanged={refreshConfig} onToast={showToast} onError={onError} />
    </Suspense>
  );
}

// ─── PAGE: Reports ───────────────────────────────────────────────────────────
export function AdminReportsPage() {
  const { showToast } = useAdminCtx();
  const { players, registrations, tournaments, financeOverview, error } = useAdminData([
    'players',
    'registrations',
    'tournaments',
    'finance',
  ]);
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminReportsView
        players={players}
        registrations={registrations}
        tournaments={tournaments}
        financeOverview={financeOverview}
        onToast={showToast}
      />
    </Suspense>
  );
}

// ─── PAGE: Settings ──────────────────────────────────────────────────────────
export function AdminSettingsPage() {
  const { showToast } = useAdminCtx();
  const onError = (msg: string) => console.error(msg);
  return (
    <Suspense fallback={<PageLoader />}>
      <AdminSettingsView onToast={showToast} onError={onError} />
    </Suspense>
  );
}

// ─── PAGE: Audit Logs ────────────────────────────────────────────────────────
export function AdminAuditLogsPage() {
  const { auditLogs, error } = useAdminData(['audit_logs']);
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminAuditLogsView logs={auditLogs} />
    </Suspense>
  );
}

// ─── PAGE: Marketing & Sponsorships ──────────────────────────────────────────
export function AdminMarketingPage() {
  const { showToast } = useAdminCtx();
  const [error, setError] = useState('');
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminMarketingView onToast={showToast} onError={setError} />
    </Suspense>
  );
}

// ─── PAGE: Notifications Center ──────────────────────────────────────────────
export function AdminNotificationsPage() {
  const { overview, canAccess } = useAdminCtx();
  const navigate = useNavigate();
  return (
    <Suspense fallback={<PageLoader />}>
      <AdminNotificationsView
        overview={overview}
        canAccess={(p) => canAccess(p as PanelPermission)}
        onNavigate={(subPath) => navigate(getAdminRoutePath(subPath))}
      />
    </Suspense>
  );
}

// ─── PAGE: Analytics ─────────────────────────────────────────────────────────
export function AdminAnalyticsPage() {
  const { overview } = useAdminCtx();
  const { players, error } = useAdminData(['players']);
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminAnalyticsView overview={overview} players={players} />
    </Suspense>
  );
}

// ─── PAGE: Blog & SEO Articles ───────────────────────────────────────────────
export function AdminBlogPage() {
  const { showToast } = useAdminCtx();
  const [error, setError] = useState('');
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminBlogView onToast={showToast} onError={setError} />
    </Suspense>
  );
}

// ─── PAGE: Mobile App Release Management (Super Admin Only) ──────────────────
export function AdminAppReleasesPage() {
  const { showToast } = useAdminCtx();
  const [error, setError] = useState('');
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminAppReleasesView onToast={showToast} onError={setError} />
    </Suspense>
  );
}

// ─── PAGE: Mobile App Control Center (Super Admin Only) ──────────────────────
export function AdminAppControlPage() {
  const { showToast } = useAdminCtx();
  const [error, setError] = useState('');
  return (
    <Suspense fallback={<PageLoader />}>
      <ErrBanner msg={error} />
      <AdminAppControlView onToast={showToast} onError={setError} />
    </Suspense>
  );
}
