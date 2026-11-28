import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  CheckCircle2,
  ChevronRight,
  Globe,
  GraduationCap,
  IndianRupee,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Settings,
  ShieldCheck,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { ckcService } from '../services/ckcService';
import {
  AdminFinanceOverviewResponse,
  AdminInquiryRow,
  AdminOverviewResponse,
  AdminRegistrationRow,
  AdminWaitlistRow,
  AnnouncementCategory,
  AnnouncementItem,
  AuditLogRow,
  AuthSession,
  ManagedTournament,
  PanelPermission,
  PlayerProfile,
} from '../types/ckc';
import { AdminAcademyView } from './admin/AdminAcademyView';
import { AdminAuditLogsView } from './admin/AdminAuditLogsView';
import { AdminCmsView } from './admin/AdminCmsView';
import { AdminDashboardOverview } from './admin/AdminDashboardOverview';
import { AdminEmailCenterView } from './admin/AdminEmailCenterView';
import { AdminFinanceView } from './admin/AdminFinanceView';
import { AdminPlayersView } from './admin/AdminPlayersView';
import { AdminRegistrationsView } from './admin/AdminRegistrationsView';
import { AdminReportsView } from './admin/AdminReportsView';
import { AdminResultsAwardsView } from './admin/AdminResultsAwardsView';
import { AdminSettingsView } from './admin/AdminSettingsView';
import { AdminTeamView } from './admin/AdminTeamView';
import { AdminTournamentsView } from './admin/AdminTournamentsView';

interface AdminPanelModalProps {
  isOpen: boolean;
  session: AuthSession | null;
  onClose: () => void;
  onSignOut: () => void;
  onAnnouncementsChanged: () => void;
  onTournamentsChanged?: () => void;
  onSiteConfigChanged?: () => void;
}

type AdminTabId =
  | 'overview'
  | 'players'
  | 'team'
  | 'finance'
  | 'tournaments'
  | 'registrations'
  | 'certificates'
  | 'academy'
  | 'inquiries'
  | 'announcements'
  | 'email_center'
  | 'cms'
  | 'reports'
  | 'settings'
  | 'audit_logs';

const ALL_PERMISSIONS: PanelPermission[] = [
  'players',
  'tournaments',
  'registrations',
  'finance',
  'inquiries',
  'academy',
  'announcements',
  'cms',
  'certificates',
  'reports',
  'settings',
  'audit_logs',
  'team',
];

