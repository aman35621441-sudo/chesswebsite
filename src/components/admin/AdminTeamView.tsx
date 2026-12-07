import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Building2,
  Check,
  CheckCircle2,
  Edit3,
  KeyRound,
  Lock,
  Mail,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import {
  AuditLogRow,
  PanelPermission,
  PlayerProfile,
  UserRole,
} from '../../types/ckc';
import { PasswordInput } from '../PasswordInput';

interface AdminTeamViewProps {
  teamMembers: PlayerProfile[];
  currentUserId: string;
  openAddTrigger?: number;
  onRefresh: () => Promise<void>;
  onToast: (message: string) => void;
  onError: (message: string) => void;
}

type TeamSubTab = 'directory' | 'departments' | 'rbac';

const DEFAULT_DEPARTMENTS = [
  'Management',
  'Finance',
  'Marketing',
  'Tournament Operations',
  'Academy',
  'Media',
  'Sponsorship',
  'Technical',
];

const PERMISSION_LABELS: Record<PanelPermission, string> = {
  players: 'Players & KYC Directory',
  tournaments: 'Tournaments & Season 2',
  registrations: 'Tournament Registrations',
  finance: 'Finance, Ledger & Expenses',
  inquiries: 'Contact Us Messages',
  academy: 'Academy Courses & Waitlist',
  announcements: 'Announcements & Notices',
  marketing: 'Marketing & Sponsorships',
  cms: 'Website Control Center (CMS)',
  certificates: 'Certificates & Awards',
  reports: 'Analytics & Reports',
  settings: 'Club & Security Settings',
  audit_logs: 'Immutable Audit Logs',
  team: 'Staff, Departments & RBAC',
};

const ALL_PERMISSIONS: PanelPermission[] = [
  'players',
  'tournaments',
  'registrations',
  'finance',
  'inquiries',
  'academy',
  'announcements',
  'marketing',
  'cms',
  'certificates',
  'reports',
  'settings',
  'audit_logs',
  'team',
];

const ROLE_DEFAULT_PERMISSIONS: Record<
  Exclude<UserRole, 'player'>,
  PanelPermission[]
> = {
  admin: ALL_PERMISSIONS,
  finance: ['finance', 'registrations', 'players', 'reports'],
  marketing: ['marketing', 'announcements', 'cms', 'inquiries', 'reports'],
  tournament_manager: ['tournaments', 'registrations', 'players', 'certificates', 'reports'],
  coach: ['academy', 'players'],
  custom: [],
};

const ROLE_LABELS: Record<Exclude<UserRole, 'player'>, string> = {
  admin: 'Super Admin',
  finance: 'Finance Manager',
  marketing: 'Marketing & Media',
  tournament_manager: 'Tournament Director',
  coach: 'Academy Coach',
  custom: 'Custom Role',
};

