import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { R2BucketLike } from './appReleases';

const OFFICIAL_GROUP_IDS = [
  'grp_ckc_official_team',
  'grp_tournament_ops',
  'grp_finance',
  'grp_marketing',
  'grp_arbiter_team',
  'grp_academy',
  'grp_announcements',
  'grp_management',
];

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'text/plain',
  'text/csv',
  'application/zip',
  'application/x-zip-compressed',
  'audio/mpeg',
  'audio/mp4',
  'audio/m4a',
  'audio/x-m4a',
  'audio/aac',
  'audio/wav',
  'audio/ogg',
  'video/mp4',
  'video/quicktime',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_ATTACHMENT_BYTES = 15 * 1024 * 1024;
const CALL_TIMEOUT_MS = 45_000;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'private, no-store',
    },
  });
}

export interface ConnectV2Staff {
  id: string;
  email: string;
  fullName: string;
  role: string;
  designation: string | null;
  department: string | null;
  ckcPlayerId: string | null;
  panelPermissions: string[];
}

async function ensureOfficialGroupMemberships(sb: SupabaseClient, userId: string, role: string) {
  const { data: existing } = await sb
    .from('connect_conversation_members')
    .select('conversation_id')
    .eq('user_id', userId);
  const existingSet = new Set((existing ?? []).map((r: { conversation_id: string }) => r.conversation_id));
  const missing = OFFICIAL_GROUP_IDS.filter((gid) => !existingSet.has(gid));
  if (missing.length === 0) return;

  await sb.from('connect_conversation_members').upsert(
    missing.map((conversation_id) => ({
      conversation_id,
      user_id: userId,
      role: role === 'admin' ? 'admin' : 'member',
    })),
    { onConflict: 'conversation_id,user_id' }
  );
}

async function requireMembership(
  sb: SupabaseClient,
  conversationId: string,
  userId: string
): Promise<{ ok: true; memberRole: string; conv: Record<string, unknown> } | { ok: false; response: Response }> {
  const [{ data: conv }, { data: mem }] = await Promise.all([
    sb.from('connect_conversations').select('*').eq('id', conversationId).maybeSingle(),
    sb
      .from('connect_conversation_members')
      .select('role')
      .eq('conversation_id', conversationId)
      .eq('user_id', userId)
      .maybeSingle(),
  ]);
  if (!conv) return { ok: false, response: json({ error: 'Conversation not found.' }, 404) };
  if (!mem) return { ok: false, response: json({ error: 'Not a member of this conversation.' }, 403) };
  return {
    ok: true,
    memberRole: String((mem as { role?: string }).role ?? 'member'),
    conv: conv as Record<string, unknown>,
  };
}

function getIceServers() {
  return [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ];
}

async function logSecurityEvent(
  sb: SupabaseClient,
  actorUserId: string,
  action: string,
  targetType: string,
  targetId: string | null,
  metadata: Record<string, unknown> = {}
) {
  await sb
    .from('connect_security_audit_logs')
    .insert({
      id: `csa_${crypto.randomUUID().slice(0, 12)}`,
      actor_user_id: actorUserId,
      action,
      target_type: targetType,
      target_id: targetId,
      metadata_json: metadata,
    })
    .then(() => undefined, () => undefined);
}

