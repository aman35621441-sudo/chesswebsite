import React, { useCallback, useEffect, useState } from 'react';
import {
  Bell,
  CalendarClock,
  CheckCircle2,
  Eye,
  FileText,
  FlaskConical,
  Send,
  Smartphone,
  Users,
  XCircle,
} from 'lucide-react';
import { ckcService } from '../../services/ckcService';
import { ManagedTournament } from '../../types/ckc';

const CATEGORIES = [
  { value: 'general_announcement', label: 'General Announcement' },
  { value: 'tournament_announcement', label: 'Tournament Announcement' },
  { value: 'registration_reminder', label: 'Registration Reminder' },
  { value: 'payment_reminder', label: 'Payment Reminder' },
  { value: 'pairing_announcement', label: 'Pairing Announcement' },
  { value: 'round_start_reminder', label: 'Round-Start Reminder' },
  { value: 'result_publication', label: 'Result Publication' },
  { value: 'ranking_update', label: 'Ranking Update' },
  { value: 'certificate_availability', label: 'Certificate Availability' },
  { value: 'staff_announcement', label: 'Staff Announcement' },
  { value: 'app_update_announcement', label: 'Application Update Announcement' },
  { value: 'emergency_notice', label: 'Emergency Tournament Notice' },
] as const;

const SEGMENTS = [
  { value: 'all_players', label: 'All Registered Players' },
  { value: 'all_staff', label: 'All Authorised Staff' },
  { value: 'all_admins', label: 'All Administrators' },
  { value: 'individual_users', label: 'Selected Individual Users / CKC IDs' },
  { value: 'tournament_participants', label: 'Selected Tournament Participants' },
  { value: 'tournament_category', label: 'Selected Tournament Category' },
  { value: 'players_with_ckc_id', label: 'Players with CKC IDs' },
  { value: 'players_not_registered', label: 'CKC Players Not Registered for Tournament' },
  { value: 'pending_payments', label: 'Players with Pending Payments' },
  { value: 'checked_in_players', label: 'Checked-In Players' },
  { value: 'staff_department', label: 'Selected Staff Department' },
  { value: 'custom_segment', label: 'Custom Recipient Segment' },
] as const;

const DEST_SCREENS = [
  { value: '/notifications', label: 'Notifications Inbox' },
  { value: '/(player)/tournaments', label: 'Tournaments & Seating' },
  { value: '/(player)/live', label: 'Live Pairings & Boards' },
  { value: '/(player)/wallet', label: 'Entry Pass & Certificate Wallet' },
  { value: '/(player)/profile', label: 'Player Profile & Settings' },
  { value: '/player/academy', label: 'CKC Academy' },
  { value: '/(staff)', label: 'Staff Command Desk' },
  { value: '/(staff)/scanner', label: 'Staff Table & Pass Scanner' },
  { value: '/(staff)/rounds', label: 'Staff Rounds & Pairings' },
  { value: '/(staff)/connect', label: 'CKC Team Connect' },
];

interface AdminPushNotificationsViewProps {
  tournaments: ManagedTournament[];
  onToast: (msg: string) => void;
  onError: (msg: string) => void;
}