export const AdminPanelModal: React.FC<AdminPanelModalProps> = ({
  isOpen,
  session,
  onClose,
  onSignOut,
  onAnnouncementsChanged,
  onTournamentsChanged,
  onSiteConfigChanged,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTabId>('overview');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [registrations, setRegistrations] = useState<AdminRegistrationRow[]>([]);
  const [inquiries, setInquiries] = useState<AdminInquiryRow[]>([]);
  const [waitlist, setWaitlist] = useState<AdminWaitlistRow[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [teamMembers, setTeamMembers] = useState<PlayerProfile[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [tournaments, setTournaments] = useState<ManagedTournament[]>([]);
  const [financeOverview, setFinanceOverview] = useState<AdminFinanceOverviewResponse | null>(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [addPlayerTrigger, setAddPlayerTrigger] = useState(0);
  const [addExpenseTrigger, setAddExpenseTrigger] = useState(0);
  const [addTeamTrigger, setAddTeamTrigger] = useState(0);

  const [editingInquiry, setEditingInquiry] = useState<AdminInquiryRow | null>(null);
  const [inquiryNoteInput, setInquiryNoteInput] = useState('');

  const [showAnnForm, setShowAnnForm] = useState(false);
  const [editingAnnId, setEditingAnnId] = useState<string | null>(null);
  const [annForm, setAnnForm] = useState({
    category: 'Tournaments' as AnnouncementCategory,
    title: '',
    dateLabel: 'Official Notice',
    statusTag: 'Active',
    summary: '',
    detailsText: '',
  });

  const allowedPermissions: PanelPermission[] =
    session?.user.role === 'admin'
      ? ALL_PERMISSIONS
      : session?.user.panelPermissions ?? [];

  const canAccess = useCallback(
    (perm: PanelPermission) =>
      session?.user.role === 'admin' || allowedPermissions.includes(perm),
    [allowedPermissions, session?.user.role]
  );

  const loadPanelData = useCallback(async () => {
    if (!isOpen || !session) return;
    setLoading(true);
    setError('');
    try {
      const ov = await ckcService.adminApi.getOverview();
      setOverview(ov);

      const tasks: Promise<void>[] = [];
      if (canAccess('players')) {
        tasks.push(ckcService.adminApi.getPlayers().then(setPlayers));
      }
      if (canAccess('registrations')) {
        tasks.push(ckcService.adminApi.getRegistrations().then(setRegistrations));
      }
      if (canAccess('inquiries')) {
        tasks.push(ckcService.adminApi.getInquiries().then(setInquiries));
      }
      if (canAccess('academy')) {
        tasks.push(ckcService.adminApi.getWaitlist().then(setWaitlist));
      }
      if (canAccess('announcements')) {
        tasks.push(ckcService.getAnnouncements().then(setAnnouncements));
      }
      if (canAccess('tournaments')) {
        tasks.push(ckcService.adminApi.getTournaments().then(setTournaments));
      } else if (canAccess('certificates') || canAccess('reports')) {
        tasks.push(ckcService.getPublicTournaments().then(setTournaments));
      }
      if (canAccess('finance')) {
        tasks.push(ckcService.adminApi.getFinanceOverview().then(setFinanceOverview));
      }
      if (canAccess('audit_logs')) {
        tasks.push(ckcService.adminApi.getAuditLogs(150).then(setAuditLogs));
      }
      if (canAccess('team')) {
        tasks.push(ckcService.adminApi.getTeamMembers().then(setTeamMembers));
      }

      await Promise.all(tasks);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load panel data.');
    } finally {
      setLoading(false);
    }
  }, [canAccess, isOpen, session]);

  useEffect(() => {
    if (isOpen) {
      void loadPanelData();
    }
  }, [isOpen, loadPanelData]);

  if (!isOpen || !session) return null;

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 4000);
  };

  const handleSaveInquiryUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingInquiry) return;
    setError('');
    try {
      await ckcService.adminApi.updateInquiry(editingInquiry.id, {
        status: editingInquiry.status,
        adminNote: inquiryNoteInput,
      });
      setEditingInquiry(null);
      showToast('Contact inquiry updated.');
      await loadPanelData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update inquiry.');
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    if (!window.confirm('Delete this inquiry permanently? This action will be recorded in the audit log.')) {
      return;
    }
    setError('');
    try {
      await ckcService.adminApi.deleteInquiry(id);
      showToast('Inquiry deleted.');
      await loadPanelData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete inquiry.');
    }
  };

  const handleSaveAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const details = annForm.detailsText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    try {
      if (editingAnnId) {
        await ckcService.adminApi.updateAnnouncement(editingAnnId, {
          category: annForm.category,
          title: annForm.title,
          dateLabel: annForm.dateLabel,
          statusTag: annForm.statusTag,
          summary: annForm.summary,
          details,
        });
        showToast('Announcement updated on website.');
      } else {
        await ckcService.adminApi.createAnnouncement({
          category: annForm.category,
          title: annForm.title,
          dateLabel: annForm.dateLabel,
          statusTag: annForm.statusTag,
          summary: annForm.summary,
          details,
        });
        showToast('Announcement published to website.');
      }
      setShowAnnForm(false);
      setEditingAnnId(null);
      setAnnForm({
        category: 'Tournaments',
        title: '',
        dateLabel: 'Official Notice',
        statusTag: 'Active',
        summary: '',
        detailsText: '',
      });
      onAnnouncementsChanged();
      await loadPanelData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save announcement.');
    }
  };

  const handleDeleteAnnouncement = async (id: string) => {
    if (!window.confirm('Remove this announcement from the public website? This action is audit logged.')) {
      return;
    }
    setError('');
    try {
      await ckcService.adminApi.deleteAnnouncement(id);
      onAnnouncementsChanged();
      showToast('Announcement removed.');
      await loadPanelData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete announcement.');
    }
  };

  const handleExportCsv = () => {
    const rows = registrations.length > 0 ? registrations : overview?.recentRegistrations ?? [];
    const header = [
      'Registration ID',
      'Player ID',
      'Player Name',
      'Category',
      'Fee INR',
      'Email',
      'Phone',
      'City',
      'Gateway',
      'Payment Status',
      'Created At',
    ];
    const csvLines = [
      header.join(','),
      ...rows.map((r) =>
        [
          r.id,
          r.ckc_player_id ?? '',
          r.player_name,
          r.category_name,
          r.entry_fee_inr,
          r.email,
          r.phone,
          r.city,
          r.preferred_gateway,
          r.payment_status,
          r.created_at,
        ]
          .map((cell) => `"${String(cell).replaceAll('"', '""')}"`)
          .join(',')
      ),
    ];
    const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ckc-registrations-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
    showToast(`Exported ${rows.length} registration row(s) to CSV.`);
  };

  interface SidebarNavItem {
    id: AdminTabId;
    label: string;
    group: string;
    icon: React.ComponentType<{ className?: string }>;
    visible: boolean;
    badge?: number;
    phaseTag?: string;
  }

  const navGroups: { groupLabel: string; items: SidebarNavItem[] }[] = [
    {
      groupLabel: 'ORGANIZATION',
      items: [
        {
          id: 'overview',
          label: 'Overview',
          group: 'Organization',
          icon: LayoutDashboard,
          visible: true,
        },
        {
          id: 'players',
          label: 'Players & KYC',
          group: 'Organization',
          icon: Users,
          visible: canAccess('players'),
          badge: overview?.metrics.totalRegisteredPlayers,
        },
        {
          id: 'team',
          label: 'Staff & RBAC',
          group: 'Organization',
          icon: ShieldCheck,
          visible: canAccess('team'),
          badge: teamMembers.length || undefined,
        },
        {
          id: 'finance',
          label: 'Finance & Ledger',
          group: 'Organization',
          icon: IndianRupee,
          visible: canAccess('finance'),
        },
      ],
    },
    {
      groupLabel: 'EVENTS',
      items: [
        {
          id: 'tournaments',
          label: 'Tournaments & S2',
          group: 'Events',
          icon: Trophy,
          visible: canAccess('tournaments'),
        },
        {
          id: 'registrations',
          label: 'Registrations',
          group: 'Events',
          icon: Award,
          visible: canAccess('registrations'),
          badge: overview?.metrics.totalTournamentRegistrations,
        },
        {
          id: 'certificates',
          label: 'Results & Awards',
          group: 'Events',
          icon: Award,
          visible: canAccess('certificates'),
        },
      ],
    },
    {
      groupLabel: 'ACADEMY',
      items: [
        {
          id: 'academy',
          label: 'Academy & Waitlist',
          group: 'Academy',
          icon: GraduationCap,
          visible: canAccess('academy'),
          badge: overview?.metrics.totalWaitlist,
        },
      ],
    },
    {
      groupLabel: 'COMMUNICATION',
      items: [
        {
          id: 'inquiries',
          label: 'Contact Messages',
          group: 'Communication',
          icon: MessageSquare,
          visible: canAccess('inquiries'),
          badge: overview?.metrics.totalInquiries,
        },
        {
          id: 'announcements',
          label: 'Announcements',
          group: 'Communication',
          icon: Megaphone,
          visible: canAccess('announcements'),
        },
        {
          id: 'email_center',
          label: 'Email Center',
          group: 'Communication',
          icon: Mail,
          visible: canAccess('announcements'),
        },
      ],
    },
    {
      groupLabel: 'WEBSITE',
      items: [
        {
          id: 'cms',
          label: 'Content CMS & SEO',
          group: 'Website',
          icon: Globe,
          visible: canAccess('cms'),
        },
      ],
    },
    {
      groupLabel: 'SYSTEM',
      items: [
        {
          id: 'reports',
          label: 'Reports & Export',
          group: 'System',
          icon: BarChart3,
          visible: canAccess('reports'),
        },
        {
          id: 'settings',
          label: 'Settings',
          group: 'System',
          icon: Settings,
          visible: canAccess('settings'),
        },
        {
          id: 'audit_logs',
          label: 'Audit Logs',
          group: 'System',
          icon: Activity,
          visible: canAccess('audit_logs'),
          badge: auditLogs.length || undefined,
        },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const currentNavItem =
    allNavItems.find((i) => i.id === activeTab) ?? allNavItems[0];

  const unreadInquiriesCount = inquiries.filter(
    (i) => (i.status ?? 'new') === 'new'
  ).length;
  const pendingRegCount = overview?.metrics.pendingRegistrations ?? 0;
  const totalAlerts = unreadInquiriesCount + pendingRegCount;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/55 text-white backdrop-blur-2xl"
      role="dialog"
      aria-modal="true"
      aria-label="Chess Knight Club Admin and Member Panel"
    >
      {/* Top Bar with Breadcrumbs & Notification Center */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-black/75 px-4 py-3 backdrop-blur-2xl sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden rounded-xl border border-white/15 bg-white/[0.06] p-2 text-zinc-200 transition-colors hover:border-white/40 hover:text-white md:inline-flex"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white hover:border-white/50 hover:bg-white/12"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Website
          </button>

          <div>
            <div className="flex items-center gap-1.5 text-xs">
              <span className="font-display font-bold text-white">
                CKC {session.user.role === 'admin' ? 'Admin' : 'Staff'}
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
              <span className="text-zinc-400">{currentNavItem.group}</span>
              <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
              <span className="font-semibold text-white">{currentNavItem.label}</span>
            </div>
            <p className="font-mono-id text-[10px] text-zinc-400">
              {session.user.username ?? session.user.email} •{' '}
              {session.user.role.toUpperCase()}
              {session.user.department ? ` • ${session.user.department}` : ''} •{' '}
              {overview?.storageEngine ?? '...'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {/* Notification Center */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications((s) => !s)}
              className="relative inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white hover:border-white/50"
              aria-label="Open notifications"
            >
              <Bell className="h-3.5 w-3.5" />
              {totalAlerts > 0 && (
                <span className="font-mono-id rounded-full bg-white px-1.5 py-0.2 text-[10px] font-bold text-black">
                  {totalAlerts}
                </span>
              )}
            </button>

            {showNotifications && (
              <div className="liquid-glass-modal absolute right-0 mt-2 w-80 rounded-2xl p-4 shadow-2xl">
                <div className="flex items-center justify-between border-b border-white/10 pb-2">
                  <span className="font-display text-xs font-bold text-white">
                    Live Panel Alerts
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="text-zinc-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('inquiries');
                      setShowNotifications(false);
                    }}
                    className="liquid-glass-subtle flex w-full items-center justify-between rounded-xl p-2.5 text-left hover:border-white/35"
                  >
                    <span>Unread Contact Inquiries</span>
                    <strong className="font-mono-id text-white">{unreadInquiriesCount}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('registrations');
                      setShowNotifications(false);
                    }}
                    className="liquid-glass-subtle flex w-full items-center justify-between rounded-xl p-2.5 text-left hover:border-white/35"
                  >
                    <span>Pending Tournament Payments</span>
                    <strong className="font-mono-id text-amber-300">{pendingRegCount}</strong>
                  </button>
                  {overview?.recentAdminActivity[0] && (
                    <div className="rounded-xl border border-white/10 bg-black/40 p-2.5 text-[11px] text-zinc-300">
                      <p className="font-semibold text-white">Latest Audit Event</p>
                      <p className="mt-0.5 line-clamp-2">
                        {overview.recentAdminActivity[0].summary}
                      </p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadPanelData()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/[0.06] px-3 py-1.5 text-xs font-semibold text-white hover:border-white/50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onSignOut();
            }}
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-xs font-bold text-black hover:bg-zinc-200"
          >
            <LogOut className="h-3.5 w-3.5" />
            Sign Out
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex flex-1 overflow-hidden">
        {/* Grouped & Collapsible Desktop Sidebar */}
        <aside
          className={`hidden shrink-0 overflow-y-auto border-r border-white/10 bg-black/50 p-3 backdrop-blur-xl transition-all duration-200 md:block ${
            sidebarCollapsed ? 'w-[74px]' : 'w-64'
          }`}
        >
          <nav className="space-y-4">
            {navGroups.map((group) => {
              const visibleItems = group.items.filter((i) => i.visible);
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.groupLabel}>
                  {!sidebarCollapsed && (
                    <p className="mb-1.5 px-2.5 font-mono-id text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                      {group.groupLabel}
                    </p>
                  )}
                  <div className="space-y-1">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      const active = activeTab === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          title={item.label}
                          onClick={() => setActiveTab(item.id)}
                          className={`flex w-full items-center ${
                            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                          } rounded-xl py-2.5 text-left text-xs font-semibold transition-colors ${
                            active
                              ? 'bg-white text-black shadow-[0_0_20px_rgba(255,255,255,0.2)]'
                              : 'text-zinc-200 hover:bg-white/10 hover:text-white'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <Icon className="h-4 w-4 shrink-0" />
                            {!sidebarCollapsed && <span>{item.label}</span>}
                          </span>
                          {!sidebarCollapsed &&
                            (typeof item.badge === 'number' ? (
                              <span
                                className={`rounded-full px-2 py-0.5 font-mono-id text-[10px] ${
                                  active
                                    ? 'bg-black/20 text-black'
                                    : 'bg-white/10 text-zinc-200'
                                }`}
                              >
                                {item.badge}
                              </span>
                            ) : item.phaseTag ? (
                              <span
                                className={`rounded px-1.5 py-0.5 font-mono-id text-[9px] uppercase ${
                                  active
                                    ? 'bg-black/15 text-black'
                                    : 'border border-white/15 text-zinc-400'
                                }`}
                              >
                                {item.phaseTag}
                              </span>
                            ) : null)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Content Area */}
        <main className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mb-4 flex flex-wrap gap-2 md:hidden">
            {allNavItems
              .filter((i) => i.visible)
              .map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                    activeTab === item.id
                      ? 'bg-white text-black'
                      : 'border border-white/15 bg-black/50 text-zinc-200'
                  }`}
                >
                  {item.label}
                </button>
              ))}
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-950/50 px-4 py-3 text-xs font-medium text-rose-200">
              {error}
            </div>
          )}
          {feedback && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-4 py-3 text-xs font-medium text-emerald-200">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {feedback}
            </div>
          )}

          {/* 1. OVERVIEW */}
          {activeTab === 'overview' && overview && (
            <AdminDashboardOverview
              overview={overview}
              canAccess={(perm) => canAccess(perm as PanelPermission)}
              onNavigateTab={(tabId) => setActiveTab(tabId as AdminTabId)}
              onQuickAddPlayer={() => {
                setActiveTab('players');
                setAddPlayerTrigger((n) => n + 1);
              }}
              onQuickCreateAnnouncement={() => {
                setActiveTab('announcements');
                setEditingAnnId(null);
                setAnnForm({
                  category: 'Tournaments',
                  title: '',
                  dateLabel: 'Official Notice',
                  statusTag: 'Active',
                  summary: '',
                  detailsText: '',
                });
                setShowAnnForm(true);
              }}
              onQuickAddExpense={() => {
                setActiveTab('finance');
                setAddExpenseTrigger((n) => n + 1);
              }}
              onQuickAddStaff={() => {
                setActiveTab('team');
                setAddTeamTrigger((n) => n + 1);
              }}
              onExportCsv={handleExportCsv}
            />
          )}

          {/* 2. PLAYERS DATABASE & KYC */}
          {activeTab === 'players' && canAccess('players') && (
            <AdminPlayersView
              players={players}
              openAddTrigger={addPlayerTrigger}
              onRefresh={loadPanelData}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 3. REGISTRATION CONTROL */}
          {activeTab === 'registrations' && canAccess('registrations') && (
            <AdminRegistrationsView
              registrations={registrations}
              tournaments={tournaments}
              onRefresh={loadPanelData}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 4. CONTACT US MESSAGES */}
          {activeTab === 'inquiries' && canAccess('inquiries') && (
            <div className="space-y-4">
              <h3 className="font-display text-lg font-bold text-white">
                Contact Us Messages Inbox ({inquiries.length})
              </h3>
              <div className="grid gap-4">
                {inquiries.map((inq) => (
                  <div
                    key={inq.id}
                    className="liquid-glass rounded-xl p-5 shadow-xl"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded border border-white/25 bg-white/10 px-2.5 py-1 font-mono-id text-[10px] font-semibold uppercase text-zinc-200">
                            {inq.category}
                          </span>
                          <span className="rounded border border-white/15 bg-black/50 px-2.5 py-1 font-mono-id text-[10px] font-semibold uppercase text-white">
                            {inq.status ?? 'new'}
                          </span>
                          <span className="font-mono-id text-[11px] text-zinc-400">
                            {new Date(inq.created_at).toLocaleString()}
                          </span>
                        </div>
                        <h4 className="mt-2 font-display text-base font-bold text-white">
                          {inq.name} — {inq.email}
                        </h4>
                        <p className="text-xs text-zinc-300">
                          Phone: {inq.phone || 'N/A'} • Org: {inq.organization || 'N/A'} •
                          Dept: {inq.target_mailbox}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingInquiry(inq);
                            setInquiryNoteInput(inq.admin_note ?? '');
                          }}
                          className="rounded bg-white px-3 py-1.5 text-xs font-bold text-black"
                        >
                          Update Status / Note
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteInquiry(inq.id)}
                          className="rounded border border-rose-500/35 p-1.5 text-rose-400 hover:bg-rose-950/50"
                          title="Delete inquiry"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    <p className="mt-3 whitespace-pre-wrap rounded-lg border border-white/10 bg-black/45 p-3.5 text-xs leading-relaxed text-zinc-200">
                      {inq.message}
                    </p>
                    {inq.admin_note && (
                      <p className="mt-2 text-xs text-zinc-200">
                        <strong>Admin Note:</strong> {inq.admin_note}
                      </p>
                    )}
                  </div>
                ))}
                {inquiries.length === 0 && (
                  <div className="liquid-glass rounded-xl p-8 text-center text-xs text-zinc-400">
                    No Contact Us messages received yet.
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 5. ACADEMY MANAGEMENT (Courses, Coaches, Batches, Live RTMP, Attendance, Waitlist) */}
          {activeTab === 'academy' && canAccess('academy') && (
            <AdminAcademyView onToast={showToast} onError={setError} />
          )}

          {/* 6. ANNOUNCEMENTS CMS */}
          {activeTab === 'announcements' && canAccess('announcements') && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-lg font-bold text-white">
                  Website Announcements Manager
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    setEditingAnnId(null);
                    setAnnForm({
                      category: 'Tournaments',
                      title: '',
                      dateLabel: 'Official Notice',
                      statusTag: 'Active',
                      summary: '',
                      detailsText: '',
                    });
                    setShowAnnForm(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-bold text-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Announcement
                </button>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="liquid-glass rounded-xl p-5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="rounded border border-white/25 bg-white/10 px-2.5 py-1 font-mono-id text-[10px] font-semibold uppercase text-zinc-200">
                        {a.category} • {a.statusTag}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingAnnId(a.id);
                            setAnnForm({
                              category: a.category,
                              title: a.title,
                              dateLabel: a.dateLabel,
                              statusTag: a.statusTag,
                              summary: a.summary,
                              detailsText: a.details.join('\n'),
                            });
                            setShowAnnForm(true);
                          }}
                          className="rounded border border-white/20 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-white hover:border-white/50"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteAnnouncement(a.id)}
                          className="rounded border border-rose-500/35 p-1 text-rose-400 hover:bg-rose-950/50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <h4 className="mt-2.5 font-display text-sm font-bold text-white">
                      {a.title}
                    </h4>
                    <p className="mt-1.5 text-xs text-zinc-300">{a.summary}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 7. STAFF, DEPARTMENTS & RBAC */}
          {activeTab === 'team' && canAccess('team') && (
            <AdminTeamView
              teamMembers={teamMembers}
              currentUserId={session.user.id}
              openAddTrigger={addTeamTrigger}
              onRefresh={loadPanelData}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 8. FULL TOURNAMENT CONTROL & MIND MASTERS SEASON 2 */}
          {activeTab === 'tournaments' && canAccess('tournaments') && (
            <AdminTournamentsView
              tournaments={tournaments}
              registrations={registrations}
              onRefresh={async () => {
                await loadPanelData();
                onTournamentsChanged?.();
              }}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 9. PAYMENT & FINANCE CONTROL */}
          {activeTab === 'finance' && canAccess('finance') && (
            <AdminFinanceView
              financeOverview={financeOverview}
              tournaments={tournaments}
              openAddExpenseTrigger={addExpenseTrigger}
              onRefresh={loadPanelData}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 10. IMMUTABLE AUDIT LOGS */}
          {activeTab === 'audit_logs' && canAccess('audit_logs') && (
            <AdminAuditLogsView logs={auditLogs} />
          )}

          {/* 11. WEBSITE CONTROL CENTER (CMS & SEO) */}
          {activeTab === 'cms' && canAccess('cms') && (
            <AdminCmsView
              onPublishedChanged={onSiteConfigChanged}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 12. TARGETED EMAIL & NOTIFICATION CENTER */}
          {activeTab === 'email_center' && canAccess('announcements') && (
            <AdminEmailCenterView
              tournaments={tournaments}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 13. RESULTS, WINNERS & TOP-10 CERTIFICATES */}
          {activeTab === 'certificates' && canAccess('certificates') && (
            <AdminResultsAwardsView
              tournaments={tournaments}
              registrations={registrations}
              onToast={showToast}
              onError={setError}
            />
          )}

          {/* 14. ANALYTICS & CSV/EXCEL REPORTS */}
          {activeTab === 'reports' && canAccess('reports') && (
            <AdminReportsView
              players={players}
              registrations={registrations}
              tournaments={tournaments}
              financeOverview={financeOverview}
              onToast={showToast}
            />
          )}

          {/* 15. CLUB, GATEWAY & SECURITY SETTINGS */}
          {activeTab === 'settings' && canAccess('settings') && (
            <AdminSettingsView onToast={showToast} onError={setError} />
          )}
        </main>
      </div>

      {/* UPDATE INQUIRY MODAL */}
      {editingInquiry && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveInquiryUpdate}
            className="liquid-glass-modal relative w-full max-w-md space-y-3 rounded-2xl p-6 text-xs text-white shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setEditingInquiry(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-zinc-400"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              Update Message ({editingInquiry.name})
            </h4>
            <select
              value={editingInquiry.status ?? 'new'}
              onChange={(e) =>
                setEditingInquiry({
                  ...editingInquiry,
                  status: e.target.value as AdminInquiryRow['status'],
                })
              }
              className="w-full rounded border border-white/15 bg-zinc-950 px-3 py-2 text-white"
            >
              <option value="new">new</option>
              <option value="in_progress">in_progress</option>
              <option value="contacted">contacted</option>
              <option value="resolved">resolved</option>
            </select>
            <textarea
              rows={3}
              value={inquiryNoteInput}
              onChange={(e) => setInquiryNoteInput(e.target.value)}
              placeholder="Internal team follow-up note..."
              className="w-full rounded border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
            <button
              type="submit"
              className="w-full rounded bg-white hover:bg-zinc-200 py-2.5 text-xs font-bold text-black"
            >
              Save Inquiry Update
            </button>
          </form>
        </div>
      )}

      {/* ADD / EDIT ANNOUNCEMENT MODAL */}
      {showAnnForm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleSaveAnnouncement}
            className="liquid-glass-modal relative w-full max-w-lg space-y-3 rounded-2xl p-6 text-xs text-white shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setShowAnnForm(false)}
              className="absolute right-4 top-4 rounded p-1.5 text-zinc-400"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              {editingAnnId ? 'Edit Website Announcement' : 'Add Website Announcement'}
            </h4>
            <div className="grid grid-cols-2 gap-3">
              <select
                value={annForm.category}
                onChange={(e) =>
                  setAnnForm({
                    ...annForm,
                    category: e.target.value as AnnouncementCategory,
                  })
                }
                className="rounded border border-white/15 bg-zinc-950 px-3 py-2 text-white"
              >
                <option value="Tournaments">Tournaments</option>
                <option value="Academy">Academy</option>
                <option value="Platform">Platform</option>
              </select>
              <input
                placeholder="Status Tag (e.g. Upcoming)"
                value={annForm.statusTag}
                onChange={(e) => setAnnForm({ ...annForm, statusTag: e.target.value })}
                className="rounded border border-white/15 bg-black/60 px-3 py-2 text-white"
              />
            </div>
            <input
              required
              placeholder="Headline *"
              value={annForm.title}
              onChange={(e) => setAnnForm({ ...annForm, title: e.target.value })}
              className="w-full rounded border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
            <textarea
              required
              rows={2}
              placeholder="Summary *"
              value={annForm.summary}
              onChange={(e) => setAnnForm({ ...annForm, summary: e.target.value })}
              className="w-full rounded border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
            <textarea
              rows={3}
              placeholder="Bullet details (one per line)"
              value={annForm.detailsText}
              onChange={(e) => setAnnForm({ ...annForm, detailsText: e.target.value })}
              className="w-full rounded border border-white/15 bg-black/60 px-3 py-2 text-white"
            />
            <button
              type="submit"
              className="w-full rounded bg-white hover:bg-zinc-200 py-2.5 text-xs font-bold text-black"
            >
              {editingAnnId ? 'Save Changes' : 'Publish Announcement'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