export async function handleConnectV2Routes(params: {
  request: Request;
  path: string;
  method: string;
  url: URL;
  sb: SupabaseClient;
  staff: ConnectV2Staff;
  r2Bucket?: R2BucketLike;
}): Promise<Response | null> {
  const { request, path, method, url, sb, staff, r2Bucket } = params;
  if (!path.startsWith('/api/staff/connect/v2')) return null;

  // Touch user presence on active request
  const nowIso = new Date().toISOString();
  await sb
    .from('connect_user_presence')
    .upsert(
      { user_id: staff.id, is_online: true, last_seen_at: nowIso, updated_at: nowIso },
      { onConflict: 'user_id' }
    )
    .then(() => undefined, () => undefined);

  // 1. BOOTSTRAP: Directory + Conversations + Call History + Incoming Calls + Prefs
  if (path === '/api/staff/connect/v2/bootstrap' && method === 'GET') {
    await ensureOfficialGroupMemberships(sb, staff.id, staff.role);

    const [
      { data: usersRaw },
      { data: presenceRaw },
      { data: myMemberships },
      { data: myPrefs },
      { data: callHistRaw },
      { data: activeCallsRaw },
      { data: ringtonePref },
    ] = await Promise.all([
      sb
        .from('users')
        .select('id, full_name, email, role, ckc_player_id, staff_designation, department, is_active, player_photo_url')
        .in('role', ['admin', 'staff'])
        .order('full_name', { ascending: true }),
      sb.from('connect_user_presence').select('*'),
      sb.from('connect_conversation_members').select('conversation_id, role, last_read_at').eq('user_id', staff.id),
      sb.from('connect_conversation_preferences').select('*').eq('user_id', staff.id),
      sb
        .from('connect_call_history')
        .select('*')
        .eq('user_id', staff.id)
        .eq('hidden_by_user', false)
        .order('created_at', { ascending: false })
        .limit(60),
      sb
        .from('connect_call_sessions')
        .select('*')
        .in('status', ['initiated', 'connecting', 'ringing', 'accepted', 'connected', 'reconnecting'])
        .order('started_at', { ascending: false })
        .limit(10),
      sb.from('connect_ringtone_preferences').select('*').eq('user_id', staff.id).maybeSingle(),
    ]);

    const presenceMap = new Map<string, Record<string, unknown>>();
    for (const p of (presenceRaw ?? []) as Array<Record<string, unknown>>) {
      presenceMap.set(String(p.user_id), p);
    }

    const directory = ((usersRaw ?? []) as Array<Record<string, unknown>>)
      .filter((u) => u.is_active !== false)
      .map((u) => {
        const uid = String(u.id);
        const pres = presenceMap.get(uid);
        const showOnline = pres?.show_online_status !== false;
        const showLastSeen = pres?.show_last_seen !== false;
        const updatedAtMs = pres?.updated_at ? Date.parse(String(pres.updated_at)) : 0;
        const online = showOnline && Boolean(pres?.is_online) && Date.now() - updatedAtMs < 90_000;
        return {
          id: uid,
          fullName: String(u.full_name ?? 'CKC Staff'),
          email: String(u.email ?? ''),
          role: String(u.role ?? 'staff'),
          staffId: u.ckc_player_id ? String(u.ckc_player_id) : `STF-${uid.slice(-5).toUpperCase()}`,
          department: u.department ? String(u.department) : u.role === 'admin' ? 'Administration' : 'Operations',
          designation: u.staff_designation ? String(u.staff_designation) : u.role === 'admin' ? 'Administrator' : 'Staff Member',
          avatarUrl: u.player_photo_url ? String(u.player_photo_url) : null,
          isOnline: online,
          lastSeenAt: showLastSeen && pres?.last_seen_at ? String(pres.last_seen_at) : null,
        };
      });

    const convIds = ((myMemberships ?? []) as Array<{ conversation_id: string }>).map((m) => m.conversation_id);
    const membershipMap = new Map(
      ((myMemberships ?? []) as Array<{ conversation_id: string; role: string; last_read_at?: string | null }>).map(
        (m) => [m.conversation_id, m]
      )
    );
    const prefMap = new Map(
      ((myPrefs ?? []) as Array<Record<string, unknown>>).map((p) => [String(p.conversation_id), p])
    );

    let conversations: Array<Record<string, unknown>> = [];
    if (convIds.length > 0) {
      const [{ data: convRows }, { data: allMembers }, { data: recentMsgs }] = await Promise.all([
        sb
          .from('connect_conversations')
          .select('*')
          .in('id', convIds)
          .order('last_message_at', { ascending: false, nullsFirst: false }),
        sb
          .from('connect_conversation_members')
          .select('conversation_id, user_id, role')
          .in('conversation_id', convIds),
        sb
          .from('connect_messages')
          .select('id, conversation_id, sender_user_id, sender_name, body_text, message_type, created_at, is_deleted')
          .in('conversation_id', convIds)
          .order('created_at', { ascending: false })
          .limit(200),
      ]);

      const dirMap = new Map(directory.map((d) => [d.id, d]));
      const membersByConv = new Map<string, Array<{ userId: string; role: string; fullName: string; avatarUrl: string | null }>>();
      for (const m of (allMembers ?? []) as Array<{ conversation_id: string; user_id: string; role: string }>) {
        const list = membersByConv.get(m.conversation_id) ?? [];
        const d = dirMap.get(m.user_id);
        list.push({
          userId: m.user_id,
          role: m.role,
          fullName: d?.fullName ?? 'Staff',
          avatarUrl: d?.avatarUrl ?? null,
        });
        membersByConv.set(m.conversation_id, list);
      }

      const lastMsgByConv = new Map<string, Record<string, unknown>>();
      const unreadByConv = new Map<string, number>();
      for (const msg of (recentMsgs ?? []) as Array<Record<string, unknown>>) {
        const cid = String(msg.conversation_id);
        if (!lastMsgByConv.has(cid)) lastMsgByConv.set(cid, msg);
        const mem = membershipMap.get(cid);
        const lastReadMs = mem?.last_read_at ? Date.parse(String(mem.last_read_at)) : 0;
        const msgMs = Date.parse(String(msg.created_at));
        if (String(msg.sender_user_id) !== staff.id && msgMs > lastReadMs && !msg.is_deleted) {
          unreadByConv.set(cid, (unreadByConv.get(cid) ?? 0) + 1);
        }
      }

      conversations = ((convRows ?? []) as Array<Record<string, unknown>>).map((c) => {
        const cid = String(c.id);
        const members = membersByConv.get(cid) ?? [];
        const peer = c.type === 'dm' ? members.find((m) => m.userId !== staff.id) : null;
        const pref = prefMap.get(cid);
        const lastMsg = lastMsgByConv.get(cid);
        return {
          id: cid,
          type: c.type,
          title: c.type === 'dm' ? peer?.fullName ?? 'Direct Message' : String(c.title ?? 'Group'),
          description: c.description ? String(c.description) : null,
          department: c.department ? String(c.department) : null,
          avatarUrl: c.type === 'dm' ? peer?.avatarUrl ?? null : (c.avatar_url ? String(c.avatar_url) : null),
          peerUserId: peer?.userId ?? null,
          adminOnlyPost: Boolean(c.admin_only_post),
          isOfficial: Boolean(c.is_official),
          memberRole: membershipMap.get(cid)?.role ?? 'member',
          memberCount: members.length,
          members,
          unreadCount: unreadByConv.get(cid) ?? 0,
          isPinned: Boolean(pref?.is_pinned),
          isArchived: Boolean(pref?.is_archived),
          isMuted: Boolean(pref?.is_muted),
          draftText: String(pref?.draft_text ?? ''),
          lastMessage: lastMsg
            ? {
                id: lastMsg.id,
                senderName: lastMsg.sender_name,
                messageType: lastMsg.message_type,
                bodyText: lastMsg.is_deleted ? 'Message deleted' : lastMsg.body_text,
                createdAt: lastMsg.created_at,
              }
            : null,
          lastMessageAt: c.last_message_at ?? c.created_at,
        };
      });
    }

    // Expire timed-out calls (>45s ringing)
    const nowMs = Date.now();
    const activeCalls: Array<Record<string, unknown>> = [];
    for (const c of (activeCallsRaw ?? []) as Array<Record<string, unknown>>) {
      const timeoutMs = c.timeout_at ? Date.parse(String(c.timeout_at)) : 0;
      if (['initiated', 'connecting', 'ringing'].includes(String(c.status)) && timeoutMs && nowMs > timeoutMs) {
        await sb
          .from('connect_call_sessions')
          .update({ status: 'missed', ended_at: nowIso })
          .eq('id', String(c.id));
        await sb
          .from('connect_call_history')
          .update({ status: 'missed' })
          .eq('call_id', String(c.id));
        continue;
      }
      const parts = Array.isArray(c.participants_json) ? (c.participants_json as Array<Record<string, unknown>>) : [];
      const involved =
        String(c.caller_user_id) === staff.id || parts.some((p) => String(p.userId) === staff.id);
      if (involved) activeCalls.push(c);
    }

    const myPres = presenceMap.get(staff.id);
    return json({
      me: staff,
      directory,
      conversations,
      callHistory: callHistRaw ?? [],
      activeCalls,
      preferences: {
        showOnlineStatus: myPres?.show_online_status !== false,
        showLastSeen: myPres?.show_last_seen !== false,
        showReadReceipts: myPres?.show_read_receipts !== false,
        voiceRingtone: (ringtonePref as Record<string, unknown> | null)?.voice_ringtone ?? 'ckc_royal_chime',
        videoRingtone: (ringtonePref as Record<string, unknown> | null)?.video_ringtone ?? 'ckc_grand_fanfare',
        messageSound: (ringtonePref as Record<string, unknown> | null)?.message_sound ?? 'ckc_subtle_tap',
        groupSound: (ringtonePref as Record<string, unknown> | null)?.group_sound ?? 'ckc_group_bell',
        vibrate: (ringtonePref as Record<string, unknown> | null)?.vibrate !== false,
        silentMode: Boolean((ringtonePref as Record<string, unknown> | null)?.silent_mode),
      },
    });
  }

  // 2. GET OR CREATE 1-TO-1 DM (Deduplicated via dm_pair_key)
  if (path === '/api/staff/connect/v2/dm' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { peerUserId?: string };
    const peerUserId = String(b.peerUserId ?? '').trim();
    if (!peerUserId || peerUserId === staff.id) {
      return json({ error: 'Valid peerUserId is required.' }, 400);
    }
    const { data: peer } = await sb
      .from('users')
      .select('id, full_name, role, is_active')
      .eq('id', peerUserId)
      .in('role', ['admin', 'staff'])
      .maybeSingle();
    if (!peer || (peer as { is_active?: boolean }).is_active === false) {
      return json({ error: 'Target staff member is inactive or not found.' }, 404);
    }
    const pairKey = [staff.id, peerUserId].sort().join(':');
    const { data: existing } = await sb
      .from('connect_conversations')
      .select('*')
      .eq('dm_pair_key', pairKey)
      .maybeSingle();
    if (existing) {
      return json({ conversation: existing, created: false });
    }
    const convId = `dm_${crypto.randomUUID().slice(0, 12)}`;
    const { data: created, error } = await sb
      .from('connect_conversations')
      .insert({
        id: convId,
        type: 'dm',
        dm_pair_key: pairKey,
        created_by: staff.id,
        last_message_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    await sb.from('connect_conversation_members').insert([
      { conversation_id: convId, user_id: staff.id, role: 'member' },
      { conversation_id: convId, user_id: peerUserId, role: 'member' },
    ]);
    return json({ conversation: created, created: true }, 201);
  }

  // 3. CREATE / MANAGE GROUP
  if (path === '/api/staff/connect/v2/groups' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      title?: string;
      description?: string;
      department?: string;
      memberIds?: string[];
      adminOnlyPost?: boolean;
    };
    const title = String(b.title ?? '').trim();
    if (title.length < 2) return json({ error: 'Group name must be at least 2 characters.' }, 400);
    const convId = `grp_${crypto.randomUUID().slice(0, 12)}`;
    const { data: created, error } = await sb
      .from('connect_conversations')
      .insert({
        id: convId,
        type: 'group',
        title,
        description: b.description ? String(b.description).trim() : null,
        department: b.department ? String(b.department).trim() : null,
        admin_only_post: Boolean(b.adminOnlyPost),
        is_official: false,
        created_by: staff.id,
        last_message_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    const uniqueMembers = Array.from(new Set([staff.id, ...(b.memberIds ?? [])]));
    await sb.from('connect_conversation_members').insert(
      uniqueMembers.map((uid) => ({
        conversation_id: convId,
        user_id: uid,
        role: uid === staff.id ? 'owner' : 'member',
      }))
    );
    await logSecurityEvent(sb, staff.id, 'group.created', 'connect_conversation', convId, { title, memberCount: uniqueMembers.length });
    return json({ conversation: created }, 201);
  }

  if (path.startsWith('/api/staff/connect/v2/groups/') && method === 'PATCH') {
    const convId = decodeURIComponent(path.replace('/api/staff/connect/v2/groups/', '').trim());
    const memCheck = await requireMembership(sb, convId, staff.id);
    if (!memCheck.ok) return memCheck.response;
    if (memCheck.memberRole !== 'owner' && memCheck.memberRole !== 'admin' && staff.role !== 'admin') {
      return json({ error: 'Only group admins can update group settings.' }, 403);
    }
    const b = (await request.json().catch(() => ({}))) as {
      title?: string;
      description?: string;
      adminOnlyPost?: boolean;
      addMemberIds?: string[];
      removeMemberIds?: string[];
      leaveGroup?: boolean;
    };
    if (b.leaveGroup) {
      await sb.from('connect_conversation_members').delete().eq('conversation_id', convId).eq('user_id', staff.id);
      return json({ ok: true, left: true });
    }
    const updates: Record<string, unknown> = { updated_at: nowIso };
    if (b.title !== undefined) updates.title = String(b.title).trim();
    if (b.description !== undefined) updates.description = String(b.description).trim();
    if (b.adminOnlyPost !== undefined) updates.admin_only_post = Boolean(b.adminOnlyPost);
    await sb.from('connect_conversations').update(updates).eq('id', convId);

    if (Array.isArray(b.addMemberIds) && b.addMemberIds.length > 0) {
      await sb.from('connect_conversation_members').upsert(
        b.addMemberIds.map((uid) => ({ conversation_id: convId, user_id: uid, role: 'member' })),
        { onConflict: 'conversation_id,user_id' }
      );
    }
    if (Array.isArray(b.removeMemberIds) && b.removeMemberIds.length > 0) {
      await sb.from('connect_conversation_members').delete().eq('conversation_id', convId).in('user_id', b.removeMemberIds);
    }
    return json({ ok: true });
  }

  // 4. MESSAGES: LIST (PAGINATED + DELIVERY RECEIPT ACK) & SEND
  if (path.startsWith('/api/staff/connect/v2/conversations/') && path.endsWith('/messages')) {
    const convId = decodeURIComponent(
      path.replace('/api/staff/connect/v2/conversations/', '').replace('/messages', '').trim()
    );
    const memCheck = await requireMembership(sb, convId, staff.id);
    if (!memCheck.ok) return memCheck.response;

    if (method === 'GET') {
      const limit = Math.min(80, Math.max(10, Number(url.searchParams.get('limit') ?? 40)));
      const before = url.searchParams.get('before')?.trim();
      let q = sb
        .from('connect_messages')
        .select('*')
        .eq('conversation_id', convId)
        .order('created_at', { ascending: false })
        .limit(limit);
      if (before) q = q.lt('created_at', before);
      const { data: rows, error } = await q;
      if (error) return json({ error: error.message }, 400);

      const list = ((rows ?? []) as Array<Record<string, unknown>>)
        .filter((m) => {
          const delFor = Array.isArray(m.deleted_for_json) ? (m.deleted_for_json as string[]) : [];
          return !delFor.includes(staff.id);
        })
        .reverse();

      const msgIds = list.map((m) => String(m.id));
      const incomingIds = list.filter((m) => String(m.sender_user_id) !== staff.id).map((m) => String(m.id));
      if (incomingIds.length > 0) {
        await sb.from('connect_message_receipts').upsert(
          incomingIds.map((message_id) => ({ message_id, user_id: staff.id, delivered_at: nowIso })),
          { onConflict: 'message_id,user_id', ignoreDuplicates: true }
        );
      }

      const [{ data: receiptsRaw }, { data: starredRaw }] = await Promise.all([
        msgIds.length > 0
          ? sb.from('connect_message_receipts').select('*').in('message_id', msgIds)
          : Promise.resolve({ data: [] }),
        msgIds.length > 0
          ? sb.from('connect_starred_messages').select('message_id').eq('user_id', staff.id).in('message_id', msgIds)
          : Promise.resolve({ data: [] }),
      ]);

      const receiptMap = new Map<string, Array<{ delivered_at?: string | null; read_at?: string | null }>>();
      for (const rec of (receiptsRaw ?? []) as Array<Record<string, unknown>>) {
        const mid = String(rec.message_id);
        const arr = receiptMap.get(mid) ?? [];
        arr.push({
          delivered_at: rec.delivered_at ? String(rec.delivered_at) : null,
          read_at: rec.read_at ? String(rec.read_at) : null,
        });
        receiptMap.set(mid, arr);
      }
      const starredSet = new Set(((starredRaw ?? []) as Array<{ message_id: string }>).map((s) => s.message_id));

      const messages = list.map((m) => {
        const mid = String(m.id);
        const recs = receiptMap.get(mid) ?? [];
        const hasRead = recs.some((r) => Boolean(r.read_at));
        const hasDelivered = recs.some((r) => Boolean(r.delivered_at));
        const deliveryStatus: 'sent' | 'delivered' | 'read' = hasRead
          ? 'read'
          : hasDelivered
            ? 'delivered'
            : 'sent';
        return {
          id: mid,
          conversationId: convId,
          senderUserId: String(m.sender_user_id),
          senderName: String(m.sender_name),
          senderRole: String(m.sender_role),
          messageType: String(m.message_type),
          bodyText: m.is_deleted ? 'This message was deleted.' : String(m.body_text ?? ''),
          replyToId: m.reply_to_id ? String(m.reply_to_id) : null,
          forwardedFromId: m.forwarded_from_id ? String(m.forwarded_from_id) : null,
          attachments: m.is_deleted ? [] : (Array.isArray(m.attachments_json) ? m.attachments_json : []),
          recordRef: m.is_deleted ? null : m.record_ref_json ?? null,
          reactions: m.reactions_json ?? {},
          mentions: Array.isArray(m.mentions_json) ? m.mentions_json : [],
          isPinned: Boolean(m.is_pinned),
          isEdited: Boolean(m.is_edited),
          isDeleted: Boolean(m.is_deleted),
          isStarred: starredSet.has(mid),
          deliveryStatus,
          createdAt: String(m.created_at),
          updatedAt: String(m.updated_at),
        };
      });

      return json({ messages });
    }

    if (method === 'POST') {
      if (
        Boolean(memCheck.conv.admin_only_post) &&
        memCheck.memberRole !== 'owner' &&
        memCheck.memberRole !== 'admin' &&
        staff.role !== 'admin'
      ) {
        return json({ error: 'Only group admins can post in this channel.' }, 403);
      }

      const b = (await request.json().catch(() => ({}))) as {
        clientMsgId?: string;
        messageType?: string;
        bodyText?: string;
        replyToId?: string | null;
        forwardedFromId?: string | null;
        mentions?: string[];
        recordRef?: Record<string, unknown> | null;
        attachments?: Array<{
          kind: 'image' | 'video' | 'document' | 'voice_note';
          fileName: string;
          mimeType: string;
          dataBase64: string;
          durationSec?: number;
        }>;
      };

      const clientMsgId = b.clientMsgId ? String(b.clientMsgId).trim() : null;
      if (clientMsgId) {
        const { data: dup } = await sb
          .from('connect_messages')
          .select('*')
          .eq('sender_user_id', staff.id)
          .eq('client_msg_id', clientMsgId)
          .maybeSingle();
        if (dup) return json({ message: dup, deduplicated: true });
      }

      const uploadedAttachments: Array<Record<string, unknown>> = [];
      for (const att of b.attachments ?? []) {
        const mimeType = String(att.mimeType || 'application/octet-stream').toLowerCase();
        if (!ALLOWED_DOC_MIMES.has(mimeType) && !mimeType.startsWith('image/') && !mimeType.startsWith('audio/') && !mimeType.startsWith('video/')) {
          return json({ error: `Unsupported file type: ${mimeType}` }, 400);
        }
        const rawB64 = String(att.dataBase64 || '').replace(/^data:[^;]+;base64,/, '');
        const bytes = Buffer.from(rawB64, 'base64');
        if (bytes.byteLength === 0 || bytes.byteLength > MAX_ATTACHMENT_BYTES) {
          return json({ error: `Attachment size must be between 1 byte and 15 MB.` }, 400);
        }
        const mediaId = `med_${crypto.randomUUID().slice(0, 12)}`;
        const key = `staff-connect/${mediaId}`;
        if (r2Bucket) {
          await r2Bucket.put(key, bytes, { httpMetadata: { contentType: mimeType } });
        } else {
          await sb.storage.from('ckc-private-docs').upload(key, bytes, { contentType: mimeType, upsert: true });
        }
        uploadedAttachments.push({
          id: mediaId,
          kind: att.kind,
          fileName: String(att.fileName || 'file').slice(0, 120),
          mimeType,
          sizeBytes: bytes.byteLength,
          durationSec: att.durationSec ?? null,
          mediaPath: `/api/staff/connect/media/${mediaId}`,
        });
      }

      const bodyText = String(b.bodyText ?? '').trim();
      if (!bodyText && uploadedAttachments.length === 0 && !b.recordRef) {
        return json({ error: 'Message content, attachment, or CKC record is required.' }, 400);
      }

      const msgType = b.messageType || (uploadedAttachments[0]?.kind ? String(uploadedAttachments[0].kind) : b.recordRef ? 'record_share' : 'text');
      const msgId = `cmsg_${crypto.randomUUID().slice(0, 12)}`;
      const { data: inserted, error } = await sb
        .from('connect_messages')
        .insert({
          id: msgId,
          conversation_id: convId,
          sender_user_id: staff.id,
          sender_name: staff.fullName,
          sender_role: staff.role,
          message_type: msgType,
          body_text: bodyText,
          reply_to_id: b.replyToId ?? null,
          forwarded_from_id: b.forwardedFromId ?? null,
          attachments_json: uploadedAttachments,
          record_ref_json: b.recordRef ?? null,
          mentions_json: Array.isArray(b.mentions) ? b.mentions : [],
          client_msg_id: clientMsgId,
          created_at: nowIso,
          updated_at: nowIso,
        })
        .select('*')
        .single();
      if (error) return json({ error: error.message }, 400);

      await sb.from('connect_conversations').update({ last_message_at: nowIso, updated_at: nowIso }).eq('id', convId);
      await sb
        .from('connect_conversation_members')
        .update({ last_read_at: nowIso })
        .eq('conversation_id', convId)
        .eq('user_id', staff.id);

      return json({
        message: {
          id: msgId,
          conversationId: convId,
          senderUserId: staff.id,
          senderName: staff.fullName,
          senderRole: staff.role,
          messageType: msgType,
          bodyText,
          replyToId: b.replyToId ?? null,
          forwardedFromId: b.forwardedFromId ?? null,
          attachments: uploadedAttachments,
          recordRef: b.recordRef ?? null,
          reactions: {},
          mentions: Array.isArray(b.mentions) ? b.mentions : [],
          isPinned: false,
          isEdited: false,
          isDeleted: false,
          isStarred: false,
          deliveryStatus: 'sent',
          createdAt: nowIso,
          updatedAt: nowIso,
          raw: inserted,
        },
      }, 201);
    }
  }

  // 5. MARK CONVERSATION READ (Real Double-Blue-Tick Receipts)
  if (path.startsWith('/api/staff/connect/v2/conversations/') && path.endsWith('/read') && method === 'POST') {
    const convId = decodeURIComponent(
      path.replace('/api/staff/connect/v2/conversations/', '').replace('/read', '').trim()
    );
    const memCheck = await requireMembership(sb, convId, staff.id);
    if (!memCheck.ok) return memCheck.response;

    await sb
      .from('connect_conversation_members')
      .update({ last_read_at: nowIso })
      .eq('conversation_id', convId)
      .eq('user_id', staff.id);

    const { data: pres } = await sb
      .from('connect_user_presence')
      .select('show_read_receipts')
      .eq('user_id', staff.id)
      .maybeSingle();
    if ((pres as { show_read_receipts?: boolean } | null)?.show_read_receipts !== false) {
      const { data: unreadMsgs } = await sb
        .from('connect_messages')
        .select('id')
        .eq('conversation_id', convId)
        .neq('sender_user_id', staff.id)
        .order('created_at', { ascending: false })
        .limit(50);
      const ids = ((unreadMsgs ?? []) as Array<{ id: string }>).map((r) => r.id);
      if (ids.length > 0) {
        await sb.from('connect_message_receipts').upsert(
          ids.map((message_id) => ({
            message_id,
            user_id: staff.id,
            delivered_at: nowIso,
            read_at: nowIso,
          })),
          { onConflict: 'message_id,user_id' }
        );
      }
    }
    return json({ ok: true });
  }

  // 6. MESSAGE ACTIONS (Edit, React, Pin, Star, Delete for Me, Delete for Everyone)
  if (path.startsWith('/api/staff/connect/v2/messages/') && method === 'PATCH') {
    const msgId = decodeURIComponent(path.replace('/api/staff/connect/v2/messages/', '').trim());
    const { data: msg } = await sb.from('connect_messages').select('*').eq('id', msgId).maybeSingle();
    if (!msg) return json({ error: 'Message not found.' }, 404);
    const m = msg as Record<string, unknown>;
    const memCheck = await requireMembership(sb, String(m.conversation_id), staff.id);
    if (!memCheck.ok) return memCheck.response;

    const b = (await request.json().catch(() => ({}))) as {
      action?: 'edit' | 'react' | 'pin' | 'star' | 'delete_for_me' | 'delete_for_everyone';
      bodyText?: string;
      emoji?: string;
    };

    if (b.action === 'star') {
      const { data: existingStar } = await sb
        .from('connect_starred_messages')
        .select('message_id')
        .eq('user_id', staff.id)
        .eq('message_id', msgId)
        .maybeSingle();
      if (existingStar) {
        await sb.from('connect_starred_messages').delete().eq('user_id', staff.id).eq('message_id', msgId);
        return json({ ok: true, isStarred: false });
      }
      await sb.from('connect_starred_messages').insert({ user_id: staff.id, message_id: msgId });
      return json({ ok: true, isStarred: true });
    }

    if (b.action === 'delete_for_me') {
      const cur = Array.isArray(m.deleted_for_json) ? (m.deleted_for_json as string[]) : [];
      if (!cur.includes(staff.id)) cur.push(staff.id);
      await sb.from('connect_messages').update({ deleted_for_json: cur }).eq('id', msgId);
      return json({ ok: true });
    }

    if (b.action === 'delete_for_everyone') {
      if (String(m.sender_user_id) !== staff.id && staff.role !== 'admin') {
        return json({ error: 'Only the sender or an admin can delete for everyone.' }, 403);
      }
      await sb
        .from('connect_messages')
        .update({ is_deleted: true, body_text: 'This message was deleted.', attachments_json: [], updated_at: nowIso })
        .eq('id', msgId);
      return json({ ok: true });
    }

    if (b.action === 'edit') {
      if (String(m.sender_user_id) !== staff.id) return json({ error: 'Only sender can edit.' }, 403);
      const nextText = String(b.bodyText ?? '').trim();
      if (!nextText) return json({ error: 'Updated text required.' }, 400);
      await sb.from('connect_messages').update({ body_text: nextText, is_edited: true, updated_at: nowIso }).eq('id', msgId);
      return json({ ok: true, bodyText: nextText });
    }

    if (b.action === 'pin') {
      const nextPin = !Boolean(m.is_pinned);
      await sb.from('connect_messages').update({ is_pinned: nextPin, updated_at: nowIso }).eq('id', msgId);
      return json({ ok: true, isPinned: nextPin });
    }

    if (b.action === 'react' && b.emoji) {
      const reactions = (m.reactions_json && typeof m.reactions_json === 'object'
        ? { ...(m.reactions_json as Record<string, string[]>) }
        : {}) as Record<string, string[]>;
      const list = Array.isArray(reactions[b.emoji]) ? [...reactions[b.emoji]] : [];
      const idx = list.indexOf(staff.id);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(staff.id);
      if (list.length === 0) delete reactions[b.emoji];
      else reactions[b.emoji] = list;
      await sb.from('connect_messages').update({ reactions_json: reactions, updated_at: nowIso }).eq('id', msgId);
      return json({ ok: true, reactions });
    }

    return json({ error: 'Invalid action.' }, 400);
  }

  // 7. CONVERSATION PREFERENCES (Pin / Archive / Mute / Draft)
  if (path.startsWith('/api/staff/connect/v2/conversations/') && path.endsWith('/preferences') && method === 'PATCH') {
    const convId = decodeURIComponent(
      path.replace('/api/staff/connect/v2/conversations/', '').replace('/preferences', '').trim()
    );
    const memCheck = await requireMembership(sb, convId, staff.id);
    if (!memCheck.ok) return memCheck.response;
    const b = (await request.json().catch(() => ({}))) as {
      isPinned?: boolean;
      isArchived?: boolean;
      isMuted?: boolean;
      draftText?: string;
    };
    const { data: cur } = await sb
      .from('connect_conversation_preferences')
      .select('*')
      .eq('user_id', staff.id)
      .eq('conversation_id', convId)
      .maybeSingle();
    const prev = (cur as Record<string, unknown> | null) ?? {};
    await sb.from('connect_conversation_preferences').upsert(
      {
        user_id: staff.id,
        conversation_id: convId,
        is_pinned: b.isPinned !== undefined ? Boolean(b.isPinned) : Boolean(prev.is_pinned),
        is_archived: b.isArchived !== undefined ? Boolean(b.isArchived) : Boolean(prev.is_archived),
        is_muted: b.isMuted !== undefined ? Boolean(b.isMuted) : Boolean(prev.is_muted),
        draft_text: b.draftText !== undefined ? String(b.draftText) : String(prev.draft_text ?? ''),
        updated_at: nowIso,
      },
      { onConflict: 'user_id,conversation_id' }
    );
    return json({ ok: true });
  }

  // 8. CKC RECORDS SEARCH (Permission-Gated Sharing)
  if (path === '/api/staff/connect/v2/records/search' && method === 'GET') {
    const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
    const canPlayers = staff.role === 'admin' || staff.panelPermissions.includes('players');
    const canRegs = staff.role === 'admin' || staff.panelPermissions.includes('registrations');
    const canTourneys = staff.role === 'admin' || staff.panelPermissions.includes('tournaments');
    const records: Array<Record<string, unknown>> = [];

    if (canPlayers) {
      const { data: players } = await sb
        .from('users')
        .select('id, full_name, ckc_player_id, district, state')
        .order('created_at', { ascending: false })
        .limit(15);
      for (const p of (players ?? []) as Array<Record<string, unknown>>) {
        const label = `${String(p.full_name ?? '')} (${String(p.ckc_player_id ?? 'Pending')})`;
        if (!q || label.toLowerCase().includes(q)) {
          records.push({
            recordType: 'player',
            recordId: String(p.id),
            title: String(p.full_name ?? 'Player'),
            subtitle: `CKC ID: ${String(p.ckc_player_id ?? '—')} • ${String(p.district ?? '')}`,
            targetRoute: '/(staff)/players',
          });
        }
      }
    }

    if (canRegs) {
      const { data: regs } = await sb
        .from('tournament_registrations')
        .select('id, player_name, category_name, payment_status, entry_fee_inr')
        .order('created_at', { ascending: false })
        .limit(15);
      for (const r of (regs ?? []) as Array<Record<string, unknown>>) {
        const label = `${String(r.player_name ?? '')} ${String(r.category_name ?? '')}`;
        if (!q || label.toLowerCase().includes(q)) {
          records.push({
            recordType: 'registration',
            recordId: String(r.id),
            title: `${String(r.player_name ?? '')} — ${String(r.category_name ?? '')}`,
            subtitle: `₹${Number(r.entry_fee_inr ?? 0)} • ${String(r.payment_status ?? '')}`,
            targetRoute: '/(staff)/registrations',
          });
        }
      }
    }

    if (canTourneys) {
      const { data: tourneys } = await sb
        .from('tournaments')
        .select('id, title, venue, start_date_label')
        .order('created_at', { ascending: false })
        .limit(10);
      for (const t of (tourneys ?? []) as Array<Record<string, unknown>>) {
        if (!q || String(t.title ?? '').toLowerCase().includes(q)) {
          records.push({
            recordType: 'tournament',
            recordId: String(t.id),
            title: String(t.title ?? 'Tournament'),
            subtitle: `${String(t.start_date_label ?? '')} • ${String(t.venue ?? '')}`,
            targetRoute: `/tournament/${String(t.id)}`,
          });
        }
      }
    }

    return json({ records: records.slice(0, 25) });
  }

  // 9. WEBRTC CALLING: INITIATE, SIGNAL, POLL SIGNALS, HISTORY DELETE
  if (path === '/api/staff/connect/v2/calls/initiate' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      conversationId?: string;
      calleeUserIds?: string[];
      callType?: 'audio' | 'video';
      isGroup?: boolean;
    };
    const callType = b.callType === 'video' ? 'video' : 'audio';
    const calleeIds = Array.from(new Set((b.calleeUserIds ?? []).filter((id) => id && id !== staff.id)));
    if (calleeIds.length === 0) return json({ error: 'At least one recipient is required.' }, 400);

    const { data: callees } = await sb
      .from('users')
      .select('id, full_name, role, is_active')
      .in('id', calleeIds)
      .in('role', ['admin', 'staff']);
    const validCallees = ((callees ?? []) as Array<Record<string, unknown>>).filter((u) => u.is_active !== false);
    if (validCallees.length === 0) {
      return json({ error: 'Recipient staff account is inactive or unavailable.' }, 404);
    }

    const callId = `ccall_${crypto.randomUUID().slice(0, 12)}`;
    const timeoutAt = new Date(Date.now() + CALL_TIMEOUT_MS).toISOString();
    const participants = [
      { userId: staff.id, name: staff.fullName, role: staff.role, status: 'connected' },
      ...validCallees.map((u) => ({
        userId: String(u.id),
        name: String(u.full_name ?? 'Staff'),
        role: String(u.role ?? 'staff'),
        status: 'ringing',
      })),
    ];
    const iceServers = getIceServers();
    const { data: session, error } = await sb
      .from('connect_call_sessions')
      .insert({
        id: callId,
        conversation_id: b.conversationId ?? null,
        caller_user_id: staff.id,
        caller_name: staff.fullName,
        call_type: callType,
        is_group: Boolean(b.isGroup || validCallees.length > 1),
        status: 'initiated',
        ice_servers_json: iceServers,
        participants_json: participants,
        started_at: nowIso,
        timeout_at: timeoutAt,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    // Per-user independent call history entries
    const historyRows = [
      {
        id: `ch_${crypto.randomUUID().slice(0, 12)}`,
        call_id: callId,
        user_id: staff.id,
        peer_user_id: String(validCallees[0].id),
        peer_name: validCallees.length > 1 ? `${String(validCallees[0].full_name)} +${validCallees.length - 1}` : String(validCallees[0].full_name),
        conversation_id: b.conversationId ?? null,
        direction: 'outgoing',
        call_type: callType,
        is_group: Boolean(b.isGroup || validCallees.length > 1),
        status: 'initiated',
      },
      ...validCallees.map((u) => ({
        id: `ch_${crypto.randomUUID().slice(0, 12)}`,
        call_id: callId,
        user_id: String(u.id),
        peer_user_id: staff.id,
        peer_name: staff.fullName,
        conversation_id: b.conversationId ?? null,
        direction: 'incoming',
        call_type: callType,
        is_group: Boolean(b.isGroup || validCallees.length > 1),
        status: 'initiated',
      })),
    ];
    await sb.from('connect_call_history').insert(historyRows);
    await logSecurityEvent(sb, staff.id, 'call.initiated', 'connect_call_session', callId, { callType, calleeCount: validCallees.length });
    return json({ call: session, iceServers }, 201);
  }

  if (path.startsWith('/api/staff/connect/v2/calls/') && path.endsWith('/signal') && method === 'POST') {
    const callId = decodeURIComponent(
      path.replace('/api/staff/connect/v2/calls/', '').replace('/signal', '').trim()
    );
    const { data: call } = await sb.from('connect_call_sessions').select('*').eq('id', callId).maybeSingle();
    if (!call) return json({ error: 'Call session not found.' }, 404);
    const c = call as Record<string, unknown>;
    const b = (await request.json().catch(() => ({}))) as {
      signalType?: 'offer' | 'answer' | 'ice' | 'ringing_ack' | 'state';
      toUserId?: string;
      status?: string;
      payload?: Record<string, unknown>;
    };
    const signalType = b.signalType ?? 'state';

    if (signalType === 'ringing_ack') {
      await sb.from('connect_call_sessions').update({ status: 'ringing' }).eq('id', callId).eq('status', 'initiated');
      await sb.from('connect_call_history').update({ status: 'ringing' }).eq('call_id', callId);
    } else if (signalType === 'state' && b.status) {
      const nextStatus = String(b.status);
      const updates: Record<string, unknown> = { status: nextStatus };
      if (nextStatus === 'accepted' || nextStatus === 'connected') {
        if (!c.answered_at) updates.answered_at = nowIso;
      }
      if (['ended', 'declined', 'cancelled', 'missed', 'busy', 'failed'].includes(nextStatus)) {
        updates.ended_at = nowIso;
        const ansMs = c.answered_at ? Date.parse(String(c.answered_at)) : 0;
        const dur = ansMs ? Math.max(0, Math.round((Date.now() - ansMs) / 1000)) : 0;
        updates.duration_sec = dur;
        await sb.from('connect_call_history').update({ status: nextStatus, duration_sec: dur }).eq('call_id', callId);
      } else {
        await sb.from('connect_call_history').update({ status: nextStatus }).eq('call_id', callId);
      }
      await sb.from('connect_call_sessions').update(updates).eq('id', callId);
    }

    await sb.from('connect_call_signals').insert({
      call_id: callId,
      from_user_id: staff.id,
      to_user_id: b.toUserId ?? null,
      signal_type: signalType,
      payload_json: b.payload ?? { status: b.status ?? null },
    });
    return json({ ok: true });
  }

  if (path.startsWith('/api/staff/connect/v2/calls/') && path.endsWith('/signals') && method === 'GET') {
    const callId = decodeURIComponent(
      path.replace('/api/staff/connect/v2/calls/', '').replace('/signals', '').trim()
    );
    const sinceId = Number(url.searchParams.get('sinceId') ?? 0);
    const [{ data: call }, { data: sigs }] = await Promise.all([
      sb.from('connect_call_sessions').select('*').eq('id', callId).maybeSingle(),
      sb
        .from('connect_call_signals')
        .select('*')
        .eq('call_id', callId)
        .gt('id', sinceId)
        .neq('from_user_id', staff.id)
        .order('id', { ascending: true })
        .limit(50),
    ]);
    return json({ call, signals: sigs ?? [] });
  }

  if (path.startsWith('/api/staff/connect/v2/calls/history/') && method === 'DELETE') {
    const histId = decodeURIComponent(path.replace('/api/staff/connect/v2/calls/history/', '').trim());
    await sb
      .from('connect_call_history')
      .update({ hidden_by_user: true })
      .eq('id', histId)
      .eq('user_id', staff.id);
    return json({ ok: true });
  }

  // 10. PREFERENCES (Privacy + Ringtone) & DEVICE TOKEN
  if (path === '/api/staff/connect/v2/preferences' && method === 'PATCH') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    await sb.from('connect_user_presence').upsert(
      {
        user_id: staff.id,
        show_online_status: b.showOnlineStatus !== undefined ? Boolean(b.showOnlineStatus) : true,
        show_last_seen: b.showLastSeen !== undefined ? Boolean(b.showLastSeen) : true,
        show_read_receipts: b.showReadReceipts !== undefined ? Boolean(b.showReadReceipts) : true,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );
    await sb.from('connect_ringtone_preferences').upsert(
      {
        user_id: staff.id,
        voice_ringtone: String(b.voiceRingtone ?? 'ckc_royal_chime'),
        video_ringtone: String(b.videoRingtone ?? 'ckc_grand_fanfare'),
        message_sound: String(b.messageSound ?? 'ckc_subtle_tap'),
        group_sound: String(b.groupSound ?? 'ckc_group_bell'),
        vibrate: b.vibrate !== undefined ? Boolean(b.vibrate) : true,
        silent_mode: Boolean(b.silentMode),
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );
    return json({ ok: true });
  }

  if (path === '/api/staff/connect/v2/device-token' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { deviceToken?: string; platform?: string };
    const token = String(b.deviceToken ?? '').trim();
    if (!token) return json({ error: 'deviceToken is required.' }, 400);
    await sb.from('connect_device_tokens').upsert(
      {
        id: `dt_${crypto.randomUUID().slice(0, 12)}`,
        user_id: staff.id,
        device_token: token,
        platform: String(b.platform ?? 'android'),
        updated_at: nowIso,
      },
      { onConflict: 'user_id,device_token' }
    );
    return json({ ok: true });
  }

  return null;
}
