import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Bell,
  BookOpen,
  Bookmark,
  Calendar,
  CheckCircle2,
  ClipboardList,
  Copy,
  Download,
  FileCheck,
  FileText,
  GraduationCap,
  Heart,
  HelpCircle,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogOut,
  Medal,
  Megaphone,
  Menu,
  MessageSquare,
  Monitor,
  QrCode,
  Receipt,
  RefreshCw,
  Shield,
  ShieldCheck,
  Star,
  Tag,
  TrendingUp,
  Trophy,
  Upload,
  User,
  Users,
  X,
} from 'lucide-react';
import { CLUB_INFO } from '../data/clubData';
import { ckcService } from '../services/ckcService';
import { InteractiveChessboard } from './InteractiveChessboard';
import { PasswordInput } from './PasswordInput';
import { ThemeToggle } from './ThemeToggle';
import { buildOfficialCertificateHtml } from '../lib/certificateTemplate';
import {
  AuthSession,
  PlayerPortalResponse,
} from '../types/ckc';

interface PlayerPortalModalProps {
  isOpen: boolean;
  session: AuthSession;
  onClose: () => void;
  onSignOut: () => void;
  onOpenTournamentRegister: (tournamentId: string, categoryId: string) => void;
  onSessionUpdated: (session: AuthSession) => void;
}

type PlayerTabId =
  | 'dashboard'
  | 'profile'
  | 'player_id'
  | 'tournaments'
  | 'registrations'
  | 'payments'
  | 'chess_record'
  | 'results'
  | 'achievements'
  | 'certificates'
  | 'medals'
  | 'leaderboard'
  | 'event_pass'
  | 'academy'
  | 'classes'
  | 'learning_progress'
  | 'study_resources'
  | 'community'
  | 'announcements'
  | 'notifications'
  | 'support'
  | 'feedback'
  | 'documents'
  | 'saved_tournaments'
  | 'referrals'
  | 'discounts'
  | 'privacy'
  | 'security'
  | 'devices'
  | 'logout';

interface NavGroup {
  group: string;
  items: Array<{ id: PlayerTabId; label: string; icon: React.ComponentType<{ className?: string }> }>;
}

const PLAYER_NAV_GROUPS: NavGroup[] = [
  {
    group: 'Core & Identity',
    items: [
      { id: 'dashboard', label: '1. Dashboard', icon: LayoutDashboard },
      { id: 'profile', label: '2. My Profile', icon: User },
      { id: 'player_id', label: '3. Player ID & Verification', icon: ShieldCheck },
    ],
  },
  {
    group: 'Tournaments & Payments',
    items: [
      { id: 'tournaments', label: '4. Tournaments & Events', icon: Trophy },
      { id: 'registrations', label: '5. My Registrations', icon: ClipboardList },
      { id: 'payments', label: '6. Payment History & Receipts', icon: Receipt },
      { id: 'event_pass', label: '13. My Event Pass / QR Pass', icon: QrCode },
      { id: 'saved_tournaments', label: '24. Saved / Favourite Tournaments', icon: Bookmark },
    ],
  },
  {
    group: 'Chess Record & Awards',
    items: [
      { id: 'chess_record', label: '7. My Chess Record', icon: TrendingUp },
      { id: 'results', label: '8. Tournament Results & Standings', icon: Award },
      { id: 'achievements', label: '9. Achievements & Awards', icon: Star },
      { id: 'certificates', label: '10. My Certificates', icon: FileCheck },
      { id: 'medals', label: '11. My Medals & Trophies', icon: Medal },
      { id: 'leaderboard', label: '12. Leaderboard & Rankings', icon: Trophy },
    ],
  },
  {
    group: 'CKC Academy',
    items: [
      { id: 'academy', label: '14. CKC Academy & Courses', icon: GraduationCap },
      { id: 'classes', label: '15. My Classes & Schedule', icon: Calendar },
      { id: 'learning_progress', label: '16. Learning Progress & Attendance', icon: BookOpen },
      { id: 'study_resources', label: '17. Chess Study & Resources', icon: BookOpen },
    ],
  },
  {
    group: 'Community & Support',
    items: [
      { id: 'community', label: '18. CKC Community', icon: Users },
      { id: 'announcements', label: '19. Announcements & News', icon: Megaphone },
      { id: 'notifications', label: '20. Notifications & Inbox', icon: Bell },
      { id: 'support', label: '21. Help & Support / Tickets', icon: HelpCircle },
      { id: 'feedback', label: '22. Feedback & Suggestions', icon: MessageSquare },
    ],
  },
  {
    group: 'Documents, Perks & Security',
    items: [
      { id: 'documents', label: '23. My Documents', icon: FileText },
      { id: 'referrals', label: '25. Referral Program', icon: Heart },
      { id: 'discounts', label: '26. Discounts & Coupon Codes', icon: Tag },
      { id: 'privacy', label: '27. Profile Privacy & Settings', icon: Shield },
      { id: 'security', label: '28. Account Security', icon: KeyRound },
      { id: 'devices', label: '29. Login History & Devices', icon: Monitor },
      { id: 'logout', label: '30. Account & Logout', icon: LogOut },
    ],
  },
];

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function downloadTextReceipt(reg: PlayerPortalResponse['registrations'][number], playerName: string) {
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>CKC Receipt ${reg.order_id}</title>
  <style>body{font-family:Arial,sans-serif;padding:32px;color:#111;max-width:640px;margin:auto}
  .box{border:1px solid #ccc;border-radius:12px;padding:24px}h1{margin:0 0 8px;font-size:20px}
  table{width:100%;border-collapse:collapse;margin-top:16px}td{padding:8px 0;border-bottom:1px solid #eee;font-size:14px}
  </style></head><body><div class="box">
  <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#666">Chess Knight Club • Official Receipt</p>
  <h1>Tournament Entry Receipt</h1>
  <table>
    <tr><td>Player Name</td><td><strong>${playerName}</strong></td></tr>
    <tr><td>CKC Player ID</td><td><strong>${reg.ckc_player_id || 'Pending'}</strong></td></tr>
    <tr><td>Tournament</td><td>${reg.tournament_id}</td></tr>
    <tr><td>Category</td><td>${reg.category_name}</td></tr>
    <tr><td>Entry Fee</td><td>₹${reg.entry_fee_inr.toLocaleString('en-IN')}</td></tr>
    <tr><td>Order Reference</td><td>${reg.order_id}</td></tr>
    <tr><td>Payment Status</td><td>${reg.payment_status.toUpperCase()}</td></tr>
    <tr><td>Date</td><td>${formatDateTime(reg.created_at)}</td></tr>
  </table></div></body></html>`;
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CKC-Receipt-${reg.order_id}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

function downloadCertificateHtml(
  res: PlayerPortalResponse['results'][number],
  playerName: string,
  tournamentTitle?: string,
  tournamentDate?: string
) {
  const html = buildOfficialCertificateHtml({
    certificateCode: res.certificate_code,
    playerName,
    ckcPlayerId: res.ckc_player_id,
    tournamentTitle: tournamentTitle || res.tournament_id,
    categoryName: res.category_key.toUpperCase(),
    tournamentDate: tournamentDate || undefined,
    rankPosition: res.rank_position,
    awardTitle: res.award_title,
    scorePoints: res.score_points,
    cashPrizeInr: res.cash_prize_inr,
    variant: res.rank_position && res.rank_position <= 3 ? 'winner' : 'achievement',
    origin: typeof window !== 'undefined' ? window.location.origin : undefined,
  });
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CKC-Certificate-${res.certificate_code}.html`;
  a.click();
  URL.revokeObjectURL(url);
}

// Deterministic visual QR-style matrix derived from CKC Player ID + Registration ID
function QrMatrixSvg({ seed }: { seed: string }) {
  const cells: React.ReactNode[] = [];
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const inFinder =
        (x < 7 && y < 7) || (x >= size - 7 && y < 7) || (x < 7 && y >= size - 7);
      let on = false;
      if (inFinder) {
        const lx = x >= size - 7 ? x - (size - 7) : x;
        const ly = y >= size - 7 ? y - (size - 7) : y;
        on =
          lx === 0 ||
          lx === 6 ||
          ly === 0 ||
          ly === 6 ||
          (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4);
      } else {
        const v = Math.imul(hash ^ (x * 31 + y * 97), 2654435761) >>> 0;
        on = v % 2 === 0;
      }
      if (on) {
        cells.push(<rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill="#09090b" />);
      }
    }
  }
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="h-32 w-32 rounded-xl bg-white p-2">
      {cells}
    </svg>
  );
}

