import React, { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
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
  KeyRound,
  LayoutDashboard,
  LogOut,
  Mail,
  Megaphone,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  RefreshCw,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { getAdminRoutePath, getPublicUrl, isAdminSubdomain } from '../lib/domains';
import { ckcService } from '../services/ckcService';
import {
  AdminOverviewResponse,
  AuditLogRow,
  PanelPermission,
  PlayerProfile,
} from '../types/ckc';

const ALL_PERMISSIONS: PanelPermission[] = [
  'players', 'tournaments', 'registrations', 'finance', 'inquiries',
  'academy', 'announcements', 'marketing', 'cms', 'certificates', 'reports', 'settings', 'audit_logs', 'team',
];

interface NavItem {
  path: string;
  label: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
  permission?: PanelPermission;
  superAdminOnly?: boolean;
  badge?: number;
}

export function AdminLayout() {
  const { session, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRow[]>([]);
  const [teamMembers, setTeamMembers] = useState<PlayerProfile[]>([]);
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState('');

  const allowedPermissions: PanelPermission[] =
    session?.user.role === 'admin' ? ALL_PERMISSIONS : (session?.user.panelPermissions ?? []);

  const canAccess = useCallback(
    (perm: PanelPermission) =>
      session?.user.role === 'admin' || allowedPermissions.includes(perm),
    [allowedPermissions, session?.user.role]
  );

  const loadOverview = useCallback(async () => {
    if (!session) return;
    setLoading(true);
    try {
      const ov = await ckcService.adminApi.getOverview();
      setOverview(ov);
      if (canAccess('audit_logs')) {
        const logs = await ckcService.adminApi.getAuditLogs(50);
        setAuditLogs(logs);
      }
      if (canAccess('team')) {
        const team = await ckcService.adminApi.getTeamMembers();
        setTeamMembers(team);
      }
    } catch (_) {}
    finally { setLoading(false); }
  }, [session, canAccess]);

  useEffect(() => { void loadOverview(); }, [loadOverview]);

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 4000);
  };

  const unreadInquiriesCount = overview?.metrics.totalInquiries ?? 0;
  const pendingRegCount = overview?.metrics.pendingRegistrations ?? 0;
  const totalAlerts = unreadInquiriesCount + pendingRegCount;

  const navGroups: { groupLabel: string; items: NavItem[] }[] = [
    {
      groupLabel: 'ORGANIZATION',
      items: [
        { path: getAdminRoutePath(''), label: 'Overview', group: 'Organization', icon: LayoutDashboard },
        { path: getAdminRoutePath('/players'), label: 'Players & KYC', group: 'Organization', icon: Users, permission: 'players', badge: overview?.metrics.totalRegisteredPlayers },
        { path: getAdminRoutePath('/team'), label: 'Staff & RBAC', group: 'Organization', icon: ShieldCheck, permission: 'team', badge: teamMembers.length || undefined },
        { path: getAdminRoutePath('/finance'), label: 'Finance & Ledger', group: 'Organization', icon: IndianRupee, permission: 'finance' },
      ],
    },
    {
      groupLabel: 'EVENTS',
      items: [
        { path: getAdminRoutePath('/tournaments'), label: 'Tournaments', group: 'Events', icon: Trophy, permission: 'tournaments' },
        { path: getAdminRoutePath('/registrations'), label: 'Registrations', group: 'Events', icon: Award, permission: 'registrations', badge: overview?.metrics.totalTournamentRegistrations },
        { path: getAdminRoutePath('/results'), label: 'Results & Awards', group: 'Events', icon: Award, permission: 'certificates' },
      ],
    },
    {
      groupLabel: 'ACADEMY',
      items: [
        { path: getAdminRoutePath('/academy'), label: 'Academy & Waitlist', group: 'Academy', icon: GraduationCap, permission: 'academy', badge: overview?.metrics.totalWaitlist },
      ],
    },
    {
      groupLabel: 'MARKETING & COMMS',
      items: [
        { path: getAdminRoutePath('/marketing'), label: 'Marketing & Sponsors', group: 'Marketing', icon: Globe, permission: 'marketing' },
        { path: getAdminRoutePath('/inquiries'), label: 'Contact Messages', group: 'Communication', icon: MessageSquare, permission: 'inquiries' },
        { path: getAdminRoutePath('/announcements'), label: 'Announcements', group: 'Communication', icon: Megaphone, permission: 'announcements' },
        { path: getAdminRoutePath('/email-center'), label: 'Email Center', group: 'Communication', icon: Mail, permission: 'announcements' },
        { path: getAdminRoutePath('/notifications'), label: 'Notifications', group: 'Communication', icon: Bell, badge: totalAlerts || undefined },
      ],
    },
    {
      groupLabel: 'WEBSITE',
      items: [
        { path: getAdminRoutePath('/cms'), label: 'Content CMS & SEO', group: 'Website', icon: Globe, permission: 'cms' },
        { path: getAdminRoutePath('/blog'), label: 'Blog & Articles', group: 'Website', icon: Megaphone, permission: 'cms' },
      ],
    },
    {
      groupLabel: 'SYSTEM',
      items: [
        { path: getAdminRoutePath('/analytics'), label: 'Analytics', group: 'System', icon: BarChart3, permission: 'reports' },
        { path: getAdminRoutePath('/reports'), label: 'Reports & Export', group: 'System', icon: BarChart3, permission: 'reports' },
        { path: getAdminRoutePath('/app-control'), label: 'App Control', group: 'System', icon: SlidersHorizontal, superAdminOnly: true },
        { path: getAdminRoutePath('/app-releases'), label: 'App Management', group: 'System', icon: Smartphone, superAdminOnly: true },
        { path: getAdminRoutePath('/settings'), label: 'Settings', group: 'System', icon: Settings, permission: 'settings' },
        { path: getAdminRoutePath('/audit-logs'), label: 'Audit Logs', group: 'System', icon: Activity, permission: 'audit_logs', badge: auditLogs.length || undefined },
      ],
    },
  ];

  if (!session) return null;

  const overviewPath = getAdminRoutePath('');
  const isOverviewRoute =
    location.pathname === overviewPath ||
    location.pathname === `${overviewPath}/` ||
    location.pathname === '/admin' ||
    location.pathname === '/admin/';

  const userInitials = (session.user.fullName || session.user.username || 'CKC')
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#F7F8FC] text-[#101828]">
      {/* Top Bar */}
      <header className="relative z-20 flex flex-wrap items-center justify-between gap-3 border-b border-[#EAECF0] bg-white px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-2 text-[#475467] transition-colors hover:border-[#D0D5DD] hover:text-[#101828] md:inline-flex"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>

          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6D4AFF] text-sm font-bold text-white shadow-sm">
              ♞
            </div>
            <div>
              <div className="flex items-center gap-1.5 text-sm">
                <span className="font-display font-bold text-[#101828]">
                  CKC {session.user.role === 'admin' ? 'Admin' : 'Staff'}
                </span>
                <ChevronRight className="h-3.5 w-3.5 text-[#98A2B3]" />
                <span className="font-semibold text-[#6D4AFF]">
                  {isOverviewRoute ? 'Dashboard' : 'Workspace'}
                </span>
              </div>
              <p className="font-mono-id text-[10px] text-[#667085]">
                {session.user.username ?? session.user.email} • {session.user.role.toUpperCase()}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (isAdminSubdomain()) {
                window.location.href = getPublicUrl('/');
              } else {
                navigate('/');
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3 py-2 text-xs font-semibold text-[#344054] shadow-2xs transition-colors hover:bg-[#F9FAFB]"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#667085]" />
            <span className="hidden sm:inline">Website</span>
          </button>

          {canAccess('inquiries') && (
            <button
              type="button"
              onClick={() => navigate(getAdminRoutePath('/inquiries'))}
              title="Contact Inquiries"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#EAECF0] bg-white text-[#475467] shadow-2xs transition-colors hover:bg-[#F9FAFB] hover:text-[#101828]"
            >
              <Mail className="h-4 w-4" />
              {unreadInquiriesCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6D4AFF] px-1 text-[9px] font-bold text-white">
                  {unreadInquiriesCount}
                </span>
              )}
            </button>
          )}

          {/* Notifications */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowNotifications((s) => !s)}
              className="relative inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-2.5 text-xs font-semibold text-[#475467] shadow-2xs transition-colors hover:bg-[#F9FAFB] hover:text-[#101828]"
              aria-label="Open notifications"
            >
              <Bell className="h-4 w-4" />
              {totalAlerts > 0 && (
                <span className="font-mono-id rounded-full bg-[#F3EEFF] px-1.5 py-0.5 text-[10px] font-bold text-[#6D4AFF]">
                  {totalAlerts}
                </span>
              )}
            </button>
            {showNotifications && (
              <div className="absolute right-0 z-50 mt-2 w-80 rounded-2xl border border-[#EAECF0] bg-white p-4 shadow-xl">
                <div className="flex items-center justify-between border-b border-[#F2F4F7] pb-2">
                  <span className="font-display text-xs font-bold text-[#101828]">Live Panel Alerts</span>
                  <button type="button" onClick={() => setShowNotifications(false)} className="text-[#667085] hover:text-[#101828]">
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-3 space-y-2 text-xs">
                  <button
                    type="button"
                    onClick={() => { navigate(getAdminRoutePath('/inquiries')); setShowNotifications(false); }}
                    className="flex w-full items-center justify-between rounded-xl border border-[#F2F4F7] bg-[#F9FAFB] p-2.5 text-left text-[#344054] hover:bg-[#F3EEFF]"
                  >
                    <span>Unread Contact Inquiries</span>
                    <strong className="font-mono-id text-[#6D4AFF]">{unreadInquiriesCount}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => { navigate(getAdminRoutePath('/registrations')); setShowNotifications(false); }}
                    className="flex w-full items-center justify-between rounded-xl border border-[#F2F4F7] bg-[#F9FAFB] p-2.5 text-left text-[#344054] hover:bg-[#F3EEFF]"
                  >
                    <span>Pending Tournament Payments</span>
                    <strong className="font-mono-id text-amber-600">{pendingRegCount}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => { navigate(getAdminRoutePath('/notifications')); setShowNotifications(false); }}
                    className="w-full rounded-xl bg-[#6D4AFF] py-2 text-center text-[11px] font-semibold text-white hover:bg-[#5B35F5]"
                  >
                    View All Notifications →
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            title="Refresh data"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3 text-xs font-semibold text-[#344054] shadow-2xs transition-colors hover:bg-[#F9FAFB]"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#667085] ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/forgot-password')}
            title="Reset password via email OTP"
            className="hidden h-9 items-center gap-1.5 rounded-xl border border-[#EAECF0] bg-white px-3 text-xs font-semibold text-[#344054] shadow-2xs transition-colors hover:bg-[#F9FAFB] lg:inline-flex"
          >
            <KeyRound className="h-3.5 w-3.5 text-[#667085]" />
            <span>Reset Password</span>
          </button>

          <div className="hidden items-center gap-2 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1 sm:flex">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#6D4AFF] text-[11px] font-bold text-white">
              {userInitials || 'CK'}
            </div>
            <div className="text-left leading-tight">
              <p className="text-xs font-semibold text-[#101828]">
                {session.user.fullName || session.user.username}
              </p>
              <p className="text-[10px] capitalize text-[#667085]">{session.user.role}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => { signOut(); navigate('/'); }}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#101828] px-3.5 text-xs font-semibold text-white transition-colors hover:bg-[#1D2939]"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {feedback && (
        <div className="z-30 mx-4 mt-2 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          {feedback}
        </div>
      )}

      {/* Main Split */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside
          className={`hidden shrink-0 overflow-y-auto border-r border-[#EAECF0] bg-white p-3 transition-all duration-200 md:block ${
            sidebarCollapsed ? 'w-[74px]' : 'w-64'
          }`}
        >
          <nav className="space-y-4">
            {navGroups.map((group) => {
              const visibleItems = group.items.filter(
                (i) =>
                  (!i.superAdminOnly || session?.user.role === 'admin') &&
                  (!i.permission || canAccess(i.permission))
              );
              if (visibleItems.length === 0) return null;
              return (
                <div key={group.groupLabel}>
                  {!sidebarCollapsed && (
                    <p className="mb-1.5 px-2.5 font-mono-id text-[10px] font-semibold uppercase tracking-[0.16em] text-[#98A2B3]">
                      {group.groupLabel}
                    </p>
                  )}
                  <div className="space-y-1">
                    {visibleItems.map((item) => {
                      const Icon = item.icon;
                      return (
                        <NavLink
                          key={item.path}
                          to={item.path}
                          end={item.path === getAdminRoutePath('')}
                          title={item.label}
                          className={({ isActive }) =>
                            `flex w-full items-center ${
                              sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                            } rounded-xl py-2.5 text-left text-xs font-semibold transition-colors ${
                              isActive
                                ? 'bg-[#F3EEFF] text-[#6D4AFF]'
                                : 'text-[#475467] hover:bg-[#F9FAFB] hover:text-[#101828]'
                            }`
                          }
                        >
                          {({ isActive }) => (
                            <>
                              <span className="flex items-center gap-2.5">
                                <Icon className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#6D4AFF]' : 'text-[#667085]'}`} />
                                {!sidebarCollapsed && <span>{item.label}</span>}
                              </span>
                              {!sidebarCollapsed && typeof item.badge === 'number' && (
                                <span
                                  className={`rounded-full px-2 py-0.5 font-mono-id text-[10px] font-semibold ${
                                    isActive
                                      ? 'bg-white text-[#6D4AFF]'
                                      : 'bg-[#F2F4F7] text-[#475467]'
                                  }`}
                                >
                                  {item.badge}
                                </span>
                              )}
                            </>
                          )}
                        </NavLink>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Mobile tab strip */}
        <div className="flex flex-1 flex-col overflow-hidden">
          <div className="flex flex-wrap gap-1.5 border-b border-[#EAECF0] bg-white p-2 md:hidden">
            {navGroups.flatMap((g) => g.items)
              .filter(
                (i) =>
                  (!i.superAdminOnly || session?.user.role === 'admin') &&
                  (!i.permission || canAccess(i.permission))
              )
              .map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  end={item.path === getAdminRoutePath('')}
                  className={({ isActive }) =>
                    `rounded-full px-3 py-1.5 text-xs font-semibold ${
                      isActive
                        ? 'bg-[#6D4AFF] text-white'
                        : 'border border-[#EAECF0] bg-[#F9FAFB] text-[#475467]'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
          </div>

          {/* Content Area: light canvas on Overview, dark surface on legacy sub-panels */}
          <main
            className={`flex-1 overflow-y-auto p-4 sm:p-6 ${
              isOverviewRoute ? 'bg-[#F7F8FC] text-[#101828]' : 'bg-[#0B0F17] text-white'
            }`}
          >
            <Outlet context={{ overview, canAccess, showToast, reloadOverview: loadOverview }} />
          </main>
        </div>
      </div>
    </div>
  );
}
