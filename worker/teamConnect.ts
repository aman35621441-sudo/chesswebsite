import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { R2BucketLike } from './appReleases';
import { dispatchSystemPush } from './pushNotifications';
import { handleConnectV2Routes } from './connectV2';

export interface ConnectAuthUser {
  sub: string;
  email: string;
  role: string;
  panelPermissions?: string[];
}

export interface ConnectAttachment {
  id: string;
  kind: 'image' | 'document' | 'voice_note';
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number | null;
  mediaPath: string;
}

export interface StaffChatMessage {
  id: string;
  channelId: string;
  senderUserId: string;
  senderName: string;
  senderRole: string;
  senderDesignation?: string | null;
  messageType: 'text' | 'image' | 'document' | 'voice_note' | 'system' | 'call_event';
  bodyText: string;
  replyToId?: string | null;
  replyPreview?: { id: string; senderName: string; snippet: string } | null;
  attachments: ConnectAttachment[];
  reactions: Record<string, string[]>;
  mentions: string[];
  isPinned: boolean;
  isEdited: boolean;
  isDeleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StaffCallSession {
  id: string;
  channelId: string;
  roomName: string;
  callType: 'audio' | 'video';
  provider: 'livekit' | 'jitsi_sfu';
  status: 'ringing' | 'active' | 'ended' | 'missed';
  startedBy: string;
  startedByName: string;
  participants: Array<{ userId: string; name: string; role: string; joinedAt: string }>;
  startedAt: string;
  endedAt?: string | null;
  endedBy?: string | null;
}

interface TeamConnectFallbackStore {
  messages: StaffChatMessage[];
  reads: Record<string, { lastReadMessageId?: string | null; lastReadAt: string; isMuted: boolean; userName?: string }>;
  calls: StaffCallSession[];
  typing: Record<string, { name: string; expiresAtMs: number }>;
  inlineBlobs: Record<string, { mimeType: string; fileName: string; base64: string; createdAt: string }>;
}

const CONNECT_FALLBACK_KEY = 'team_connect_store_v1';
const DEFAULT_CHANNEL_ID = 'ckc-staff-official';

function isMissingRelation(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === '42P01' ||
    err.code === 'PGRST205' ||
    /does not exist|schema cache/i.test(err.message ?? '')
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

async function readStore(sb: SupabaseClient): Promise<TeamConnectFallbackStore> {
  const { data } = await sb
    .from('site_settings')
    .select('published_config')
    .eq('id', CONNECT_FALLBACK_KEY)
    .maybeSingle();
  const raw = (data as { published_config?: unknown } | null)?.published_config;
  if (!raw || typeof raw !== 'object') {
    return { messages: [], reads: {}, calls: [], typing: {}, inlineBlobs: {} };
  }
  const p = raw as Partial<TeamConnectFallbackStore>;
  return {
    messages: Array.isArray(p.messages) ? p.messages : [],
    reads: p.reads && typeof p.reads === 'object' ? p.reads : {},
    calls: Array.isArray(p.calls) ? p.calls : [],
    typing: p.typing && typeof p.typing === 'object' ? p.typing : {},
    inlineBlobs: p.inlineBlobs && typeof p.inlineBlobs === 'object' ? p.inlineBlobs : {},
  };
}

async function writeStore(sb: SupabaseClient, store: TeamConnectFallbackStore): Promise<void> {
  // Prune inline blobs to latest 40 to prevent site_settings row bloat when R2 is absent
  const blobEntries = Object.entries(store.inlineBlobs).slice(-40);
  const prunedBlobs = Object.fromEntries(blobEntries);
  const safe: TeamConnectFallbackStore = {
    messages: store.messages.slice(-500),
    reads: store.reads,
    calls: store.calls.slice(0, 60),
    typing: store.typing,
    inlineBlobs: prunedBlobs,
  };
  await sb.from('site_settings').upsert(
    {
      id: CONNECT_FALLBACK_KEY,
      draft_config: safe,
      published_config: safe,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
}

async function requireAuthorizedStaff(
  sb: SupabaseClient,
  auth: ConnectAuthUser | null
): Promise<
  | {
      ok: true;
      user: {
        id: string;
        email: string;
        fullName: string;
        role: string;
        designation: string | null;
        department: string | null;
        panelPermissions: string[];
      };
    }
  | { ok: false; response: Response }
> {
  if (!auth) {
    return { ok: false, response: json({ error: 'Authentication required.' }, 401) };
  }
  const { data: fresh } = await sb
    .from('users')
    .select('id, email, full_name, role, panel_permissions, is_active, designation, department')
    .eq('id', auth.sub)
    .maybeSingle();
  if (!fresh) {
    return { ok: false, response: json({ error: 'Staff account record not found.' }, 403) };
  }
  const u = fresh as Record<string, unknown>;
  if (u.is_active === false || u.is_active === 0) {
    return { ok: false, response: json({ error: 'Account is disabled.' }, 403) };
  }
  const role = String(u.role ?? 'player').toLowerCase();
  const perms = parseJsonArr(u.panel_permissions);
  if (role === 'player' && perms.length === 0) {
    return {
      ok: false,
      response: json(
        { error: 'Forbidden: CKC Team Connect is strictly restricted to authorized club staff & administrators.' },
        403
      ),
    };
  }
  return {
    ok: true,
    user: {
      id: String(u.id),
      email: String(u.email ?? auth.email),
      fullName: String(u.full_name ?? auth.email),
      role,
      designation: u.designation ? String(u.designation) : null,
      department: u.department ? String(u.department) : null,
      panelPermissions: perms,
    },
  };
}

function mapDbMessage(r: Record<string, unknown>): StaffChatMessage {
  return {
    id: String(r.id),
    channelId: String(r.channel_id ?? DEFAULT_CHANNEL_ID),
    senderUserId: String(r.sender_user_id),
    senderName: String(r.sender_name ?? ''),
    senderRole: String(r.sender_role ?? 'staff'),
    senderDesignation: r.sender_designation ? String(r.sender_designation) : null,
    messageType: String(r.message_type ?? 'text') as StaffChatMessage['messageType'],
    bodyText: String(r.body_text ?? ''),
    replyToId: r.reply_to_id ? String(r.reply_to_id) : null,
    replyPreview: (r.reply_preview_json as StaffChatMessage['replyPreview']) ?? null,
    attachments: Array.isArray(r.attachments_json) ? (r.attachments_json as ConnectAttachment[]) : [],
    reactions:
      r.reactions_json && typeof r.reactions_json === 'object'
        ? (r.reactions_json as Record<string, string[]>)
        : {},
    mentions: Array.isArray(r.mentions_json) ? r.mentions_json.map(String) : [],
    isPinned: Boolean(r.is_pinned),
    isEdited: Boolean(r.is_edited),
    isDeleted: Boolean(r.is_deleted),
    createdAt: String(r.created_at ?? ''),
    updatedAt: String(r.updated_at ?? ''),
  };
}

function signStaffMediaToken(mediaId: string, staffUserId: string, secret: string): string {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  const payload = `${mediaId}.${staffUserId}.${exp}`;
  const sig = crypto.createHmac('sha256', secret).update(payload).digest('hex');
  return `${exp}.${sig}`;
}

function verifyStaffMediaToken(
  mediaId: string,
  staffUserId: string,
  token: string,
  secret: string
): boolean {
  const [expStr, sig] = token.split('.');
  const exp = Number(expStr);
  if (!Number.isFinite(exp) || Date.now() / 1000 > exp || !sig) return false;
  const expected = crypto.createHmac('sha256', secret).update(`${mediaId}.${staffUserId}.${exp}`).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected));
  } catch {
    return false;
  }
}

function b64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function createLiveKitParticipantToken(opts: {
  apiKey: string;
  apiSecret: string;
  roomName: string;
  identity: string;
  name: string;
}): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = b64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64UrlEncode(
    JSON.stringify({
      iss: opts.apiKey,
      sub: opts.identity,
      name: opts.name,
      nbf: now - 5,
      exp: now + 3600 * 4,
      video: {
        room: opts.roomName,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      },
    })
  );
  const sig = b64UrlEncode(
    crypto.createHmac('sha256', opts.apiSecret).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${sig}`;
}

export async function handleTeamConnectApi(params: {
  request: Request;
  path: string;
  method: string;
  url: URL;
  sb: SupabaseClient;
  auth: ConnectAuthUser | null;
  r2Bucket?: R2BucketLike;
  jwtSecret: string;
  livekitUrl?: string;
  livekitApiKey?: string;
  livekitApiSecret?: string;
}): Promise<Response | null> {
  const { request, path, method, url, sb, auth, r2Bucket, jwtSecret } = params;
  if (!path.startsWith('/api/staff/connect')) return null;

  const staffCheck = await requireAuthorizedStaff(sb, auth);
  if (!staffCheck.ok) return staffCheck.response;
  const staff = staffCheck.user;

  if (path.startsWith('/api/staff/connect/v2')) {
    const v2Res = await handleConnectV2Routes({
      request,
      path,
      method,
      url,
      sb,
      staff: {
        id: staff.id,
        email: staff.email,
        fullName: staff.fullName,
        role: staff.role,
        designation: staff.designation,
        department: null,
        ckcPlayerId: null,
        panelPermissions: auth.panelPermissions ?? [],
      },
      r2Bucket,
    });
    if (v2Res) return v2Res;
  }

  // 1. SERVE SECURE STAFF-ONLY ATTACHMENTS (/api/staff/connect/media/:id)
  if (path.startsWith('/api/staff/connect/media/') && method === 'GET') {
    const mediaId = decodeURIComponent(path.replace('/api/staff/connect/media/', '')).trim();
    const tokenParam = url.searchParams.get('st')?.trim();
    if (tokenParam && !verifyStaffMediaToken(mediaId, staff.id, tokenParam, jwtSecret)) {
      return json({ error: 'Invalid or expired staff media link.' }, 403);
    }

    if (r2Bucket) {
      const obj = await r2Bucket.get(`staff-connect/${mediaId}`).catch(() => null);
      if (obj) {
        return new Response(obj.body, {
          headers: {
            'Content-Type': obj.httpMetadata?.contentType ?? 'application/octet-stream',
            'Cache-Control': 'private, max-age=300',
          },
        });
      }
    }

    const store = await readStore(sb);
    const blob = store.inlineBlobs[mediaId];
    if (!blob) return json({ error: 'Attachment not found.' }, 404);
    const bytes = Buffer.from(blob.base64, 'base64');
    return new Response(bytes, {
      headers: {
        'Content-Type': blob.mimeType,
        'Content-Disposition': `inline; filename="${blob.fileName.replace(/"/g, '')}"`,
        'Cache-Control': 'private, max-age=300',
      },
    });
  }

  // 2. WORKSPACE SYNC (Messages, Pinned, Staff Directory, Read Receipts, Typing, Calls)
  if (path === '/api/staff/connect/workspace' && method === 'GET') {
    const q = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
    const store = await readStore(sb);

    const [{ data: usersData }, { data: msgRows, error: msgErr }, { data: callRows, error: callErr }, { data: readRows, error: readErr }] =
      await Promise.all([
        sb
          .from('users')
          .select('id, email, full_name, role, panel_permissions, designation, department, is_active')
          .order('full_name', { ascending: true }),
        sb
          .from('staff_chat_messages')
          .select('*')
          .eq('channel_id', DEFAULT_CHANNEL_ID)
          .order('created_at', { ascending: true })
          .limit(200),
        sb
          .from('staff_call_sessions')
          .select('*')
          .eq('channel_id', DEFAULT_CHANNEL_ID)
          .order('started_at', { ascending: false })
          .limit(20),
        sb.from('staff_chat_reads').select('*').eq('channel_id', DEFAULT_CHANNEL_ID),
      ]);

    const staffDirectory = ((usersData ?? []) as Array<Record<string, unknown>>)
      .filter((u) => {
        if (u.is_active === false || u.is_active === 0) return false;
        const r = String(u.role ?? 'player').toLowerCase();
        const perms = parseJsonArr(u.panel_permissions);
        return r !== 'player' || perms.length > 0;
      })
      .map((u) => ({
        id: String(u.id),
        fullName: String(u.full_name ?? ''),
        email: String(u.email ?? ''),
        role: String(u.role ?? 'staff'),
        designation: u.designation ? String(u.designation) : null,
        department: u.department ? String(u.department) : null,
      }));

    let messages: StaffChatMessage[] =
      !msgErr && msgRows
        ? (msgRows as Array<Record<string, unknown>>).map(mapDbMessage)
        : store.messages;

    if (q) {
      messages = messages.filter(
        (m) =>
          !m.isDeleted &&
          (m.bodyText.toLowerCase().includes(q) ||
            m.senderName.toLowerCase().includes(q) ||
            m.attachments.some((a) => a.fileName.toLowerCase().includes(q)))
      );
    }

    const nowMs = Date.now();
    const typingUsers = Object.entries(store.typing)
      .filter(([uid, info]) => uid !== staff.id && info.expiresAtMs > nowMs)
      .map(([, info]) => info.name);

    const calls: StaffCallSession[] =
      !callErr && callRows
        ? (callRows as Array<Record<string, unknown>>).map((c) => ({
            id: String(c.id),
            channelId: String(c.channel_id ?? DEFAULT_CHANNEL_ID),
            roomName: String(c.room_name),
            callType: String(c.call_type) as 'audio' | 'video',
            provider: String(c.provider ?? 'livekit') as 'livekit' | 'jitsi_sfu',
            status: String(c.status ?? 'ended') as StaffCallSession['status'],
            startedBy: String(c.started_by ?? ''),
            startedByName: String(c.started_by_name ?? ''),
            participants: Array.isArray(c.participants_json)
              ? (c.participants_json as StaffCallSession['participants'])
              : [],
            startedAt: String(c.started_at ?? ''),
            endedAt: c.ended_at ? String(c.ended_at) : null,
            endedBy: c.ended_by ? String(c.ended_by) : null,
          }))
        : store.calls;

    const activeCall = calls.find((c) => c.status === 'active' || c.status === 'ringing') ?? null;

    const myRead =
      !readErr && Array.isArray(readRows)
        ? (readRows as Array<Record<string, unknown>>).find((r) => String(r.user_id) === staff.id)
        : store.reads[staff.id];

    const lastReadAt = String(
      (myRead as { last_read_at?: string; lastReadAt?: string } | undefined)?.last_read_at ??
        (myRead as { lastReadAt?: string } | undefined)?.lastReadAt ??
        ''
    );
    const unreadCount = lastReadAt
      ? messages.filter(
          (m) => m.createdAt > lastReadAt && m.senderUserId !== staff.id && !m.isDeleted
        ).length
      : messages.filter((m) => m.senderUserId !== staff.id && !m.isDeleted).length;

    const livekitConfigured = Boolean(
      params.livekitUrl?.trim() && params.livekitApiKey?.trim() && params.livekitApiSecret?.trim()
    );

    return json({
      channelName: 'CKC Official Staff Group',
      me: staff,
      messages,
      pinnedMessages: messages.filter((m) => m.isPinned && !m.isDeleted),
      sharedMedia: messages.flatMap((m) =>
        m.isDeleted ? [] : m.attachments.map((a) => ({ ...a, senderName: m.senderName, createdAt: m.createdAt }))
      ),
      staffDirectory,
      unreadCount,
      isMuted: Boolean((myRead as { is_muted?: boolean; isMuted?: boolean } | undefined)?.is_muted ?? (myRead as { isMuted?: boolean } | undefined)?.isMuted),
      typingUsers,
      activeCall,
      callHistory: calls,
      callingConfig: {
        provider: livekitConfigured ? 'livekit' : 'jitsi_sfu',
        livekitConfigured,
        livekitUrl: params.livekitUrl?.trim() || null,
      },
    });
  }

  // 3. SEND MESSAGE (Text, Image, Document, Voice Note)
  if (path === '/api/staff/connect/messages' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      bodyText?: string;
      messageType?: 'text' | 'image' | 'document' | 'voice_note';
      replyToId?: string;
      mentions?: string[];
      attachment?: {
        kind: 'image' | 'document' | 'voice_note';
        fileName: string;
        mimeType: string;
        dataBase64: string;
        durationSec?: number;
      };
    };
    const bodyText = String(b.bodyText ?? '').trim().slice(0, 4000);
    const msgType = String(b.messageType ?? 'text') as StaffChatMessage['messageType'];
    if (!bodyText && !b.attachment?.dataBase64) {
      return json({ error: 'Message text or attachment is required.' }, 400);
    }

    const attachments: ConnectAttachment[] = [];
    const store = await readStore(sb);

    if (b.attachment?.dataBase64) {
      const cleanBase64 = b.attachment.dataBase64.replace(/^data:[^;]+;base64,/, '').trim();
      const rawBytes = Buffer.from(cleanBase64, 'base64');
      if (rawBytes.byteLength > 4 * 1024 * 1024) {
        return json({ error: 'Attachment exceeds 4 MB limit.' }, 400);
      }
      const mediaId = `med_${crypto.randomUUID().slice(0, 12)}`;
      const mimeType = String(b.attachment.mimeType || 'application/octet-stream');
      const fileName = String(b.attachment.fileName || `${mediaId}.bin`).slice(0, 120);

      if (r2Bucket) {
        await r2Bucket.put(`staff-connect/${mediaId}`, rawBytes, {
          httpMetadata: { contentType: mimeType },
        });
      } else {
        store.inlineBlobs[mediaId] = {
          mimeType,
          fileName,
          base64: cleanBase64,
          createdAt: new Date().toISOString(),
        };
      }
      attachments.push({
        id: mediaId,
        kind: b.attachment.kind,
        fileName,
        mimeType,
        sizeBytes: rawBytes.byteLength,
        durationSec: b.attachment.durationSec ?? null,
        mediaPath: `/api/staff/connect/media/${mediaId}`,
      });
    }

    let replyPreview: StaffChatMessage['replyPreview'] = null;
    if (b.replyToId) {
      const target = store.messages.find((m) => m.id === b.replyToId);
      if (target) {
        replyPreview = {
          id: target.id,
          senderName: target.senderName,
          snippet: target.bodyText.slice(0, 80) || target.messageType,
        };
      } else {
        const { data: dbReply } = await sb
          .from('staff_chat_messages')
          .select('id, sender_name, body_text, message_type')
          .eq('id', b.replyToId)
          .maybeSingle();
        if (dbReply) {
          const r = dbReply as Record<string, unknown>;
          replyPreview = {
            id: String(r.id),
            senderName: String(r.sender_name ?? ''),
            snippet: String(r.body_text ?? '').slice(0, 80) || String(r.message_type ?? 'attachment'),
          };
        }
      }
    }

    const nowIso = new Date().toISOString();
    const msg: StaffChatMessage = {
      id: `msg_${crypto.randomUUID().slice(0, 12)}`,
      channelId: DEFAULT_CHANNEL_ID,
      senderUserId: staff.id,
      senderName: staff.fullName,
      senderRole: staff.role,
      senderDesignation: staff.designation,
      messageType: attachments[0]?.kind ?? msgType,
      bodyText,
      replyToId: b.replyToId ?? null,
      replyPreview,
      attachments,
      reactions: {},
      mentions: Array.isArray(b.mentions) ? b.mentions.map(String) : [],
      isPinned: false,
      isEdited: false,
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const { error } = await sb.from('staff_chat_messages').insert({
      id: msg.id,
      channel_id: msg.channelId,
      sender_user_id: msg.senderUserId,
      sender_name: msg.senderName,
      sender_role: msg.senderRole,
      sender_designation: msg.senderDesignation,
      message_type: msg.messageType,
      body_text: msg.bodyText,
      reply_to_id: msg.replyToId,
      reply_preview_json: msg.replyPreview,
      attachments_json: msg.attachments,
      reactions_json: msg.reactions,
      mentions_json: msg.mentions,
      is_pinned: false,
      is_edited: false,
      is_deleted: false,
      created_at: nowIso,
      updated_at: nowIso,
    });
    if (error && isMissingRelation(error)) {
      store.messages.push(msg);
      delete store.typing[staff.id];
      await writeStore(sb, store);
    } else {
      delete store.typing[staff.id];
      await writeStore(sb, store).catch(() => undefined);
    }

    // Push notify other unmuted staff members about urgent/mention/general staff message
    const { data: staffRows } = await sb
      .from('users')
      .select('id, role, panel_permissions, is_active');
    const otherStaffIds = ((staffRows ?? []) as Array<Record<string, unknown>>)
      .filter((u) => {
        if (String(u.id) === staff.id || u.is_active === false || u.is_active === 0) return false;
        const r = String(u.role ?? 'player').toLowerCase();
        const perms = parseJsonArr(u.panel_permissions);
        if (r === 'player' && perms.length === 0) return false;
        const muted = store.reads[String(u.id)]?.isMuted;
        return !muted;
      })
      .map((u) => String(u.id));

    if (otherStaffIds.length > 0 && (msg.mentions.length > 0 || bodyText.toLowerCase().includes('@all'))) {
      await dispatchSystemPush(sb, {
        userIds: otherStaffIds,
        title: `CKC Team Connect • ${staff.fullName}`,
        message: bodyText || `Sent a ${msg.messageType.replace('_', ' ')}`,
        category: 'staff_announcement',
        destinationScreen: '/(staff)/connect',
        actorEmail: staff.email,
      });
    }

    return json({ ok: true, message: msg }, 201);
  }

  // 4. EDIT / REACT / PIN / DELETE MESSAGE
  if (path.startsWith('/api/staff/connect/messages/') && method === 'PATCH') {
    const id = decodeURIComponent(path.replace('/api/staff/connect/messages/', '')).trim();
    const b = (await request.json().catch(() => ({}))) as {
      bodyText?: string;
      reactionEmoji?: string;
      isPinned?: boolean;
      isDeleted?: boolean;
    };

    const store = await readStore(sb);
    const { data: dbMsg, error: dbFetchErr } = await sb
      .from('staff_chat_messages')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    let msg: StaffChatMessage | undefined =
      !dbFetchErr && dbMsg ? mapDbMessage(dbMsg as Record<string, unknown>) : store.messages.find((m) => m.id === id);
    if (!msg) return json({ error: 'Message not found.' }, 404);

    const nowIso = new Date().toISOString();
    if (b.bodyText !== undefined) {
      if (msg.senderUserId !== staff.id && staff.role !== 'admin') {
        return json({ error: 'Only the sender or Super Admin can edit a message.' }, 403);
      }
      msg.bodyText = String(b.bodyText).trim().slice(0, 4000);
      msg.isEdited = true;
    }
    if (b.isDeleted) {
      if (msg.senderUserId !== staff.id && staff.role !== 'admin') {
        return json({ error: 'Only the sender or Super Admin can delete a message.' }, 403);
      }
      msg.isDeleted = true;
      msg.bodyText = '[Message deleted by staff]';
      msg.attachments = [];
    }
    if (b.isPinned !== undefined) {
      msg.isPinned = Boolean(b.isPinned);
    }
    if (b.reactionEmoji) {
      const emoji = String(b.reactionEmoji).slice(0, 12);
      const list = msg.reactions[emoji] ?? [];
      msg.reactions[emoji] = list.includes(staff.id)
        ? list.filter((x) => x !== staff.id)
        : [...list, staff.id];
    }
    msg.updatedAt = nowIso;

    if (!dbFetchErr && dbMsg) {
      await sb
        .from('staff_chat_messages')
        .update({
          body_text: msg.bodyText,
          reactions_json: msg.reactions,
          is_pinned: msg.isPinned,
          is_edited: msg.isEdited,
          is_deleted: msg.isDeleted,
          updated_at: nowIso,
        })
        .eq('id', id);
    } else {
      await writeStore(sb, store);
    }

    return json({ ok: true, message: msg });
  }

  // 5. READ RECEIPT / MUTE & TYPING INDICATOR
  if (path === '/api/staff/connect/read' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      lastReadMessageId?: string;
      isMuted?: boolean;
    };
    const nowIso = new Date().toISOString();
    const store = await readStore(sb);
    const prev = store.reads[staff.id] ?? { lastReadAt: nowIso, isMuted: false };
    store.reads[staff.id] = {
      lastReadMessageId: b.lastReadMessageId ?? prev.lastReadMessageId ?? null,
      lastReadAt: nowIso,
      isMuted: b.isMuted !== undefined ? Boolean(b.isMuted) : prev.isMuted,
      userName: staff.fullName,
    };

    const { error } = await sb.from('staff_chat_reads').upsert(
      {
        user_id: staff.id,
        channel_id: DEFAULT_CHANNEL_ID,
        last_read_message_id: store.reads[staff.id]!.lastReadMessageId,
        last_read_at: nowIso,
        is_muted: store.reads[staff.id]!.isMuted,
      },
      { onConflict: 'user_id,channel_id' }
    );
    if (error && isMissingRelation(error)) {
      await writeStore(sb, store);
    } else {
      await writeStore(sb, store).catch(() => undefined);
    }
    return json({ ok: true });
  }

  if (path === '/api/staff/connect/typing' && method === 'POST') {
    const store = await readStore(sb);
    store.typing[staff.id] = { name: staff.fullName, expiresAtMs: Date.now() + 7000 };
    await writeStore(sb, store);
    return json({ ok: true });
  }

  // 6. GROUP VOICE / VIDEO CALLING (Start, Join, Token, End)
  if (path === '/api/staff/connect/calls/start' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { callType?: 'audio' | 'video' };
    const callType = b.callType === 'video' ? 'video' : 'audio';
    const livekitConfigured = Boolean(
      params.livekitUrl?.trim() && params.livekitApiKey?.trim() && params.livekitApiSecret?.trim()
    );
    const provider: 'livekit' | 'jitsi_sfu' = livekitConfigured ? 'livekit' : 'jitsi_sfu';
    const callId = `call_${crypto.randomUUID().slice(0, 10)}`;
    const roomName = `ckc-staff-${DEFAULT_CHANNEL_ID}-${callId}`;
    const nowIso = new Date().toISOString();

    const session: StaffCallSession = {
      id: callId,
      channelId: DEFAULT_CHANNEL_ID,
      roomName,
      callType,
      provider,
      status: 'active',
      startedBy: staff.id,
      startedByName: staff.fullName,
      participants: [{ userId: staff.id, name: staff.fullName, role: staff.role, joinedAt: nowIso }],
      startedAt: nowIso,
    };

    const store = await readStore(sb);
    const { error } = await sb.from('staff_call_sessions').insert({
      id: session.id,
      channel_id: session.channelId,
      room_name: session.roomName,
      call_type: session.callType,
      provider: session.provider,
      status: 'active',
      started_by: staff.id,
      started_by_name: staff.fullName,
      participants_json: session.participants,
      started_at: nowIso,
    });
    if (error && isMissingRelation(error)) {
      store.calls.unshift(session);
      await writeStore(sb, store);
    }

    // Also append a call_event system message into Staff Chat
    const callEventMsg: StaffChatMessage = {
      id: `msg_${crypto.randomUUID().slice(0, 12)}`,
      channelId: DEFAULT_CHANNEL_ID,
      senderUserId: staff.id,
      senderName: staff.fullName,
      senderRole: staff.role,
      messageType: 'call_event',
      bodyText: `${staff.fullName} started a CKC Team ${callType.toUpperCase()} call.`,
      attachments: [],
      reactions: {},
      mentions: [],
      isPinned: false,
      isEdited: false,
      isDeleted: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    const { error: mErr } = await sb.from('staff_chat_messages').insert({
      id: callEventMsg.id,
      channel_id: callEventMsg.channelId,
      sender_user_id: callEventMsg.senderUserId,
      sender_name: callEventMsg.senderName,
      sender_role: callEventMsg.senderRole,
      message_type: 'call_event',
      body_text: callEventMsg.bodyText,
      attachments_json: [],
      reactions_json: {},
      mentions_json: [],
      created_at: nowIso,
      updated_at: nowIso,
    });
    if (mErr && isMissingRelation(mErr)) {
      store.messages.push(callEventMsg);
      await writeStore(sb, store);
    }

    const token = livekitConfigured
      ? await createLiveKitParticipantToken({
          apiKey: params.livekitApiKey!.trim(),
          apiSecret: params.livekitApiSecret!.trim(),
          roomName,
          identity: staff.id,
          name: staff.fullName,
        })
      : null;

    // Alert online staff
    const { data: staffRows } = await sb.from('users').select('id, role, panel_permissions, is_active');
    const otherStaffIds = ((staffRows ?? []) as Array<Record<string, unknown>>)
      .filter((u) => {
        if (String(u.id) === staff.id || u.is_active === false || u.is_active === 0) return false;
        const r = String(u.role ?? 'player').toLowerCase();
        return r !== 'player' || parseJsonArr(u.panel_permissions).length > 0;
      })
      .map((u) => String(u.id));
    if (otherStaffIds.length > 0) {
      await dispatchSystemPush(sb, {
        userIds: otherStaffIds,
        title: `Incoming Staff ${callType === 'video' ? 'Video' : 'Voice'} Call`,
        message: `${staff.fullName} started a CKC Team Connect ${callType} call. Tap to join.`,
        category: 'staff_announcement',
        destinationScreen: '/(staff)/connect',
        actorEmail: staff.email,
      });
    }

    return json({
      ok: true,
      call: session,
      joinUrl: livekitConfigured
        ? `${params.livekitUrl!.trim().replace(/^wss:/, 'https:')}?token=${encodeURIComponent(token ?? '')}`
        : `https://meet.jit.si/${encodeURIComponent(roomName)}#userInfo.displayName=${encodeURIComponent(staff.fullName)}&config.startWithVideoMuted=${callType === 'audio'}`,
      livekitToken: token,
      livekitUrl: params.livekitUrl?.trim() || null,
    }, 201);
  }

  if (path.startsWith('/api/staff/connect/calls/') && path.endsWith('/join') && method === 'POST') {
    const callId = decodeURIComponent(
      path.replace('/api/staff/connect/calls/', '').replace('/join', '')
    ).trim();
    const store = await readStore(sb);
    const { data: dbCall, error: cErr } = await sb
      .from('staff_call_sessions')
      .select('*')
      .eq('id', callId)
      .maybeSingle();

    let roomName = '';
    let callType: 'audio' | 'video' = 'audio';
    let participants: StaffCallSession['participants'] = [];

    if (!cErr && dbCall) {
      const c = dbCall as Record<string, unknown>;
      roomName = String(c.room_name);
      callType = String(c.call_type) === 'video' ? 'video' : 'audio';
      participants = Array.isArray(c.participants_json) ? (c.participants_json as StaffCallSession['participants']) : [];
    } else {
      const fb = store.calls.find((c) => c.id === callId);
      if (!fb) return json({ error: 'Call session not found.' }, 404);
      roomName = fb.roomName;
      callType = fb.callType;
      participants = fb.participants;
    }

    if (!participants.some((p) => p.userId === staff.id)) {
      participants.push({
        userId: staff.id,
        name: staff.fullName,
        role: staff.role,
        joinedAt: new Date().toISOString(),
      });
    }

    if (!cErr && dbCall) {
      await sb.from('staff_call_sessions').update({ participants_json: participants }).eq('id', callId);
    } else {
      await writeStore(sb, store);
    }

    const livekitConfigured = Boolean(
      params.livekitUrl?.trim() && params.livekitApiKey?.trim() && params.livekitApiSecret?.trim()
    );
    const token = livekitConfigured
      ? await createLiveKitParticipantToken({
          apiKey: params.livekitApiKey!.trim(),
          apiSecret: params.livekitApiSecret!.trim(),
          roomName,
          identity: staff.id,
          name: staff.fullName,
        })
      : null;

    return json({
      ok: true,
      roomName,
      callType,
      participants,
      joinUrl: livekitConfigured
        ? `${params.livekitUrl!.trim().replace(/^wss:/, 'https:')}?token=${encodeURIComponent(token ?? '')}`
        : `https://meet.jit.si/${encodeURIComponent(roomName)}#userInfo.displayName=${encodeURIComponent(staff.fullName)}&config.startWithVideoMuted=${callType === 'audio'}`,
      livekitToken: token,
    });
  }

  if (path.startsWith('/api/staff/connect/calls/') && path.endsWith('/end') && method === 'POST') {
    const callId = decodeURIComponent(
      path.replace('/api/staff/connect/calls/', '').replace('/end', '')
    ).trim();
    const nowIso = new Date().toISOString();
    const { error } = await sb
      .from('staff_call_sessions')
      .update({ status: 'ended', ended_at: nowIso, ended_by: staff.email })
      .eq('id', callId);
    if (error && isMissingRelation(error)) {
      const store = await readStore(sb);
      const found = store.calls.find((c) => c.id === callId);
      if (found) {
        found.status = 'ended';
        found.endedAt = nowIso;
        found.endedBy = staff.email;
        await writeStore(sb, store);
      }
    }
    return json({ ok: true });
  }

  return null;
}