export const AdminTeamView: React.FC<AdminTeamViewProps> = ({
  teamMembers,
  currentUserId,
  openAddTrigger = 0,
  onRefresh,
  onToast,
  onError,
}) => {
  const [subTab, setSubTab] = useState<TeamSubTab>('directory');
  const [busy, setBusy] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');

  // Add staff modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [newForm, setNewForm] = useState({
    fullName: '',
    username: '',
    email: '',
    password: '',
    phone: '',
    department: 'Management',
    customDepartment: '',
    designation: '',
    photoUrl: '',
    showOnWebsite: true,
    adminNotes: '',
    role: 'finance' as Exclude<UserRole, 'player'>,
    panelPermissions: ROLE_DEFAULT_PERMISSIONS.finance as PanelPermission[],
  });
  const [staffOtp, setStaffOtp] = useState('');
  const [staffOtpSent, setStaffOtpSent] = useState(false);
  const [staffEmailVerified, setStaffEmailVerified] = useState(false);
  const [staffVerificationToken, setStaffVerificationToken] = useState('');
  const [staffVerifiedEmail, setStaffVerifiedEmail] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(0);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = setInterval(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(t);
  }, [otpCooldown]);

  // Edit staff modal
  const [editingMember, setEditingMember] = useState<PlayerProfile | null>(null);
  const [editCustomDepartment, setEditCustomDepartment] = useState('');
  const [resetPasswordInput, setResetPasswordInput] = useState('');

  // Activity modal
  const [activityMember, setActivityMember] = useState<PlayerProfile | null>(null);
  const [activityLogs, setActivityLogs] = useState<AuditLogRow[]>([]);
  const [loadingActivity, setLoadingActivity] = useState(false);

  useEffect(() => {
    if (openAddTrigger > 0) {
      setShowAddModal(true);
    }
  }, [openAddTrigger]);

  const allDepartments = useMemo(() => {
    const set = new Set<string>(DEFAULT_DEPARTMENTS);
    for (const m of teamMembers) {
      if (m.department && m.department.trim()) {
        set.add(m.department.trim());
      }
    }
    return Array.from(set);
  }, [teamMembers]);

  const filteredMembers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return teamMembers.filter((m) => {
      const active = m.isActive !== false;
      if (statusFilter === 'active' && !active) return false;
      if (statusFilter === 'disabled' && active) return false;
      if (roleFilter !== 'all' && m.role !== roleFilter) return false;
      if (deptFilter !== 'all' && (m.department || 'Unassigned') !== deptFilter) return false;
      if (!q) return true;
      return (
        m.fullName.toLowerCase().includes(q) ||
        (m.username ?? '').toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        (m.designation ?? '').toLowerCase().includes(q) ||
        (m.department ?? '').toLowerCase().includes(q)
      );
    });
  }, [teamMembers, search, deptFilter, roleFilter, statusFilter]);

  const departmentStats = useMemo(() => {
    const map = new Map<string, PlayerProfile[]>();
    for (const d of allDepartments) {
      map.set(d, []);
    }
    for (const m of teamMembers) {
      const dept = (m.department ?? '').trim() || 'Unassigned';
      const arr = map.get(dept) ?? [];
      arr.push(m);
      map.set(dept, arr);
    }
    return Array.from(map.entries()).map(([department, members]) => ({
      department,
      members,
      activeCount: members.filter((m) => m.isActive !== false).length,
      disabledCount: members.filter((m) => m.isActive === false).length,
    }));
  }, [teamMembers, allDepartments]);

  const activeCount = teamMembers.filter((m) => m.isActive !== false).length;
  const superAdminCount = teamMembers.filter(
    (m) => m.role === 'admin' && m.isActive !== false
  ).length;
  const coveredDeptCount = departmentStats.filter((d) => d.members.length > 0).length;

  const handleOpenAddForDepartment = (department: string) => {
    const isPreset = DEFAULT_DEPARTMENTS.includes(department);
    setNewForm({
      fullName: '',
      username: '',
      email: '',
      password: '',
      phone: '',
      department: isPreset ? department : '__custom__',
      customDepartment: isPreset ? '' : department,
      designation: '',
      photoUrl: '',
      showOnWebsite: true,
      adminNotes: '',
      role: department === 'Finance' ? 'finance' : department === 'Marketing' ? 'marketing' : department === 'Academy' ? 'coach' : department === 'Tournament Operations' ? 'tournament_manager' : 'custom',
      panelPermissions:
        department === 'Finance'
          ? ROLE_DEFAULT_PERMISSIONS.finance
          : department === 'Marketing'
            ? ROLE_DEFAULT_PERMISSIONS.marketing
            : department === 'Academy'
              ? ROLE_DEFAULT_PERMISSIONS.coach
              : department === 'Tournament Operations'
                ? ROLE_DEFAULT_PERMISSIONS.tournament_manager
                : [],
    });
    setShowAddModal(true);
  };

  const resetOtpState = () => {
    setStaffOtp('');
    setStaffOtpSent(false);
    setStaffEmailVerified(false);
    setStaffVerificationToken('');
    setStaffVerifiedEmail('');
    setOtpCooldown(0);
  };

  const handleSendStaffOtp = async () => {
    const email = newForm.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      onError('Please enter a valid staff email address first.');
      return;
    }
    onError('');
    setOtpBusy(true);
    try {
      const res = await ckcService.sendRegistrationOtp(email);
      setStaffOtpSent(true);
      setStaffEmailVerified(false);
      setStaffVerificationToken('');
      setOtpCooldown(res.resendCooldownSeconds || 120);
      onToast(`Verification OTP sent to ${email}.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to send verification OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyStaffOtp = async () => {
    const email = newForm.email.trim().toLowerCase();
    const otp = staffOtp.trim();
    if (!otp) {
      onError('Please enter the 6-digit OTP sent to the staff email.');
      return;
    }
    onError('');
    setOtpBusy(true);
    try {
      const res = await ckcService.verifyRegistrationOtp({ email, otp });
      setStaffEmailVerified(true);
      setStaffVerificationToken(res.verificationToken);
      setStaffVerifiedEmail(email);
      onToast(`Email ${email} verified successfully.`);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Invalid or expired OTP.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    onError('');
    const normalizedEmail = newForm.email.trim().toLowerCase();
    if (
      !staffEmailVerified ||
      !staffVerificationToken ||
      staffVerifiedEmail !== normalizedEmail
    ) {
      onError('Please verify the staff email address via OTP before creating the panel.');
      return;
    }
    const resolvedDept =
      newForm.department === '__custom__'
        ? newForm.customDepartment.trim() || 'Management'
        : newForm.department;

    setBusy(true);
    try {
      const created = await ckcService.adminApi.createTeamMember({
        fullName: newForm.fullName,
        username: newForm.username,
        email: normalizedEmail,
        password: newForm.password,
        phone: newForm.phone || undefined,
        department: resolvedDept,
        designation: newForm.designation || undefined,
        photoUrl: newForm.photoUrl || undefined,
        showOnWebsite: newForm.showOnWebsite,
        adminNotes: newForm.adminNotes || undefined,
        role: newForm.role,
        panelPermissions: newForm.panelPermissions,
        emailVerificationToken: staffVerificationToken,
      });
      setShowAddModal(false);
      resetOtpState();
      setNewForm({
        fullName: '',
        username: '',
        email: '',
        password: '',
        phone: '',
        department: 'Management',
        customDepartment: '',
        designation: '',
        photoUrl: '',
        showOnWebsite: true,
        adminNotes: '',
        role: 'finance',
        panelPermissions: ROLE_DEFAULT_PERMISSIONS.finance,
      });
      onToast(`Created staff panel for ${created.username ?? created.fullName}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to create staff member.');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMember) return;
    onError('');
    const resolvedDept =
      editingMember.department === '__custom__'
        ? editCustomDepartment.trim()
        : editingMember.department ?? '';

    setBusy(true);
    try {
      const updated = await ckcService.adminApi.updateTeamMember(editingMember.id, {
        fullName: editingMember.fullName,
        phone: editingMember.phone ?? '',
        adminNotes: editingMember.adminNotes ?? '',
        role: editingMember.role,
        department: resolvedDept,
        designation: editingMember.designation ?? '',
        photoUrl: editingMember.photoUrl ?? '',
        showOnWebsite: editingMember.showOnWebsite !== false,
        panelPermissions: editingMember.panelPermissions ?? [],
        isActive: editingMember.isActive !== false,
        newPassword: resetPasswordInput.trim() || undefined,
      });
      setEditingMember(null);
      setEditCustomDepartment('');
      setResetPasswordInput('');
      onToast(`Updated RBAC & profile for ${updated.username ?? updated.fullName}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to update staff access.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (member: PlayerProfile) => {
    const nextActive = member.isActive === false;
    setBusy(true);
    onError('');
    try {
      await ckcService.adminApi.updateTeamMember(member.id, { isActive: nextActive });
      onToast(
        nextActive
          ? `Reactivated staff panel for ${member.username ?? member.fullName}.`
          : `Suspended staff panel for ${member.username ?? member.fullName}.`
      );
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to toggle staff status.');
    } finally {
      setBusy(false);
    }
  };

  const handleRevokeStaff = async (member: PlayerProfile) => {
    if (
      !window.confirm(
        `Revoke all staff permissions and disable panel access for ${member.fullName}? Audit history will be preserved.`
      )
    ) {
      return;
    }
    setBusy(true);
    onError('');
    try {
      await ckcService.adminApi.revokeTeamMember(member.id);
      onToast(`Revoked staff access for ${member.fullName}.`);
      await onRefresh();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to revoke staff access.');
    } finally {
      setBusy(false);
    }
  };

  const handleInspectActivity = async (member: PlayerProfile) => {
    setActivityMember(member);
    setActivityLogs([]);
    setLoadingActivity(true);
    try {
      const data = await ckcService.adminApi.getTeamMemberActivity(member.id);
      setActivityLogs(data.logs);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load staff activity.');
    } finally {
      setLoadingActivity(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-xl font-bold text-[#101828]">
            Staff, Departments &amp; Role-Based Access Control
          </h3>
          <p className="text-xs text-[#667085]">
            Create staff panels, assign departments, customize granular permissions enforced server-side, and inspect staff activity logs.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 rounded-full bg-[#6D4AFF] px-4 py-2 text-xs font-bold text-[#101828] hover:bg-zinc-200"
        >
          <UserPlus className="h-3.5 w-3.5" />
          Add Staff Member
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
              Total Staff Panels
            </span>
            <Users className="h-4 w-4 text-[#667085]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#101828]">
            {teamMembers.length}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">Database team accounts</p>
        </div>
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
              Active vs Suspended
            </span>
            <UserCheck className="h-4 w-4 text-emerald-700" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-emerald-700">
            {activeCount}{' '}
            <span className="text-sm font-normal text-[#667085]">
              / {teamMembers.length - activeCount} disabled
            </span>
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">Login blocked when disabled</p>
        </div>
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
              Active Super Admins
            </span>
            <ShieldCheck className="h-4 w-4 text-[#344054]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#101828]">
            {superAdminCount}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">Full system override safeguard</p>
        </div>
        <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-xl p-4">
          <div className="flex items-center justify-between">
            <span className="font-mono-id text-[10px] uppercase tracking-wider text-[#667085]">
              Active Departments
            </span>
            <Building2 className="h-4 w-4 text-[#667085]" />
          </div>
          <p className="mt-2 font-display text-2xl font-bold text-[#101828]">
            {coveredDeptCount}
          </p>
          <p className="mt-1 text-[11px] text-[#667085]">
            Across {ALL_PERMISSIONS.length} RBAC capabilities
          </p>
        </div>
      </div>

      {/* Sub-Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-[#EAECF0] pb-3">
        {(
          [
            { id: 'directory', label: `Staff Directory (${teamMembers.length})` },
            { id: 'departments', label: `Departments Overview (${departmentStats.length})` },
            { id: 'rbac', label: 'RBAC Permission Matrix' },
          ] as { id: TeamSubTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
              subTab === tab.id
                ? 'bg-[#6D4AFF] text-white'
                : 'border border-[#EAECF0] bg-[#F9FAFB] text-[#475467] hover:border-[#D0D5DD] hover:text-[#101828]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SUB-TAB 1: STAFF DIRECTORY */}
      {subTab === 'directory' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] flex flex-wrap items-center gap-2 rounded-xl p-4">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#667085]" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, @username, email, designation..."
                className="w-full rounded-lg border border-[#EAECF0] bg-[#F9FAFB] py-2 pl-8 pr-3 text-xs text-[#101828]"
              />
            </div>
            <select
              value={deptFilter}
              onChange={(e) => setDeptFilter(e.target.value)}
              className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
            >
              <option value="all">All Departments</option>
              {allDepartments.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
              <option value="Unassigned">Unassigned</option>
            </select>
            <select
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
            >
              <option value="all">All Roles</option>
              <option value="admin">Super Admin</option>
              <option value="finance">Finance</option>
              <option value="marketing">Marketing</option>
              <option value="tournament_manager">Tournament Director</option>
              <option value="coach">Coach</option>
              <option value="custom">Custom</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')
              }
              className="rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-xs text-[#101828]"
            >
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="disabled">Disabled Only</option>
            </select>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            {filteredMembers.map((m) => {
              const isSelf = m.id === currentUserId;
              const isActive = m.isActive !== false;
              return (
                <div key={m.id} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 flex flex-col justify-between gap-4">
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h4 className="font-display text-base font-bold text-[#101828]">
                            {m.fullName}
                          </h4>
                          {isSelf && (
                            <span className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2 py-0.5 font-mono-id text-[9px] font-semibold uppercase text-[#101828]">
                              You
                            </span>
                          )}
                          <span
                            className={`rounded-full border px-2 py-0.5 font-mono-id text-[10px] font-semibold uppercase ${
                              isActive
                                ? 'border-emerald-400/40 bg-emerald-50 text-emerald-700'
                                : 'border-rose-400/40 bg-rose-50 text-rose-700'
                            }`}
                          >
                            {isActive ? 'Active' : 'Disabled'}
                          </span>
                        </div>
                        <p className="mt-0.5 font-mono-id text-xs text-[#475467]">
                          @{m.username ?? '—'} • {m.email}
                          {m.phone ? ` • ${m.phone}` : ''}
                        </p>
                        <p className="mt-1.5 text-[11px] text-[#667085]">
                          Role:{' '}
                          <strong className="uppercase text-[#101828]">
                            {m.role !== 'player' ? ROLE_LABELS[m.role] : 'player'}
                          </strong>
                          {m.department ? ` • Dept: ${m.department}` : ' • Dept: Unassigned'}
                          {m.designation ? ` • ${m.designation}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {(m.role === 'admin' ? ALL_PERMISSIONS : m.panelPermissions ?? []).map(
                        (perm) => (
                          <span
                            key={perm}
                            className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 font-mono-id text-[10px] text-[#344054]"
                          >
                            {perm}
                          </span>
                        )
                      )}
                      {m.role !== 'admin' && (m.panelPermissions ?? []).length === 0 && (
                        <span className="text-[11px] text-[#667085]">
                          No module permissions assigned.
                        </span>
                      )}
                    </div>

                    {m.adminNotes && (
                      <p className="mt-3 rounded-lg border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[11px] text-[#475467]">
                        Note: {m.adminNotes}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EAECF0] pt-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleInspectActivity(m)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.06] px-3 py-1.5 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                      >
                        <Activity className="h-3 w-3" />
                        Activity
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMember(m);
                          setEditCustomDepartment('');
                          setResetPasswordInput('');
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#6D4AFF] px-3 py-1.5 text-[11px] font-bold text-[#101828] hover:bg-zinc-200"
                      >
                        <Edit3 className="h-3 w-3" />
                        Edit Access
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy || isSelf}
                        onClick={() => void handleToggleActive(m)}
                        className={`rounded-full border px-3 py-1.5 text-[11px] font-semibold ${
                          isSelf
                            ? 'cursor-not-allowed border-[#EAECF0] text-zinc-600'
                            : isActive
                              ? 'border-amber-400/35 bg-amber-50 text-amber-700 hover:bg-amber-50'
                              : 'border-emerald-400/35 bg-emerald-50 text-emerald-700 hover:bg-emerald-50'
                        }`}
                        title={
                          isSelf
                            ? 'Cannot disable your own active account'
                            : isActive
                              ? 'Disable Staff Login'
                              : 'Reactivate Staff Login'
                        }
                      >
                        {isActive ? 'Disable' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        disabled={busy || isSelf}
                        onClick={() => void handleRevokeStaff(m)}
                        className={`rounded-full border p-1.5 ${
                          isSelf
                            ? 'cursor-not-allowed border-[#EAECF0] text-zinc-600'
                            : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                        }`}
                        title={
                          isSelf
                            ? 'Cannot revoke your own access'
                            : 'Revoke Staff Access (preserves audit trail)'
                        }
                      >
                        <ShieldOff className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {filteredMembers.length === 0 && (
            <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-8 text-center text-xs text-[#667085]">
              No staff accounts match the selected filters.
            </div>
          )}
        </div>
      )}

      {/* SUB-TAB 2: DEPARTMENTS OVERVIEW */}
      {subTab === 'departments' && (
        <div className="grid gap-4 md:grid-cols-2">
          {departmentStats.map((group) => (
            <div key={group.department} className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-3 border-b border-[#EAECF0] pb-3">
                <div>
                  <h4 className="font-display text-base font-bold text-[#101828]">
                    {group.department}
                  </h4>
                  <p className="text-[11px] text-[#667085]">
                    {group.activeCount} active • {group.disabledCount} disabled
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenAddForDepartment(group.department)}
                  className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                >
                  <UserPlus className="h-3 w-3" />
                  Add to Dept
                </button>
              </div>

              {group.members.length === 0 ? (
                <p className="py-3 text-xs text-[#667085]">
                  No staff assigned to {group.department} yet.
                </p>
              ) : (
                <div className="space-y-2">
                  {group.members.map((m) => (
                    <div
                      key={m.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[#EAECF0] bg-[#F9FAFB] px-3.5 py-2.5 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#101828]">
                          {m.fullName}{' '}
                          <span className="font-mono-id text-[10px] text-[#667085]">
                            (@{m.username ?? '—'})
                          </span>
                        </p>
                        <p className="text-[11px] text-[#667085]">
                          {m.designation || m.role} •{' '}
                          {m.isActive !== false ? 'Active' : 'Disabled'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingMember(m);
                          setEditCustomDepartment('');
                          setResetPasswordInput('');
                        }}
                        className="rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                      >
                        Configure
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* SUB-TAB 3: RBAC PERMISSION MATRIX */}
      {subTab === 'rbac' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h4 className="font-display text-base font-bold text-[#101828]">
                  Default Role Permission Matrix (Server-Enforced)
                </h4>
                <p className="text-xs text-[#667085]">
                  Every API route enforces <code className="font-mono-id text-[#344054]">requirePanelPermission(...)</code> on the Express backend. You can still customize individual staff permissions beyond their default role template.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-3 py-1 font-mono-id text-[10px] uppercase text-[#101828]">
                <Lock className="h-3 w-3" />
                Zero Frontend-Only Auth
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] font-mono-id text-[10px] uppercase text-[#667085]">
                  <tr>
                    <th className="px-3 py-3">Module / Permission Key</th>
                    {(
                      Object.keys(ROLE_DEFAULT_PERMISSIONS) as Exclude<UserRole, 'player'>[]
                    ).map((roleKey) => (
                      <th key={roleKey} className="px-3 py-3 text-center">
                        {ROLE_LABELS[roleKey]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
                  {ALL_PERMISSIONS.map((perm) => (
                    <tr key={perm} className="hover:bg-white/[0.03]">
                      <td className="px-3 py-2.5">
                        <p className="font-semibold text-[#101828]">{PERMISSION_LABELS[perm]}</p>
                        <p className="font-mono-id text-[10px] text-[#667085]">{perm}</p>
                      </td>
                      {(
                        Object.keys(ROLE_DEFAULT_PERMISSIONS) as Exclude<UserRole, 'player'>[]
                      ).map((roleKey) => {
                        const allowed = ROLE_DEFAULT_PERMISSIONS[roleKey].includes(perm);
                        return (
                          <td key={roleKey} className="px-3 py-2.5 text-center">
                            {allowed ? (
                              <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#6D4AFF] text-[#101828]">
                                <Check className="h-3 w-3" />
                              </span>
                            ) : (
                              <span className="text-zinc-600">—</span>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-[#EAECF0] shadow-2xs text-[#101828] rounded-2xl p-5">
            <h4 className="font-display text-base font-bold text-[#101828] mb-3">
              Active Staff Permission Assignment
            </h4>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[#EAECF0] bg-[#F9FAFB] font-mono-id text-[10px] uppercase text-[#667085]">
                  <tr>
                    <th className="px-3 py-3">Staff Member</th>
                    <th className="px-3 py-3">Role &amp; Department</th>
                    <th className="px-3 py-3">Effective Permissions</th>
                    <th className="px-3 py-3 text-right">Customize</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EAECF0] text-[#344054]">
                  {teamMembers.map((m) => {
                    const perms =
                      m.role === 'admin' ? ALL_PERMISSIONS : m.panelPermissions ?? [];
                    return (
                      <tr key={m.id} className="hover:bg-white/[0.03]">
                        <td className="px-3 py-3">
                          <p className="font-semibold text-[#101828]">{m.fullName}</p>
                          <p className="font-mono-id text-[10px] text-[#667085]">
                            @{m.username ?? '—'}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <p className="font-semibold uppercase text-[#101828]">{m.role}</p>
                          <p className="text-[11px] text-[#667085]">
                            {m.department || 'Unassigned'}
                          </p>
                        </td>
                        <td className="px-3 py-3">
                          <div className="flex flex-wrap gap-1">
                            {perms.map((p) => (
                              <span
                                key={p}
                                className="rounded border border-[#EAECF0] bg-[#F9FAFB] px-2 py-0.5 font-mono-id text-[10px] text-[#344054]"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="px-3 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingMember(m);
                              setEditCustomDepartment('');
                              setResetPasswordInput('');
                            }}
                            className="inline-flex items-center gap-1 rounded-full border border-[#EAECF0] bg-white/[0.08] px-3 py-1.5 text-[11px] font-semibold text-[#101828] hover:border-[#D0D5DD]"
                          >
                            <Shield className="h-3 w-3" />
                            Edit Matrix
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ADD STAFF MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleCreateStaff(e)}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-4 w-full max-w-5xl space-y-4 rounded-2xl p-5 text-xs text-[#101828] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAECF0] pb-3">
              <div>
                <h4 className="font-display text-lg font-bold">
                  Add Staff Member &amp; Role Access
                </h4>
                <p className="text-[11px] text-[#667085]">
                  Verify the staff email via OTP, assign a role &amp; permissions, and create their panel credentials.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddModal(false);
                  resetOtpState();
                }}
                className="rounded p-1.5 text-[#667085] hover:text-[#101828]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Row 1: Identity & Credentials */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block font-semibold text-[#344054]">Full Name *</label>
                <input
                  required
                  value={newForm.fullName}
                  onChange={(e) => setNewForm({ ...newForm, fullName: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Username (Login) *</label>
                <input
                  required
                  placeholder="e.g. finance_rahul"
                  value={newForm.username}
                  onChange={(e) =>
                    setNewForm({ ...newForm, username: e.target.value.toLowerCase() })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 font-mono-id text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Phone</label>
                <input
                  placeholder="+91 ..."
                  value={newForm.phone}
                  onChange={(e) => setNewForm({ ...newForm, phone: e.target.value })}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Temporary Password (8+ chars) *</label>
                <PasswordInput
                  required
                  minLength={8}
                  value={newForm.password}
                  onChange={(e) => setNewForm({ ...newForm, password: e.target.value })}
                  wrapperClassName="mt-1"
                  className="w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            </div>

            {/* Row 2: Email Verification + Role / Department / Designation */}
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
              <div className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3 lg:col-span-5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-1.5 font-semibold text-[#344054]">
                    <Mail className="h-3.5 w-3.5 text-[#475467]" />
                    Staff Email &amp; OTP Verification *
                  </label>
                  {staffEmailVerified &&
                    staffVerifiedEmail === newForm.email.trim().toLowerCase() && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" /> Verified
                      </span>
                    )}
                </div>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="email"
                    required
                    placeholder="staff@chessknightclub.in"
                    value={newForm.email}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNewForm({ ...newForm, email: val });
                      if (val.trim().toLowerCase() !== staffVerifiedEmail) {
                        setStaffEmailVerified(false);
                        setStaffVerificationToken('');
                      }
                    }}
                    className="min-w-0 flex-1 rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                  />
                  <button
                    type="button"
                    disabled={otpBusy || (otpCooldown > 0 && staffOtpSent)}
                    onClick={() => void handleSendStaffOtp()}
                    className="shrink-0 rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7] disabled:opacity-50"
                  >
                    {otpBusy
                      ? 'Sending...'
                      : otpCooldown > 0 && staffOtpSent
                        ? `Resend (${otpCooldown}s)`
                        : staffOtpSent
                          ? 'Resend OTP'
                          : 'Send OTP'}
                  </button>
                </div>
                {staffOtpSent && !staffEmailVerified && (
                  <div className="mt-2 flex items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                      value={staffOtp}
                      onChange={(e) => setStaffOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="min-w-0 flex-1 rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-1.5 font-mono-id tracking-widest text-[#101828]"
                    />
                    <button
                      type="button"
                      disabled={otpBusy || staffOtp.length < 6}
                      onClick={() => void handleVerifyStaffOtp()}
                      className="shrink-0 rounded bg-[#6D4AFF] px-3 py-1.5 text-[11px] font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
                    >
                      Verify OTP
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:col-span-7">
                <div>
                  <label className="block font-semibold text-[#344054]">Role Template</label>
                  <select
                    value={newForm.role}
                    onChange={(e) => {
                      const nextRole = e.target.value as Exclude<UserRole, 'player'>;
                      setNewForm({
                        ...newForm,
                        role: nextRole,
                        panelPermissions: ROLE_DEFAULT_PERMISSIONS[nextRole],
                      });
                    }}
                    className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                  >
                    <option value="finance">Finance Manager</option>
                    <option value="marketing">Marketing &amp; Media</option>
                    <option value="tournament_manager">Tournament Director</option>
                    <option value="coach">Academy Coach</option>
                    <option value="custom">Custom Staff</option>
                    <option value="admin">Super Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#344054]">Department</label>
                  <select
                    value={newForm.department}
                    onChange={(e) => setNewForm({ ...newForm, department: e.target.value })}
                    className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                  >
                    {allDepartments.map((dept) => (
                      <option key={dept} value={dept}>
                        {dept}
                      </option>
                    ))}
                    <option value="__custom__">+ Custom Department...</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-[#344054]">Designation</label>
                  <input
                    placeholder="e.g. Chief Arbiter"
                    value={newForm.designation}
                    onChange={(e) => setNewForm({ ...newForm, designation: e.target.value })}
                    className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                  />
                </div>
                {newForm.department === '__custom__' && (
                  <div className="sm:col-span-3">
                    <label className="block font-semibold text-[#344054]">Custom Department Name</label>
                    <input
                      required
                      placeholder="e.g. Arbitration & Compliance"
                      value={newForm.customDepartment}
                      onChange={(e) =>
                        setNewForm({ ...newForm, customDepartment: e.target.value })
                      }
                      className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Row 3: Profile/Notes (Left) & Permissions (Right) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                <div>
                  <label className="block font-semibold text-[#344054]">
                    Profile Picture (Upload Photo or Paste URL)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    {newForm.photoUrl && (
                      <img
                        src={newForm.photoUrl}
                        alt="Preview"
                        className="h-9 w-9 shrink-0 rounded-full border border-[#EAECF0] object-cover"
                      />
                    )}
                    <input
                      placeholder="https://... or upload image"
                      value={newForm.photoUrl}
                      onChange={(e) => setNewForm({ ...newForm, photoUrl: e.target.value })}
                      className="min-w-0 flex-1 rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                    />
                    <label className="shrink-0 cursor-pointer rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7]">
                      Upload
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setNewForm((prev) => ({ ...prev, photoUrl: reader.result as string }));
                            }
                          };
                          reader.readAsDataURL(file);
                        }}
                      />
                    </label>
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-[11px] text-[#344054]">
                    <input
                      type="checkbox"
                      checked={newForm.showOnWebsite}
                      onChange={(e) =>
                        setNewForm({ ...newForm, showOnWebsite: e.target.checked })
                      }
                    />
                    Show on Website Homepage (&quot;Our Chess Knight Club Team&quot;)
                  </label>
                </div>

                <div>
                  <label className="block font-semibold text-[#344054]">
                    Internal Staff Notes (Optional)
                  </label>
                  <input
                    placeholder="Responsibilities or shift details..."
                    value={newForm.adminNotes}
                    onChange={(e) => setNewForm({ ...newForm, adminNotes: e.target.value })}
                    className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                  />
                </div>
              </div>

              <div className="lg:col-span-7">
                <label className="block font-semibold text-[#344054]">
                  Granular Module Permissions
                </label>
                <div className="mt-1.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                  {ALL_PERMISSIONS.map((perm) => {
                    const checked =
                      newForm.role === 'admin' || newForm.panelPermissions.includes(perm);
                    return (
                      <label
                        key={perm}
                        className="flex items-center gap-2 rounded border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-1.5 text-[11px]"
                      >
                        <input
                          type="checkbox"
                          disabled={newForm.role === 'admin'}
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...newForm.panelPermissions, perm]
                              : newForm.panelPermissions.filter((p) => p !== perm);
                            setNewForm({ ...newForm, panelPermissions: next });
                          }}
                        />
                        <span className="truncate">{PERMISSION_LABELS[perm]}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAECF0] pt-3">
              <p className="text-[11px] text-[#667085]">
                {staffEmailVerified &&
                staffVerifiedEmail === newForm.email.trim().toLowerCase()
                  ? 'Email verified. Ready to create staff panel.'
                  : 'Verify the staff email via OTP above before creating the panel.'}
              </p>
              <button
                type="submit"
                disabled={
                  busy ||
                  !staffEmailVerified ||
                  staffVerifiedEmail !== newForm.email.trim().toLowerCase()
                }
                className="rounded-full bg-[#6D4AFF] px-6 py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
              >
                {busy ? 'Creating Account...' : 'Create Staff Panel & Credentials'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* EDIT STAFF MODAL */}
      {editingMember && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm">
          <form
            onSubmit={(e) => void handleSaveEdit(e)}
            className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-lg space-y-3 rounded-2xl p-6 text-xs text-[#101828] shadow-2xl"
          >
            <button
              type="button"
              onClick={() => setEditingMember(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <h4 className="font-display text-lg font-bold">
              Configure Access: {editingMember.fullName}
            </h4>
            <p className="font-mono-id text-[11px] text-[#667085]">
              @{editingMember.username ?? '—'} • {editingMember.email}
            </p>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="block font-semibold text-[#344054]">Full Name</label>
                <input
                  required
                  value={editingMember.fullName}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, fullName: e.target.value })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Phone</label>
                <input
                  value={editingMember.phone ?? ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, phone: e.target.value })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="block font-semibold text-[#344054]">Role</label>
                <select
                  value={editingMember.role}
                  onChange={(e) => {
                    const nextRole = e.target.value as UserRole;
                    setEditingMember({
                      ...editingMember,
                      role: nextRole,
                      panelPermissions:
                        nextRole !== 'player'
                          ? ROLE_DEFAULT_PERMISSIONS[nextRole]
                          : [],
                    });
                  }}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="admin">Super Admin</option>
                  <option value="finance">Finance Manager</option>
                  <option value="marketing">Marketing &amp; Media</option>
                  <option value="tournament_manager">Tournament Director</option>
                  <option value="coach">Academy Coach</option>
                  <option value="custom">Custom Staff</option>
                  <option value="player">Player (Revoke Staff)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Department</label>
                <select
                  value={editingMember.department ?? ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, department: e.target.value })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                >
                  <option value="">Unassigned</option>
                  {allDepartments.map((dept) => (
                    <option key={dept} value={dept}>
                      {dept}
                    </option>
                  ))}
                  <option value="__custom__">+ Custom Department...</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#344054]">Designation</label>
                <input
                  placeholder="Designation"
                  value={editingMember.designation ?? ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, designation: e.target.value })
                  }
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            </div>

            {editingMember.department === '__custom__' && (
              <div>
                <label className="block font-semibold text-[#344054]">Custom Department Name</label>
                <input
                  required
                  placeholder="Enter new department name..."
                  value={editCustomDepartment}
                  onChange={(e) => setEditCustomDepartment(e.target.value)}
                  className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
              </div>
            )}

            <div>
              <label className="block font-semibold text-[#344054]">
                Profile Picture (Upload Photo or Paste URL)
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <input
                  placeholder="https://... or upload image"
                  value={editingMember.photoUrl ?? ''}
                  onChange={(e) =>
                    setEditingMember({ ...editingMember, photoUrl: e.target.value })
                  }
                  className="flex-1 rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
                />
                <label className="cursor-pointer rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[11px] font-semibold text-[#101828] hover:bg-[#F2F4F7]">
                  Upload Photo
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (!file) return;
                      const reader = new FileReader();
                      reader.onload = () => {
                        if (typeof reader.result === 'string') {
                          setEditingMember({
                            ...editingMember,
                            photoUrl: reader.result as string,
                          });
                        }
                      };
                      reader.readAsDataURL(file);
                    }}
                  />
                </label>
              </div>
              {editingMember.photoUrl && (
                <img
                  src={editingMember.photoUrl}
                  alt="Preview"
                  className="mt-2 h-14 w-14 rounded-full border border-[#EAECF0] object-cover"
                />
              )}
              <label className="mt-2 flex items-center gap-2 text-[11px] text-[#344054]">
                <input
                  type="checkbox"
                  checked={editingMember.showOnWebsite !== false}
                  onChange={(e) =>
                    setEditingMember({
                      ...editingMember,
                      showOnWebsite: e.target.checked,
                    })
                  }
                />
                Show on Website Homepage ("Our Chess Knight Club Team")
              </label>
            </div>

            <label className="flex items-center gap-2 rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2">
              <input
                type="checkbox"
                checked={editingMember.isActive !== false}
                disabled={editingMember.id === currentUserId}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, isActive: e.target.checked })
                }
              />
              <span>
                Staff Panel Active{' '}
                {editingMember.id === currentUserId && '(Your active session)'}
              </span>
            </label>

            <div>
              <label className="block font-semibold text-[#344054]">Internal Staff Notes</label>
              <input
                placeholder="Administrative remarks..."
                value={editingMember.adminNotes ?? ''}
                onChange={(e) =>
                  setEditingMember({ ...editingMember, adminNotes: e.target.value })
                }
                className="mt-1 w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <div>
              <label className="flex items-center gap-1.5 font-semibold text-[#344054]">
                <KeyRound className="h-3.5 w-3.5" />
                Reset Password (Optional)
              </label>
              <PasswordInput
                minLength={8}
                placeholder="Leave blank to keep current password"
                value={resetPasswordInput}
                onChange={(e) => setResetPasswordInput(e.target.value)}
                wrapperClassName="mt-1"
                className="w-full rounded border border-[#EAECF0] bg-[#F9FAFB] px-3 py-2 text-[#101828]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#344054] mb-1.5">
                Granular Module Permissions
              </label>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {ALL_PERMISSIONS.map((perm) => {
                  const current = editingMember.panelPermissions ?? [];
                  const checked =
                    editingMember.role === 'admin' || current.includes(perm);
                  return (
                    <label
                      key={perm}
                      className="flex items-center gap-2 rounded border border-[#EAECF0] bg-[#F9FAFB] p-2"
                    >
                      <input
                        type="checkbox"
                        disabled={editingMember.role === 'admin'}
                        checked={checked}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...current, perm]
                            : current.filter((p) => p !== perm);
                          setEditingMember({ ...editingMember, panelPermissions: next });
                        }}
                      />
                      <span>{PERMISSION_LABELS[perm]}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-[#6D4AFF] py-2.5 text-xs font-bold text-[#101828] hover:bg-zinc-200 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Save Staff Access & Profile'}
            </button>
          </form>
        </div>
      )}

      {/* STAFF ACTIVITY AUDIT MODAL */}
      {activityMember && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-black/40 p-4 backdrop-blur-sm">
          <div className="bg-white border border-[#EAECF0] shadow-xl text-[#101828] relative my-8 w-full max-w-2xl space-y-4 rounded-2xl p-6 text-xs text-[#101828] shadow-2xl">
            <button
              type="button"
              onClick={() => setActivityMember(null)}
              className="absolute right-4 top-4 rounded p-1.5 text-[#667085] hover:text-[#101828]"
            >
              <X className="h-5 w-5" />
            </button>
            <div>
              <span className="font-mono-id rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[10px] uppercase text-[#101828]">
                Server Audit Timeline
              </span>
              <h4 className="mt-2 font-display text-lg font-bold">
                Activity History: {activityMember.fullName} (@{activityMember.username ?? '—'})
              </h4>
            </div>

            {loadingActivity ? (
              <p className="py-6 text-center text-[#667085]">
                Loading server audit logs for {activityMember.fullName}...
              </p>
            ) : activityLogs.length === 0 ? (
              <p className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-6 text-center text-[#667085]">
                No logged staff actions or sign-ins recorded yet for this account.
              </p>
            ) : (
              <div className="max-h-[55vh] space-y-2 overflow-y-auto pr-1">
                {activityLogs.map((log) => (
                  <div
                    key={log.id}
                    className="rounded-xl border border-[#EAECF0] bg-[#F9FAFB] p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-id rounded-full border border-[#EAECF0] bg-[#F9FAFB] px-2.5 py-0.5 text-[10px] font-semibold text-[#101828]">
                        {log.action}
                      </span>
                      <span className="font-mono-id text-[10px] text-[#667085]">
                        {new Date(log.created_at).toLocaleString('en-IN')}
                      </span>
                    </div>
                    <p className="mt-1.5 text-[#344054]">{log.summary}</p>
                    <p className="mt-1 font-mono-id text-[10px] text-[#667085]">
                      Record: {log.entity_type}
                      {log.entity_id ? ` (${log.entity_id})` : ''}
                      {log.ip_address ? ` • IP: ${log.ip_address}` : ''}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
