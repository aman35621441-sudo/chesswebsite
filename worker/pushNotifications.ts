import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface PushAuthUser {
  sub: string;
  email: string;
  role: string;
  panelPermissions?: string[];
}

export type PushNotificationCategory =
  | 'general_announcement'
  | 'tournament_announcement'
  | 'registration_reminder'
  | 'payment_reminder'
  | 'pairing_announcement'
  | 'round_start_reminder'
  | 'result_publication'
  | 'ranking_update'
  | 'certificate_availability'
  | 'staff_announcement'
  | 'app_update_announcement'
  | 'emergency_notice';

export type PushTargetSegment =
  | 'all_players'
  | 'all_staff'
  | 'all_admins'
  | 'individual_users'
  | 'tournament_participants'
  | 'tournament_category'
  | 'players_with_ckc_id'
  | 'players_not_registered'
  | 'pending_payments'
  | 'checked_in_players'
  | 'staff_department'
  | 'custom_segment';

export interface PushTokenRecord {
  id: string;
  userId: string;
  pushToken: string;
  platform: 'android' | 'ios' | 'web';
  deviceName?: string | null;
  appVersion?: string | null;
  isActive: boolean;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface PushCampaignRecord {
  id: string;
  title: string;
  message: string;
  imageUrl?: string | null;
  category: PushNotificationCategory;
  targetSegment: PushTargetSegment;
  targetParams: Record<string, unknown>;
  destinationScreen?: string | null;
  deepLink?: string | null;
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'failed' | 'cancelled';
  scheduledFor?: string | null;
  sentAt?: string | null;
  targetedCount: number;
  deliveredCount: number;
  failedCount: number;
  errorSummary?: string | null;
  createdBy?: string | null;
  createdByEmail?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppInboxNotification {
  id: string;
  campaignId?: string | null;
  userId: string;
  title: string;
  message: string;
  imageUrl?: string | null;
  category: string;
  destinationScreen?: string | null;
  deepLink?: string | null;
  isRead: boolean;
  readAt?: string | null;
  deliveryStatus: 'queued' | 'sent' | 'failed' | 'no_token' | 'inbox_only';
  createdAtIso: string;
}

export interface NotificationPreferences {
  tournaments: boolean;
  pairings: boolean;
  payments: boolean;
  certificates: boolean;
  staffAnnouncements: boolean;
  general: boolean;
}

interface PushFallbackStore {
  tokens: PushTokenRecord[];
  campaigns: PushCampaignRecord[];
  notifications: AppInboxNotification[];
  preferencesByUser: Record<string, NotificationPreferences>;
}

const PUSH_FALLBACK_KEY = 'push_notifications_store_v1';
const DEFAULT_PREFS: NotificationPreferences = {
  tournaments: true,
  pairings: true,
  payments: true,
  certificates: true,
  staffAnnouncements: true,
  general: true,
};

function isMissingRelation(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(err.message ?? '')
  );
}

async function readFallbackStore(sb: SupabaseClient): Promise<PushFallbackStore> {
  const { data } = await sb
    .from('site_settings')
    .select('published_config')
    .eq('id', PUSH_FALLBACK_KEY)
    .maybeSingle();
  const raw = (data as { published_config?: unknown } | null)?.published_config;
  if (!raw || typeof raw !== 'object') {
    return { tokens: [], campaigns: [], notifications: [], preferencesByUser: {} };
  }
  const parsed = raw as Partial<PushFallbackStore>;
  return {
    tokens: Array.isArray(parsed.tokens) ? parsed.tokens : [],
    campaigns: Array.isArray(parsed.campaigns) ? parsed.campaigns : [],
    notifications: Array.isArray(parsed.notifications) ? parsed.notifications : [],
    preferencesByUser:
      parsed.preferencesByUser && typeof parsed.preferencesByUser === 'object'
        ? parsed.preferencesByUser
        : {},
  };
}

async function writeFallbackStore(sb: SupabaseClient, store: PushFallbackStore): Promise<void> {
  const trimmed: PushFallbackStore = {
    tokens: store.tokens.slice(0, 2000),
    campaigns: store.campaigns.slice(0, 300),
    notifications: store.notifications.slice(0, 4000),
    preferencesByUser: store.preferencesByUser,
  };
  await sb.from('site_settings').upsert(
    {
      id: PUSH_FALLBACK_KEY,
      draft_config: trimmed,
      published_config: trimmed,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseJsonArr(raw: unknown): string[] {
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw === 'string') {
    try {
      const p = JSON.parse(raw);
      return Array.isArray(p) ? p.map(String) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function isStaffMember(u: Record<string, unknown>): boolean {
  const role = String(u.role ?? 'player').toLowerCase();
  const perms = parseJsonArr(u.panel_permissions);
  return role !== 'player' || perms.length > 0;
}

export async function listActiveTokens(sb: SupabaseClient): Promise<PushTokenRecord[]> {
  const { data, error } = await sb
    .from('device_push_tokens')
    .select('*')
    .eq('is_active', true);
  if (!error && data) {
    return (data as Array<Record<string, unknown>>).map((r) => ({
      id: String(r.id),
      userId: String(r.user_id),
      pushToken: String(r.push_token),
      platform: (String(r.platform ?? 'android') as PushTokenRecord['platform']),
      deviceName: r.device_name ? String(r.device_name) : null,
      appVersion: r.app_version ? String(r.app_version) : null,
      isActive: Boolean(r.is_active),
      lastSeenAt: String(r.last_seen_at ?? r.updated_at ?? ''),
      createdAt: String(r.created_at ?? ''),
      updatedAt: String(r.updated_at ?? ''),
    }));
  }
  const fb = await readFallbackStore(sb);
  return fb.tokens.filter((t) => t.isActive);
}

export async function resolveSegmentUsers(
  sb: SupabaseClient,
  segment: PushTargetSegment,
  params: Record<string, unknown> = {}
): Promise<Array<{ id: string; email: string; fullName: string; ckcPlayerId: string | null; role: string; department?: string | null }>> {
  const [usersRes, regsRes] = await Promise.all([
    sb.from('users').select('id, email, full_name, ckc_player_id, role, panel_permissions, is_active, department, district, state'),
    sb.from('tournament_registrations').select('id, user_id, email, ckc_player_id, player_name, tournament_id, category_id, payment_status, registration_status, attendance_status, verification_mode'),
  ]);

  const users = ((usersRes.data ?? []) as Array<Record<string, unknown>>).filter(
    (u) => u.is_active !== false && u.is_active !== 0
  );
  const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;

  const userById = new Map<string, Record<string, unknown>>();
  const userByEmail = new Map<string, Record<string, unknown>>();
  for (const u of users) {
    userById.set(String(u.id), u);
    userByEmail.set(String(u.email ?? '').toLowerCase(), u);
  }

  const pickFromRegs = (rows: Array<Record<string, unknown>>) => {
    const out = new Map<string, Record<string, unknown>>();
    for (const r of rows) {
      const uid = r.user_id ? String(r.user_id) : '';
      const mail = String(r.email ?? '').toLowerCase();
      const matched = (uid && userById.get(uid)) || (mail && userByEmail.get(mail)) || null;
      if (matched) out.set(String(matched.id), matched);
    }
    return Array.from(out.values());
  };

  const tidFilter = String(params.tournamentId ?? '').trim();
  const catFilter = String(params.categoryId ?? '').trim();
  const activeRegs = regs.filter(
    (r) =>
      r.payment_status !== 'cancelled' &&
      r.payment_status !== 'refunded' &&
      r.registration_status !== 'cancelled' &&
      r.registration_status !== 'rejected' &&
      (!tidFilter || String(r.tournament_id ?? '') === tidFilter)
  );

  let matchedUsers: Array<Record<string, unknown>> = [];

  switch (segment) {
    case 'all_players':
      matchedUsers = users.filter((u) => String(u.role ?? 'player').toLowerCase() === 'player');
      break;
    case 'all_staff':
      matchedUsers = users.filter((u) => isStaffMember(u));
      break;
    case 'all_admins':
      matchedUsers = users.filter((u) => String(u.role ?? '').toLowerCase() === 'admin');
      break;
    case 'individual_users': {
      const ids = new Set(parseJsonArr(params.userIds));
      const emails = new Set(parseJsonArr(params.emails).map((e) => e.toLowerCase()));
      const ckcIds = new Set(parseJsonArr(params.ckcPlayerIds).map((c) => c.toUpperCase()));
      matchedUsers = users.filter(
        (u) =>
          ids.has(String(u.id)) ||
          emails.has(String(u.email ?? '').toLowerCase()) ||
          ckcIds.has(String(u.ckc_player_id ?? '').toUpperCase())
      );
      break;
    }
    case 'tournament_participants':
      matchedUsers = pickFromRegs(activeRegs);
      break;
    case 'tournament_category':
      matchedUsers = pickFromRegs(
        activeRegs.filter((r) => !catFilter || String(r.category_id ?? '') === catFilter)
      );
      break;
    case 'players_with_ckc_id':
      matchedUsers = users.filter(
        (u) => Boolean(u.ckc_player_id) && String(u.role ?? 'player').toLowerCase() === 'player'
      );
      break;
    case 'players_not_registered': {
      const registeredUserIds = new Set<string>();
      const registeredEmails = new Set<string>();
      for (const r of activeRegs) {
        if (r.user_id) registeredUserIds.add(String(r.user_id));
        if (r.email) registeredEmails.add(String(r.email).toLowerCase());
      }
      matchedUsers = users.filter(
        (u) =>
          String(u.role ?? 'player').toLowerCase() === 'player' &&
          !registeredUserIds.has(String(u.id)) &&
          !registeredEmails.has(String(u.email ?? '').toLowerCase())
      );
      break;
    }
    case 'pending_payments':
      matchedUsers = pickFromRegs(
        activeRegs.filter(
          (r) =>
            r.payment_status === 'pending_payment' ||
            r.payment_status === 'under_verification' ||
            r.verification_mode === 'offline_pending'
        )
      );
      break;
    case 'checked_in_players':
      matchedUsers = pickFromRegs(
        activeRegs.filter((r) => String(r.attendance_status ?? '') === 'present')
      );
      break;
    case 'staff_department': {
      const dept = String(params.department ?? '').trim().toLowerCase();
      matchedUsers = users.filter(
        (u) => isStaffMember(u) && (!dept || String(u.department ?? '').toLowerCase() === dept)
      );
      break;
    }
    case 'custom_segment': {
      const roleFilter = String(params.roleFilter ?? '').trim().toLowerCase();
      const district = String(params.district ?? '').trim().toLowerCase();
      const ckcOnly = Boolean(params.ckcIdOnly);
      matchedUsers = users.filter((u) => {
        if (roleFilter === 'staff' && !isStaffMember(u)) return false;
        if (roleFilter === 'player' && String(u.role ?? 'player').toLowerCase() !== 'player') return false;
        if (district && !String(u.district ?? '').toLowerCase().includes(district)) return false;
        if (ckcOnly && !u.ckc_player_id) return false;
        return true;
      });
      if (tidFilter) {
        const regUsers = new Set(pickFromRegs(activeRegs).map((u) => String(u.id)));
        matchedUsers = matchedUsers.filter((u) => regUsers.has(String(u.id)));
      }
      break;
    }
  }

  return matchedUsers.map((u) => ({
    id: String(u.id),
    email: String(u.email ?? ''),
    fullName: String(u.full_name ?? ''),
    ckcPlayerId: u.ckc_player_id ? String(u.ckc_player_id) : null,
    role: String(u.role ?? 'player'),
    department: u.department ? String(u.department) : null,
  }));
}

async function deactivateInvalidToken(sb: SupabaseClient, token: string): Promise<void> {
  const { error } = await sb
    .from('device_push_tokens')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('push_token', token);
  if (error && isMissingRelation(error)) {
    const fb = await readFallbackStore(sb);
    let changed = false;
    for (const t of fb.tokens) {
      if (t.pushToken === token && t.isActive) {
        t.isActive = false;
        t.updatedAt = new Date().toISOString();
        changed = true;
      }
    }
    if (changed) await writeFallbackStore(sb, fb);
  }
}

async function sendExpoPushBatch(
  sb: SupabaseClient,
  messages: Array<{
    to: string;
    title: string;
    body: string;
    data: Record<string, unknown>;
  }>
): Promise<{ sent: number; failed: number; errors: string[] }> {
  let sent = 0;
  let failed = 0;
  const errors: string[] = [];

  for (let i = 0; i < messages.length; i += 90) {
    const chunk = messages.slice(i, i + 90).map((m) => ({
      to: m.to,
      title: m.title,
      body: m.body,
      sound: 'default',
      priority: 'high',
      channelId: 'ckc-tournaments',
      data: m.data,
    }));
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(chunk),
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        failed += chunk.length;
        errors.push(`Expo push HTTP ${res.status}: ${text.slice(0, 120)}`);
        continue;
      }
      const payload = (await res.json().catch(() => ({}))) as {
        data?: Array<{ status?: string; message?: string; details?: { error?: string } }>;
      };
      const tickets = Array.isArray(payload.data) ? payload.data : [];
      for (let j = 0; j < chunk.length; j += 1) {
        const ticket = tickets[j];
        if (!ticket || ticket.status === 'ok') {
          sent += 1;
        } else {
          failed += 1;
          const code = ticket.details?.error ?? ticket.message ?? 'unknown_error';
          errors.push(String(code));
          if (code === 'DeviceNotRegistered' || code === 'InvalidCredentials') {
            await deactivateInvalidToken(sb, chunk[j]!.to);
          }
        }
      }
    } catch (e) {
      failed += chunk.length;
      errors.push(e instanceof Error ? e.message : 'Expo Push API unreachable');
    }
  }

  return { sent, failed, errors: errors.slice(0, 10) };
}

export async function dispatchPushCampaign(
  sb: SupabaseClient,
  campaign: PushCampaignRecord,
  overrideUserIds?: string[]
): Promise<PushCampaignRecord> {
  const nowIso = new Date().toISOString();
  const recipients = overrideUserIds
    ? overrideUserIds.map((id) => ({ id, email: '', fullName: '', ckcPlayerId: null, role: 'player' }))
    : await resolveSegmentUsers(sb, campaign.targetSegment, campaign.targetParams);

  const uniqueUserIds = Array.from(new Set(recipients.map((u) => u.id)));
  const activeTokens = await listActiveTokens(sb);
  const tokensByUser = new Map<string, string[]>();
  for (const t of activeTokens) {
    if (!t.pushToken.startsWith('ExponentPushToken[') && !t.pushToken.startsWith('ExpoPushToken[')) {
      continue;
    }
    const existing = tokensByUser.get(t.userId) ?? [];
    if (!existing.includes(t.pushToken)) existing.push(t.pushToken);
    tokensByUser.set(t.userId, existing);
  }

  const fbStore = await readFallbackStore(sb);
  const inboxItems: AppInboxNotification[] = [];
  const pushMessages: Array<{ to: string; title: string; body: string; data: Record<string, unknown> }> = [];

  for (const userId of uniqueUserIds) {
    const prefs = fbStore.preferencesByUser[userId] ?? DEFAULT_PREFS;
    const cat = campaign.category;
    const optedOut =
      (cat === 'pairing_announcement' || cat === 'round_start_reminder' ? !prefs.pairings : false) ||
      (cat === 'payment_reminder' ? !prefs.payments : false) ||
      (cat === 'certificate_availability' ? !prefs.certificates : false) ||
      (cat === 'staff_announcement' ? !prefs.staffAnnouncements : false) ||
      (cat === 'tournament_announcement' || cat === 'registration_reminder' || cat === 'result_publication' || cat === 'ranking_update' ? !prefs.tournaments : false) ||
      (cat === 'general_announcement' || cat === 'app_update_announcement' ? !prefs.general : false);

    if (optedOut && cat !== 'emergency_notice') continue;

    const notifId = `notif_${crypto.randomUUID().slice(0, 12)}`;
    const userTokens = tokensByUser.get(userId) ?? [];

    inboxItems.push({
      id: notifId,
      campaignId: campaign.id,
      userId,
      title: campaign.title,
      message: campaign.message,
      imageUrl: campaign.imageUrl ?? null,
      category: campaign.category,
      destinationScreen: campaign.destinationScreen ?? null,
      deepLink: campaign.deepLink ?? null,
      isRead: false,
      readAt: null,
      deliveryStatus: userTokens.length > 0 ? 'queued' : 'inbox_only',
      createdAtIso: nowIso,
    });

    for (const token of userTokens) {
      pushMessages.push({
        to: token,
        title: campaign.title,
        body: campaign.message,
        data: {
          notificationId: notifId,
          campaignId: campaign.id,
          category: campaign.category,
          screen: campaign.destinationScreen ?? '/notifications',
          deepLink: campaign.deepLink ?? null,
          imageUrl: campaign.imageUrl ?? null,
        },
      });
    }
  }

  const pushResult =
    pushMessages.length > 0
      ? await sendExpoPushBatch(sb, pushMessages)
      : { sent: 0, failed: 0, errors: [] };

  const deliveryStatusForInbox = pushMessages.length > 0 && pushResult.sent > 0 ? 'sent' : 'inbox_only';
  for (const item of inboxItems) {
    if (item.deliveryStatus === 'queued') item.deliveryStatus = deliveryStatusForInbox;
  }

  // Persist notifications to table if present, else fallback
  if (inboxItems.length > 0) {
    const { error: notifErr } = await sb.from('app_notifications').insert(
      inboxItems.map((n) => ({
        id: n.id,
        campaign_id: campaign.id,
        user_id: n.userId,
        title: n.title,
        message: n.message,
        image_url: n.imageUrl ?? null,
        category: n.category,
        destination_screen: n.destinationScreen ?? null,
        deep_link: n.deepLink ?? null,
        is_read: false,
        delivery_status: n.deliveryStatus,
        created_at: n.createdAtIso,
      }))
    );
    if (notifErr && isMissingRelation(notifErr)) {
      fbStore.notifications = [...inboxItems, ...fbStore.notifications];
    }
  }

  const updatedCampaign: PushCampaignRecord = {
    ...campaign,
    status: pushMessages.length > 0 && pushResult.sent === 0 && pushResult.failed > 0 ? 'failed' : 'sent',
    sentAt: nowIso,
    targetedCount: uniqueUserIds.length,
    deliveredCount: pushResult.sent > 0 ? pushResult.sent : inboxItems.length,
    failedCount: pushResult.failed,
    errorSummary: pushResult.errors.length > 0 ? pushResult.errors.join('; ') : null,
    updatedAt: nowIso,
  };

  const { error: campErr } = await sb.from('push_campaigns').upsert({
    id: updatedCampaign.id,
    title: updatedCampaign.title,
    message: updatedCampaign.message,
    image_url: updatedCampaign.imageUrl ?? null,
    category: updatedCampaign.category,
    target_segment: updatedCampaign.targetSegment,
    target_params_json: updatedCampaign.targetParams,
    destination_screen: updatedCampaign.destinationScreen ?? null,
    deep_link: updatedCampaign.deepLink ?? null,
    status: updatedCampaign.status,
    scheduled_for: updatedCampaign.scheduledFor ?? null,
    sent_at: updatedCampaign.sentAt,
    targeted_count: updatedCampaign.targetedCount,
    delivered_count: updatedCampaign.deliveredCount,
    failed_count: updatedCampaign.failedCount,
    error_summary: updatedCampaign.errorSummary ?? null,
    created_by: updatedCampaign.createdBy ?? null,
    created_by_email: updatedCampaign.createdByEmail ?? null,
    created_at: updatedCampaign.createdAt,
    updated_at: updatedCampaign.updatedAt,
  });

  if (campErr && isMissingRelation(campErr)) {
    fbStore.campaigns = [
      updatedCampaign,
      ...fbStore.campaigns.filter((c) => c.id !== updatedCampaign.id),
    ];
    await writeFallbackStore(sb, fbStore);
  } else {
    // Still persist notifications fallback if needed
    await writeFallbackStore(sb, fbStore).catch(() => undefined);
  }

  return updatedCampaign;
}

export async function dispatchSystemPush(
  sb: SupabaseClient,
  opts: {
    userIds: string[];
    title: string;
    message: string;
    category: PushNotificationCategory;
    destinationScreen?: string;
    deepLink?: string;
    actorEmail?: string;
  }
): Promise<void> {
  if (!opts.userIds.length) return;
  const nowIso = new Date().toISOString();
  const camp: PushCampaignRecord = {
    id: `push_sys_${crypto.randomUUID().slice(0, 12)}`,
    title: opts.title,
    message: opts.message,
    category: opts.category,
    targetSegment: 'individual_users',
    targetParams: { userIds: opts.userIds },
    destinationScreen: opts.destinationScreen ?? '/notifications',
    deepLink: opts.deepLink ?? null,
    status: 'sending',
    targetedCount: opts.userIds.length,
    deliveredCount: 0,
    failedCount: 0,
    createdByEmail: opts.actorEmail ?? 'system@chessknightclub.in',
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  await dispatchPushCampaign(sb, camp, opts.userIds).catch(() => undefined);
}

async function flushDueScheduledCampaigns(sb: SupabaseClient): Promise<void> {
  const nowIso = new Date().toISOString();
  const { data, error } = await sb
    .from('push_campaigns')
    .select('*')
    .eq('status', 'scheduled')
    .lte('scheduled_for', nowIso)
    .limit(5);

  if (!error && Array.isArray(data)) {
    for (const r of data as Array<Record<string, unknown>>) {
      await dispatchPushCampaign(sb, mapCampaignRow(r));
    }
    return;
  }

  if (error && isMissingRelation(error)) {
    const fb = await readFallbackStore(sb);
    const due = fb.campaigns.filter(
      (c) => c.status === 'scheduled' && c.scheduledFor && c.scheduledFor <= nowIso
    );
    for (const camp of due) {
      await dispatchPushCampaign(sb, camp);
    }
  }
}

function mapCampaignRow(r: Record<string, unknown>): PushCampaignRecord {
  return {
    id: String(r.id),
    title: String(r.title ?? ''),
    message: String(r.message ?? ''),
    imageUrl: r.image_url ? String(r.image_url) : null,
    category: String(r.category ?? 'general_announcement') as PushNotificationCategory,
    targetSegment: String(r.target_segment ?? 'all_players') as PushTargetSegment,
    targetParams: (r.target_params_json && typeof r.target_params_json === 'object'
      ? r.target_params_json
      : {}) as Record<string, unknown>,
    destinationScreen: r.destination_screen ? String(r.destination_screen) : null,
    deepLink: r.deep_link ? String(r.deep_link) : null,
    status: String(r.status ?? 'draft') as PushCampaignRecord['status'],
    scheduledFor: r.scheduled_for ? String(r.scheduled_for) : null,
    sentAt: r.sent_at ? String(r.sent_at) : null,
    targetedCount: Number(r.targeted_count ?? 0),
    deliveredCount: Number(r.delivered_count ?? 0),
    failedCount: Number(r.failed_count ?? 0),
    errorSummary: r.error_summary ? String(r.error_summary) : null,
    createdBy: r.created_by ? String(r.created_by) : null,
    createdByEmail: r.created_by_email ? String(r.created_by_email) : null,
    createdAt: String(r.created_at ?? ''),
    updatedAt: String(r.updated_at ?? ''),
  };
}

export async function handleAppPushApi(params: {
  request: Request;
  path: string;
  method: string;
  sb: SupabaseClient;
  auth: PushAuthUser | null;
}): Promise<Response | null> {
  const { request, path, method, sb, auth } = params;

  if (path === '/api/app/push/register' && method === 'POST') {
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const pushToken = String(b.pushToken ?? '').trim();
    if (!pushToken) return json({ error: 'pushToken is required.' }, 400);
    const platform = (['android', 'ios', 'web'].includes(String(b.platform))
      ? String(b.platform)
      : 'android') as 'android' | 'ios' | 'web';
    const deviceName = b.deviceName ? String(b.deviceName).slice(0, 120) : null;
    const appVersion = b.appVersion ? String(b.appVersion).slice(0, 32) : null;
    const nowIso = new Date().toISOString();
    const id = `ptok_${crypto.randomUUID().slice(0, 12)}`;

    const { error } = await sb.from('device_push_tokens').upsert(
      {
        id,
        user_id: auth.sub,
        push_token: pushToken,
        platform,
        device_name: deviceName,
        app_version: appVersion,
        is_active: true,
        last_seen_at: nowIso,
        updated_at: nowIso,
      },
      { onConflict: 'user_id,push_token' }
    );
    if (error && isMissingRelation(error)) {
      const fb = await readFallbackStore(sb);
      const existing = fb.tokens.find(
        (t) => t.userId === auth.sub && t.pushToken === pushToken
      );
      if (existing) {
        existing.isActive = true;
        existing.deviceName = deviceName;
        existing.appVersion = appVersion;
        existing.lastSeenAt = nowIso;
        existing.updatedAt = nowIso;
      } else {
        fb.tokens.unshift({
          id,
          userId: auth.sub,
          pushToken,
          platform,
          deviceName,
          appVersion,
          isActive: true,
          lastSeenAt: nowIso,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }
      await writeFallbackStore(sb, fb);
    } else if (error) {
      return json({ error: error.message }, 400);
    }

    return json({ ok: true, registeredAt: nowIso });
  }

  if (path === '/api/app/push/unregister' && method === 'POST') {
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as { pushToken?: string; allDevices?: boolean };
    const token = b.pushToken ? String(b.pushToken).trim() : '';
    const nowIso = new Date().toISOString();

    let query = sb.from('device_push_tokens').update({ is_active: false, updated_at: nowIso }).eq('user_id', auth.sub);
    if (token && !b.allDevices) query = query.eq('push_token', token);
    const { error } = await query;

    if (error && isMissingRelation(error)) {
      const fb = await readFallbackStore(sb);
      for (const t of fb.tokens) {
        if (t.userId === auth.sub && (!token || b.allDevices || t.pushToken === token)) {
          t.isActive = false;
          t.updatedAt = nowIso;
        }
      }
      await writeFallbackStore(sb, fb);
    }
    return json({ ok: true });
  }

  if (path === '/api/app/notifications' && method === 'GET') {
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    await flushDueScheduledCampaigns(sb).catch(() => undefined);

    const fb = await readFallbackStore(sb);
    const preferences = fb.preferencesByUser[auth.sub] ?? DEFAULT_PREFS;
    const { data, error } = await sb
      .from('app_notifications')
      .select('*')
      .eq('user_id', auth.sub)
      .order('created_at', { ascending: false })
      .limit(100);

    let notifications: AppInboxNotification[] = [];
    if (!error && data) {
      notifications = (data as Array<Record<string, unknown>>).map((n) => ({
        id: String(n.id),
        campaignId: n.campaign_id ? String(n.campaign_id) : null,
        userId: String(n.user_id),
        title: String(n.title ?? ''),
        message: String(n.message ?? ''),
        imageUrl: n.image_url ? String(n.image_url) : null,
        category: String(n.category ?? 'general_announcement'),
        destinationScreen: n.destination_screen ? String(n.destination_screen) : null,
        deepLink: n.deep_link ? String(n.deep_link) : null,
        isRead: Boolean(n.is_read),
        readAt: n.read_at ? String(n.read_at) : null,
        deliveryStatus: String(n.delivery_status ?? 'sent') as AppInboxNotification['deliveryStatus'],
        createdAtIso: String(n.created_at ?? ''),
      }));
    } else {
      notifications = fb.notifications
        .filter((n) => n.userId === auth.sub)
        .sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso))
        .slice(0, 100);
    }

    const activeTokens = (await listActiveTokens(sb)).filter((t) => t.userId === auth.sub);
    return json({
      notifications,
      unreadCount: notifications.filter((n) => !n.isRead).length,
      registeredDeviceCount: activeTokens.length,
      preferences,
    });
  }

  if (path === '/api/app/notifications/read-all' && method === 'POST') {
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const nowIso = new Date().toISOString();
    const { error } = await sb
      .from('app_notifications')
      .update({ is_read: true, read_at: nowIso })
      .eq('user_id', auth.sub)
      .eq('is_read', false);
    if (error && isMissingRelation(error)) {
      const fb = await readFallbackStore(sb);
      for (const n of fb.notifications) {
        if (n.userId === auth.sub && !n.isRead) {
          n.isRead = true;
          n.readAt = nowIso;
        }
      }
      await writeFallbackStore(sb, fb);
    }
    return json({ ok: true });
  }

  if (path.startsWith('/api/app/notifications/') && path.endsWith('/read') && method === 'POST') {
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const id = decodeURIComponent(
      path.replace('/api/app/notifications/', '').replace('/read', '')
    ).trim();
    const nowIso = new Date().toISOString();
    const { error } = await sb
      .from('app_notifications')
      .update({ is_read: true, read_at: nowIso })
      .eq('id', id)
      .eq('user_id', auth.sub);
    if (error && isMissingRelation(error)) {
      const fb = await readFallbackStore(sb);
      for (const n of fb.notifications) {
        if (n.id === id && n.userId === auth.sub) {
          n.isRead = true;
          n.readAt = nowIso;
        }
      }
      await writeFallbackStore(sb, fb);
    }
    return json({ ok: true });
  }

  if (path === '/api/app/notifications/preferences' && method === 'PUT') {
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as Partial<NotificationPreferences>;
    const fb = await readFallbackStore(sb);
    const prev = fb.preferencesByUser[auth.sub] ?? DEFAULT_PREFS;
    const next: NotificationPreferences = {
      tournaments: b.tournaments ?? prev.tournaments,
      pairings: b.pairings ?? prev.pairings,
      payments: b.payments ?? prev.payments,
      certificates: b.certificates ?? prev.certificates,
      staffAnnouncements: b.staffAnnouncements ?? prev.staffAnnouncements,
      general: b.general ?? prev.general,
    };
    fb.preferencesByUser[auth.sub] = next;
    await writeFallbackStore(sb, fb);
    return json({ ok: true, preferences: next });
  }

  return null;
}

export async function handleAdminPushApi(params: {
  request: Request;
  path: string;
  method: string;
  sb: SupabaseClient;
  auth: PushAuthUser;
}): Promise<Response | null> {
  const { request, path, method, sb, auth } = params;

  if (!path.startsWith('/api/admin/push-notifications')) return null;

  const perms = auth.panelPermissions ?? [];
  const allowed =
    auth.role === 'admin' ||
    perms.includes('announcements') ||
    perms.includes('marketing') ||
    perms.includes('tournaments');
  if (!allowed) {
    return json({ error: 'Push Notification Centre requires announcements, marketing, or tournament permission.' }, 403);
  }

  if (path === '/api/admin/push-notifications' && method === 'GET') {
    await flushDueScheduledCampaigns(sb).catch(() => undefined);

    const [tokens, campRes, usersRes, tourRes] = await Promise.all([
      listActiveTokens(sb),
      sb.from('push_campaigns').select('*').order('created_at', { ascending: false }).limit(60),
      sb.from('users').select('id, email, full_name, ckc_player_id, role, department, is_active').order('full_name', { ascending: true }),
      sb.from('tournaments').select('id, title, season_label, status').eq('is_archived', false),
    ]);

    let campaigns: PushCampaignRecord[] = [];
    if (!campRes.error && campRes.data) {
      campaigns = (campRes.data as Array<Record<string, unknown>>).map(mapCampaignRow);
    } else {
      const fb = await readFallbackStore(sb);
      campaigns = fb.campaigns;
    }

    const usersList = ((usersRes.data ?? []) as Array<Record<string, unknown>>).filter(
      (u) => u.is_active !== false && u.is_active !== 0
    );
    const departments = Array.from(
      new Set(usersList.map((u) => String(u.department ?? '').trim()).filter(Boolean))
    );

    const [allPlayers, allStaff, allAdmins, ckcIdPlayers, pendingPay, checkedIn] = await Promise.all([
      resolveSegmentUsers(sb, 'all_players'),
      resolveSegmentUsers(sb, 'all_staff'),
      resolveSegmentUsers(sb, 'all_admins'),
      resolveSegmentUsers(sb, 'players_with_ckc_id'),
      resolveSegmentUsers(sb, 'pending_payments'),
      resolveSegmentUsers(sb, 'checked_in_players'),
    ]);

    return json({
      campaigns,
      totalActiveTokens: tokens.length,
      activeDeviceUsersCount: new Set(tokens.map((t) => t.userId)).size,
      segmentCounts: {
        all_players: allPlayers.length,
        all_staff: allStaff.length,
        all_admins: allAdmins.length,
        players_with_ckc_id: ckcIdPlayers.length,
        pending_payments: pendingPay.length,
        checked_in_players: checkedIn.length,
      },
      usersPreview: usersList.slice(0, 300).map((u) => ({
        id: String(u.id),
        fullName: String(u.full_name ?? ''),
        email: String(u.email ?? ''),
        ckcPlayerId: u.ckc_player_id ? String(u.ckc_player_id) : null,
        role: String(u.role ?? 'player'),
        department: u.department ? String(u.department) : null,
        hasPushToken: tokens.some((t) => t.userId === String(u.id)),
      })),
      tournaments: (tourRes.data ?? []) as Array<Record<string, unknown>>,
      departments,
    });
  }

  if (path === '/api/admin/push-notifications/preview-audience' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      targetSegment?: PushTargetSegment;
      targetParams?: Record<string, unknown>;
    };
    const segment = (b.targetSegment ?? 'all_players') as PushTargetSegment;
    const matched = await resolveSegmentUsers(sb, segment, b.targetParams ?? {});
    const tokens = await listActiveTokens(sb);
    const tokenUsers = new Set(tokens.map((t) => t.userId));
    return json({
      matchedCount: matched.length,
      withPushDeviceCount: matched.filter((u) => tokenUsers.has(u.id)).length,
      sampleRecipients: matched.slice(0, 12),
    });
  }

  if (path === '/api/admin/push-notifications' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const title = String(b.title ?? '').trim();
    const message = String(b.message ?? '').trim();
    if (!title || !message) {
      return json({ error: 'Notification title and message are required.' }, 400);
    }
    const mode = String(b.mode ?? 'send_now').toLowerCase();
    const category = String(b.category ?? 'general_announcement') as PushNotificationCategory;
    const targetSegment = String(b.targetSegment ?? 'all_players') as PushTargetSegment;
    const targetParams =
      b.targetParams && typeof b.targetParams === 'object'
        ? (b.targetParams as Record<string, unknown>)
        : {};
    const nowIso = new Date().toISOString();

    if (mode === 'send_test') {
      const testCampaign: PushCampaignRecord = {
        id: `push_test_${crypto.randomUUID().slice(0, 10)}`,
        title: `[TEST] ${title}`,
        message,
        imageUrl: b.imageUrl ? String(b.imageUrl).trim() : null,
        category,
        targetSegment: 'individual_users',
        targetParams: { userIds: [auth.sub] },
        destinationScreen: b.destinationScreen ? String(b.destinationScreen) : '/notifications',
        deepLink: b.deepLink ? String(b.deepLink) : null,
        status: 'sending',
        targetedCount: 1,
        deliveredCount: 0,
        failedCount: 0,
        createdBy: auth.sub,
        createdByEmail: auth.email,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const dispatched = await dispatchPushCampaign(sb, testCampaign, [auth.sub]);
      return json({ ok: true, campaign: dispatched, isTest: true }, 201);
    }

    const scheduledFor = b.scheduledFor ? String(b.scheduledFor).trim() : null;
    if (mode === 'schedule' && (!scheduledFor || Number.isNaN(Date.parse(scheduledFor)))) {
      return json({ error: 'Valid scheduledFor ISO timestamp is required for scheduling.' }, 400);
    }

    const camp: PushCampaignRecord = {
      id: `push_${crypto.randomUUID().slice(0, 12)}`,
      title,
      message,
      imageUrl: b.imageUrl ? String(b.imageUrl).trim() : null,
      category,
      targetSegment,
      targetParams,
      destinationScreen: b.destinationScreen ? String(b.destinationScreen) : '/notifications',
      deepLink: b.deepLink ? String(b.deepLink) : null,
      status: mode === 'draft' ? 'draft' : mode === 'schedule' ? 'scheduled' : 'sending',
      scheduledFor: mode === 'schedule' ? new Date(scheduledFor!).toISOString() : null,
      sentAt: null,
      targetedCount: 0,
      deliveredCount: 0,
      failedCount: 0,
      errorSummary: null,
      createdBy: auth.sub,
      createdByEmail: auth.email,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    if (mode === 'send_now') {
      const dispatched = await dispatchPushCampaign(sb, camp);
      return json({ ok: true, campaign: dispatched }, 201);
    }

    const { error: insErr } = await sb.from('push_campaigns').upsert({
      id: camp.id,
      title: camp.title,
      message: camp.message,
      image_url: camp.imageUrl ?? null,
      category: camp.category,
      target_segment: camp.targetSegment,
      target_params_json: camp.targetParams,
      destination_screen: camp.destinationScreen ?? null,
      deep_link: camp.deepLink ?? null,
      status: camp.status,
      scheduled_for: camp.scheduledFor ?? null,
      targeted_count: 0,
      delivered_count: 0,
      failed_count: 0,
      created_by: camp.createdBy ?? null,
      created_by_email: camp.createdByEmail ?? null,
      created_at: camp.createdAt,
      updated_at: camp.updatedAt,
    });
    if (insErr && isMissingRelation(insErr)) {
      const fb = await readFallbackStore(sb);
      fb.campaigns.unshift(camp);
      await writeFallbackStore(sb, fb);
    } else if (insErr) {
      return json({ error: insErr.message }, 400);
    }

    return json({ ok: true, campaign: camp }, 201);
  }

  if (path.startsWith('/api/admin/push-notifications/') && path.endsWith('/send') && method === 'POST') {
    const id = decodeURIComponent(
      path.replace('/api/admin/push-notifications/', '').replace('/send', '')
    ).trim();
    const { data, error } = await sb.from('push_campaigns').select('*').eq('id', id).maybeSingle();
    let camp: PushCampaignRecord | null = !error && data ? mapCampaignRow(data as Record<string, unknown>) : null;
    if (!camp) {
      const fb = await readFallbackStore(sb);
      camp = fb.campaigns.find((c) => c.id === id) ?? null;
    }
    if (!camp) return json({ error: 'Campaign not found.' }, 404);
    const dispatched = await dispatchPushCampaign(sb, camp);
    return json({ ok: true, campaign: dispatched });
  }

  if (path.startsWith('/api/admin/push-notifications/') && path.endsWith('/cancel') && method === 'POST') {
    const id = decodeURIComponent(
      path.replace('/api/admin/push-notifications/', '').replace('/cancel', '')
    ).trim();
    const nowIso = new Date().toISOString();
    const { error } = await sb
      .from('push_campaigns')
      .update({ status: 'cancelled', updated_at: nowIso })
      .eq('id', id);
    if (error && isMissingRelation(error)) {
      const fb = await readFallbackStore(sb);
      const found = fb.campaigns.find((c) => c.id === id);
      if (found) {
        found.status = 'cancelled';
        found.updatedAt = nowIso;
        await writeFallbackStore(sb, fb);
      }
    }
    return json({ ok: true });
  }

  return null;
}