export const PlayerPortalModal: React.FC<PlayerPortalModalProps> = ({
  isOpen,
  session,
  onClose,
  onSignOut,
  onOpenTournamentRegister,
  onSessionUpdated,
}) => {
  const [activeTab, setActiveTab] = useState<PlayerTabId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [portal, setPortal] = useState<PlayerPortalResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  // Editable Profile state
  const [phone, setPhone] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [address, setAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);

  // Support / Feedback state
  const [ticketMessage, setTicketMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);

  // Homework submission drafts
  const [hwDraft, setHwDraft] = useState<Record<string, string>>({});
  const [hwPgnDraft, setHwPgnDraft] = useState<Record<string, string>>({});

  // Lichess profile link & stats
  const [lichessInput, setLichessInput] = useState(session.user.lichessUsername ?? '');
  const [lichessData, setLichessData] = useState<{
    user: Record<string, unknown>;
    recentGames: Array<Record<string, unknown>>;
  } | null>(null);
  const [lichessBusy, setLichessBusy] = useState(false);

  // Saved / Favourite tournaments (persisted locally per user)
  const favStorageKey = `ckc_saved_tournaments_${session.user.id}`;
  const [savedTournamentIds, setSavedTournamentIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(favStorageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  // Privacy preferences (persisted locally per user)
  const privacyStorageKey = `ckc_privacy_prefs_${session.user.id}`;
  const [privacyPrefs, setPrivacyPrefs] = useState<{
    showOnLeaderboard: boolean;
    receiveTournamentAlerts: boolean;
  }>(() => {
    try {
      const raw = localStorage.getItem(privacyStorageKey);
      return raw ? JSON.parse(raw) : { showOnLeaderboard: true, receiveTournamentAlerts: true };
    } catch {
      return { showOnLeaderboard: true, receiveTournamentAlerts: true };
    }
  });

  const loadPortal = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await ckcService.playerApi.getPortal();
      setPortal(data);
      setPhone(data.profile.phone ?? '');
      setDistrict(data.profile.district ?? '');
      setStateName(data.profile.state ?? '');
      setAddress(data.profile.address ?? '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Player Portal.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void loadPortal();
    }
  }, [isOpen]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  const toggleSavedTournament = (id: string) => {
    setSavedTournamentIds((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      localStorage.setItem(favStorageKey, JSON.stringify(next));
      return next;
    });
  };

  const handleSaveProfile = async (e: React.FormEvent, photoDataUrl?: string) => {
    e.preventDefault();
    setSavingProfile(true);
    setError('');
    try {
      const res = await ckcService.playerApi.updateProfile({
        phone,
        district,
        state: stateName,
        address,
        playerPhotoDataUrl: photoDataUrl,
      });
      onSessionUpdated({ ...session, user: res.profile });
      await loadPortal();
      showToast('Profile updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 8) {
      setError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }
    setSavingPassword(true);
    try {
      await ckcService.playerApi.changePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      showToast('Password updated successfully.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password.');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSubmitTicket = async (e: React.FormEvent, isFeedback: boolean) => {
    e.preventDefault();
    if (ticketMessage.trim().length < 5) {
      setError('Please enter at least 5 characters.');
      return;
    }
    setSendingTicket(true);
    setError('');
    try {
      await ckcService.submitInquiry({
        name: session.user.fullName,
        email: session.user.email,
        phone: session.user.phone || '',
        organization: session.user.ckcPlayerId,
        category: 'General Inquiry',
        targetMailbox: CLUB_INFO.emails.business,
        message: `${isFeedback ? '[Player Feedback]' : '[Player Support Ticket]'} (${session.user.ckcPlayerId}): ${ticketMessage.trim()}`,
      });
      setTicketMessage('');
      await loadPortal();
      showToast(isFeedback ? 'Feedback submitted!' : 'Support ticket sent to CKC desk!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit.');
    } finally {
      setSendingTicket(false);
    }
  };

  const profile = portal?.profile ?? session.user;
  const stats = portal?.stats;
  const savedTournaments = useMemo(
    () => (portal?.tournaments ?? []).filter((t) => savedTournamentIds.includes(t.id)),
    [portal?.tournaments, savedTournamentIds]
  );

  if (!isOpen) return null;

  const currentTabLabel =
    PLAYER_NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === activeTab)?.label ??
    'Dashboard';

  return (
    <div
      className="fixed inset-0 z-50 flex bg-black/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="CKC Player Portal"
    >
      <div className="mx-auto flex h-full w-full max-w-[1440px] flex-col overflow-hidden bg-zinc-950/95 text-white md:my-4 md:h-[calc(100vh-2rem)] md:rounded-3xl md:border md:border-white/15 md:shadow-2xl">
        {/* Top Bar */}
        <header className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/60 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="rounded-lg border border-white/15 bg-white/5 p-2 text-white md:hidden"
              aria-label="Toggle portal menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <p className="font-mono-id text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                Chess Knight Club • Player Portal
              </p>
              <h2 className="font-display text-lg font-bold text-white sm:text-xl">
                {profile.fullName}{' '}
                <span className="ml-2 rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono-id text-xs font-semibold text-white">
                  {profile.ckcPlayerId}
                </span>
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              type="button"
              onClick={() => void loadPortal()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white hover:bg-white/15 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-white/20 bg-white/5 p-2 text-zinc-300 hover:bg-white/15 hover:text-white"
              aria-label="Close Player Portal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </header>

        {/* Body */}
        <div className="flex min-h-0 flex-1">
          {/* Sidebar */}
          <aside
            className={`${
              mobileMenuOpen ? 'block' : 'hidden'
            } w-full shrink-0 overflow-y-auto border-r border-white/10 bg-black/50 p-3 md:block md:w-72`}
          >
            {PLAYER_NAV_GROUPS.map((grp) => (
              <div key={grp.group} className="mb-4">
                <p className="px-2.5 pb-1 font-mono-id text-[10px] font-semibold uppercase tracking-[0.18em] text-zinc-500">
                  {grp.group}
                </p>
                <div className="space-y-0.5">
                  {grp.items.map((item) => {
                    const Icon = item.icon;
                    const active = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => {
                          setActiveTab(item.id);
                          setMobileMenuOpen(false);
                          setError('');
                        }}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                          active
                            ? 'bg-white text-black font-bold'
                            : 'text-zinc-300 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </aside>

          {/* Main Content */}
          <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
              <h3 className="font-display text-xl font-bold text-white">{currentTabLabel}</h3>
              {toast && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" /> {toast}
                </span>
              )}
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-300">
                {error}
              </div>
            )}

            {/* 1. DASHBOARD */}
            {activeTab === 'dashboard' && (
              <div className="space-y-6">
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    { label: 'Total Tournaments Played', value: stats?.totalTournamentsPlayed ?? 0 },
                    { label: 'Upcoming Tournaments', value: stats?.upcomingTournaments ?? 0 },
                    { label: 'Confirmed Registrations', value: stats?.confirmedRegistrations ?? 0 },
                    { label: 'Pending Payments', value: stats?.pendingPayments ?? 0 },
                    { label: 'Total Wins', value: stats?.totalWins ?? 0 },
                    { label: 'Total Draws', value: stats?.totalDraws ?? 0 },
                    { label: 'Total Losses', value: stats?.totalLosses ?? 0 },
                    {
                      label: 'Best Tournament Rank',
                      value: stats?.bestTournamentRank ? `#${stats.bestTournamentRank}` : '—',
                    },
                    { label: 'Total Medals', value: stats?.totalMedals ?? 0 },
                    { label: 'Certificates Earned', value: stats?.certificatesEarned ?? 0 },
                    { label: 'Academy Courses Enrolled', value: stats?.academyCoursesEnrolled ?? 0 },
                    { label: 'Learning Progress', value: `${stats?.learningProgressPct ?? 0}%` },
                  ].map((card) => (
                    <div
                      key={card.label}
                      className="liquid-glass-subtle rounded-2xl border border-white/12 p-4"
                    >
                      <p className="text-[11px] font-medium text-zinc-400">{card.label}</p>
                      <p className="mt-1 font-display text-2xl font-bold text-white">{card.value}</p>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <h4 className="font-semibold text-white">Recent Registrations</h4>
                      <button
                        type="button"
                        onClick={() => setActiveTab('registrations')}
                        className="text-xs text-zinc-300 underline hover:text-white"
                      >
                        View all
                      </button>
                    </div>
                    {(portal?.registrations ?? []).length === 0 ? (
                      <p className="text-xs text-zinc-400">No tournament registrations yet.</p>
                    ) : (
                      <div className="space-y-2">
                        {portal!.registrations.slice(0, 4).map((r) => (
                          <div
                            key={r.id}
                            className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-white">{r.category_name}</p>
                              <p className="font-mono-id text-[10px] text-zinc-400">{r.order_id}</p>
                            </div>
                            <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono-id text-[10px] uppercase">
                              {r.payment_status}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-4">
                    <h4 className="mb-3 font-semibold text-white">Quick Actions</h4>
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setActiveTab('tournaments')}
                        className="rounded-xl bg-white px-3 py-2.5 font-bold text-black hover:bg-zinc-200"
                      >
                        Browse Tournaments
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('event_pass')}
                        className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 font-semibold text-white hover:bg-white/20"
                      >
                        View Event QR Pass
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('certificates')}
                        className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 font-semibold text-white hover:bg-white/20"
                      >
                        My Certificates
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab('support')}
                        className="rounded-xl border border-white/20 bg-white/10 px-3 py-2.5 font-semibold text-white hover:bg-white/20"
                      >
                        Help &amp; Support
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. MY PROFILE */}
            {activeTab === 'profile' && (
              <form onSubmit={(e) => void handleSaveProfile(e)} className="max-w-xl space-y-4">
                <div className="flex items-center gap-4">
                  {portal?.photoDataUrl ? (
                    <img
                      src={portal.photoDataUrl}
                      alt={profile.fullName}
                      className="h-16 w-16 rounded-2xl border border-white/25 object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/5">
                      <User className="h-7 w-7 text-zinc-400" />
                    </div>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/20">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Update Photo</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const reader = new FileReader();
                        reader.onload = () => {
                          if (typeof reader.result === 'string') {
                            void handleSaveProfile(
                              { preventDefault: () => {} } as React.FormEvent,
                              reader.result
                            );
                          }
                        };
                        reader.readAsDataURL(file);
                      }}
                    />
                  </label>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="text-xs text-zinc-400">Full Name</label>
                    <input disabled value={profile.fullName} className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm opacity-60" />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">Email</label>
                    <input disabled value={profile.email} className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm opacity-60" />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">Phone</label>
                    <input value={phone} onChange={(e) => setPhone(e.target.value)} className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">Date of Birth</label>
                    <input disabled value={profile.dateOfBirth || '—'} className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm opacity-60" />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">District</label>
                    <input value={district} onChange={(e) => setDistrict(e.target.value)} className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm" />
                  </div>
                  <div>
                    <label className="text-xs text-zinc-400">State</label>
                    <input value={stateName} onChange={(e) => setStateName(e.target.value)} className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm" />
                  </div>
                </div>
                <div>
                  <label className="text-xs text-zinc-400">Address</label>
                  <textarea rows={2} value={address} onChange={(e) => setAddress(e.target.value)} className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-sm" />
                </div>
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="rounded-full bg-white px-6 py-2.5 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {savingProfile ? 'Saving...' : 'Save Profile Changes'}
                </button>
              </form>
            )}

            {/* 3. PLAYER ID & VERIFICATION */}
            {activeTab === 'player_id' && (
              <div className="max-w-lg rounded-3xl border border-white/20 bg-gradient-to-br from-zinc-900 to-black p-6">
                <p className="font-mono-id text-[10px] uppercase tracking-[0.22em] text-zinc-400">
                  Chess Knight Club • Official Player ID Card
                </p>
                <div className="mt-4 flex items-center justify-between gap-4">
                  <div>
                    <p className="font-display text-2xl font-bold text-white">{profile.fullName}</p>
                    <p className="mt-1 font-mono-id text-lg font-bold text-white">{profile.ckcPlayerId}</p>
                    <p className="mt-2 text-xs text-zinc-400">
                      Status: <strong className="text-emerald-300 uppercase">{profile.playerIdStatus || 'verified'}</strong>
                    </p>
                    <p className="text-xs text-zinc-400">Aadhaar: {profile.aadhaarMasked || 'On file'}</p>
                  </div>
                  {portal?.photoDataUrl && (
                    <img src={portal.photoDataUrl} alt={profile.fullName} className="h-20 w-20 rounded-2xl border border-white/25 object-cover" />
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(profile.ckcPlayerId);
                    showToast('CKC Player ID copied!');
                  }}
                  className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-black hover:bg-zinc-200"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy CKC ID
                </button>
              </div>
            )}

            {/* 4. TOURNAMENTS & EVENTS */}
            {activeTab === 'tournaments' && (
              <div className="grid gap-4 md:grid-cols-2">
                {(portal?.tournaments ?? []).map((t) => {
                  const isSaved = savedTournamentIds.includes(t.id);
                  return (
                    <div key={t.id} className="liquid-glass-subtle rounded-2xl border border-white/15 p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono-id text-[10px] uppercase text-zinc-200">
                            {t.status}
                          </span>
                          <h4 className="mt-2 font-display text-lg font-bold text-white">{t.title}</h4>
                          <p className="text-xs text-zinc-400">{t.startDateLabel} • {t.venue}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleSavedTournament(t.id)}
                          className={`rounded-full p-2 ${isSaved ? 'bg-white text-black' : 'bg-white/10 text-zinc-300'}`}
                          title={isSaved ? 'Remove from saved' : 'Save tournament'}
                        >
                          <Bookmark className="h-4 w-4" />
                        </button>
                      </div>
                      <p className="mt-2 text-xs text-zinc-300">Prize Pool: ₹{t.prizePoolInr.toLocaleString('en-IN')}</p>
                      <div className="mt-3 flex flex-wrap gap-2">
                        {t.categories.filter((c) => c.isEnabled).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => onOpenTournamentRegister(t.id, c.categoryKey)}
                            className="rounded-full bg-white px-3 py-1.5 text-[11px] font-bold text-black hover:bg-zinc-200"
                          >
                            Register {c.name} (₹{c.entryFeeInr})
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 5. MY REGISTRATIONS */}
            {activeTab === 'registrations' && (
              <div className="space-y-3">
                {(portal?.registrations ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-400">You have not registered for any tournaments yet.</p>
                ) : (
                  portal!.registrations.map((r) => (
                    <div key={r.id} className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 p-4 text-xs">
                      <div>
                        <p className="font-semibold text-white">{r.tournament_id} — {r.category_name}</p>
                        <p className="font-mono-id text-[11px] text-zinc-400">Order: {r.order_id} • {formatDateTime(r.created_at)}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-white/10 px-2.5 py-1 font-mono-id uppercase">{r.registration_status}</span>
                        <span className="rounded-full bg-white/10 px-2.5 py-1 font-mono-id uppercase">{r.payment_status}</span>
                        {(r.payment_status === 'pending_payment' || String(r.payment_status) === 'payment_failed') && Number(r.entry_fee_inr ?? 0) > 0 && (
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const ord = await ckcService.retryRazorpayOrder({ registrationId: r.id, email: profile.email });
                                if (ord.alreadyPaid) {
                                  await loadPortal();
                                  return;
                                }
                                const Rzp = (window as unknown as { Razorpay?: new (opts: Record<string, unknown>) => { on: (e: string, cb: () => void) => void; open: () => void } }).Razorpay;
                                if (!Rzp) return;
                                const rzp = new Rzp({
                                  key: import.meta.env.VITE_RAZORPAY_KEY_ID || ord.key_id,
                                  amount: ord.amount,
                                  currency: ord.currency || 'INR',
                                  name: 'Chess Knight Club',
                                  description: `${r.tournament_id} — ${r.category_name}`,
                                  order_id: ord.order_id,
                                  prefill: { name: profile.fullName, email: profile.email, contact: profile.phone },
                                  theme: { color: '#C8A45D' },
                                  handler: async (resp: { razorpay_payment_id: string; razorpay_order_id: string; razorpay_signature: string }) => {
                                    await ckcService.verifyRazorpayPayment({ ...resp, registrationId: r.id });
                                    await loadPortal();
                                  },
                                });
                                rzp.open();
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'Unable to resume Razorpay payment.');
                              }
                            }}
                            className="rounded-full bg-[#C8A45D] px-3 py-1 text-[11px] font-bold text-black hover:bg-[#DFBE7D]"
                          >
                            {String(r.payment_status) === 'payment_failed' ? 'Retry Payment' : 'Pay Now'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 6. PAYMENT HISTORY & RECEIPTS */}
            {activeTab === 'payments' && (
              <div className="space-y-3">
                {(portal?.registrations ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-400">No payment transactions recorded yet.</p>
                ) : (
                  portal!.registrations.map((r) => (
                    <div key={r.id} className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 p-4 text-xs">
                      <div>
                        <p className="font-semibold text-white">₹{Number(r.entry_fee_inr ?? 0).toLocaleString('en-IN')} — {r.category_name}</p>
                        <p className="font-mono-id text-[11px] text-zinc-400">Ref: {r.order_id} • {String(r.preferred_gateway ?? 'offline').toUpperCase()} • {r.payment_status}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => downloadTextReceipt(r, profile.fullName)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-bold text-black hover:bg-zinc-200"
                      >
                        <Download className="h-3.5 w-3.5" /> Receipt
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 7. MY CHESS RECORD */}
            {activeTab === 'chess_record' && (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-4">
                  {[
                    { label: 'Tournaments Played', val: stats?.totalTournamentsPlayed ?? 0 },
                    { label: 'Wins', val: stats?.totalWins ?? 0 },
                    { label: 'Draws', val: stats?.totalDraws ?? 0 },
                    { label: 'Losses', val: stats?.totalLosses ?? 0 },
                  ].map((c) => (
                    <div key={c.label} className="liquid-glass-subtle rounded-2xl border border-white/12 p-4">
                      <p className="text-xs text-zinc-400">{c.label}</p>
                      <p className="mt-1 font-display text-2xl font-bold text-white">{c.val}</p>
                    </div>
                  ))}
                </div>

                {/* Lichess Account Link & Live Ratings */}
                <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-4 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-white">Lichess Ratings &amp; Recent Games</p>
                      <p className="text-[11px] text-zinc-400">
                        Link your Lichess username to sync Rapid, Blitz, Classical &amp; Puzzle ratings.
                      </p>
                    </div>
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        if (!lichessInput.trim()) return;
                        setLichessBusy(true);
                        setError('');
                        try {
                          const linked = await ckcService.linkMyLichessAccount(lichessInput.trim());
                          const full = await ckcService.getLichessUser(linked.lichessUsername);
                          setLichessData(full);
                          setLichessInput(linked.lichessUsername);
                          setToast(`Linked Lichess account @${linked.lichessUsername}`);
                        } catch (err) {
                          setError(err instanceof Error ? err.message : 'Failed to link Lichess account.');
                        } finally {
                          setLichessBusy(false);
                        }
                      }}
                      className="flex gap-2"
                    >
                      <input
                        type="text"
                        placeholder="Lichess username"
                        value={lichessInput}
                        onChange={(e) => setLichessInput(e.target.value)}
                        className="liquid-glass-input rounded-xl px-3 py-1.5 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={lichessBusy || !lichessInput.trim()}
                        className="rounded-full bg-white px-3.5 py-1.5 font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
                      >
                        {lichessBusy ? 'Syncing...' : 'Sync Lichess'}
                      </button>
                    </form>
                  </div>

                  {lichessData && (
                    <div className="space-y-3 pt-1">
                      <div className="grid gap-2 sm:grid-cols-5">
                        {(['bullet', 'blitz', 'rapid', 'classical', 'puzzle'] as const).map((perf) => {
                          const perfs = (lichessData.user.perfs ?? {}) as Record<string, { rating?: number; games?: number }>;
                          const item = perfs[perf];
                          return (
                            <div key={perf} className="rounded-xl border border-white/10 bg-black/40 p-2.5">
                              <p className="font-mono-id text-[10px] uppercase text-zinc-400">{perf}</p>
                              <p className="mt-0.5 font-display text-lg font-bold text-white">
                                {item?.rating ?? '—'}
                              </p>
                              <p className="text-[10px] text-zinc-400">{item?.games ?? 0} games</p>
                            </div>
                          );
                        })}
                      </div>
                      {lichessData.recentGames.length > 0 && (
                        <div className="space-y-1.5">
                          <p className="font-mono-id text-[10px] uppercase text-zinc-400">Recent Lichess Games</p>
                          {lichessData.recentGames.map((g) => (
                            <a
                              key={String(g.id)}
                              href={`https://lichess.org/${String(g.id)}`}
                              target="_blank"
                              rel="noreferrer"
                              className="flex items-center justify-between rounded-lg bg-white/5 px-3 py-1.5 hover:bg-white/10"
                            >
                              <span className="text-white">
                                {String(g.speed ?? 'game').toUpperCase()} • {String((g.opening as { name?: string } | undefined)?.name ?? 'Chess Game')}
                              </span>
                              <span className="font-mono-id text-[10px] text-zinc-300">
                                {String(g.status ?? '')} ↗
                              </span>
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 8. TOURNAMENT RESULTS & STANDINGS */}
            {activeTab === 'results' && (
              <div className="space-y-4">
                {(portal?.livePairings ?? []).length > 0 && (
                  <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-4 text-xs">
                    <p className="mb-2 font-mono-id text-[11px] font-bold uppercase tracking-wider text-white">
                      My Published Round Pairings
                    </p>
                    <div className="space-y-2">
                      {portal!.livePairings!.map((p) => (
                        <div
                          key={p.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2"
                        >
                          <div>
                            <p className="font-semibold text-white">
                              {p.tournament_id} ({p.category_key.toUpperCase()}) • Round {p.round_number} • Board #{p.board_number}
                            </p>
                            <p className="text-zinc-300">
                              White: {p.white_player_name} vs Black: {p.black_player_name || 'BYE'}
                            </p>
                          </div>
                          <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 font-mono-id font-bold text-white">
                            {p.result}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {(portal?.results ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-400">No published tournament results for your ID yet.</p>
                ) : (
                  portal!.results.map((res) => (
                    <div key={res.id} className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/12 p-4 text-xs">
                      <div>
                        <p className="font-semibold text-white">Rank #{res.rank_position} — {res.tournament_id} ({res.category_key.toUpperCase()})</p>
                        <p className="text-zinc-400">{res.award_title} {res.score_points ? `• Score: ${res.score_points}` : ''}</p>
                      </div>
                      <span className="font-mono-id font-bold text-white">₹{res.cash_prize_inr.toLocaleString('en-IN')}</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 9. ACHIEVEMENTS & AWARDS */}
            {activeTab === 'achievements' && (
              <div className="space-y-3">
                {(portal?.results ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-400">Achievements and awards will appear here after your tournament results are published.</p>
                ) : (
                  portal!.results.map((res) => (
                    <div key={res.id} className="liquid-glass-subtle rounded-2xl border border-white/12 p-4 text-xs">
                      <p className="font-semibold text-white">{res.award_title}</p>
                      <p className="text-zinc-400">{res.tournament_id} • Rank #{res.rank_position}</p>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 10. MY CERTIFICATES */}
            {activeTab === 'certificates' && (
              <div className="space-y-3">
                {(portal?.results ?? []).filter((r) => Boolean(r.certificate_code)).length === 0 ? (
                  <p className="text-xs text-zinc-400">Earned tournament certificates will appear here for download.</p>
                ) : (
                  portal!.results
                    .filter((r) => Boolean(r.certificate_code))
                    .map((res) => {
                      const matchedTour = (portal?.tournaments ?? []).find((t) => t.id === res.tournament_id);
                      return (
                      <div key={res.id} className="liquid-glass-subtle flex items-center justify-between rounded-2xl border border-white/12 p-4 text-xs">
                        <div>
                          <p className="font-semibold text-white">{res.award_title} — {matchedTour?.title || res.tournament_id}</p>
                          <p className="font-mono-id text-zinc-400">Code: {res.certificate_code}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => downloadCertificateHtml(res, profile.fullName, matchedTour?.title, matchedTour?.startDateLabel)}
                          className="inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 font-bold text-black hover:bg-zinc-200"
                        >
                          <Download className="h-3.5 w-3.5" /> Download
                        </button>
                      </div>
                      );
                    })
                )}
              </div>
            )}

            {/* 11. MY MEDALS & TROPHIES */}
            {activeTab === 'medals' && (
              <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-6 text-center">
                <Medal className="mx-auto h-10 w-10 text-white" />
                <p className="mt-2 font-display text-2xl font-bold text-white">{stats?.totalMedals ?? 0} Medals / Trophies</p>
                <p className="mt-1 text-xs text-zinc-400">Calculated from your published Top-10 tournament finishes.</p>
              </div>
            )}

            {/* 12. LEADERBOARD & RANKINGS */}
            {activeTab === 'leaderboard' && (
              <div className="space-y-2">
                {(portal?.leaderboard ?? []).length === 0 ? (
                  <p className="text-xs text-zinc-400">Club leaderboard will populate once tournament results are published.</p>
                ) : (
                  portal!.leaderboard.map((row) => (
                    <div key={`${row.rank}-${row.playerName}`} className="liquid-glass-subtle flex items-center justify-between rounded-xl border border-white/10 px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="font-mono-id font-bold text-zinc-300">#{row.rank}</span>
                        <div>
                          <p className="font-semibold text-white">{row.playerName}</p>
                          <p className="font-mono-id text-[10px] text-zinc-400">{row.ckcPlayerId || 'CKC Player'}</p>
                        </div>
                      </div>
                      <span className="font-mono-id text-zinc-200">Best #{row.bestRank} • {row.medalsCount} medals</span>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 13. MY EVENT PASS / QR PASS */}
            {activeTab === 'event_pass' && (
              <div className="space-y-4">
                {(portal?.registrations ?? []).length === 0 ? (
                  <div className="liquid-glass-subtle flex flex-col items-center rounded-2xl border border-white/12 p-6 text-center">
                    <QrCode className="h-10 w-10 text-zinc-400" />
                    <p className="mt-2 text-xs text-zinc-300">Register for an event to generate your Event QR Pass. Your Player ID QR:</p>
                    <div className="mt-3"><QrMatrixSvg seed={profile.ckcPlayerId} /></div>
                  </div>
                ) : (
                  portal!.registrations.map((r) => (
                    <div key={r.id} className="liquid-glass-subtle flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/15 p-5">
                      <div>
                        <p className="font-mono-id text-[10px] uppercase tracking-widest text-zinc-400">Official CKC Event Pass</p>
                        <h4 className="mt-1 font-display text-lg font-bold text-white">{profile.fullName}</h4>
                        <p className="font-mono-id text-xs text-zinc-200">{profile.ckcPlayerId}</p>
                        <p className="mt-2 text-xs text-zinc-300">{r.tournament_id} • {r.category_name}</p>
                        <p className="font-mono-id text-[11px] text-zinc-400">Pass Ref: {r.order_id} • {r.payment_status}</p>
                      </div>
                      <QrMatrixSvg seed={`${profile.ckcPlayerId}:${r.id}`} />
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 14. CKC ACADEMY & COURSES (Catalogue, Enrollment, Modules, Lessons, Homework & Coach Feedback) */}
            {activeTab === 'academy' && (
              <div className="space-y-6 text-xs">
                {(portal?.academyEnrollments ?? []).length > 0 && (
                  <div className="space-y-4">
                    <h4 className="font-display text-base font-bold text-white">My Enrolled Courses</h4>
                    {portal!.academyEnrollments!.map((enr) => (
                      <div key={enr.enrollmentId} className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h5 className="font-display text-lg font-bold text-white">{enr.courseTitle} ({enr.courseLevel})</h5>
                            <p className="text-zinc-300">
                              Batch: <strong className="text-white">{enr.batchName}</strong> • Coach: <strong className="text-white">{enr.coachName}</strong>
                              {enr.coachEmail ? ` (${enr.coachEmail})` : ''}
                            </p>
                            <p className="text-zinc-400">
                              Schedule: {enr.scheduleText} • Progress: {enr.progressPct}% • Attendance: {enr.attendancePct}% • Fee: ₹{enr.feeInr} ({enr.paymentStatus})
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {enr.liveStatus === 'live' && (
                              <button type="button" onClick={() => setActiveTab('classes')} className="rounded-full bg-rose-500 px-4 py-1.5 font-bold text-white animate-pulse">
                                Join Live Class
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const html = `<html><body style="font-family:Arial;padding:32px"><h2>CKC Academy Fee Receipt</h2><p>Student: ${profile.fullName} (${profile.ckcPlayerId})</p><p>Course: ${enr.courseTitle} — ${enr.batchName}</p><p>Fee: ₹${enr.feeInr} (${enr.paymentStatus})</p><p>Enrolled: ${enr.enrolledAt}</p></body></html>`;
                                const blob = new Blob([html], { type: 'text/html' });
                                const u = URL.createObjectURL(blob);
                                const a = document.createElement('a');
                                a.href = u;
                                a.download = `CKC-Academy-Receipt-${enr.enrollmentId}.html`;
                                a.click();
                                URL.revokeObjectURL(u);
                              }}
                              className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 font-semibold text-white"
                            >
                              <Download className="h-3.5 w-3.5" /> Receipt
                            </button>
                          </div>
                        </div>

                        {/* Curriculum & Lessons */}
                        {enr.modules.length > 0 && (
                          <div className="space-y-2 border-t border-white/10 pt-3">
                            <p className="font-semibold text-white">Curriculum &amp; Lessons</p>
                            {enr.modules.map((m) => (
                              <div key={m.id} className="rounded-xl bg-white/5 p-3 space-y-1.5">
                                <p className="font-semibold text-white">{m.title}</p>
                                {enr.lessons.filter((l) => l.module_id === m.id).map((l) => {
                                  const done = enr.completedLessonIds.includes(l.id);
                                  return (
                                    <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-black/40 px-3 py-2">
                                      <div>
                                        <p className="font-medium text-white">{l.title} <span className="text-zinc-400">({l.lesson_type} • {l.duration_minutes}m)</span></p>
                                        {l.objective && <p className="text-[11px] text-zinc-400">{l.objective}</p>}
                                        {l.video_url && <a href={l.video_url} target="_blank" rel="noreferrer" className="text-[11px] text-zinc-200 underline">Open Lesson Material</a>}
                                      </div>
                                      <button
                                        type="button"
                                        disabled={done}
                                        onClick={() => {
                                          void ckcService.playerApi.completeAcademyLesson(l.id, enr.enrollmentId).then(() => {
                                            showToast('Lesson marked complete!');
                                            return loadPortal();
                                          });
                                        }}
                                        className={`rounded-full px-3 py-1 font-semibold ${done ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white text-black'}`}
                                      >
                                        {done ? 'Completed ✓' : 'Mark Complete'}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Homework & Coach Feedback */}
                        {enr.assignments.length > 0 && (
                          <div className="space-y-2 border-t border-white/10 pt-3">
                            <p className="font-semibold text-white">Homework &amp; Assignments</p>
                            {enr.assignments.map((asg) => {
                              const sub = enr.submissions.find((s) => s.assignment_id === asg.id);
                              return (
                                <div key={asg.id} className="rounded-xl bg-white/5 p-3 space-y-2">
                                  <div className="flex justify-between">
                                    <strong className="text-white">{asg.title}</strong>
                                    {asg.due_date && <span className="text-zinc-400">Due: {asg.due_date}</span>}
                                  </div>
                                  <p className="text-zinc-300">{asg.instructions}</p>
                                  {sub ? (
                                    <div className="rounded-lg bg-black/40 p-2.5 space-y-1">
                                      <p className="text-emerald-300 font-semibold">Submitted ({sub.status}) {sub.marks_awarded !== null ? `• Marks: ${sub.marks_awarded}/${asg.max_marks}` : ''}</p>
                                      <p className="text-zinc-300">{sub.submission_text}</p>
                                      {sub.coach_feedback && <p className="text-white"><strong>Coach Feedback:</strong> {sub.coach_feedback}</p>}
                                    </div>
                                  ) : (
                                    <div className="flex flex-col gap-2 sm:flex-row">
                                      <input
                                        placeholder="Your answer / solution..."
                                        value={hwDraft[asg.id] ?? ''}
                                        onChange={(e) => setHwDraft({ ...hwDraft, [asg.id]: e.target.value })}
                                        className="liquid-glass-input w-full rounded-lg px-3 py-1.5"
                                      />
                                      <input
                                        placeholder="PGN moves (optional)"
                                        value={hwPgnDraft[asg.id] ?? ''}
                                        onChange={(e) => setHwPgnDraft({ ...hwPgnDraft, [asg.id]: e.target.value })}
                                        className="liquid-glass-input w-full rounded-lg px-3 py-1.5 sm:w-48"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void ckcService.playerApi
                                            .submitAcademyAssignment(asg.id, {
                                              enrollmentId: enr.enrollmentId,
                                              submissionText: hwDraft[asg.id] ?? '',
                                              pgnText: hwPgnDraft[asg.id] || undefined,
                                            })
                                            .then(() => { showToast('Homework submitted!'); return loadPortal(); })
                                            .catch((err) => setError(err instanceof Error ? err.message : 'Submit failed.'));
                                        }}
                                        className="shrink-0 rounded-lg bg-white px-4 py-1.5 font-bold text-black"
                                      >
                                        Submit
                                      </button>
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {/* Course Catalogue */}
                <div className="space-y-3">
                  <h4 className="font-display text-base font-bold text-white">Course Catalogue &amp; Enrollment</h4>
                  {(portal?.academyCatalogue ?? []).length === 0 ? (
                    <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-5">
                      <h4 className="font-display text-lg font-bold text-white">CKC Academy — 4-Week Beginner Program</h4>
                      <p className="mt-1 text-zinc-300">12 live online sessions (3 sessions/week, 45–60 minutes each).</p>
                      <p className="mt-2 text-zinc-400">
                        Your Waitlist Status:{' '}
                        <strong className="text-white">
                          {(portal?.academyWaitlist ?? []).length > 0
                            ? portal!.academyWaitlist[0].status.toUpperCase()
                            : 'Not enrolled yet'}
                        </strong>
                      </p>
                    </div>
                  ) : (
                    <div className="grid gap-4 md:grid-cols-2">
                      {portal!.academyCatalogue!.map((item) => (
                        <div key={item.course.id} className="liquid-glass-subtle rounded-2xl border border-white/15 p-4 space-y-2">
                          <div className="flex justify-between font-semibold text-white">
                            <span>{item.course.title} ({item.course.level})</span>
                            <span>₹{item.course.fee_inr}</span>
                          </div>
                          <p className="text-zinc-400">{item.course.duration_weeks} weeks • {item.course.sessions_count} sessions • {item.lessons.length} lessons</p>
                          {item.course.description && <p className="text-zinc-300">{item.course.description}</p>}
                          <div className="space-y-1.5 pt-2">
                            {item.batches.map((b) => {
                              const already = (portal?.academyEnrollments ?? []).some((e) => e.batchId === b.id);
                              return (
                                <div key={b.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                                  <div>
                                    <p className="font-semibold text-white">{b.name}</p>
                                    <p className="text-[11px] text-zinc-400">Coach: {b.coach_name} • {b.schedule_text}</p>
                                  </div>
                                  <button
                                    type="button"
                                    disabled={already}
                                    onClick={() => {
                                      void ckcService.playerApi
                                        .enrollAcademyBatch({ batchId: b.id, courseId: item.course.id })
                                        .then(() => { showToast(`Enrolled in ${b.name}!`); return loadPortal(); })
                                        .catch((err) => setError(err instanceof Error ? err.message : 'Enrollment failed.'));
                                    }}
                                    className="rounded-full bg-white px-3.5 py-1.5 font-bold text-black disabled:opacity-50"
                                  >
                                    {already ? 'Enrolled ✓' : 'Enroll'}
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 15, 16, 17 ACADEMY LIVE CLASSES, ATTENDANCE & RESOURCES */}
            {activeTab === 'classes' && (
              <div className="space-y-4 text-xs">
                {(portal?.academyEnrollments ?? []).length === 0 ? (
                  <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-5 text-zinc-300">
                    Your live class stream and batch schedule will appear here once an Academy coach/admin enrolls you in a batch.
                  </div>
                ) : (
                  portal!.academyEnrollments!.map((enr) => (
                    <div key={enr.enrollmentId} className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h4 className="font-display text-lg font-bold text-white">{enr.courseTitle} — {enr.batchName}</h4>
                          <p className="text-zinc-400">Coach: {enr.coachName} • {enr.scheduleText}</p>
                        </div>
                        <span className={`rounded-full px-3 py-1 font-mono-id text-[10px] font-bold uppercase ${enr.liveStatus === 'live' ? 'bg-rose-500 text-white animate-pulse' : 'bg-white/10 text-zinc-300'}`}>
                          {enr.liveStatus === 'live' ? 'LIVE STREAM ACTIVE' : enr.liveStatus}
                        </span>
                      </div>

                      {enr.liveTopic && <p className="text-zinc-200"><strong>Topic:</strong> {enr.liveTopic}</p>}
                      {enr.liveNotes && <p className="rounded-xl bg-white/5 p-3 text-zinc-300">{enr.liveNotes}</p>}

                      {(enr.liveStatus === 'live' || enr.liveStatus === 'scheduled') && enr.playbackUrl ? (
                        enr.playbackUrl.includes('.m3u8') || enr.playbackUrl.includes('.mp4') ? (
                          <video
                            src={enr.playbackUrl}
                            controls
                            autoPlay={enr.liveStatus === 'live'}
                            className="aspect-video w-full rounded-xl border border-white/15 bg-black"
                          />
                        ) : (
                          <iframe
                            src={enr.playbackUrl}
                            title={`${enr.batchName} Live Class`}
                            allow="autoplay; fullscreen; picture-in-picture"
                            allowFullScreen
                            className="aspect-video w-full rounded-xl border border-white/15 bg-black"
                          />
                        )
                      ) : (
                        <p className="text-zinc-400">No live stream is broadcasting right now. Check back at your scheduled class time.</p>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'learning_progress' && (
              <div className="space-y-4 text-xs">
                {/* Phase 3: Skill Tracker & Achievements */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-3">
                    <h4 className="font-display text-base font-bold text-white">Skill Tracker</h4>
                    {[
                      { label: 'Tactics', val: portal?.academySkills?.tactics ?? 0 },
                      { label: 'Openings', val: portal?.academySkills?.openings ?? 0 },
                      { label: 'Endgames', val: portal?.academySkills?.endgames ?? 0 },
                      { label: 'Fundamentals', val: portal?.academySkills?.fundamentals ?? 0 },
                    ].map((s) => (
                      <div key={s.label} className="space-y-1">
                        <div className="flex justify-between text-zinc-300"><span>{s.label}</span><span>{s.val}%</span></div>
                        <div className="h-1.5 w-full rounded-full bg-white/10"><div className="h-full rounded-full bg-white" style={{ width: `${s.val}%` }} /></div>
                      </div>
                    ))}
                  </div>

                  <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-2">
                    <h4 className="font-display text-base font-bold text-white">Achievements &amp; Badges</h4>
                    {(portal?.academyBadges ?? []).map((b) => (
                      <div key={b.id} className={`flex items-center justify-between rounded-xl px-3 py-2 ${b.earned ? 'bg-white/10 text-white' : 'bg-white/[0.03] text-zinc-500'}`}>
                        <div>
                          <p className="font-semibold">{b.title}</p>
                          <p className="text-[11px]">{b.description}</p>
                        </div>
                        <span className="font-mono-id text-[10px] uppercase">{b.earned ? 'Earned ✓' : 'Locked'}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {(portal?.academyEnrollments ?? []).length === 0 ? (
                  <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-5 text-zinc-300">
                    Your attendance records and learning progress will appear here once enrolled in an Academy batch.
                  </div>
                ) : (
                  portal!.academyEnrollments!.map((enr) => (
                    <div key={enr.enrollmentId} className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-white">{enr.courseTitle} ({enr.batchName})</span>
                        <span className="font-mono-id font-bold text-white">{enr.progressPct}% Complete</span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                        <div className="h-full bg-white transition-all" style={{ width: `${enr.progressPct}%` }} />
                      </div>
                      {enr.attendanceRecords.length === 0 ? (
                        <p className="text-zinc-400">No attendance marked yet.</p>
                      ) : (
                        <div className="space-y-1.5">
                          {enr.attendanceRecords.map((a) => (
                            <div key={a.id} className="flex justify-between rounded-lg bg-white/5 px-3 py-1.5">
                              <span>{a.session_date} {a.session_topic ? `• ${a.session_topic}` : ''}</span>
                              <span className="font-mono-id uppercase text-white">{a.status}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}

            {activeTab === 'study_resources' && (
              <div className="space-y-6 text-xs">
                {/* Interactive Chessboard & Tactical Puzzles */}
                <div className="grid gap-4 lg:grid-cols-2">
                  <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-display text-base font-bold text-white">Interactive Chessboard &amp; Puzzles</h4>
                      <span className="rounded-full bg-white/10 px-3 py-1 font-mono-id text-white">
                        Puzzle Score: {portal?.academyPuzzleScore ?? 0} pts
                      </span>
                    </div>
                    <InteractiveChessboard
                      initialFen={portal?.academyPuzzles?.[0]?.fen}
                      onMovePlayed={(uci) => {
                        const puz = portal?.academyPuzzles?.[0];
                        if (!puz) return;
                        void ckcService.playerApi.attemptAcademyPuzzle(puz.id, uci).then((r) => {
                          if (r.solved) {
                            showToast(`Solved! +${r.pointsEarned} pts`);
                            void loadPortal();
                          }
                        });
                      }}
                    />
                  </div>

                  <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-3">
                    <h4 className="font-display text-base font-bold text-white">Study Library ({(portal?.academyLibrary ?? []).length})</h4>
                    {(portal?.academyLibrary ?? []).length === 0 ? (
                      <p className="text-zinc-400">Core fundamentals: Opening principles, center control, king safety, forks, pins, skewers, and basic endgames.</p>
                    ) : (
                      portal!.academyLibrary!.map((item) => (
                        <div key={item.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                          <div>
                            <p className="font-semibold text-white">{item.title} ({item.resource_type.toUpperCase()})</p>
                            {item.description && <p className="text-zinc-400">{item.description}</p>}
                          </div>
                          <a href={item.url} target="_blank" rel="noreferrer" className="rounded-full bg-white px-3 py-1 font-bold text-black">Open</a>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Academy Certificates */}
                {(portal?.academyCertificates ?? []).length > 0 && (
                  <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-2">
                    <h4 className="font-display text-base font-bold text-white">My Academy Certificates</h4>
                    {portal!.academyCertificates!.map((c) => (
                      <div key={c.id} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                        <span>{c.course_title} — <strong className="font-mono-id">{c.certificate_code}</strong></span>
                        <span className="text-emerald-300">Verified</span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Phase 3: Academy Leaderboard */}
                {(portal?.academyLeaderboard ?? []).length > 0 && (
                  <div className="liquid-glass-subtle rounded-2xl border border-white/15 p-5 space-y-2">
                    <h4 className="font-display text-base font-bold text-white">Academy Leaderboard</h4>
                    {portal!.academyLeaderboard!.map((row) => (
                      <div key={`${row.rank}-${row.studentName}`} className="flex items-center justify-between rounded-xl bg-white/5 px-3 py-2">
                        <span>#{row.rank} {row.studentName}</span>
                        <span className="font-mono-id font-bold text-white">{row.points} pts</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* 18. CKC COMMUNITY */}
            {activeTab === 'community' && (
              <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-5 text-xs text-zinc-300 space-y-2">
                <p className="font-semibold text-white">Chess Knight Club Community</p>
                <p>Official website: <span className="text-white">https://chessknightclub.in</span></p>
                <p>Support &amp; Partnerships: <span className="text-white">{CLUB_INFO.emails.business}</span></p>
              </div>
            )}

            {/* 19. ANNOUNCEMENTS & NEWS */}
            {activeTab === 'announcements' && (
              <div className="space-y-3">
                {(portal?.announcements ?? []).map((a) => (
                  <div key={a.id} className="liquid-glass-subtle rounded-2xl border border-white/12 p-4 text-xs">
                    <span className="rounded-full bg-white/10 px-2 py-0.5 font-mono-id text-[10px]">{a.category}</span>
                    <h4 className="mt-2 font-semibold text-white">{a.title}</h4>
                    <p className="mt-1 text-zinc-300">{a.summary}</p>
                  </div>
                ))}
              </div>
            )}

            {/* 20. NOTIFICATIONS & INBOX */}
            {activeTab === 'notifications' && (
              <div className="space-y-2 text-xs">
                <div className="liquid-glass-subtle rounded-xl border border-white/12 p-3">
                  <p className="font-semibold text-white">Welcome to Chess Knight Club</p>
                  <p className="text-zinc-400">Your permanent ID {profile.ckcPlayerId} is active.</p>
                </div>
                {(portal?.registrations ?? []).map((r) => (
                  <div key={r.id} className="liquid-glass-subtle rounded-xl border border-white/12 p-3">
                    <p className="font-semibold text-white">Registration {r.category_name}</p>
                    <p className="text-zinc-400">Status: {r.registration_status} • Payment: {r.payment_status}</p>
                  </div>
                ))}
              </div>
            )}

            {/* 21 & 22 SUPPORT & FEEDBACK */}
            {(activeTab === 'support' || activeTab === 'feedback') && (
              <div className="space-y-4 max-w-xl">
                <form onSubmit={(e) => void handleSubmitTicket(e, activeTab === 'feedback')} className="space-y-3">
                  <textarea
                    rows={4}
                    value={ticketMessage}
                    onChange={(e) => setTicketMessage(e.target.value)}
                    placeholder={
                      activeTab === 'feedback'
                        ? 'Share your feedback or suggestions with Chess Knight Club...'
                        : 'Describe your issue or question for CKC support...'
                    }
                    className="liquid-glass-input w-full rounded-xl p-3 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={sendingTicket}
                    className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
                  >
                    {sendingTicket ? 'Submitting...' : activeTab === 'feedback' ? 'Send Feedback' : 'Submit Support Ticket'}
                  </button>
                </form>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-zinc-300">Your Submitted Tickets / Inquiries</p>
                  {(portal?.inquiries ?? []).map((inq) => (
                    <div key={inq.id} className="liquid-glass-subtle rounded-xl border border-white/10 p-3 text-xs">
                      <p className="text-white">{inq.message}</p>
                      <p className="mt-1 font-mono-id text-[10px] text-zinc-400">{inq.status} • {formatDateTime(inq.created_at)}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* 23. MY DOCUMENTS */}
            {activeTab === 'documents' && (
              <div className="grid gap-3 sm:grid-cols-2 max-w-xl text-xs">
                <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-4">
                  <p className="font-semibold text-white">Player Photo</p>
                  <p className="mt-1 text-zinc-400">{profile.photoUploaded ? 'Uploaded & on file' : 'Not uploaded'}</p>
                </div>
                <div className="liquid-glass-subtle rounded-2xl border border-white/12 p-4">
                  <p className="font-semibold text-white">Aadhaar Verification Document</p>
                  <p className="mt-1 text-zinc-400">{profile.aadhaarUploaded ? `Uploaded (${profile.aadhaarMasked})` : 'Not uploaded'}</p>
                </div>
              </div>
            )}

            {/* 24. SAVED TOURNAMENTS */}
            {activeTab === 'saved_tournaments' && (
              <div className="space-y-3">
                {savedTournaments.length === 0 ? (
                  <p className="text-xs text-zinc-400">No saved tournaments yet. Bookmark any event in Tournaments &amp; Events.</p>
                ) : (
                  savedTournaments.map((t) => (
                    <div key={t.id} className="liquid-glass-subtle flex items-center justify-between rounded-2xl border border-white/12 p-4 text-xs">
                      <div>
                        <p className="font-semibold text-white">{t.title}</p>
                        <p className="text-zinc-400">{t.startDateLabel}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleSavedTournament(t.id)}
                        className="rounded-full bg-white/10 px-3 py-1 text-white hover:bg-white/20"
                      >
                        Remove
                      </button>
                    </div>
                  ))
                )}
              </div>
            )}

            {/* 25. REFERRAL PROGRAM */}
            {activeTab === 'referrals' && (
              <div className="liquid-glass-subtle max-w-lg rounded-2xl border border-white/12 p-5 text-xs space-y-3">
                <p className="font-semibold text-white">Invite Chess Players with Your CKC ID</p>
                <p className="text-zinc-300">Share your CKC Player ID <strong className="font-mono-id text-white">{profile.ckcPlayerId}</strong> with friends registering at https://chessknightclub.in.</p>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(`Join Chess Knight Club (https://chessknightclub.in) — Referred by ${profile.ckcPlayerId}`);
                    showToast('Referral message copied!');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 font-bold text-black"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy Referral Invite
                </button>
              </div>
            )}

            {/* 26. DISCOUNTS & COUPON CODES */}
            {activeTab === 'discounts' && (
              <div className="liquid-glass-subtle max-w-lg rounded-2xl border border-white/12 p-5 text-xs text-zinc-300">
                <p className="font-semibold text-white">Discounts &amp; Coupon Codes</p>
                <p className="mt-1">No active coupon codes for your account right now. Official club promo codes will appear here when announced.</p>
              </div>
            )}

            {/* 27. PROFILE PRIVACY & SETTINGS */}
            {activeTab === 'privacy' && (
              <div className="max-w-lg space-y-3 text-xs">
                <label className="liquid-glass-subtle flex cursor-pointer items-center justify-between rounded-xl border border-white/12 p-4">
                  <span>Show my name on public CKC Leaderboard</span>
                  <input
                    type="checkbox"
                    checked={privacyPrefs.showOnLeaderboard}
                    onChange={(e) => {
                      const next = { ...privacyPrefs, showOnLeaderboard: e.target.checked };
                      setPrivacyPrefs(next);
                      localStorage.setItem(privacyStorageKey, JSON.stringify(next));
                      showToast('Privacy preferences saved.');
                    }}
                  />
                </label>
                <label className="liquid-glass-subtle flex cursor-pointer items-center justify-between rounded-xl border border-white/12 p-4">
                  <span>Receive tournament &amp; schedule email updates</span>
                  <input
                    type="checkbox"
                    checked={privacyPrefs.receiveTournamentAlerts}
                    onChange={(e) => {
                      const next = { ...privacyPrefs, receiveTournamentAlerts: e.target.checked };
                      setPrivacyPrefs(next);
                      localStorage.setItem(privacyStorageKey, JSON.stringify(next));
                      showToast('Notification preferences saved.');
                    }}
                  />
                </label>
              </div>
            )}

            {/* 28. ACCOUNT SECURITY */}
            {activeTab === 'security' && (
              <form onSubmit={(e) => void handleChangePassword(e)} className="max-w-md space-y-3">
                <div className="flex items-center gap-2 text-xs text-zinc-300">
                  <Lock className="h-4 w-4 text-white" /> Change your account password
                </div>
                <PasswordInput
                  placeholder="Current Password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <PasswordInput
                  placeholder="New Password (8+ chars)"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <PasswordInput
                  placeholder="Confirm New Password"
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="liquid-glass-input w-full rounded-xl px-3.5 py-2.5 text-sm"
                />
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="rounded-full bg-white px-5 py-2.5 text-xs font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </form>
            )}

            {/* 29. LOGIN HISTORY & DEVICES */}
            {activeTab === 'devices' && (
              <div className="liquid-glass-subtle max-w-lg rounded-2xl border border-white/12 p-5 text-xs space-y-2">
                <p className="font-semibold text-white">Current Active Session</p>
                <p className="text-zinc-300">Browser: {navigator.userAgent}</p>
                <p className="text-zinc-400">Account Created: {formatDateTime(profile.createdAtIso)}</p>
              </div>
            )}

            {/* 30. ACCOUNT MANAGEMENT & LOGOUT */}
            {activeTab === 'logout' && (
              <div className="liquid-glass-subtle max-w-md rounded-2xl border border-white/12 p-5 text-xs space-y-4">
                <p className="text-zinc-300">
                  Signed in as <strong className="text-white">{profile.fullName}</strong> ({profile.email}).
                </p>
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onSignOut();
                  }}
                  className="inline-flex items-center gap-2 rounded-full bg-rose-500 px-5 py-2.5 font-bold text-white hover:bg-rose-600"
                >
                  <LogOut className="h-4 w-4" /> Sign Out of Account
                </button>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
};