export const AdminPushNotificationsView: React.FC<AdminPushNotificationsViewProps> = ({
  tournaments,
  onToast,
  onError,
}) => {
  const [loading, setLoading] = useState(true);
  const [center, setCenter] = useState<Awaited<
    ReturnType<typeof ckcService.adminApi.getPushNotificationsCenter>
  > | null>(null);

  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [category, setCategory] = useState('tournament_announcement');
  const [targetSegment, setTargetSegment] = useState('all_players');
  const [tournamentId, setTournamentId] = useState(tournaments[0]?.id ?? '');
  const [categoryId, setCategoryId] = useState('open');
  const [department, setDepartment] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [customRole, setCustomRole] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');
  const [customCkcOnly, setCustomCkcOnly] = useState(false);

  const [destinationScreen, setDestinationScreen] = useState('/notifications');
  const [deepLink, setDeepLink] = useState('');
  const [scheduledFor, setScheduledFor] = useState('');
  const [busyMode, setBusyMode] = useState<string | null>(null);
  const [audiencePreview, setAudiencePreview] = useState<{
    matchedCount: number;
    withPushDeviceCount: number;
    sampleRecipients: Array<{ id: string; fullName: string; email: string; ckcPlayerId: string | null }>;
  } | null>(null);

  const loadCenter = useCallback(async () => {
    setLoading(true);
    try {
      const res = await ckcService.adminApi.getPushNotificationsCenter();
      setCenter(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to load Push Notification Centre.');
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    void loadCenter();
  }, [loadCenter]);

  const targetParams = {
    tournamentId: tournamentId || undefined,
    categoryId: categoryId || undefined,
    department: department || undefined,
    userIds: selectedUserIds,
    roleFilter: customRole || undefined,
    district: customDistrict || undefined,
    ckcIdOnly: customCkcOnly,
  };

  const handlePreviewAudience = async () => {
    onError('');
    try {
      const res = await ckcService.adminApi.previewPushAudience({
        targetSegment,
        targetParams,
      });
      setAudiencePreview(res);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Audience preview failed.');
    }
  };

  const handleSubmit = async (mode: 'send_now' | 'send_test' | 'schedule' | 'draft') => {
    if (!title.trim() || !message.trim()) {
      onError('Notification title and message are required.');
      return;
    }
    if (mode === 'schedule' && !scheduledFor) {
      onError('Select a scheduled date & time first.');
      return;
    }
    if (
      mode === 'send_now' &&
      !window.confirm(`Send mobile push notification "${title.trim()}" immediately to selected segment?`)
    ) {
      return;
    }
    setBusyMode(mode);
    onError('');
    try {
      const res = await ckcService.adminApi.createPushCampaign({
        mode,
        title: title.trim(),
        message: message.trim(),
        imageUrl: imageUrl.trim() || undefined,
        category,
        targetSegment,
        targetParams,
        destinationScreen,
        deepLink: deepLink.trim() || undefined,
        scheduledFor: mode === 'schedule' ? new Date(scheduledFor).toISOString() : undefined,
      });
      if (mode === 'send_test') {
        onToast(`Test notification dispatched to your signed-in mobile devices & CKC inbox.`);
      } else if (mode === 'send_now') {
        onToast(
          `Push sent: targeted ${res.campaign.targetedCount} user(s), delivered ${res.campaign.deliveredCount}.`
        );
      } else if (mode === 'schedule') {
        onToast(`Push campaign scheduled for ${new Date(scheduledFor).toLocaleString()}.`);
      } else {
        onToast('Notification saved cleanly as draft.');
      }
      await loadCenter();
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Failed to process push notification.');
    } finally {
      setBusyMode(null);
    }
  };

  const selectedTourCats =
    tournaments.find((t) => t.id === tournamentId)?.categories ?? [];

  const filteredUsers = (center?.usersPreview ?? []).filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.ckcPlayerId ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="liquid-glass rounded-2xl p-4 text-xs">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Active Device Tokens</p>
          <p className="mt-1 font-display text-2xl font-bold text-white">
            {center?.totalActiveTokens ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            {center?.activeDeviceUsersCount ?? 0} unique CKC accounts
          </p>
        </div>
        <div className="liquid-glass rounded-2xl p-4 text-xs">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Players / Staff</p>
          <p className="mt-1 font-display text-2xl font-bold text-white">
            {center?.segmentCounts?.all_players ?? 0} / {center?.segmentCounts?.all_staff ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">
            With CKC ID: {center?.segmentCounts?.players_with_ckc_id ?? 0}
          </p>
        </div>
        <div className="liquid-glass rounded-2xl p-4 text-xs">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Pending Pay / Checked-In</p>
          <p className="mt-1 font-display text-2xl font-bold text-amber-300">
            {center?.segmentCounts?.pending_payments ?? 0} / {center?.segmentCounts?.checked_in_players ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">Targetable instantly</p>
        </div>
        <div className="liquid-glass rounded-2xl p-4 text-xs">
          <p className="text-[10px] uppercase tracking-wider text-zinc-400">Campaigns Logged</p>
          <p className="mt-1 font-display text-2xl font-bold text-emerald-300">
            {center?.campaigns?.length ?? 0}
          </p>
          <p className="text-[11px] text-zinc-400">Draft, scheduled &amp; sent</p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        {/* Composer */}
        <div className="liquid-glass space-y-4 rounded-3xl p-5 text-xs text-white">
          <div className="flex items-center justify-between gap-2">
            <h4 className="flex items-center gap-2 font-display text-lg font-bold">
              <Bell className="h-5 w-5 text-amber-300" />
              Compose Custom Mobile Push Notification
            </h4>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block sm:col-span-2">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Notification Title *
              </span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Round 2 Pairings & Table Seating Published"
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2.5 text-sm"
              />
            </label>

            <label className="block sm:col-span-2">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Notification Message *
              </span>
              <textarea
                rows={3}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Check your assigned board and physical Table QR card before 10:30 AM."
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2 text-xs"
              />
            </label>

            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Notification Type / Category
              </span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value} className="bg-zinc-950 text-white">
                    {c.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Recipient Segment *
              </span>
              <select
                value={targetSegment}
                onChange={(e) => {
                  setTargetSegment(e.target.value);
                  setAudiencePreview(null);
                }}
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
              >
                {SEGMENTS.map((s) => (
                  <option key={s.value} value={s.value} className="bg-zinc-950 text-white">
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            {[
              'tournament_participants',
              'tournament_category',
              'players_not_registered',
              'pending_payments',
              'checked_in_players',
              'custom_segment',
            ].includes(targetSegment) && (
              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-zinc-400">
                  Tournament Scope
                </span>
                <select
                  value={tournamentId}
                  onChange={(e) => setTournamentId(e.target.value)}
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
                >
                  <option value="" className="bg-zinc-950 text-white">
                    All Tournaments
                  </option>
                  {tournaments.map((t) => (
                    <option key={t.id} value={t.id} className="bg-zinc-950 text-white">
                      {t.title} {t.seasonLabel ? `(${t.seasonLabel})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {targetSegment === 'tournament_category' && (
              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-zinc-400">
                  Tournament Category
                </span>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
                >
                  {selectedTourCats.length > 0 ? (
                    selectedTourCats.map((c) => (
                      <option key={c.id} value={c.categoryKey} className="bg-zinc-950 text-white">
                        {c.name}
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="open" className="bg-zinc-950 text-white">Open</option>
                      <option value="u19" className="bg-zinc-950 text-white">Under 19</option>
                      <option value="u15" className="bg-zinc-950 text-white">Under 15</option>
                      <option value="u13" className="bg-zinc-950 text-white">Under 13</option>
                    </>
                  )}
                </select>
              </label>
            )}

            {targetSegment === 'staff_department' && (
              <label className="block">
                <span className="text-[10px] font-semibold uppercase text-zinc-400">
                  Staff Department
                </span>
                <select
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
                >
                  <option value="" className="bg-zinc-950 text-white">
                    All Staff Departments
                  </option>
                  {(center?.departments ?? []).map((d) => (
                    <option key={d} value={d} className="bg-zinc-950 text-white">
                      {d}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {targetSegment === 'custom_segment' && (
              <>
                <select
                  value={customRole}
                  onChange={(e) => setCustomRole(e.target.value)}
                  className="liquid-glass-input rounded-xl px-3 py-2"
                >
                  <option value="" className="bg-zinc-950 text-white">Any Role</option>
                  <option value="player" className="bg-zinc-950 text-white">Players Only</option>
                  <option value="staff" className="bg-zinc-950 text-white">Staff Only</option>
                </select>
                <input
                  placeholder="Filter District (optional)"
                  value={customDistrict}
                  onChange={(e) => setCustomDistrict(e.target.value)}
                  className="liquid-glass-input rounded-xl px-3 py-2"
                />
                <label className="flex items-center gap-2 sm:col-span-2">
                  <input
                    type="checkbox"
                    checked={customCkcOnly}
                    onChange={(e) => setCustomCkcOnly(e.target.checked)}
                  />
                  <span>Only include users with official CKC Player IDs</span>
                </label>
              </>
            )}

            {targetSegment === 'individual_users' && (
              <div className="space-y-2 rounded-2xl border border-white/15 bg-black/40 p-3 sm:col-span-2">
                <input
                  type="search"
                  placeholder="Search user name, email, or CKC ID..."
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  className="liquid-glass-input w-full rounded-xl px-3 py-2"
                />
                <div className="max-h-36 space-y-1 overflow-y-auto">
                  {filteredUsers.slice(0, 35).map((u) => {
                    const checked = selectedUserIds.includes(u.id);
                    return (
                      <label
                        key={u.id}
                        className="flex cursor-pointer items-center justify-between rounded-lg px-2 py-1 hover:bg-white/10"
                      >
                        <span className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedUserIds((prev) =>
                                e.target.checked ? [...prev, u.id] : prev.filter((id) => id !== u.id)
                              )
                            }
                          />
                          <span>
                            {u.fullName} ({u.ckcPlayerId || u.email})
                          </span>
                        </span>
                        <span className="text-[10px] text-zinc-400">
                          {u.hasPushToken ? 'App Push Ready' : 'Inbox Only'}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Destination App Screen
              </span>
              <select
                value={destinationScreen}
                onChange={(e) => setDestinationScreen(e.target.value)}
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
              >
                {DEST_SCREENS.map((d) => (
                  <option key={d.value} value={d.value} className="bg-zinc-950 text-white">
                    {d.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Optional Image URL
              </span>
              <input
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://www.chessknightclub.in/..."
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
              />
            </label>

            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Optional Custom Deep Link (ckc://...)
              </span>
              <input
                value={deepLink}
                onChange={(e) => setDeepLink(e.target.value)}
                placeholder="/tournament/mind-masters-open-s2"
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
              />
            </label>

            <label className="block">
              <span className="text-[10px] font-semibold uppercase text-zinc-400">
                Schedule Timestamp (Optional)
              </span>
              <input
                type="datetime-local"
                value={scheduledFor}
                onChange={(e) => setScheduledFor(e.target.value)}
                className="liquid-glass-input mt-1 w-full rounded-xl px-3 py-2"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => void handlePreviewAudience()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.06] px-4 py-2 font-semibold text-white hover:border-white/50"
            >
              <Users className="h-3.5 w-3.5" />
              Preview Audience Count
            </button>
            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => void handleSubmit('send_test')}
              className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/40 bg-amber-500/15 px-4 py-2 font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
            >
              <FlaskConical className="h-3.5 w-3.5" />
              {busyMode === 'send_test' ? 'Sending Test...' : 'Send Test to Me'}
            </button>
            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => void handleSubmit('draft')}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/[0.06] px-4 py-2 font-semibold text-white hover:border-white/50 disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              Save Draft
            </button>
            {scheduledFor && (
              <button
                type="button"
                disabled={busyMode !== null}
                onClick={() => void handleSubmit('schedule')}
                className="inline-flex items-center gap-1.5 rounded-full border border-sky-400/40 bg-sky-500/15 px-4 py-2 font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-50"
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Schedule Push
              </button>
            )}
            <button
              type="button"
              disabled={busyMode !== null}
              onClick={() => void handleSubmit('send_now')}
              className="inline-flex items-center gap-1.5 rounded-full bg-white px-5 py-2 font-bold text-black hover:bg-zinc-200 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              {busyMode === 'send_now' ? 'Dispatching...' : 'Send Notification Now'}
            </button>
          </div>

          {audiencePreview && (
            <div className="rounded-2xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-[11px] text-emerald-100">
              <p className="font-bold">
                Targeted Segment Match: {audiencePreview.matchedCount} CKC account(s) •{' '}
                {audiencePreview.withPushDeviceCount} with active mobile push token(s)
              </p>
              {audiencePreview.sampleRecipients.length > 0 && (
                <p className="mt-1 text-emerald-200/80">
                  Sample:{' '}
                  {audiencePreview.sampleRecipients
                    .map((r) => `${r.fullName} (${r.ckcPlayerId || r.email})`)
                    .join(', ')}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Live Mobile Notification Preview */}
        <div className="liquid-glass space-y-4 rounded-3xl p-5 text-xs text-white">
          <p className="flex items-center gap-2 font-mono-id text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <Eye className="h-4 w-4" />
            Live Android / iOS Push Preview
          </p>
          <div className="rounded-3xl border border-white/15 bg-zinc-950 p-4 shadow-2xl">
            <div className="flex items-center justify-between text-[10px] text-zinc-400">
              <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                <Smartphone className="h-3.5 w-3.5" />
                Chess Knight Club
              </span>
              <span>now</span>
            </div>
            <p className="mt-2 font-bold text-white">
              {title.trim() || 'Notification Title Preview'}
            </p>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-300">
              {message.trim() ||
                'Your custom tournament alert, seating instruction, or CKC notice will appear cleanly on lock screens and notification trays.'}
            </p>
            {imageUrl.trim() && (
              <img
                src={imageUrl.trim()}
                alt="Notification banner preview"
                className="mt-2.5 max-h-32 w-full rounded-xl object-cover"
              />
            )}
            <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] text-zinc-400">
              <span className="rounded-full border border-white/15 px-2 py-0.5">
                Type: {category}
              </span>
              <span className="rounded-full border border-white/15 px-2 py-0.5">
                Tap -&gt; {destinationScreen}
              </span>
            </div>
          </div>
          <p className="text-[11px] leading-relaxed text-zinc-400">
            Users also receive every dispatched alert inside their in-app Notifications History inbox,
            even if OS banner permissions are turned off.
          </p>
        </div>
      </div>

      {/* Campaign Delivery History */}
      <div className="liquid-glass rounded-3xl p-5 text-xs text-white">
        <div className="mb-3 flex items-center justify-between">
          <h4 className="font-display text-lg font-bold">Push Campaign History</h4>
          {loading && <span className="text-[11px] text-zinc-400">Refreshing...</span>}
        </div>
        {(center?.campaigns ?? []).length === 0 ? (
          <p className="py-6 text-center text-zinc-400">
            No custom push notification campaigns created yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-white/10 text-[10px] uppercase text-zinc-400">
                <tr>
                  <th className="px-3 py-2">Notification</th>
                  <th className="px-3 py-2">Segment</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2">Targeted / Delivered / Failed</th>
                  <th className="px-3 py-2">Timestamp</th>
                  <th className="px-3 py-2">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/10">
                {(center?.campaigns ?? []).map((c) => (
                  <tr key={c.id} className="hover:bg-white/[0.03]">
                    <td className="px-3 py-2.5">
                      <p className="font-semibold text-white">{c.title}</p>
                      <p className="max-w-sm truncate text-[11px] text-zinc-400">{c.message}</p>
                    </td>
                    <td className="px-3 py-2.5 font-mono-id text-[11px] text-zinc-300">
                      {c.targetSegment}
                    </td>
                    <td className="px-3 py-2.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-id text-[10px] uppercase ${
                          c.status === 'sent'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : c.status === 'scheduled'
                              ? 'bg-sky-500/20 text-sky-300'
                              : c.status === 'failed' || c.status === 'cancelled'
                                ? 'bg-rose-500/20 text-rose-300'
                                : 'bg-white/15 text-zinc-200'
                        }`}
                      >
                        {c.status === 'sent' && <CheckCircle2 className="h-3 w-3" />}
                        {c.status === 'failed' && <XCircle className="h-3 w-3" />}
                        {c.status}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono-id">
                      {c.targetedCount} / {c.deliveredCount} / {c.failedCount}
                    </td>
                    <td className="px-3 py-2.5 text-[11px] text-zinc-400">
                      {new Date(c.sentAt || c.scheduledFor || c.createdAt).toLocaleString()}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1.5">
                        {(c.status === 'draft' || c.status === 'scheduled') && (
                          <button
                            type="button"
                            onClick={async () => {
                              await ckcService.adminApi.dispatchPushCampaign(c.id);
                              onToast(`Dispatched "${c.title}".`);
                              await loadCenter();
                            }}
                            className="rounded-lg bg-white px-2.5 py-1 text-[10px] font-bold text-black hover:bg-zinc-200"
                          >
                            Send Now
                          </button>
                        )}
                        {c.status === 'scheduled' && (
                          <button
                            type="button"
                            onClick={async () => {
                              await ckcService.adminApi.cancelPushCampaign(c.id);
                              onToast(`Cancelled scheduled campaign "${c.title}".`);
                              await loadCenter();
                            }}
                            className="rounded-lg border border-rose-400/40 bg-rose-500/15 px-2.5 py-1 text-[10px] font-semibold text-rose-200"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
