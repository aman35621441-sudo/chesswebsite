import crypto from 'node:crypto';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  decodeTournamentImage,
  tournamentImagePaths,
  tournamentMediaFields,
  uploadTournamentImages,
} from '../server/services/tournamentMedia';
import { DEFAULT_SITE_CMS_CONFIG } from '../src/data/cmsDefaults';
import { DEFAULT_BLOG_ARTICLES } from '../src/data/blogDefaults';
import type { BlogArticle } from '../src/types/ckc';
import {
  computeCategoryStandings,
  generateRoundPairings,
  resultToPoints,
  type EnginePairingInput,
  type PairingFormat,
  type PairingResult,
} from '../src/lib/tournamentEngine';
import { sendZohoSmtpWorker, type WorkerSmtpConfig } from './smtp';
import { lichessFetch, lichessJson } from './lichess';
import {
  handleAdminAppControlApi,
  handleAdminAppReleaseApi,
  type R2BucketLike,
} from './appReleases';
import { handleAdminPushApi } from './pushNotifications';
import { handleArbiterAndSeatingApi } from './arbiterAndSeating';

export interface WorkerAuthUser {
  sub: string;
  email: string;
  role: string;
  panelPermissions?: string[];
  ckcPlayerId?: string;
}

export interface AdminContext {
  request: Request;
  path: string;
  method: string;
  url: URL;
  sb: SupabaseClient;
  smtp: WorkerSmtpConfig;
  auth: WorkerAuthUser;
  lichessToken?: string;
  r2Bucket?: R2BucketLike;
  r2PublicBaseUrl?: string;
  hashPassword: (pw: string) => string;
  verifyPassword: (pw: string, hash: string) => boolean;
  signPrivateMediaToken?: (userId: string, kind: 'player_photo' | 'aadhaar_photo', ttlSeconds?: number) => string;
  verifyToken: (token: string) => { email: string; purpose: string } | null;
  sanitizeUser: (row: Record<string, unknown>) => Record<string, unknown>;
  allocateCkcId: (sb: SupabaseClient, year?: number) => Promise<string>;
}

const ALL_PERMISSIONS = [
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

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function parseJsonArray<T = string>(raw: unknown): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string' || !raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function hasPanelAccess(auth: WorkerAuthUser, requiredPerm?: string): boolean {
  if (auth.role === 'admin') return true;
  const perms = auth.panelPermissions ?? [];
  if (!requiredPerm) return auth.role !== 'player' || perms.length > 0;
  return perms.includes(requiredPerm);
}

async function writeAudit(
  sb: SupabaseClient,
  auth: WorkerAuthUser,
  action: string,
  entityType: string,
  entityId: string | null,
  summary: string
) {
  await sb
    .from('audit_logs')
    .insert({
      id: `aud_${crypto.randomUUID()}`,
      actor_user_id: auth.sub,
      actor_name: auth.email,
      actor_role: auth.role,
      action,
      entity_type: entityType,
      entity_id: entityId,
      summary,
      created_at: new Date().toISOString(),
    })
    .then(() => undefined, () => undefined);
}

async function getSettingJson<T>(sb: SupabaseClient, key: string, fallback: T): Promise<T> {
  const { data } = await sb
    .from('site_settings')
    .select('published_config, draft_config')
    .eq('id', key)
    .maybeSingle();
  const row = data as { published_config?: unknown; draft_config?: unknown } | null;
  const raw = row?.published_config ?? row?.draft_config;
  if (!raw) return fallback;
  const parsed = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
  if (!parsed) return fallback;
  if (Array.isArray(fallback)) {
    return (Array.isArray(parsed) ? parsed : fallback) as T;
  }
  if (typeof parsed === 'object') {
    return { ...fallback, ...(parsed as Record<string, unknown>) } as T;
  }
  return fallback;
}

async function setSettingJson(sb: SupabaseClient, key: string, value: unknown) {
  const { error } = await sb.from('site_settings').upsert(
    {
      id: key,
      draft_config: value,
      published_config: value,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    throw new Error(`Failed to save setting "${key}": ${error.message}`);
  }
}

export async function handleAdminApi(ctx: AdminContext): Promise<Response> {
  const { request, path, method, url, sb, smtp, auth } = ctx;

  if (!hasPanelAccess(auth)) {
    return json({ error: 'Admin or staff panel permission required.' }, 403);
  }

  const appRelRes = await handleAdminAppReleaseApi({
    request,
    path,
    method,
    url,
    sb,
    auth,
    r2Bucket: ctx.r2Bucket,
    r2PublicBaseUrl: ctx.r2PublicBaseUrl,
  });
  if (appRelRes) return appRelRes;

  const appCtrlRes = await handleAdminAppControlApi({ request, path, method, sb, auth });
  if (appCtrlRes) return appCtrlRes;

  const pushAdminRes = await handleAdminPushApi({ request, path, method, sb, auth });
  if (pushAdminRes) return pushAdminRes;

  const arbiterRes = await handleArbiterAndSeatingApi({ request, path, method, url, sb, auth });
  if (arbiterRes) return arbiterRes;

  // 1. OVERVIEW
  if (path === '/api/admin/overview' && method === 'GET') {
    const [usersRes, regsRes, toursRes, expRes, incRes, inqRes, waitRes, logsRes] =
      await Promise.all([
        sb.from('users').select('id, full_name, username, email, phone, ckc_player_id, role, district, state, player_id_status, is_active, created_at').order('created_at', { ascending: false }),
        sb.from('tournament_registrations').select('id, tournament_id, category_id, category_name, player_name, email, ckc_player_id, entry_fee_inr, preferred_gateway, order_id, payment_id, payment_status, registration_status, attendance_status, created_at').order('created_at', { ascending: false }),
        sb.from('tournaments').select('id, title, status, is_archived').eq('is_archived', false),
        sb.from('expenses').select('id, amount_inr'),
        sb.from('finance_income').select('id, amount_inr'),
        sb.from('inquiries').select('id, name, email, category, message, status, created_at').order('created_at', { ascending: false }).limit(50),
        sb.from('academy_waitlist').select('id').order('created_at', { ascending: false }),
        sb.from('audit_logs').select('id, actor_user_id, actor_username, actor_name, actor_role, action, entity_type, entity_id, summary, created_at').order('created_at', { ascending: false }).limit(20),
      ]);

    const users = (usersRes.data ?? []) as Array<Record<string, unknown>>;
    const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;
    const tours = (toursRes.data ?? []) as Array<Record<string, unknown>>;
    const expenses = (expRes.data ?? []) as Array<Record<string, unknown>>;
    const incomes = (incRes.data ?? []) as Array<Record<string, unknown>>;
    const inquiries = (inqRes.data ?? []) as Array<Record<string, unknown>>;
    const waitlist = (waitRes.data ?? []) as Array<Record<string, unknown>>;
    const logs = (logsRes.data ?? []) as Array<Record<string, unknown>>;

    const playersOnly = users.filter((u) => u.role === 'player');
    const confirmed = regs.filter((r) => r.payment_status === 'paid_verified');
    const pending = regs.filter((r) => r.payment_status === 'pending_payment');
    const verifiedRegInr = confirmed.reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const otherIncomeInr = incomes.reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const verifiedRevenueInr = verifiedRegInr + otherIncomeInr;
    const pendingRevenueInr = pending.reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const totalExpensesInr = expenses.reduce((s, e) => s + Number(e.amount_inr ?? 0), 0);

    const catMap = new Map<
      string,
      {
        categoryId: string;
        categoryName: string;
        total: number;
        confirmed: number;
        pending: number;
        collectedInr: number;
        expectedInr: number;
      }
    >();
    for (const r of regs) {
      const cid = String(r.category_id ?? 'open');
      const cur = catMap.get(cid) ?? {
        categoryId: cid,
        categoryName: String(r.category_name ?? cid),
        total: 0,
        confirmed: 0,
        pending: 0,
        collectedInr: 0,
        expectedInr: 0,
      };
      const fee = Number(r.entry_fee_inr ?? 0);
      cur.total += 1;
      cur.expectedInr += fee;
      if (r.payment_status === 'paid_verified') {
        cur.confirmed += 1;
        cur.collectedInr += fee;
      } else if (r.payment_status === 'pending_payment') {
        cur.pending += 1;
      }
      catMap.set(cid, cur);
    }

    const canFinance = hasPanelAccess(auth, 'finance') || hasPanelAccess(auth, 'reports');
    const canRegs = hasPanelAccess(auth, 'registrations') || canFinance;
    const canPlayers = hasPanelAccess(auth, 'players');
    const canInquiries = hasPanelAccess(auth, 'inquiries') || hasPanelAccess(auth, 'marketing');
    const canAudit = hasPanelAccess(auth, 'audit_logs');

    return json({
      viewerRole: auth.role,
      viewerPermissions: auth.role === 'admin' ? ALL_PERMISSIONS : (auth.panelPermissions ?? []),
      storageEngine: 'supabase_postgres',
      metrics: {
        totalRegisteredPlayers: playersOnly.length,
        totalWebsiteUsers: users.length,
        totalTournamentRegistrations: regs.length,
        confirmedRegistrations: confirmed.length,
        pendingRegistrations: pending.length,
        pendingRevenueInr: canFinance ? pendingRevenueInr : 0,
        verifiedRevenueInr: canFinance ? verifiedRevenueInr : 0,
        totalExpensesInr: canFinance ? totalExpensesInr : 0,
        netBalanceInr: canFinance ? verifiedRevenueInr - totalExpensesInr : 0,
        upcomingTournamentsCount: tours.filter((t) =>
          ['upcoming', 'registration_open', 'ongoing'].includes(String(t.status))
        ).length,
        activeCoursesCount: 1,
        totalInquiries: inquiries.length,
        totalWaitlist: waitlist.length,
        totalPlayers: playersOnly.length,
        totalRegistrations: regs.length,
        checkedInCount: regs.filter((r) => r.attendance_status === 'present').length,
        totalRevenueInr: canFinance ? verifiedRevenueInr : 0,
        activeTournaments: tours.filter((t) =>
          ['upcoming', 'registration_open', 'ongoing'].includes(String(t.status))
        ).length,
      },
      recentRegistrations: canRegs
        ? regs.slice(0, 10).map((r) => ({
            ...r,
            playerName: String(r.player_name ?? 'Player'),
            categoryId: String(r.category_id ?? 'open'),
            categoryName: String(r.category_name ?? r.category_id ?? 'Open'),
            registrationStatus: String(r.registration_status ?? 'pending'),
            paymentStatus: String(r.payment_status ?? 'pending_payment'),
            entryFeeInr: Number(r.entry_fee_inr ?? 0),
            orderId: r.order_id ? String(r.order_id) : undefined,
            createdAtIso: String(r.created_at ?? ''),
          }))
        : [],
      recentInquiries: canInquiries ? inquiries.slice(0, 10) : [],
      recentlyRegisteredPlayers: canPlayers ? playersOnly.slice(0, 8).map(ctx.sanitizeUser) : [],
      recentTransactions: canFinance
        ? regs.slice(0, 10).map((r) => ({
            id: String(r.id ?? ''),
            registration_id: String(r.id ?? ''),
            tournament_id: r.tournament_id ? String(r.tournament_id) : undefined,
            player_name: String(r.player_name ?? 'Player'),
            player_email: r.email ? String(r.email) : undefined,
            category_name: String(r.category_name ?? r.category_id ?? 'Open'),
            gateway: String(r.preferred_gateway ?? 'offline'),
            order_id: String(r.order_id ?? ''),
            payment_id: r.payment_id ? String(r.payment_id) : null,
            amount_inr: Number(r.entry_fee_inr ?? 0),
            status: String(r.payment_status ?? 'pending_payment'),
            refund_status: r.refund_status ? String(r.refund_status) : 'none',
            verified_by_server: r.payment_status === 'paid_verified',
            created_at: String(r.created_at ?? ''),
          }))
        : [],
      recentAdminActivity: canAudit ? logs : [],
      registrationChart: [],
      categoryBreakdown: canRegs ? Array.from(catMap.values()) : [],
    });
  }

  // 2. PLAYERS
  if (path.startsWith('/api/admin/uploads/') && path.endsWith('/signed-url') && method === 'GET') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const parts = path.replace('/api/admin/uploads/', '').replace('/signed-url', '').split('/');
    const userId = decodeURIComponent(parts[0] ?? '');
    const kind = parts[1] ?? '';
    if (!userId || (kind !== 'player_photo' && kind !== 'aadhaar_photo')) {
      return json({ error: 'Invalid upload request.' }, 400);
    }
    if (!ctx.signPrivateMediaToken) {
      return json({ error: 'Signed media token generator unavailable.' }, 500);
    }
    const token = ctx.signPrivateMediaToken(userId, kind, 300);
    return json({
      signedUrl: `${url.origin}/api/media/private?token=${encodeURIComponent(token)}`,
      expiresInSeconds: 300,
    });
  }

  if (path.startsWith('/api/admin/uploads/') && method === 'GET') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const parts = path.replace('/api/admin/uploads/', '').split('/');
    const userId = decodeURIComponent(parts[0] ?? '');
    const kind = parts[1] ?? '';
    if (!userId || (kind !== 'player_photo' && kind !== 'aadhaar_photo')) {
      return json({ error: 'Invalid upload request.' }, 400);
    }
    const col = kind === 'player_photo' ? 'photo_path' : 'aadhaar_photo_path';
    const { data: user } = await sb.from('users').select(col).eq('id', userId).maybeSingle();
    const raw = user ? String((user as Record<string, unknown>)[col] ?? '') : '';
    if (!raw) return json({ error: 'Upload not found.' }, 404);
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return Response.redirect(raw, 302);
    }
    const dataMatch = raw.match(/^data:([^;]+);base64,(.+)$/);
    if (!dataMatch) {
      return json({ error: 'Image file unavailable for legacy upload.' }, 404);
    }
    const mime = dataMatch[1];
    const bytes = Buffer.from(dataMatch[2], 'base64');
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': mime,
        'Cache-Control': 'private, max-age=3600',
      },
    });
  }

  if (path === '/api/admin/players' && method === 'GET') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const q = url.searchParams.get('q')?.trim().toLowerCase() ?? '';
    const notRegTid = url.searchParams.get('notRegisteredInTournamentId')?.trim() ?? '';

    const [{ data }, { data: regData }, { data: photoIds }, { data: aadhaarIds }] = await Promise.all([
      sb
        .from('users')
        .select('id, ckc_player_id, full_name, first_name, last_name, father_name, mother_name, date_of_birth, aadhaar_masked, username, email, phone, city, district, state, address, agreed_to_club_terms, birth_year, role, panel_permissions, designation, department, player_id_status, is_active, show_on_website, photo_url, lichess_username, admin_notes, created_at')
        .eq('role', 'player')
        .order('created_at', { ascending: false }),
      sb
        .from('tournament_registrations')
        .select('user_id, email, tournament_id, payment_status, registration_status'),
      sb
        .from('users')
        .select('id')
        .eq('role', 'player')
        .not('photo_path', 'is', null),
      sb
        .from('users')
        .select('id')
        .eq('role', 'player')
        .not('aadhaar_photo_path', 'is', null),
    ]);
    const hasPhotoSet = new Set(((photoIds ?? []) as Array<{ id: string }>).map((x) => String(x.id)));
    const hasAadhaarSet = new Set(((aadhaarIds ?? []) as Array<{ id: string }>).map((x) => String(x.id)));

    const regToursByUser = new Map<string, Set<string>>();
    const regToursByEmail = new Map<string, Set<string>>();
    for (const r of (regData ?? []) as Array<Record<string, unknown>>) {
      if (
        r.payment_status === 'cancelled' ||
        r.payment_status === 'refunded' ||
        r.registration_status === 'cancelled' ||
        r.registration_status === 'rejected'
      ) {
        continue;
      }
      const tid = String(r.tournament_id ?? '');
      if (r.user_id) {
        const set = regToursByUser.get(String(r.user_id)) ?? new Set();
        set.add(tid);
        regToursByUser.set(String(r.user_id), set);
      }
      if (r.email) {
        const mail = String(r.email).toLowerCase();
        const set = regToursByEmail.get(mail) ?? new Set();
        set.add(tid);
        regToursByEmail.set(mail, set);
      }
    }

    const players = (data ?? [])
      .map((row) => {
        const u = row as Record<string, unknown>;
        const uid = String(u.id);
        const mail = String(u.email ?? '').toLowerCase();
        const tids = Array.from(
          new Set([
            ...(regToursByUser.get(uid) ?? []),
            ...(regToursByEmail.get(mail) ?? []),
          ])
        );
        const dob = u.date_of_birth ? String(u.date_of_birth) : '';
        const ageYears = dob
          ? (Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 3600 * 1000)
          : null;
        const isMinor = ageYears !== null && Number.isFinite(ageYears) && ageYears < 18;
        const sanitized = ctx.sanitizeUser(u);
        return {
          ...sanitized,
          photoUploaded: hasPhotoSet.has(uid),
          aadhaarUploaded: hasAadhaarSet.has(uid),
          registeredTournamentIds: tids,
          isMinor,
        };
      })
      .filter((p) => {
        if (notRegTid && (p.registeredTournamentIds as string[]).includes(notRegTid)) {
          return false;
        }
        if (!q) return true;
        return (
          String(p.fullName ?? '').toLowerCase().includes(q) ||
          String(p.email ?? '').toLowerCase().includes(q) ||
          String(p.phone ?? '').toLowerCase().includes(q) ||
          String(p.ckcPlayerId ?? '').toLowerCase().includes(q) ||
          String(p.district ?? '').toLowerCase().includes(q)
        );
      });

    return json({ players });
  }

  if (path === '/api/admin/players/contact-log' && method === 'POST') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as {
      playerId?: string;
      channel?: 'call' | 'whatsapp';
      tournamentId?: string;
      note?: string;
    };
    await writeAudit(
      sb,
      auth,
      `staff.player_${b.channel === 'whatsapp' ? 'whatsapp_invite' : 'phone_call'}`,
      'user',
      b.playerId ? String(b.playerId) : null,
      `Initiated ${b.channel ?? 'call'} outreach${b.tournamentId ? ` for ${b.tournamentId}` : ''}${b.note ? `: ${b.note.slice(0, 120)}` : ''}`
    );
    return json({ ok: true });
  }

  if (path === '/api/admin/players' && method === 'POST') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const firstName = String(b.firstName ?? '').trim();
    const lastName = String(b.lastName ?? '').trim();
    const email = String(b.email ?? '').trim().toLowerCase();
    const password = String(b.password ?? '');
    if (firstName.length < 2 || !lastName || !email || password.length < 8) {
      return json({ error: 'First name, last name, valid email, and 8+ char password are required.' }, 400);
    }
    const { data: ex } = await sb.from('users').select('id').eq('email', email).maybeSingle();
    if (ex) return json({ error: 'Email already exists.' }, 409);

    const ckcPlayerId = await ctx.allocateCkcId(sb, 2026);
    const nowIso = new Date().toISOString();
    const row = {
      id: `usr_${crypto.randomUUID()}`,
      username: null,
      full_name: `${firstName} ${lastName}`.trim(),
      first_name: firstName,
      last_name: lastName,
      father_name: b.fatherName ? String(b.fatherName).trim() : null,
      mother_name: b.motherName ? String(b.motherName).trim() : null,
      date_of_birth: b.dateOfBirth ? String(b.dateOfBirth).trim() : null,
      district: b.district ? String(b.district).trim() : null,
      state: b.state ? String(b.state).trim() : null,
      address: b.address ? String(b.address).trim() : null,
      photo_path: typeof b.playerPhotoDataUrl === 'string' && b.playerPhotoDataUrl.startsWith('data:') ? b.playerPhotoDataUrl : null,
      agreed_to_club_terms: true,
      agreed_at: nowIso,
      email,
      password_hash: ctx.hashPassword(password),
      phone: b.phone ? String(b.phone).trim() : null,
      city: b.district && b.state ? `${b.district}, ${b.state}` : null,
      role: 'player',
      panel_permissions: [],
      is_active: true,
      ckc_player_id: ckcPlayerId,
      created_at: nowIso,
    };
    const { error } = await sb.from('users').insert(row);
    if (error) return json({ error: error.message }, 400);

    await sendZohoSmtpWorker(smtp, {
      to: email,
      subject: `Welcome to Chess Knight Club — Your CKC Player ID: ${ckcPlayerId}`,
      text: `Dear ${row.full_name},\n\nAn administrator has created your Chess Knight Club profile.\nYour Permanent CKC Player ID: ${ckcPlayerId}\n\nhttps://chessknightclub.in`,
    }).catch(() => undefined);

    await writeAudit(sb, auth, 'player.create', 'user', row.id, `Added player ${row.full_name} (${ckcPlayerId}).`);
    return json({ player: ctx.sanitizeUser(row) }, 201);
  }

  if (path.startsWith('/api/admin/players/') && path.endsWith('/history') && method === 'GET') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/players/', '').replace('/history', ''));
    const { data: player } = await sb.from('users').select('*').eq('id', id).maybeSingle();
    if (!player) return json({ error: 'Player not found.' }, 404);
    const email = String((player as Record<string, unknown>).email);
    const [regs, wait] = await Promise.all([
      sb.from('tournament_registrations').select('*').or(`user_id.eq.${id},email.eq.${email}`),
      sb.from('academy_waitlist').select('*').eq('email', email),
    ]);
    const mappedPayments = (regs.data ?? []).map((r: Record<string, unknown>) => ({
      id: r.id,
      order_id: r.order_id,
      tournament_id: r.tournament_id,
      category_name: r.category_name ?? 'Open',
      amount_inr: Number(r.entry_fee_inr ?? 0),
      status: r.payment_status ?? 'pending_payment',
      gateway: String(r.preferred_gateway ?? 'razorpay'),
      created_at: r.created_at,
    }));
    return json({
      player: ctx.sanitizeUser(player as Record<string, unknown>),
      registrations: regs.data ?? [],
      transactions: mappedPayments,
      payments: mappedPayments,
      waitlist: wait.data ?? [],
      academyWaitlist: wait.data ?? [],
    });
  }

  if (path.startsWith('/api/admin/players/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'players')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/players/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (
      b.password !== undefined ||
      b.newPassword !== undefined ||
      b.currentPassword !== undefined ||
      b.passwordHash !== undefined ||
      b.password_hash !== undefined
    ) {
      return json(
        {
          error:
            'Security Policy Violation: Staff and administrators cannot view, edit, or set player passwords.',
        },
        403
      );
    }
    const updates: Record<string, unknown> = {};
    if (b.fullName !== undefined) updates.full_name = String(b.fullName).trim();
    if (b.firstName !== undefined) updates.first_name = b.firstName ? String(b.firstName).trim() : null;
    if (b.lastName !== undefined) updates.last_name = b.lastName ? String(b.lastName).trim() : null;
    if (b.fatherName !== undefined) updates.father_name = b.fatherName ? String(b.fatherName).trim() : null;
    if (b.motherName !== undefined) updates.mother_name = b.motherName ? String(b.motherName).trim() : null;
    if (b.email !== undefined) updates.email = String(b.email).trim().toLowerCase();
    if (b.phone !== undefined) updates.phone = b.phone ? String(b.phone).trim() : null;
    if (b.district !== undefined) updates.district = b.district ? String(b.district).trim() : null;
    if (b.state !== undefined) updates.state = b.state ? String(b.state).trim() : null;
    if (b.city !== undefined) updates.city = b.city ? String(b.city).trim() : null;
    if (b.address !== undefined) updates.address = b.address ? String(b.address).trim() : null;
    if (b.showOnWebsite !== undefined) updates.show_on_website = Boolean(b.showOnWebsite);
    if (b.lichessUsername !== undefined) {
      updates.lichess_username = b.lichessUsername ? String(b.lichessUsername).trim() : null;
    }
    if (b.isActive !== undefined) updates.is_active = Boolean(b.isActive);
    if (b.playerIdStatus !== undefined) updates.player_id_status = String(b.playerIdStatus);
    if (b.adminNotes !== undefined) updates.admin_notes = String(b.adminNotes);

    if (Object.keys(updates).length === 0) {
      return json({ error: 'No editable fields provided.' }, 400);
    }
    const { data: updated, error } = await sb.from('users').update(updates).eq('id', id).select('*').single();
    if (error) return json({ error: error.message }, 400);
    await writeAudit(
      sb,
      auth,
      'staff.player_profile_edited',
      'user',
      id,
      `Staff edited fields [${Object.keys(updates).join(', ')}] for player ${id}.`
    );
    return json({ player: ctx.sanitizeUser(updated as Record<string, unknown>) });
  }

  // 3. TOURNAMENTS & CATEGORIES
  if (path === '/api/admin/tournaments' && method === 'GET') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const [tRes, cRes] = await Promise.all([
      sb.from('tournaments').select('*').order('start_date_iso', { ascending: true }),
      sb.from('tournament_categories').select('*').order('sort_order', { ascending: true }),
    ]);
    const cats = (cRes.data ?? []) as Array<Record<string, unknown>>;
    const tournaments = ((tRes.data ?? []) as Array<Record<string, unknown>>).map((t) => ({
      id: t.id,
      slug: t.slug,
      title: t.title,
      seasonLabel: t.season_label,
      description: t.description,
      venue: t.venue,
      formatSummary: t.format_summary,
      timeControl: t.time_control,
      rounds: t.rounds,
      startDateLabel: t.start_date_label,
      startDateIso: t.start_date_iso,
      registrationOpensAt: t.registration_opens_at,
      registrationClosesAt: t.registration_closes_at,
      capacity: t.capacity,
      prizePoolInr: Number(t.prize_pool_inr ?? 0),
      prizeSummaryNote: t.prize_summary_note,
      rulesText: t.rules_text,
      organizer: t.organizer,
      contactEmail: t.contact_email,
      contactPhone: t.contact_phone,
      ...tournamentMediaFields(t),
      registrationOpenAt: t.registration_open_at ?? t.registration_opens_at,
      registrationCloseAt: t.registration_close_at ?? t.registration_closes_at,
      defaultFeeInr: Number(t.default_fee_inr ?? 300),
      eligibilityText: t.eligibility_text,
      status: t.status,
      isPublished: t.is_published !== false && t.is_published !== 0,
      isFeatured: Boolean(t.is_featured),
      isArchived: Boolean(t.is_archived),
      sponsors: parseJsonArray(t.sponsors_json ?? t.sponsors),
      galleryImages: parseJsonArray(t.gallery_json ?? t.gallery_images),
      updatedAt: t.updated_at,
      categories: cats
        .filter((c) => c.tournament_id === t.id)
        .map((c) => ({
          id: c.id,
          tournamentId: c.tournament_id,
          categoryKey: c.category_key,
          name: c.name,
          dayLabel: c.day_label,
          eventDate: c.event_date,
          scheduleText: c.schedule_text,
          registrationDeadline: c.registration_deadline,
          entryFeeInr: Number(c.entry_fee_inr ?? 0),
          maxSeats: c.max_seats,
          minAge: c.min_age,
          maxAge: c.max_age,
          eligibilityNote: c.eligibility_note,
          categoryPrizePoolInr: Number(c.category_prize_pool_inr ?? 0),
          firstPrizeInr: Number(c.first_prize_inr ?? 0),
          secondPrizeInr: Number(c.second_prize_inr ?? 0),
          thirdPrizeInr: Number(c.third_prize_inr ?? 0),
          meritRecognition: c.merit_recognition,
          isEnabled: c.is_enabled !== false && c.is_enabled !== 0,
          registrationOpen: c.registration_open !== false && c.registration_open !== 0,
          sortOrder: Number(c.sort_order ?? 0),
        })),
    }));
    return json({ tournaments });
  }

  if (path === '/api/admin/tournaments' && method === 'POST') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const title = String(b.title ?? '').trim();
    if (!title) return json({ error: 'Tournament title is required.' }, 400);
    const id = `tour_${crypto.randomUUID().slice(0, 8)}`;
    const nowIso = new Date().toISOString();
    const uploads = Array.isArray(b.galleryDataUrls)
      ? b.galleryDataUrls.slice(0, 6).map((image) => ({ kind: 'gallery' as const, image: decodeTournamentImage(image) }))
      : [];
    const images = await uploadTournamentImages(sb, id, [
      ...(b.posterDataUrl === undefined ? [] : [{ kind: 'poster' as const, image: decodeTournamentImage(b.posterDataUrl) }]),
      ...uploads,
    ]);
    const posterPath = b.posterDataUrl === undefined ? null : images.shift();
    const { data, error } = await sb
      .from('tournaments')
      .insert({
        id,
        slug: title.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        title,
        season_label: String(b.seasonLabel ?? ''),
        description: String(b.description ?? ''),
        venue: String(b.venue ?? 'TBA'),
        format_summary: String(b.formatSummary ?? 'Swiss / Rapid'),
        time_control: String(b.timeControl ?? 'TBA'),
        rounds: String(b.rounds ?? 'TBA'),
        start_date_label: String(b.startDateLabel ?? 'TBA'),
        start_date_iso: b.startDateIso ? String(b.startDateIso) : null,
        capacity: b.capacity ? Number(b.capacity) : null,
        prize_pool_inr: Number(b.prizePoolInr ?? 0),
        rules_text: String(b.rulesText ?? ''),
        organizer: String(b.organizer ?? 'Chess Knight Club'),
        contact_email: String(b.contactEmail ?? 'business@chessknightclub.in'),
        poster_path: posterPath,
        gallery_paths: images,
        status: String(b.status ?? 'draft'),
        is_featured: Boolean(b.isFeatured),
        is_archived: false,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'tournament.create', 'tournament', id, `Created tournament ${title}.`);
    return json({ tournament: { ...data, ...tournamentMediaFields(data) } }, 201);
  }

  if (path.endsWith('/clone') && path.startsWith('/api/admin/tournaments/') && method === 'POST') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const sourceId = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/clone', '')
    );
    const b = (await request.json().catch(() => ({}))) as { title?: string };
    const { data: src } = await sb.from('tournaments').select('*').eq('id', sourceId).maybeSingle();
    if (!src) return json({ error: 'Source tournament not found.' }, 404);
    const s = src as Record<string, unknown>;
    const newId = `tour_${crypto.randomUUID().slice(0, 8)}`;
    const newTitle = String(b.title ?? `${String(s.title ?? 'Tournament')} (Copy)`).trim();
    const nowIso = new Date().toISOString();
    const { data: cloned, error } = await sb
      .from('tournaments')
      .insert({
        id: newId,
        slug: `${newTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${newId.slice(-4)}`,
        title: newTitle,
        season_label: s.season_label ?? '',
        description: s.description ?? '',
        venue: s.venue ?? 'TBA',
        format_summary: s.format_summary ?? 'Swiss / Rapid',
        time_control: s.time_control ?? 'TBA',
        rounds: s.rounds ?? 'TBA',
        start_date_label: s.start_date_label ?? 'TBA',
        start_date_iso: s.start_date_iso ?? null,
        capacity: s.capacity ?? null,
        prize_pool_inr: Number(s.prize_pool_inr ?? 0),
        prize_summary_note: s.prize_summary_note ?? '',
        rules_text: s.rules_text ?? '',
        eligibility_text: s.eligibility_text ?? '',
        organizer: s.organizer ?? 'Chess Knight Club',
        contact_email: s.contact_email ?? 'business@chessknightclub.in',
        contact_phone: s.contact_phone ?? '',
        poster_path: s.poster_path ?? null,
        sponsors_json: s.sponsors_json ?? '[]',
        status: 'draft',
        is_published: false,
        is_featured: false,
        is_archived: false,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    const { data: cats } = await sb
      .from('tournament_categories')
      .select('*')
      .eq('tournament_id', sourceId)
      .order('sort_order', { ascending: true });
    const clonedCats = (cats ?? []).map((c: Record<string, unknown>, idx: number) => ({
      id: `${newId}__${String(c.category_key ?? idx)}`,
      tournament_id: newId,
      category_key: c.category_key,
      name: c.name,
      day_label: c.day_label,
      event_date: c.event_date,
      schedule_text: c.schedule_text,
      registration_deadline: c.registration_deadline,
      entry_fee_inr: c.entry_fee_inr,
      max_seats: c.max_seats,
      min_age: c.min_age,
      max_age: c.max_age,
      eligibility_note: c.eligibility_note,
      top3_prizes_json: c.top3_prizes_json ?? '[]',
      ranks4to10_note: c.ranks4to10_note ?? '',
      is_enabled: c.is_enabled ?? true,
      registration_open: true,
      sort_order: Number(c.sort_order ?? idx),
    }));
    if (clonedCats.length > 0) {
      await sb.from('tournament_categories').insert(clonedCats);
    }
    await writeAudit(
      sb,
      auth,
      'tournament.clone',
      'tournament',
      newId,
      `Cloned ${sourceId} into ${newTitle} (${clonedCats.length} categories).`
    );
    return json({ tournament: cloned, categoriesCount: clonedCats.length }, 201);
  }

  if (path.endsWith('/categories') && path.startsWith('/api/admin/tournaments/') && method === 'POST') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const tid = decodeURIComponent(path.replace('/api/admin/tournaments/', '').replace('/categories', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const key = String(b.categoryKey ?? 'open').trim().toLowerCase();
    const id = `${tid}__${key}`;
    const { data, error } = await sb
      .from('tournament_categories')
      .insert({
        id,
        tournament_id: tid,
        category_key: key,
        name: String(b.name ?? key.toUpperCase()),
        day_label: String(b.dayLabel ?? 'Day 1'),
        entry_fee_inr: Number(b.entryFeeInr ?? 300),
        first_prize_inr: Number(b.firstPrizeInr ?? 1500),
        second_prize_inr: Number(b.secondPrizeInr ?? 1000),
        third_prize_inr: Number(b.thirdPrizeInr ?? 500),
        category_prize_pool_inr: Number(b.categoryPrizePoolInr ?? 3000),
        is_enabled: true,
        registration_open: true,
        sort_order: Number(b.sortOrder ?? 1),
        updated_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ category: data }, 201);
  }

  if (path.includes('/categories/') && path.startsWith('/api/admin/tournaments/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const catId = decodeURIComponent(path.split('/categories/')[1]);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.name !== undefined) updates.name = String(b.name);
    if (b.dayLabel !== undefined) updates.day_label = String(b.dayLabel);
    if (b.eventDate !== undefined) updates.event_date = b.eventDate;
    if (b.scheduleText !== undefined) updates.schedule_text = b.scheduleText;
    if (b.registrationDeadline !== undefined) updates.registration_deadline = b.registrationDeadline;
    if (b.entryFeeInr !== undefined) updates.entry_fee_inr = Number(b.entryFeeInr);
    if (b.maxSeats !== undefined) updates.max_seats = b.maxSeats;
    if (b.minAge !== undefined) updates.min_age = b.minAge;
    if (b.maxAge !== undefined) updates.max_age = b.maxAge;
    if (b.eligibilityNote !== undefined) updates.eligibility_note = b.eligibilityNote;
    if (b.firstPrizeInr !== undefined) updates.first_prize_inr = Number(b.firstPrizeInr);
    if (b.secondPrizeInr !== undefined) updates.second_prize_inr = Number(b.secondPrizeInr);
    if (b.thirdPrizeInr !== undefined) updates.third_prize_inr = Number(b.thirdPrizeInr);
    if (b.categoryPrizePoolInr !== undefined) updates.category_prize_pool_inr = Number(b.categoryPrizePoolInr);
    if (b.meritRecognition !== undefined) updates.merit_recognition = b.meritRecognition;
    if (b.isEnabled !== undefined) updates.is_enabled = Boolean(b.isEnabled);
    if (b.registrationOpen !== undefined) updates.registration_open = Boolean(b.registrationOpen);
    const { data, error } = await sb.from('tournament_categories').update(updates).eq('id', catId).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ category: data });
  }

  if (path.startsWith('/api/admin/tournaments/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const tid = decodeURIComponent(path.replace('/api/admin/tournaments/', ''));
    const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!b || typeof b !== 'object' || Array.isArray(b)) {
      return json({ error: 'Invalid tournament update.' }, 400);
    }
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.title !== undefined) updates.title = b.title;
    if (b.seasonLabel !== undefined) updates.season_label = b.seasonLabel;
    if (b.description !== undefined) updates.description = b.description;
    if (b.venue !== undefined) updates.venue = b.venue;
    if (b.formatSummary !== undefined) updates.format_summary = b.formatSummary;
    if (b.timeControl !== undefined) updates.time_control = b.timeControl;
    if (b.rounds !== undefined) updates.rounds = b.rounds;
    if (b.startDateLabel !== undefined) updates.start_date_label = b.startDateLabel;
    if (b.startDateIso !== undefined) updates.start_date_iso = b.startDateIso;
    if (b.prizePoolInr !== undefined) updates.prize_pool_inr = Number(b.prizePoolInr);
    if (b.prizeSummaryNote !== undefined) updates.prize_summary_note = b.prizeSummaryNote;
    if (b.rulesText !== undefined) updates.rules_text = b.rulesText;
    if (b.status !== undefined) updates.status = b.status;
    if (b.isFeatured !== undefined) updates.is_featured = Boolean(b.isFeatured);
    if (b.isArchived !== undefined) updates.is_archived = Boolean(b.isArchived);
    const uploads = [];
    if (b.posterDataUrl !== undefined) {
      uploads.push({ kind: 'poster' as const, image: decodeTournamentImage(b.posterDataUrl) });
    }
    if (b.galleryAddDataUrl !== undefined) {
      uploads.push({ kind: 'gallery' as const, image: decodeTournamentImage(b.galleryAddDataUrl) });
    }

    let currentGallery: unknown;
    if (uploads.length) {
      const { data, error } = await sb.from('tournaments').select('id, gallery_paths').eq('id', tid).maybeSingle();
      if (error) return json({ error: error.message }, 400);
      if (!data) return json({ error: 'Tournament not found.' }, 404);
      currentGallery = data.gallery_paths;
      const imageUrls = await uploadTournamentImages(sb, tid, uploads);
      if (b.posterDataUrl !== undefined) updates.poster_path = imageUrls.shift();
      if (imageUrls.length) updates.gallery_paths = [...tournamentImagePaths(currentGallery), ...imageUrls];
    }
    if (b.galleryAddDataUrl === undefined && b.clearGallery === true) updates.gallery_paths = [];

    let update = sb.from('tournaments').update(updates).eq('id', tid);
    if (b.galleryAddDataUrl !== undefined) {
      update = currentGallery == null
        ? update.is('gallery_paths', null)
        : update.eq('gallery_paths', JSON.stringify(currentGallery));
    }
    const { data, error } = await update.select('*').maybeSingle();
    if (error) return json({ error: error.message }, 400);
    if (!data) {
      return b.galleryAddDataUrl !== undefined
        ? json({ error: 'The tournament gallery changed while you were editing. Try saving again.' }, 409)
        : json({ error: 'Tournament not found.' }, 404);
    }
    return json({ tournament: { ...data, ...tournamentMediaFields(data) } });
  }

  if (path.startsWith('/api/admin/tournaments/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const tid = decodeURIComponent(path.replace('/api/admin/tournaments/', ''));
    await sb.from('tournaments').update({ is_archived: true, status: 'archived', updated_at: new Date().toISOString() }).eq('id', tid);
    return json({ ok: true });
  }

  // 4. REGISTRATIONS
  if (path === '/api/admin/registrations' && method === 'GET') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const tid = url.searchParams.get('tournamentId')?.trim();
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 500), 1), 1000);
    const offset = Math.max(Number(url.searchParams.get('offset') ?? 0), 0);
    let q = sb
      .from('tournament_registrations')
      .select('id, user_id, ckc_player_id, tournament_id, category_id, category_name, entry_fee_inr, player_name, email, phone, city, preferred_gateway, order_id, payment_id, payment_status, registration_status, attendance_status, is_waitlisted, admin_notes, created_at')
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    if (tid) q = q.eq('tournament_id', tid);
    const { data, error: regErr } = await q;
    let regRows = data;
    if (regErr) {
      let fb = sb
        .from('tournament_registrations')
        .select('*')
        .order('created_at', { ascending: false })
        .range(offset, offset + limit - 1);
      if (tid) fb = fb.eq('tournament_id', tid);
      const fbRes = await fb;
      regRows = fbRes.data;
    }
    const mapped = ((regRows ?? []) as Array<Record<string, unknown>>).map((r) => ({
      ...r,
      tournamentId: String(r.tournament_id ?? 'mind-masters-open-s2'),
      categoryId: String(r.category_id ?? 'open'),
      categoryName: String(r.category_name ?? r.category_id ?? 'Open'),
      playerName: String(r.player_name ?? 'Player'),
      email: String(r.email ?? ''),
      phone: String(r.phone ?? ''),
      city: String(r.city ?? ''),
      ckcPlayerId: r.ckc_player_id ? String(r.ckc_player_id) : null,
      preferredPaymentGateway: String(r.preferred_gateway ?? 'offline'),
      preferredGateway: String(r.preferred_gateway ?? 'offline'),
      orderId: r.order_id ? String(r.order_id) : undefined,
      paymentStatus: String(r.payment_status ?? 'pending_payment'),
      registrationStatus: String(r.registration_status ?? 'pending'),
      attendanceStatus: String(r.attendance_status ?? 'pending'),
      entryFeeInr: Number(r.entry_fee_inr ?? 0),
      isWaitlisted: Boolean(r.is_waitlisted),
      createdAtIso: String(r.created_at ?? ''),
    }));
    return json({ registrations: mapped });
  }

  if (path === '/api/admin/registrations' && method === 'POST') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const email = String(b.email ?? '').trim().toLowerCase();
    const { data: u } = await sb.from('users').select('id, ckc_player_id').eq('email', email).maybeSingle();
    const regId = `reg_${crypto.randomUUID()}`;
    const reqGateway = String(b.preferredGateway ?? 'offline').trim().toLowerCase() || 'offline';
    const orderId = `ckc_${reqGateway === 'offline' ? 'offline' : 'manual'}_${Date.now()}`;
    const ckcId = b.ckcPlayerId ? String(b.ckcPlayerId).trim().toUpperCase() : ((u as { ckc_player_id?: string } | null)?.ckc_player_id ?? null);
    const manualInsert = {
      id: regId,
      user_id: (u as { id?: string } | null)?.id ?? null,
      ckc_player_id: ckcId,
      tournament_id: String(b.tournamentId ?? 'mind-masters-open-s2'),
      category_id: String(b.categoryId ?? 'open'),
      category_name: String(b.categoryName ?? b.categoryId ?? 'Open Category'),
      entry_fee_inr: Number(b.entryFeeInr ?? 400),
      player_name: String(b.playerName ?? '').trim(),
      email,
      phone: String(b.phone ?? '').trim(),
      city: String(b.city ?? 'India').trim(),
      preferred_gateway: reqGateway,
      order_id: orderId,
      payment_status: String(b.paymentStatus ?? 'pending_payment'),
      verification_mode: 'admin_created',
      created_at: new Date().toISOString(),
    };
    let { error } = await sb.from('tournament_registrations').insert(manualInsert);
    if (error && (error.code === '23514' || /check constraint|preferred_gateway|entry_fee_inr/i.test(error.message ?? ''))) {
      const retry = await sb.from('tournament_registrations').insert({
        ...manualInsert,
        preferred_gateway: ['razorpay', 'cashfree', 'phonepe', 'payu'].includes(reqGateway) ? reqGateway : 'razorpay',
        entry_fee_inr: Number(manualInsert.entry_fee_inr) > 0 ? Number(manualInsert.entry_fee_inr) : 1,
      });
      error = retry.error;
    }
    if (error) return json({ error: error.message }, 400);
    await sendZohoSmtpWorker(smtp, {
      to: email,
      subject: `[Chess Knight Club] Tournament Registration Recorded`,
      text: `Dear ${b.playerName},\n\nYour tournament entry (${b.categoryId}) has been recorded.\nCKC Player ID: ${ckcId || 'Pending'}\nOrder Ref: ${orderId}\n\nhttps://chessknightclub.in`,
    }).catch(() => undefined);
    return json({ ok: true, id: regId }, 201);
  }

  if (path === '/api/admin/registrations/checkin' && method === 'POST') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as {
      query?: string;
      tournamentId?: string;
    };
    const q = String(b.query ?? '').trim();
    if (!q) return json({ error: 'Registration ID or CKC Player ID is required.' }, 400);

    let regQuery = sb.from('tournament_registrations').select('*');
    if (b.tournamentId && b.tournamentId !== 'all') {
      regQuery = regQuery.eq('tournament_id', String(b.tournamentId));
    }
    const { data: rows } = await regQuery;
    const upper = q.toUpperCase();
    const match = ((rows ?? []) as Array<Record<string, unknown>>).find(
      (r) =>
        String(r.id ?? '').toLowerCase() === q.toLowerCase() ||
        String(r.ckc_player_id ?? '').toUpperCase() === upper
    );
    if (!match) {
      return json({ error: `No matching registration found for "${q}".` }, 404);
    }
    const regId = String(match.id);
    const { data: updated, error } = await sb
      .from('tournament_registrations')
      .update({ attendance_status: 'present' })
      .eq('id', regId)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    await writeAudit(
      sb,
      auth,
      'registration.checkin',
      'tournament_registration',
      regId,
      `Checked in ${String(match.player_name ?? '')} (${String(match.ckc_player_id ?? regId)}).`
    );
    return json({ ok: true, registration: updated });
  }

  if (path.startsWith('/api/admin/registrations/') && path.endsWith('/offline-payment') && method === 'POST') {
    if (!hasPanelAccess(auth, 'registrations') && !hasPanelAccess(auth, 'finance')) {
      return json({ error: 'Registrations or Finance permission required.' }, 403);
    }
    const id = decodeURIComponent(
      path.replace('/api/admin/registrations/', '').replace('/offline-payment', '')
    ).trim();
    const { data: existing, error: fetchErr } = await sb
      .from('tournament_registrations')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr || !existing) {
      return json({ error: 'Registration record not found.' }, 404);
    }
    const row = existing as Record<string, unknown>;
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;

    const paymentMethod = String(b.paymentMethod ?? 'cash').trim().toLowerCase();
    if (!['cash', 'upi', 'bank_transfer', 'offline'].includes(paymentMethod)) {
      return json({ error: 'Payment method must be cash, upi, bank_transfer, or offline.' }, 400);
    }
    const rawVerifStatus = String(b.verificationStatus ?? 'paid_verified').trim().toLowerCase();
    const mappedPaymentStatus =
      rawVerifStatus === 'paid_verified' || rawVerifStatus === 'paid'
        ? 'paid_verified'
        : rawVerifStatus === 'cancelled' || rawVerifStatus === 'refunded'
          ? rawVerifStatus
          : 'pending_payment';
    const verificationMode =
      mappedPaymentStatus === 'paid_verified'
        ? 'offline_verified'
        : rawVerifStatus === 'under_verification'
          ? 'offline_under_verification'
          : 'offline_pending';

    if (
      row.payment_status === 'paid_verified' &&
      mappedPaymentStatus === 'paid_verified' &&
      !b.allowUpdate
    ) {
      return json(
        {
          error:
            'This registration already has a verified payment recorded. Enable allowUpdate to adjust receipt metadata.',
        },
        409
      );
    }

    const amountInr = Math.max(0, Number(b.amountInr ?? row.entry_fee_inr ?? 0));
    const txnRef = String(b.transactionReference ?? b.reference ?? '').trim() || `OFFLINE-${Date.now()}`;
    const paymentDate = String(b.paymentDate ?? new Date().toISOString().slice(0, 10)).trim();
    const receiptNote = String(b.receiptNote ?? '').trim();
    const autoApprove = b.autoApproveRegistration !== false && mappedPaymentStatus === 'paid_verified';
    const nowIso = new Date().toISOString();

    const receiptLine = `[Offline ${paymentMethod.toUpperCase()} INR ${amountInr} | Ref: ${txnRef} | Date: ${paymentDate} | Status: ${rawVerifStatus} | By: ${auth.email}${receiptNote ? ` | Note: ${receiptNote}` : ''}]`;
    const mergedNotes = [String(row.admin_notes ?? '').trim(), receiptLine].filter(Boolean).join('\n');

    const updates: Record<string, unknown> = {
      payment_status: mappedPaymentStatus,
      verification_mode: verificationMode,
      payment_id: txnRef,
      admin_notes: mergedNotes,
    };
    if (mappedPaymentStatus === 'paid_verified') {
      updates.verified_at = nowIso;
    }
    if (autoApprove && String(row.registration_status ?? 'pending') !== 'rejected') {
      updates.registration_status = 'approved';
      updates.is_waitlisted = false;
    }

    const { data: updated, error: updErr } = await sb
      .from('tournament_registrations')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (updErr) return json({ error: updErr.message }, 400);

    const existingLogs = await getSettingJson<Array<Record<string, unknown>>>(
      sb,
      'offline_payments_log_v1',
      []
    );
    const nextLog = {
      id: `off_${crypto.randomUUID().slice(0, 12)}`,
      registrationId: id,
      tournamentId: row.tournament_id,
      playerName: row.player_name,
      ckcPlayerId: row.ckc_player_id ?? null,
      amountInr,
      paymentMethod,
      transactionReference: txnRef,
      paymentDate,
      verificationStatus: rawVerifStatus,
      mappedPaymentStatus,
      receiptNote,
      verifiedBy: auth.email,
      recordedAtIso: nowIso,
    };
    await setSettingJson(
      sb,
      'offline_payments_log_v1',
      [nextLog, ...existingLogs.filter((x) => x.registrationId !== id || x.transactionReference !== txnRef)].slice(0, 1000)
    ).catch(() => undefined);

    await writeAudit(
      sb,
      auth,
      mappedPaymentStatus === 'paid_verified' ? 'payment.offline_verified' : 'payment.offline_recorded',
      'tournament_registration',
      id,
      `Recorded offline ${paymentMethod.toUpperCase()} INR ${amountInr} (${txnRef}) for ${String(row.player_name ?? id)} — ${rawVerifStatus}.`
    );

    if (mappedPaymentStatus === 'paid_verified' && row.email) {
      await sendZohoSmtpWorker(smtp, {
        to: String(row.email),
        subject: `[Chess Knight Club] Offline Payment Verified — ${String(row.category_name ?? 'Tournament Entry')}`,
        text: `Dear ${String(row.player_name ?? 'Player')},\n\nYour offline tournament fee payment of INR ${amountInr} via ${paymentMethod.toUpperCase()} (Ref: ${txnRef}) has been verified by ${auth.email}.\nRegistration ID: ${id}\nPayment Date: ${paymentDate}\nStatus: Approved & Payment Verified\n\nhttps://www.chessknightclub.in`,
      }).catch(() => undefined);
    }

    return json({ ok: true, registration: updated, offlineRecord: nextLog });
  }

  if (path.startsWith('/api/admin/registrations/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const clean = path.replace('/api/admin/registrations/', '');
    const id = decodeURIComponent(clean.split('/')[0]);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.playerName !== undefined) updates.player_name = String(b.playerName).trim();
    if (b.email !== undefined) updates.email = String(b.email).trim().toLowerCase();
    if (b.phone !== undefined) updates.phone = String(b.phone).trim();
    if (b.city !== undefined) updates.city = String(b.city).trim();
    if (b.isWaitlisted !== undefined) updates.is_waitlisted = Boolean(b.isWaitlisted);

    if (b.paymentStatus !== undefined) {
      const ps = String(b.paymentStatus).trim().toLowerCase();
      if (ps === 'paid' || ps === 'paid_verified') {
        updates.payment_status = 'paid_verified';
        updates.verified_at = new Date().toISOString();
      } else if (ps === 'under_verification') {
        updates.payment_status = 'pending_payment';
        updates.verification_mode = 'offline_under_verification';
      } else if (ps === 'unpaid' || ps === 'pending_payment') {
        updates.payment_status = 'pending_payment';
      } else if (ps === 'failed') {
        updates.payment_status = 'cancelled';
      } else {
        updates.payment_status = ps;
      }
    }
    if (b.registrationStatus !== undefined) {
      const rs = String(b.registrationStatus).trim().toLowerCase();
      if (rs === 'confirmed' || rs === 'approved') {
        updates.registration_status = 'approved';
      } else if (rs === 'checked_in') {
        updates.registration_status = 'approved';
        updates.attendance_status = 'present';
      } else if (rs === 'submitted' || rs === 'pending_payment' || rs === 'pending_verification' || rs === 'pending') {
        updates.registration_status = 'pending';
      } else {
        updates.registration_status = rs;
      }
    }
    if (b.attendanceStatus !== undefined) updates.attendance_status = b.attendanceStatus;
    if (b.adminNotes !== undefined) updates.admin_notes = b.adminNotes;

    const { data: existingReg, error: existingErr } = await sb
      .from('tournament_registrations')
      .select('id, tournament_id, player_name, category_name, entry_fee_inr, payment_status, payment_id, order_id, preferred_gateway, registration_status')
      .eq('id', id)
      .maybeSingle();
    if (existingErr) return json({ error: existingErr.message }, 400);
    if (!existingReg) return json({ error: 'Registration not found.' }, 404);

    let refundRecord: Record<string, unknown> | null = null;
    const regRow = existingReg as {
      id: string;
      tournament_id?: string | null;
      player_name?: string;
      category_name?: string;
      entry_fee_inr?: number;
      payment_status?: string;
      payment_id?: string | null;
      preferred_gateway?: string;
    };

    if (
      updates.registration_status === 'rejected' &&
      regRow.payment_status === 'paid_verified' &&
      regRow.payment_id &&
      String(regRow.payment_id).startsWith('pay_')
    ) {
      const keyId = env.RAZORPAY_KEY_ID?.trim();
      const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
      if (!keyId || !keySecret) {
        return json({ error: 'Razorpay credentials are not configured on server to issue refund.' }, 500);
      }
      const rzpAuth = `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`;
      const rzpRes = await fetch(
        `https://api.razorpay.com/v1/payments/${encodeURIComponent(String(regRow.payment_id))}/refund`,
        {
          method: 'POST',
          headers: {
            Authorization: rzpAuth,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            speed: 'normal',
            notes: {
              registration_id: id,
              reason: 'Registration rejected by CKC Admin',
            },
          }),
        }
      );
      const rzpBody = (await rzpRes.json().catch(() => ({}))) as {
        id?: string;
        status?: string;
        amount?: number;
        error?: { description?: string };
      };
      if (!rzpRes.ok || !rzpBody.id) {
        return json(
          {
            error: `Razorpay normal refund failed: ${rzpBody.error?.description || rzpRes.statusText}`,
          },
          400
        );
      }

      updates.payment_status = 'refunded';
      const refundInr = rzpBody.amount ? Math.round(rzpBody.amount / 100) : Number(regRow.entry_fee_inr ?? 0);
      const { data: refIns } = await sb
        .from('refunds')
        .insert({
          id: `ref_${crypto.randomUUID()}`,
          registration_id: id,
          tournament_id: regRow.tournament_id ?? null,
          amount_inr: Math.max(1, refundInr),
          reason: `Auto normal refund (${rzpBody.id}) on registration rejection (${regRow.category_name ?? ''})`,
          status: rzpBody.status === 'processed' ? 'processed' : 'initiated',
          processed_by: auth.sub,
          created_at: new Date().toISOString(),
        })
        .select('*')
        .maybeSingle();
      refundRecord = (refIns as Record<string, unknown> | null) ?? {
        refund_id: rzpBody.id,
        speed: 'normal',
        amount_inr: refundInr,
        status: rzpBody.status || 'initiated',
      };
    }

    const { error } = await sb.from('tournament_registrations').update(updates).eq('id', id);
    if (error) return json({ error: error.message }, 400);
    await writeAudit(
      sb,
      auth,
      'registration.updated',
      'tournament_registration',
      id,
      `Updated registration ${id}: ${JSON.stringify(updates).slice(0, 180)}${refundRecord ? ` [Normal Refund ${String(refundRecord.refund_id ?? '')}]` : ''}`
    );
    return json({ ok: true, refund: refundRecord });
  }

  if (path.startsWith('/api/admin/registrations/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'registrations')) return json({ error: 'Permission denied.' }, 403);
    const clean = path.replace('/api/admin/registrations/', '');
    const id = decodeURIComponent(clean.split('/')[0]);
    if (!id) return json({ error: 'Registration ID is required.' }, 400);

    const { data: existing, error: fetchErr } = await sb
      .from('tournament_registrations')
      .select('id, player_name, email, ckc_player_id, tournament_id, category_name, payment_status, registration_status')
      .eq('id', id)
      .maybeSingle();
    if (fetchErr) return json({ error: fetchErr.message }, 400);
    if (!existing) return json({ error: 'Registration not found.' }, 404);

    if (String((existing as { registration_status?: string }).registration_status || '').toLowerCase() !== 'rejected') {
      return json(
        {
          error:
            'Reject the registration first before deleting it (paid Razorpay entries are automatically refunded via normal refund on rejection).',
        },
        400
      );
    }

    const { data: pairings, error: pairingErr } = await sb
      .from('tournament_pairings')
      .select('id')
      .or(`white_registration_id.eq.${id},black_registration_id.eq.${id}`)
      .limit(1);
    if (!pairingErr && pairings && pairings.length > 0) {
      return json(
        {
          error:
            'Cannot delete a registration that already has tournament pairings. Withdraw the player or reset round pairings first.',
        },
        409
      );
    }

    await sb.from('coupon_redemptions').delete().eq('registration_id', id);
    await sb.from('tournament_seating').delete().eq('registration_id', id);

    const { error: delErr } = await sb.from('tournament_registrations').delete().eq('id', id);
    if (delErr) return json({ error: delErr.message }, 400);

    await writeAudit(
      sb,
      auth,
      'registration.deleted',
      'tournament_registration',
      id,
      `Deleted registration ${id} (${String(existing.player_name || '')}, ${String(existing.category_name || '')}, ${String(existing.payment_status || '')})`
    );
    return json({ ok: true, deletedId: id });
  }

  // 5. FINANCE
  if (path === '/api/admin/finance' && method === 'GET') {
    if (!hasPanelAccess(auth, 'finance')) return json({ error: 'Permission denied.' }, 403);
    const [regsRes, expRes, incRes, refRes] = await Promise.all([
      sb
        .from('tournament_registrations')
        .select('id, tournament_id, category_id, category_name, player_name, email, ckc_player_id, entry_fee_inr, preferred_gateway, order_id, payment_id, payment_status, registration_status, created_at')
        .order('created_at', { ascending: false }),
      sb.from('expenses').select('*').order('expense_date', { ascending: false }),
      sb.from('finance_income').select('*').order('income_date', { ascending: false }),
      sb.from('refunds').select('*').order('created_at', { ascending: false }),
    ]);
    const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;
    const expenses = (expRes.data ?? []) as Array<Record<string, unknown>>;
    const incomes = (incRes.data ?? []) as Array<Record<string, unknown>>;
    const refunds = (refRes.data ?? []) as Array<Record<string, unknown>>;

    const tourRev = regs.filter((r) => r.payment_status === 'paid_verified').reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const pendingInr = regs.filter((r) => r.payment_status === 'pending_payment').reduce((s, r) => s + Number(r.entry_fee_inr ?? 0), 0);
    const acadRev = incomes.filter((i) => i.source_type === 'academy').reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const sponRev = incomes.filter((i) => i.source_type === 'sponsorship').reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const otherRev = incomes.filter((i) => !['academy', 'sponsorship'].includes(String(i.source_type))).reduce((s, i) => s + Number(i.amount_inr ?? 0), 0);
    const totalIncome = tourRev + acadRev + sponRev + otherRev;
    const totalExp = expenses.reduce((s, e) => s + Number(e.amount_inr ?? 0), 0);
    const paidExp = expenses
      .filter((e) => e.payment_status === 'paid')
      .reduce((s, e) => s + Number(e.amount_inr ?? 0), 0);
    const refTotal = refunds.reduce((s, r) => s + Number(r.amount_inr ?? 0), 0);

    return json({
      summary: {
        totalIncomeInr: totalIncome,
        tournamentRevenueInr: tourRev,
        academyRevenueInr: acadRev,
        sponsorshipIncomeInr: sponRev,
        otherIncomeInr: otherRev,
        totalExpensesInr: totalExp,
        paidExpensesInr: paidExp,
        unpaidExpensesInr: totalExp - paidExp,
        pendingPaymentsInr: pendingInr,
        refundsTotalInr: refTotal,
        netFinancialPositionInr: totalIncome - totalExp - refTotal,
      },
      transactions: regs.map((r) => ({
        id: r.id,
        orderId: r.order_id,
        playerName: r.player_name,
        ckcPlayerId: r.ckc_player_id,
        tournamentId: r.tournament_id,
        categoryName: r.category_name,
        amountInr: Number(r.entry_fee_inr ?? 0),
        provider: r.preferred_gateway ?? 'razorpay',
        paymentStatus: r.payment_status,
        refundStatus: 'none',
        createdAt: r.created_at,
      })),
      expenses,
      incomes,
      refunds,
      tournamentReports: [],
    });
  }

  if (path === '/api/admin/finance/expenses' && method === 'POST') {
    if (!hasPanelAccess(auth, 'finance')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const { data, error } = await sb
      .from('expenses')
      .insert({
        id: `exp_${crypto.randomUUID()}`,
        category: String(b.category ?? 'Operations'),
        description: String(b.description ?? ''),
        vendor: b.vendor ? String(b.vendor) : null,
        amount_inr: Number(b.amountInr ?? 0),
        expense_date: String(b.expenseDate ?? nowIso.slice(0, 10)),
        payment_method: String(b.paymentMethod ?? 'UPI'),
        payment_status: String(b.paymentStatus ?? (b.isPaid ? 'paid' : 'unpaid')),
        is_archived: false,
        tournament_id: b.tournamentId ? String(b.tournamentId) : null,
        created_by: auth.sub,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ expense: data }, 201);
  }

  if (path.startsWith('/api/admin/finance/expenses/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'finance')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/finance/expenses/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.category !== undefined) updates.category = b.category;
    if (b.description !== undefined) updates.description = b.description;
    if (b.vendor !== undefined) updates.vendor = b.vendor;
    if (b.amountInr !== undefined) updates.amount_inr = Number(b.amountInr);
    if (b.paymentStatus !== undefined) updates.payment_status = b.paymentStatus;
    else if (b.isPaid !== undefined) updates.payment_status = b.isPaid ? 'paid' : 'unpaid';
    const { data, error } = await sb.from('expenses').update(updates).eq('id', id).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ expense: data });
  }

  if (path.startsWith('/api/admin/finance/expenses/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'finance')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/finance/expenses/', ''));
    await sb.from('expenses').delete().eq('id', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/finance/income' && method === 'POST') {
    if (!hasPanelAccess(auth, 'finance')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const nowIso = new Date().toISOString();
    const { data, error } = await sb
      .from('finance_income')
      .insert({
        id: `inc_${crypto.randomUUID()}`,
        source_type: String(b.sourceType ?? 'sponsorship'),
        payer_name: String(b.payerName ?? ''),
        amount_inr: Number(b.amountInr ?? 0),
        income_date: String(b.incomeDate ?? nowIso.slice(0, 10)),
        tournament_id: b.tournamentId ? String(b.tournamentId) : null,
        reference_note: b.referenceNote ? String(b.referenceNote) : b.notes ? String(b.notes) : null,
        payment_method: String(b.paymentMethod ?? 'UPI'),
        status: String(b.status ?? 'received'),
        created_by: auth.sub,
        created_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ income: data }, 201);
  }

  if (path === '/api/admin/finance/refunds' && method === 'POST') {
    if (!hasPanelAccess(auth, 'finance')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const { data, error } = await sb
      .from('refunds')
      .insert({
        id: `ref_${crypto.randomUUID()}`,
        registration_id: String(b.registrationId ?? ''),
        amount_inr: Number(b.amountInr ?? 0),
        reason: String(b.reason ?? ''),
        status: String(b.status ?? 'processed'),
        processed_by: auth.sub,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ refund: data }, 201);
  }

  // 6. INQUIRIES & WAITLIST
  if (path === '/api/admin/inquiries' && method === 'GET') {
    const { data } = await sb.from('inquiries').select('*').order('created_at', { ascending: false });
    return json({ inquiries: data ?? [] });
  }
  if (path.startsWith('/api/admin/inquiries/') && method === 'PATCH') {
    const id = decodeURIComponent(path.replace('/api/admin/inquiries/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    await sb.from('inquiries').update(b).eq('id', id);
    return json({ ok: true });
  }
  if (path.startsWith('/api/admin/inquiries/') && method === 'DELETE') {
    const id = decodeURIComponent(path.replace('/api/admin/inquiries/', ''));
    await sb.from('inquiries').delete().eq('id', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/waitlist' && method === 'GET') {
    const { data } = await sb.from('academy_waitlist').select('*').order('created_at', { ascending: false });
    return json({ waitlist: data ?? [] });
  }
  if (path.startsWith('/api/admin/waitlist/') && method === 'PATCH') {
    const id = decodeURIComponent(path.replace('/api/admin/waitlist/', ''));
    const b = (await request.json().catch(() => ({}))) as { status?: string };
    await sb.from('academy_waitlist').update({ status: b.status }).eq('id', id);
    return json({ ok: true });
  }

  // 6b. ACADEMY (Courses, Coaches, Batches, Modules, Lessons, Assignments, Grading, Live RTMP, Attendance)
  if (path === '/api/admin/academy' && method === 'GET') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const [cRes, bRes, eRes, aRes, mRes, lRes, asRes, subRes, puzRes, libRes, qzRes, cpnRes, certRes, revRes, wRes, uRes] = await Promise.all([
      sb.from('academy_courses').select('*').order('created_at', { ascending: false }),
      sb.from('academy_batches').select('*').order('created_at', { ascending: false }),
      sb.from('academy_enrollments').select('*').order('enrolled_at', { ascending: false }),
      sb.from('academy_attendance').select('*').order('session_date', { ascending: false }),
      sb.from('academy_modules').select('*').order('sort_order', { ascending: true }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_lessons').select('*').order('sort_order', { ascending: true }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_assignments').select('*').order('created_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_submissions').select('*').order('submitted_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_puzzles').select('*').order('created_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_library').select('*').order('created_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_quizzes').select('*').order('created_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_coupons').select('*').order('created_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_certificates').select('*').order('issued_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_reviews').select('*').order('created_at', { ascending: false }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_waitlist').select('*').order('created_at', { ascending: false }),
      sb.from('users').select('*').in('role', ['coach', 'admin']),
    ]);
    const courses = (cRes.data ?? []) as Array<Record<string, unknown>>;
    const enrollments = (eRes.data ?? []) as Array<Record<string, unknown>>;
    const attendance = (aRes.data ?? []) as Array<Record<string, unknown>>;
    const certs = (certRes.data ?? []) as Array<Record<string, unknown>>;
    const paidEnrollments = enrollments.filter((e) => e.payment_status === 'paid').length;
    const academyRevenueInr = enrollments
      .filter((e) => e.payment_status === 'paid')
      .reduce((sum, e) => {
        const crs = courses.find((c) => c.id === e.course_id);
        return sum + Number((crs as { fee_inr?: number } | undefined)?.fee_inr ?? 0);
      }, 0);
    const presentCount = attendance.filter((a) => a.status === 'present' || a.status === 'late').length;
    const avgAttendancePct = attendance.length > 0 ? Math.round((presentCount / attendance.length) * 100) : 0;
    const academySettings = await getSettingJson(sb, 'academy_settings', {
      minAttendanceForCertPct: 75,
      minQuizForCertPct: 60,
      allowSelfEnrollment: true,
    });

    return json({
      courses,
      batches: bRes.data ?? [],
      enrollments,
      attendance,
      modules: mRes.data ?? [],
      lessons: lRes.data ?? [],
      assignments: asRes.data ?? [],
      submissions: subRes.data ?? [],
      puzzles: puzRes.data ?? [],
      library: libRes.data ?? [],
      quizzes: qzRes.data ?? [],
      coupons: cpnRes.data ?? [],
      certificates: certs,
      reviews: revRes.data ?? [],
      analytics: {
        activeStudents: enrollments.filter((e) => e.enrollment_status === 'active').length,
        paidEnrollments,
        pendingEnrollments: enrollments.filter((e) => e.payment_status === 'pending').length,
        academyRevenueInr,
        avgAttendancePct,
        certificatesIssued: certs.filter((c) => !c.revoked).length,
        puzzlesCount: (puzRes.data ?? []).length,
      },
      academySettings,
      waitlist: wRes.data ?? [],
      coaches: (uRes.data ?? []).map((u) => ctx.sanitizeUser(u as Record<string, unknown>)),
    });
  }

  if (path === '/api/admin/academy/settings' && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as { settings?: Record<string, unknown> };
    if (b.settings) await setSettingJson(sb, 'academy_settings', b.settings);
    return json({ ok: true });
  }

  // Phase 2 Admin endpoints: Puzzles, Library, Quizzes, Coupons, Certificates
  if (path === '/api/admin/academy/puzzles' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const { data, error } = await sb
      .from('academy_puzzles')
      .insert({
        id: `puz_${crypto.randomUUID().slice(0, 8)}`,
        title: String(b.title ?? 'Tactical Puzzle'),
        motif: String(b.motif ?? 'fork'),
        fen: String(b.fen ?? 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'),
        solution_move: String(b.solutionMove ?? '').trim().toLowerCase(),
        points: Number(b.points ?? 10),
        hint: b.hint ? String(b.hint) : null,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ puzzle: data }, 201);
  }

  if (path === '/api/admin/academy/library' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const { data, error } = await sb
      .from('academy_library')
      .insert({
        id: `lib_${crypto.randomUUID().slice(0, 8)}`,
        course_id: b.courseId ? String(b.courseId) : null,
        title: String(b.title ?? ''),
        resource_type: String(b.resourceType ?? 'pdf'),
        url: String(b.url ?? ''),
        description: String(b.description ?? ''),
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ resource: data }, 201);
  }

  if (path === '/api/admin/academy/quizzes' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const { data, error } = await sb
      .from('academy_quizzes')
      .insert({
        id: `qz_${crypto.randomUUID().slice(0, 8)}`,
        course_id: String(b.courseId ?? ''),
        title: String(b.title ?? 'Assessment'),
        is_final_exam: Boolean(b.isFinalExam),
        passing_pct: Number(b.passingPct ?? 60),
        questions_json: Array.isArray(b.questions) ? b.questions : [],
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ quiz: data }, 201);
  }

  if (path === '/api/admin/academy/coupons' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const code = String(b.code ?? '').trim().toUpperCase();
    if (!code) return json({ error: 'Coupon code is required.' }, 400);
    const { data, error } = await sb
      .from('academy_coupons')
      .insert({
        id: `cpn_${crypto.randomUUID().slice(0, 8)}`,
        code,
        discount_type: String(b.discountType ?? 'percent'),
        discount_value: Number(b.discountValue ?? 10),
        max_uses: Number(b.maxUses ?? 100),
        used_count: 0,
        is_active: true,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ coupon: data }, 201);
  }

  if (path === '/api/admin/academy/certificates/issue' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as { enrollmentId?: string };
    const { data: enr } = await sb.from('academy_enrollments').select('*').eq('id', String(b.enrollmentId ?? '')).maybeSingle();
    if (!enr) return json({ error: 'Enrollment not found.' }, 404);
    const e = enr as Record<string, unknown>;
    const { data: crs } = await sb.from('academy_courses').select('title').eq('id', String(e.course_id)).maybeSingle();
    const certCode = `CKC-ACAD-${new Date().getFullYear()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const { data, error } = await sb
      .from('academy_certificates')
      .insert({
        id: `cert_${crypto.randomUUID().slice(0, 8)}`,
        enrollment_id: String(e.id),
        course_id: String(e.course_id),
        user_id: e.user_id ?? null,
        ckc_player_id: e.ckc_player_id ?? null,
        student_name: String(e.student_name),
        course_title: String((crs as { title?: string } | null)?.title ?? 'CKC Academy Course'),
        certificate_code: certCode,
        issued_at: new Date().toISOString(),
        revoked: false,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ certificate: data }, 201);
  }

  if (path.startsWith('/api/admin/academy/certificates/') && path.endsWith('/revoke') && method === 'PATCH') {
    const id = decodeURIComponent(path.replace('/api/admin/academy/certificates/', '').replace('/revoke', ''));
    await sb.from('academy_certificates').update({ revoked: true }).eq('id', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/academy/modules' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (!b.courseId || !b.title) return json({ error: 'courseId and title required.' }, 400);
    const { data, error } = await sb
      .from('academy_modules')
      .insert({
        id: `mod_${crypto.randomUUID().slice(0, 8)}`,
        course_id: String(b.courseId),
        title: String(b.title).trim(),
        description: String(b.description ?? ''),
        sort_order: Number(b.sortOrder ?? 1),
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ module: data }, 201);
  }

  if (path.startsWith('/api/admin/academy/modules/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/academy/modules/', ''));
    await sb.from('academy_modules').delete().eq('id', id);
    return json({ ok: true });
  }

  if (path === '/api/admin/academy/lessons' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (!b.moduleId || !b.courseId || !b.title) return json({ error: 'moduleId, courseId, and title required.' }, 400);
    const { data, error } = await sb
      .from('academy_lessons')
      .insert({
        id: `les_${crypto.randomUUID().slice(0, 8)}`,
        module_id: String(b.moduleId),
        course_id: String(b.courseId),
        title: String(b.title).trim(),
        lesson_type: String(b.lessonType ?? 'video'),
        objective: String(b.objective ?? ''),
        content_text: String(b.contentText ?? ''),
        video_url: b.videoUrl ? String(b.videoUrl).trim() : null,
        pgn_text: b.pgnText ? String(b.pgnText).trim() : null,
        duration_minutes: Number(b.durationMinutes ?? 30),
        sort_order: Number(b.sortOrder ?? 1),
        is_published: b.isPublished !== false,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ lesson: data }, 201);
  }

  if (path.startsWith('/api/admin/academy/lessons/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/academy/lessons/', ''));
    await sb.from('academy_lessons').delete().eq('id', id);
    return json({ ok: true });
  }

  if (path.startsWith('/api/admin/academy/batches/') && path.endsWith('/remind') && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const batchId = decodeURIComponent(path.replace('/api/admin/academy/batches/', '').replace('/remind', ''));
    const b = (await request.json().catch(() => ({}))) as { message?: string };
    const [{ data: batch }, { data: enrs }] = await Promise.all([
      sb.from('academy_batches').select('*').eq('id', batchId).maybeSingle(),
      sb.from('academy_enrollments').select('student_name, student_email').eq('batch_id', batchId).eq('enrollment_status', 'active'),
    ]);
    if (!batch) return json({ error: 'Batch not found.' }, 404);
    const bat = batch as Record<string, unknown>;
    let sentCount = 0;
    for (const s of (enrs ?? []) as Array<{ student_name: string; student_email: string }>) {
      const mail = await sendZohoSmtpWorker(smtp, {
        to: s.student_email,
        subject: `[CKC Academy] Class Reminder: ${bat.name}`,
        text: `Dear ${s.student_name},\n\nReminder for your upcoming CKC Academy class:\nBatch: ${bat.name}\nCoach: ${bat.coach_name}\nSchedule: ${bat.schedule_text}\n${b.message ? `\nNote: ${b.message}\n` : ''}\nJoin in your Student Portal at https://chessknightclub.in`,
      });
      if (mail.sent) sentCount += 1;
    }
    return json({ ok: true, sentCount, totalEnrolled: (enrs ?? []).length });
  }

  if (path.startsWith('/api/admin/academy/batches/') && !path.endsWith('/live') && !path.endsWith('/remind') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const batchId = decodeURIComponent(path.replace('/api/admin/academy/batches/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.name !== undefined) updates.name = b.name;
    if (b.coachName !== undefined) updates.coach_name = b.coachName;
    if (b.coachEmail !== undefined) updates.coach_email = b.coachEmail;
    if (b.scheduleText !== undefined) updates.schedule_text = b.scheduleText;
    if (b.maxSeats !== undefined) updates.max_seats = Number(b.maxSeats);
    if (b.status !== undefined) updates.status = b.status;
    const { data, error } = await sb.from('academy_batches').update(updates).eq('id', batchId).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ batch: data });
  }

  if (path.startsWith('/api/admin/academy/enrollments/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/academy/enrollments/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.batchId !== undefined) updates.batch_id = b.batchId;
    if (b.enrollmentStatus !== undefined) updates.enrollment_status = b.enrollmentStatus;
    if (b.paymentStatus !== undefined) updates.payment_status = b.paymentStatus;
    const { data, error } = await sb.from('academy_enrollments').update(updates).eq('id', id).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ enrollment: data });
  }

  if (path === '/api/admin/academy/assignments' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    if (!b.batchId || !b.courseId || !b.title) return json({ error: 'batchId, courseId, and title required.' }, 400);
    const { data, error } = await sb
      .from('academy_assignments')
      .insert({
        id: `asg_${crypto.randomUUID().slice(0, 8)}`,
        batch_id: String(b.batchId),
        course_id: String(b.courseId),
        title: String(b.title).trim(),
        instructions: String(b.instructions ?? ''),
        pgn_or_puzzle: b.pgnOrPuzzle ? String(b.pgnOrPuzzle).trim() : null,
        due_date: b.dueDate ? String(b.dueDate) : null,
        max_marks: Number(b.maxMarks ?? 10),
        created_by: auth.sub,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ assignment: data }, 201);
  }

  if (path.startsWith('/api/admin/academy/submissions/') && path.endsWith('/grade') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/academy/submissions/', '').replace('/grade', ''));
    const b = (await request.json().catch(() => ({}))) as { marksAwarded?: number; coachFeedback?: string };
    const { data, error } = await sb
      .from('academy_submissions')
      .update({
        marks_awarded: b.marksAwarded !== undefined ? Number(b.marksAwarded) : null,
        coach_feedback: b.coachFeedback ?? null,
        status: 'graded',
        graded_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ submission: data });
  }

  if (path === '/api/admin/academy/courses' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const title = String(b.title ?? '').trim();
    if (!title) return json({ error: 'Course title is required.' }, 400);
    const nowIso = new Date().toISOString();
    const { data, error } = await sb
      .from('academy_courses')
      .insert({
        id: `crs_${crypto.randomUUID().slice(0, 8)}`,
        title,
        level: String(b.level ?? 'Beginner'),
        description: String(b.description ?? ''),
        duration_weeks: Number(b.durationWeeks ?? 4),
        sessions_count: Number(b.sessionsCount ?? 12),
        fee_inr: Number(b.feeInr ?? 0),
        mrp_inr: b.mrpInr ? Number(b.mrpInr) : null,
        banner_url: b.bannerUrl ? String(b.bannerUrl).trim() : null,
        expiry_date: b.expiryDate ? String(b.expiryDate).trim() : null,
        coach_name: b.coachName ? String(b.coachName).trim() : null,
        status: String(b.status ?? 'active'),
        is_published: b.isPublished !== false,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ course: data }, 201);
  }

  if (path.startsWith('/api/admin/academy/courses/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/academy/courses/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.title !== undefined) updates.title = b.title;
    if (b.level !== undefined) updates.level = b.level;
    if (b.description !== undefined) updates.description = b.description;
    if (b.durationWeeks !== undefined) updates.duration_weeks = Number(b.durationWeeks);
    if (b.sessionsCount !== undefined) updates.sessions_count = Number(b.sessionsCount);
    if (b.feeInr !== undefined) updates.fee_inr = Number(b.feeInr);
    if (b.mrpInr !== undefined) updates.mrp_inr = b.mrpInr ? Number(b.mrpInr) : null;
    if (b.bannerUrl !== undefined) updates.banner_url = b.bannerUrl ? String(b.bannerUrl).trim() : null;
    if (b.expiryDate !== undefined) updates.expiry_date = b.expiryDate ? String(b.expiryDate).trim() : null;
    if (b.coachName !== undefined) updates.coach_name = b.coachName ? String(b.coachName).trim() : null;
    if (b.status !== undefined) updates.status = b.status;
    if (b.isPublished !== undefined) updates.is_published = Boolean(b.isPublished);
    const { data, error } = await sb.from('academy_courses').update(updates).eq('id', id).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ course: data });
  }

  if (path.startsWith('/api/admin/academy/courses/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/academy/courses/', ''));
    const { error } = await sb.from('academy_courses').delete().eq('id', id);
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'academy.course_delete', 'academy_course', id, `Deleted academy course ${id}`);
    return json({ ok: true });
  }

  if (path.startsWith('/api/admin/academy/batches/') && !path.endsWith('/live') && !path.endsWith('/remind') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const batchId = decodeURIComponent(path.replace('/api/admin/academy/batches/', ''));
    const { error } = await sb.from('academy_batches').delete().eq('id', batchId);
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'academy.batch_delete', 'academy_batch', batchId, `Deleted academy batch ${batchId}`);
    return json({ ok: true });
  }

  if (path === '/api/admin/academy/batches' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const name = String(b.name ?? '').trim();
    const courseId = String(b.courseId ?? '').trim();
    if (!name || !courseId) return json({ error: 'Batch name and courseId are required.' }, 400);
    const nowIso = new Date().toISOString();
    const generatedKey = `ckc_live_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
    const coachEmailClean = b.coachEmail ? String(b.coachEmail).trim().toLowerCase() : null;
    let resolvedCoachUserId = b.coachUserId ? String(b.coachUserId) : null;
    if (!resolvedCoachUserId && coachEmailClean) {
      const { data: coachRow } = await sb.from('users').select('id').eq('email', coachEmailClean).maybeSingle();
      if (coachRow) resolvedCoachUserId = String((coachRow as { id: string }).id);
    }
    const insertPayload: Record<string, unknown> = {
      id: `bat_${crypto.randomUUID().slice(0, 8)}`,
      course_id: courseId,
      name,
      coach_name: String(b.coachName ?? 'CKC Head Coach').trim() || 'CKC Head Coach',
      coach_email: coachEmailClean,
      coach_user_id: resolvedCoachUserId,
      schedule_text: String(b.scheduleText ?? 'Mon / Wed / Fri • 6:00 PM IST'),
      start_date: b.startDate ? String(b.startDate) : null,
      max_seats: Number(b.maxSeats ?? 20) || 20,
      status: String(b.status ?? 'active'),
      rtmp_ingest_url: String(b.rtmpIngestUrl ?? 'rtmp://live.chessknightclub.in/live'),
      rtmp_stream_key: String(b.rtmpStreamKey ?? generatedKey),
      playback_url: b.playbackUrl ? String(b.playbackUrl).trim() : null,
      live_status: 'offline',
      created_at: nowIso,
      updated_at: nowIso,
    };

    let data: unknown = null;
    let error: { message: string } | null = null;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const res = await sb.from('academy_batches').insert(insertPayload).select('*').single();
      data = res.data;
      error = res.error;
      if (!error) break;
      const msg = error.message || '';
      const missingColMatch =
        msg.match(/Could not find the '([^']+)' column/i) ??
        msg.match(/column "([^"]+)" of relation "academy_batches" does not exist/i);
      if (missingColMatch?.[1] && missingColMatch[1] in insertPayload) {
        delete insertPayload[missingColMatch[1]];
        continue;
      }
      if (/coach_user_id/i.test(msg) && 'coach_user_id' in insertPayload) {
        delete insertPayload.coach_user_id;
        continue;
      }
      break;
    }

    if (error || !data) return json({ error: error?.message || 'Failed to create batch.' }, 400);
    await writeAudit(sb, auth, 'academy.batch_create', 'academy_batch', String((data as { id: string }).id), `Created batch ${name}`);
    return json({ batch: data }, 201);
  }

  if (path.startsWith('/api/admin/academy/batches/') && path.endsWith('/live') && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const batchId = decodeURIComponent(path.replace('/api/admin/academy/batches/', '').replace('/live', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const liveStatus = String(b.liveStatus ?? 'live');
    const updates: Record<string, unknown> = {
      live_status: liveStatus,
      updated_at: new Date().toISOString(),
    };
    if (b.rtmpIngestUrl !== undefined) updates.rtmp_ingest_url = String(b.rtmpIngestUrl).trim();
    if (b.rtmpStreamKey !== undefined && String(b.rtmpStreamKey).trim()) {
      updates.rtmp_stream_key = String(b.rtmpStreamKey).trim();
    }
    if (b.playbackUrl !== undefined) updates.playback_url = b.playbackUrl ? String(b.playbackUrl).trim() : null;
    if (b.liveTopic !== undefined) updates.live_topic = b.liveTopic ? String(b.liveTopic).trim() : null;
    if (b.liveNotes !== undefined) updates.live_notes = b.liveNotes ? String(b.liveNotes).trim() : null;
    if (liveStatus === 'live') updates.live_started_at = new Date().toISOString();

    const { data, error } = await sb
      .from('academy_batches')
      .update(updates)
      .eq('id', batchId)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'academy.live_stream', 'academy_batch', batchId, `Set batch live_status=${liveStatus}`);
    return json({ batch: data });
  }

  if (path === '/api/admin/academy/enrollments' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const batchId = String(b.batchId ?? '').trim();
    const courseId = String(b.courseId ?? '').trim();
    const email = String(b.studentEmail ?? '').trim().toLowerCase();
    const name = String(b.studentName ?? '').trim();
    if (!batchId || !courseId || !email || !name) {
      return json({ error: 'Batch, course, student name, and email are required.' }, 400);
    }
    const { data: u } = await sb.from('users').select('id, ckc_player_id').eq('email', email).maybeSingle();
    const { data, error } = await sb
      .from('academy_enrollments')
      .insert({
        id: `enr_${crypto.randomUUID().slice(0, 8)}`,
        batch_id: batchId,
        course_id: courseId,
        user_id: (u as { id?: string } | null)?.id ?? null,
        ckc_player_id: b.ckcPlayerId
          ? String(b.ckcPlayerId).toUpperCase()
          : ((u as { ckc_player_id?: string } | null)?.ckc_player_id ?? null),
        student_name: name,
        student_email: email,
        student_phone: b.studentPhone ? String(b.studentPhone).trim() : null,
        enrollment_status: String(b.enrollmentStatus ?? 'active'),
        payment_status: String(b.paymentStatus ?? 'paid'),
        enrolled_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ enrollment: data }, 201);
  }

  if (path === '/api/admin/academy/attendance' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const batchId = String(b.batchId ?? '').trim();
    const enrollmentId = String(b.enrollmentId ?? '').trim();
    const sessionDate = String(b.sessionDate ?? new Date().toISOString().slice(0, 10)).trim();
    const status = String(b.status ?? 'present');
    if (!batchId || !enrollmentId) {
      return json({ error: 'batchId and enrollmentId are required.' }, 400);
    }
    const { data, error } = await sb
      .from('academy_attendance')
      .insert({
        id: `att_${crypto.randomUUID().slice(0, 8)}`,
        batch_id: batchId,
        enrollment_id: enrollmentId,
        session_date: sessionDate,
        session_topic: b.sessionTopic ? String(b.sessionTopic).trim() : null,
        status,
        notes: b.notes ? String(b.notes).trim() : null,
        marked_by: auth.sub,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ attendance: data }, 201);
  }

  // 7. ANNOUNCEMENTS
  if (path === '/api/admin/announcements' && method === 'GET') {
    const { data } = await sb.from('announcements').select('*').order('created_at', { ascending: false });
    return json({
      announcements: ((data ?? []) as Array<Record<string, unknown>>).map((a) => ({
        id: a.id,
        category: a.category,
        title: a.title,
        dateLabel: a.date_label,
        statusTag: a.status_tag,
        summary: a.summary,
        message: String(a.summary ?? a.message ?? ''),
        details: parseJsonArray(a.details ?? a.details_json),
        isPublished: true,
      })),
    });
  }
  if (path === '/api/admin/announcements' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = `ann_${crypto.randomUUID()}`;
    const { error } = await sb.from('announcements').insert({
      id,
      category: b.category ?? 'Platform',
      title: String(b.title ?? ''),
      date_label: String(b.dateLabel ?? 'Notice'),
      status_tag: String(b.statusTag ?? 'Official'),
      summary: String(b.summary ?? ''),
      details: Array.isArray(b.details) ? b.details : [],
      created_at: new Date().toISOString(),
    });
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, id }, 201);
  }
  if (path.startsWith('/api/admin/announcements/') && method === 'PATCH') {
    const id = decodeURIComponent(path.replace('/api/admin/announcements/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.category !== undefined) updates.category = b.category;
    if (b.title !== undefined) updates.title = b.title;
    if (b.dateLabel !== undefined) updates.date_label = b.dateLabel;
    if (b.statusTag !== undefined) updates.status_tag = b.statusTag;
    if (b.summary !== undefined) updates.summary = b.summary;
    if (b.details !== undefined) updates.details = b.details;
    await sb.from('announcements').update(updates).eq('id', id);
    return json({ ok: true });
  }
  if (path.startsWith('/api/admin/announcements/') && method === 'DELETE') {
    const id = decodeURIComponent(path.replace('/api/admin/announcements/', ''));
    await sb.from('announcements').delete().eq('id', id);
    return json({ ok: true });
  }

  // 8. RESULTS & AWARDS
  if (path === '/api/admin/results' && method === 'GET') {
    const tid = url.searchParams.get('tournamentId');
    let q = sb.from('tournament_results').select('*').order('rank_position', { ascending: true });
    if (tid) q = q.eq('tournament_id', tid);
    const { data } = await q;
    return json({ results: data ?? [] });
  }
  if (path === '/api/admin/results' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const id = `res_${crypto.randomUUID()}`;
    const certCode = `CKC-CERT-${Date.now().toString(36).toUpperCase()}`;
    const { data, error } = await sb
      .from('tournament_results')
      .insert({
        id,
        tournament_id: String(b.tournamentId ?? 'mind-masters-open-s2'),
        category_key: String(b.categoryKey ?? 'open'),
        registration_id: b.registrationId ? String(b.registrationId) : null,
        ckc_player_id: b.ckcPlayerId ? String(b.ckcPlayerId).toUpperCase() : null,
        player_name: String(b.playerName ?? ''),
        rank_position: Number(b.rankPosition ?? 1),
        score_points: b.scorePoints ? String(b.scorePoints) : null,
        cash_prize_inr: Number(b.cashPrizeInr ?? 0),
        award_title: String(b.awardTitle ?? 'Merit Award'),
        certificate_code: certCode,
        is_published: Boolean(b.isPublished),
        notes: b.notes ? String(b.notes) : null,
        created_by: auth.sub,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ result: data }, 201);
  }
  if (path === '/api/admin/results/publish' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { tournamentId?: string; categoryKey?: string; isPublished?: boolean };
    const { data } = await sb
      .from('tournament_results')
      .update({ is_published: Boolean(b.isPublished), updated_at: new Date().toISOString() })
      .eq('tournament_id', String(b.tournamentId ?? ''))
      .eq('category_key', String(b.categoryKey ?? ''))
      .select('id');
    return json({ ok: true, count: (data ?? []).length });
  }
  if (path.startsWith('/api/admin/results/') && method === 'DELETE') {
    const id = decodeURIComponent(path.replace('/api/admin/results/', ''));
    await sb.from('tournament_results').delete().eq('id', id);
    return json({ ok: true });
  }

  // 8B. TOURNAMENT ROUNDS, PAIRINGS & LIVE STANDINGS
  if (
    path.startsWith('/api/admin/tournaments/') &&
    path.endsWith('/rounds') &&
    method === 'GET'
  ) {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/rounds', '')
    );
    const categoryKey = String(url.searchParams.get('categoryKey') ?? 'open').trim();
    const [roundsRes, pairingsRes, regsRes] = await Promise.all([
      sb
        .from('tournament_rounds')
        .select('*')
        .eq('tournament_id', tid)
        .eq('category_key', categoryKey)
        .order('round_number', { ascending: true }),
      sb
        .from('tournament_pairings')
        .select('*')
        .eq('tournament_id', tid)
        .eq('category_key', categoryKey)
        .order('round_number', { ascending: true })
        .order('board_number', { ascending: true }),
      sb
        .from('tournament_registrations')
        .select('id, player_name, ckc_player_id, payment_status, registration_status, is_waitlisted')
        .eq('tournament_id', tid)
        .eq('category_id', categoryKey),
    ]);

    const activeRegs = ((regsRes.data ?? []) as Array<Record<string, unknown>>)
      .filter(
        (r) =>
          r.payment_status !== 'cancelled' &&
          r.registration_status !== 'cancelled' &&
          !r.is_waitlisted
      )
      .map((r) => ({
        id: String(r.id),
        playerName: String(r.player_name ?? ''),
        ckcPlayerId: r.ckc_player_id ? String(r.ckc_player_id) : null,
      }));

    const enginePairings: EnginePairingInput[] = ((pairingsRes.data ?? []) as Array<Record<string, unknown>>).map(
      (p) => ({
        id: String(p.id),
        roundNumber: Number(p.round_number),
        boardNumber: Number(p.board_number),
        whiteRegistrationId: p.white_registration_id ? String(p.white_registration_id) : null,
        whitePlayerName: String(p.white_player_name ?? ''),
        whiteCkcId: p.white_ckc_id ? String(p.white_ckc_id) : null,
        blackRegistrationId: p.black_registration_id ? String(p.black_registration_id) : null,
        blackPlayerName: p.black_player_name ? String(p.black_player_name) : null,
        blackCkcId: p.black_ckc_id ? String(p.black_ckc_id) : null,
        isBye: Boolean(p.is_bye),
        result: String(p.result ?? 'pending'),
        whitePoints: Number(p.white_points ?? 0),
        blackPoints: Number(p.black_points ?? 0),
      })
    );

    const standings = computeCategoryStandings(activeRegs, enginePairings);
    return json({
      rounds: roundsRes.data ?? [],
      pairings: pairingsRes.data ?? [],
      standings,
    });
  }

  if (
    path.startsWith('/api/admin/tournaments/') &&
    path.endsWith('/rounds/generate') &&
    method === 'POST'
  ) {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/rounds/generate', '')
    );
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const categoryKey = String(b.categoryKey ?? 'open').trim();
    const format = String(b.format ?? 'swiss').trim() as PairingFormat;
    if (!['swiss', 'round_robin', 'knockout'].includes(format)) {
      return json({ error: 'Invalid pairing format.' }, 400);
    }

    const [roundsRes, pairingsRes, regsRes] = await Promise.all([
      sb
        .from('tournament_rounds')
        .select('*')
        .eq('tournament_id', tid)
        .eq('category_key', categoryKey)
        .order('round_number', { ascending: true }),
      sb
        .from('tournament_pairings')
        .select('*')
        .eq('tournament_id', tid)
        .eq('category_key', categoryKey)
        .order('round_number', { ascending: true })
        .order('board_number', { ascending: true }),
      sb
        .from('tournament_registrations')
        .select('id, player_name, ckc_player_id, payment_status, registration_status, is_waitlisted, attendance_status')
        .eq('tournament_id', tid)
        .eq('category_id', categoryKey),
    ]);

    const existingRounds = (roundsRes.data ?? []) as Array<Record<string, unknown>>;
    const nextRoundNumber =
      existingRounds.length > 0
        ? Math.max(...existingRounds.map((r) => Number(r.round_number))) + 1
        : 1;

    const excludeIds = new Set(
      Array.isArray(b.excludeRegistrationIds)
        ? b.excludeRegistrationIds.map((x) => String(x))
        : []
    );
    const activeRegs = ((regsRes.data ?? []) as Array<Record<string, unknown>>)
      .filter(
        (r) =>
          r.payment_status !== 'cancelled' &&
          r.registration_status !== 'cancelled' &&
          !r.is_waitlisted &&
          !excludeIds.has(String(r.id))
      )
      .map((r) => ({
        id: String(r.id),
        playerName: String(r.player_name ?? ''),
        ckcPlayerId: r.ckc_player_id ? String(r.ckc_player_id) : null,
      }));

    if (activeRegs.length < 2) {
      return json(
        { error: 'At least 2 active non-waitlisted players in this category are required to generate pairings.' },
        400
      );
    }

    const prevPairings: EnginePairingInput[] = ((pairingsRes.data ?? []) as Array<Record<string, unknown>>).map(
      (p) => ({
        id: String(p.id),
        roundNumber: Number(p.round_number),
        boardNumber: Number(p.board_number),
        whiteRegistrationId: p.white_registration_id ? String(p.white_registration_id) : null,
        whitePlayerName: String(p.white_player_name ?? ''),
        whiteCkcId: p.white_ckc_id ? String(p.white_ckc_id) : null,
        blackRegistrationId: p.black_registration_id ? String(p.black_registration_id) : null,
        blackPlayerName: p.black_player_name ? String(p.black_player_name) : null,
        blackCkcId: p.black_ckc_id ? String(p.black_ckc_id) : null,
        isBye: Boolean(p.is_bye),
        result: String(p.result ?? 'pending'),
        whitePoints: Number(p.white_points ?? 0),
        blackPoints: Number(p.black_points ?? 0),
      })
    );

    const generated = generateRoundPairings({
      format,
      roundNumber: nextRoundNumber,
      registrations: activeRegs,
      previousPairings: prevPairings,
    });

    const roundId = `rnd_${crypto.randomUUID().slice(0, 10)}`;
    const nowIso = new Date().toISOString();
    const { data: roundRow, error: roundErr } = await sb
      .from('tournament_rounds')
      .insert({
        id: roundId,
        tournament_id: tid,
        category_key: categoryKey,
        round_number: nextRoundNumber,
        format,
        status: 'paired',
        is_published: false,
        created_by: auth.sub,
        created_at: nowIso,
      })
      .select('*')
      .single();
    if (roundErr) return json({ error: roundErr.message }, 400);

    const pairingRows = generated.map((g) => ({
      id: `pair_${crypto.randomUUID().slice(0, 10)}`,
      round_id: roundId,
      tournament_id: tid,
      category_key: categoryKey,
      round_number: nextRoundNumber,
      board_number: g.boardNumber,
      white_registration_id: g.whiteRegistrationId,
      white_player_name: g.whitePlayerName,
      white_ckc_id: g.whiteCkcId,
      black_registration_id: g.blackRegistrationId,
      black_player_name: g.blackPlayerName,
      black_ckc_id: g.blackCkcId,
      is_bye: g.isBye,
      result: g.result,
      white_points: g.whitePoints,
      black_points: g.blackPoints,
      updated_at: nowIso,
    }));

    const { data: insertedPairings, error: pairErr } = await sb
      .from('tournament_pairings')
      .insert(pairingRows)
      .select('*');
    if (pairErr) return json({ error: pairErr.message }, 400);

    await writeAudit(
      sb,
      auth,
      'tournament.round_generate',
      'tournament_round',
      roundId,
      `Generated Round ${nextRoundNumber} (${format}) for ${tid}/${categoryKey} with ${pairingRows.length} board(s).`
    );

    return json({ round: roundRow, pairings: insertedPairings ?? [] }, 201);
  }

  if (path.startsWith('/api/admin/pairings/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const id = decodeURIComponent(path.replace('/api/admin/pairings/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.result !== undefined) {
      const resVal = String(b.result) as PairingResult;
      if (!['pending', '1-0', '0-1', '0.5-0.5', '1-0F', '0-1F', 'bye'].includes(resVal)) {
        return json({ error: 'Invalid pairing result.' }, 400);
      }
      const pts = resultToPoints(resVal);
      updates.result = resVal;
      updates.white_points = pts.white;
      updates.black_points = pts.black;
    }
    if (b.pgnText !== undefined) updates.pgn_text = String(b.pgnText);
    if (b.notes !== undefined) updates.notes = String(b.notes);
    if (b.boardNumber !== undefined) updates.board_number = Number(b.boardNumber);
    if (b.whiteRegistrationId !== undefined) updates.white_registration_id = String(b.whiteRegistrationId);
    if (b.blackRegistrationId !== undefined) updates.black_registration_id = b.blackRegistrationId ? String(b.blackRegistrationId) : null;
    if (b.whitePlayerName !== undefined) updates.white_player_name = String(b.whitePlayerName);
    if (b.blackPlayerName !== undefined) updates.black_player_name = b.blackPlayerName ? String(b.blackPlayerName) : null;

    const { data: updated, error } = await sb
      .from('tournament_pairings')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    const roundId = String((updated as { round_id?: string }).round_id ?? '');
    if (roundId) {
      const { data: siblings } = await sb
        .from('tournament_pairings')
        .select('result')
        .eq('round_id', roundId);
      const anyPending = (siblings ?? []).some((s: Record<string, unknown>) => s.result === 'pending');
      await sb
        .from('tournament_rounds')
        .update({
          status: anyPending ? 'in_progress' : 'completed',
          completed_at: anyPending ? null : new Date().toISOString(),
        })
        .eq('id', roundId);
    }
    return json({ pairing: updated });
  }

  if (path.startsWith('/api/admin/rounds/') && path.endsWith('/publish') && method === 'POST') {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const roundId = decodeURIComponent(
      path.replace('/api/admin/rounds/', '').replace('/publish', '')
    );
    const b = (await request.json().catch(() => ({}))) as {
      isPublished?: boolean;
      notifyPlayers?: boolean;
    };
    const nextPub = Boolean(b.isPublished);
    const { data, error } = await sb
      .from('tournament_rounds')
      .update({ is_published: nextPub })
      .eq('id', roundId)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    if (nextPub && b.notifyPlayers !== false) {
      const roundObj = data as { tournament_id?: string; category_key?: string; round_number?: number };
      const { data: pRows } = await sb
        .from('tournament_pairings')
        .select('*')
        .eq('round_id', roundId);
      const regIds = new Set<string>();
      for (const p of (pRows ?? []) as Array<Record<string, unknown>>) {
        if (p.white_registration_id) regIds.add(String(p.white_registration_id));
        if (p.black_registration_id) regIds.add(String(p.black_registration_id));
      }
      if (regIds.size > 0) {
        const { data: regs } = await sb
          .from('tournament_registrations')
          .select('id, email, player_name')
          .in('id', Array.from(regIds));
        const regEmailMap = new Map(
          ((regs ?? []) as Array<Record<string, unknown>>).map((r) => [
            String(r.id),
            { email: String(r.email ?? ''), name: String(r.player_name ?? '') },
          ])
        );
        for (const p of (pRows ?? []) as Array<Record<string, unknown>>) {
          const wId = p.white_registration_id ? String(p.white_registration_id) : '';
          const bId = p.black_registration_id ? String(p.black_registration_id) : '';
          const wInfo = wId ? regEmailMap.get(wId) : undefined;
          const bInfo = bId ? regEmailMap.get(bId) : undefined;
          if (wInfo?.email) {
            await sendZohoSmtpWorker(smtp, {
              to: wInfo.email,
              subject: `[CKC] Round ${roundObj.round_number} Pairing — Board #${p.board_number}`,
              text: `Dear ${wInfo.name},\n\nRound ${roundObj.round_number} pairings are live for ${roundObj.tournament_id} (${String(roundObj.category_key ?? '').toUpperCase()}).\nBoard: #${p.board_number}\nYour Colour: WHITE\nOpponent: ${p.black_player_name || 'BYE (+1.0)'}\n\nhttps://chessknightclub.in`,
            }).catch(() => undefined);
          }
          if (bInfo?.email) {
            await sendZohoSmtpWorker(smtp, {
              to: bInfo.email,
              subject: `[CKC] Round ${roundObj.round_number} Pairing — Board #${p.board_number}`,
              text: `Dear ${bInfo.name},\n\nRound ${roundObj.round_number} pairings are live for ${roundObj.tournament_id} (${String(roundObj.category_key ?? '').toUpperCase()}).\nBoard: #${p.board_number}\nYour Colour: BLACK\nOpponent: ${p.white_player_name}\n\nhttps://chessknightclub.in`,
            }).catch(() => undefined);
          }
        }
      }
    }
    return json({ round: data });
  }

  if (path.startsWith('/api/admin/rounds/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const roundId = decodeURIComponent(path.replace('/api/admin/rounds/', ''));
    const { data: existing } = await sb
      .from('tournament_rounds')
      .select('is_published')
      .eq('id', roundId)
      .maybeSingle();
    if ((existing as { is_published?: boolean } | null)?.is_published) {
      return json({ error: 'Unpublish the round before deleting it.' }, 400);
    }
    await sb.from('tournament_rounds').delete().eq('id', roundId);
    return json({ ok: true });
  }

  if (
    path.startsWith('/api/admin/tournaments/') &&
    path.endsWith('/standings/sync-results') &&
    method === 'POST'
  ) {
    if (!hasPanelAccess(auth, 'certificates')) return json({ error: 'Permission denied.' }, 403);
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/standings/sync-results', '')
    );
    const b = (await request.json().catch(() => ({}))) as { categoryKey?: string };
    const categoryKey = String(b.categoryKey ?? 'open').trim();

    const [pairingsRes, regsRes, catRes] = await Promise.all([
      sb
        .from('tournament_pairings')
        .select('*')
        .eq('tournament_id', tid)
        .eq('category_key', categoryKey),
      sb
        .from('tournament_registrations')
        .select('id, player_name, ckc_player_id, payment_status, registration_status, is_waitlisted')
        .eq('tournament_id', tid)
        .eq('category_id', categoryKey),
      sb
        .from('tournament_categories')
        .select('first_prize_inr, second_prize_inr, third_prize_inr')
        .eq('tournament_id', tid)
        .eq('category_key', categoryKey)
        .maybeSingle(),
    ]);

    const activeRegs = ((regsRes.data ?? []) as Array<Record<string, unknown>>)
      .filter(
        (r) =>
          r.payment_status !== 'cancelled' &&
          r.registration_status !== 'cancelled' &&
          !r.is_waitlisted
      )
      .map((r) => ({
        id: String(r.id),
        playerName: String(r.player_name ?? ''),
        ckcPlayerId: r.ckc_player_id ? String(r.ckc_player_id) : null,
      }));
    const enginePairings: EnginePairingInput[] = ((pairingsRes.data ?? []) as Array<Record<string, unknown>>).map(
      (p) => ({
        id: String(p.id),
        roundNumber: Number(p.round_number),
        boardNumber: Number(p.board_number),
        whiteRegistrationId: p.white_registration_id ? String(p.white_registration_id) : null,
        whitePlayerName: String(p.white_player_name ?? ''),
        whiteCkcId: p.white_ckc_id ? String(p.white_ckc_id) : null,
        blackRegistrationId: p.black_registration_id ? String(p.black_registration_id) : null,
        blackPlayerName: p.black_player_name ? String(p.black_player_name) : null,
        blackCkcId: p.black_ckc_id ? String(p.black_ckc_id) : null,
        isBye: Boolean(p.is_bye),
        result: String(p.result ?? 'pending'),
        whitePoints: Number(p.white_points ?? 0),
        blackPoints: Number(p.black_points ?? 0),
      })
    );

    const standings = computeCategoryStandings(activeRegs, enginePairings).slice(0, 10);
    if (standings.length === 0) {
      return json({ error: 'No standings available to sync.' }, 400);
    }

    const catPrizes = catRes.data as {
      first_prize_inr?: number;
      second_prize_inr?: number;
      third_prize_inr?: number;
    } | null;

    const nowIso = new Date().toISOString();
    for (const s of standings) {
      const cashPrize =
        s.rank === 1
          ? Number(catPrizes?.first_prize_inr ?? 0)
          : s.rank === 2
            ? Number(catPrizes?.second_prize_inr ?? 0)
            : s.rank === 3
              ? Number(catPrizes?.third_prize_inr ?? 0)
              : 0;
      const awardTitle =
        s.rank <= 3
          ? `${s.rank === 1 ? '1st' : s.rank === 2 ? '2nd' : '3rd'} Place — Cash Prize + Medal + Certificate`
          : `${s.rank}th Place Merit — Medal + Certificate`;
      const certCode = `CKC-${tid.slice(0, 4).toUpperCase()}-${categoryKey.toUpperCase()}-R${s.rank}-${Date.now().toString(36).slice(-4).toUpperCase()}`;

      const { data: existing } = await sb
        .from('tournament_results')
        .select('id, certificate_code')
        .eq('tournament_id', tid)
        .eq('category_key', categoryKey)
        .eq('rank_position', s.rank)
        .maybeSingle();

      if (existing) {
        await sb
          .from('tournament_results')
          .update({
            registration_id: s.registrationId,
            ckc_player_id: s.ckcPlayerId,
            player_name: s.playerName,
            score_points: `${s.points} (BH ${s.buchholz})`,
            cash_prize_inr: cashPrize,
            award_title: awardTitle,
            updated_at: nowIso,
          })
          .eq('id', (existing as { id: string }).id);
      } else {
        await sb.from('tournament_results').insert({
          id: `res_${crypto.randomUUID()}`,
          tournament_id: tid,
          category_key: categoryKey,
          registration_id: s.registrationId,
          ckc_player_id: s.ckcPlayerId,
          player_name: s.playerName,
          rank_position: s.rank,
          score_points: `${s.points} (BH ${s.buchholz})`,
          cash_prize_inr: cashPrize,
          award_title: awardTitle,
          certificate_code: certCode,
          is_published: false,
          notes: `Synced from Round Standings (SB ${s.sonnebornBerger})`,
          created_by: auth.sub,
          created_at: nowIso,
          updated_at: nowIso,
        });
      }
    }

    await writeAudit(
      sb,
      auth,
      'results.sync_from_standings',
      'tournament_result',
      `${tid}:${categoryKey}`,
      `Synced top ${standings.length} standings into draft results.`
    );
    return json({ ok: true, syncedCount: standings.length });
  }

  // 8C. ARBITER INCIDENTS, PROTESTS & TOURNAMENT COUPONS
  if (
    path.startsWith('/api/admin/tournaments/') &&
    path.endsWith('/incidents') &&
    method === 'GET'
  ) {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/incidents', '')
    );
    const { data } = await sb
      .from('tournament_incidents')
      .select('*')
      .eq('tournament_id', tid)
      .order('created_at', { ascending: false });
    return json({ incidents: data ?? [] });
  }

  if (
    path.startsWith('/api/admin/tournaments/') &&
    path.endsWith('/incidents') &&
    method === 'POST'
  ) {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const tid = decodeURIComponent(
      path.replace('/api/admin/tournaments/', '').replace('/incidents', '')
    );
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const description = String(b.description ?? '').trim();
    if (!description) return json({ error: 'Incident description is required.' }, 400);
    const nowIso = new Date().toISOString();
    const id = `inc_${crypto.randomUUID().slice(0, 10)}`;
    const { data, error } = await sb
      .from('tournament_incidents')
      .insert({
        id,
        tournament_id: tid,
        category_key: b.categoryKey ? String(b.categoryKey) : null,
        round_number: b.roundNumber ? Number(b.roundNumber) : null,
        board_number: b.boardNumber ? Number(b.boardNumber) : null,
        incident_type: String(b.incidentType ?? 'protest'),
        player_name: b.playerName ? String(b.playerName).trim() : null,
        ckc_player_id: b.ckcPlayerId ? String(b.ckcPlayerId).trim().toUpperCase() : null,
        description,
        resolution: b.resolution ? String(b.resolution).trim() : null,
        status: String(b.status ?? 'open'),
        reported_by: auth.sub,
        created_at: nowIso,
        updated_at: nowIso,
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'tournament.incident_log', 'tournament_incident', id, `Logged ${String(b.incidentType ?? 'protest')} in ${tid}.`);
    return json({ incident: data }, 201);
  }

  if (path.startsWith('/api/admin/incidents/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'certificates')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const id = decodeURIComponent(path.replace('/api/admin/incidents/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (b.status !== undefined) updates.status = String(b.status);
    if (b.resolution !== undefined) updates.resolution = String(b.resolution);
    const { data, error } = await sb
      .from('tournament_incidents')
      .update(updates)
      .eq('id', id)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ incident: data });
  }

  if (path === '/api/admin/tournaments/coupons' && method === 'GET') {
    if (auth.role !== 'admin') {
      return json({ error: 'Only administrators can manage tournament coupons.' }, 403);
    }
    const { data } = await sb
      .from('tournament_coupons')
      .select('*')
      .order('created_at', { ascending: false });
    return json({ coupons: data ?? [] });
  }

  if (path === '/api/admin/tournaments/coupons' && method === 'POST') {
    if (auth.role !== 'admin') {
      return json({ error: 'Only administrators can create tournament coupons.' }, 403);
    }
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const code = String(b.code ?? '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!code || code.length < 3) {
      return json({ error: 'Coupon code must be at least 3 alphanumeric characters.' }, 400);
    }
    const discountPct = Math.min(100, Math.max(0, Number(b.discountPct ?? 0) || 0));
    const discountInr = Math.max(0, Number(b.discountInr ?? 0) || 0);
    if (discountPct <= 0 && discountInr <= 0) {
      return json({ error: 'Provide a discount percentage or flat INR discount.' }, 400);
    }
    const { data: existingCoupon } = await sb
      .from('tournament_coupons')
      .select('id')
      .eq('code', code)
      .maybeSingle();
    if (existingCoupon) {
      return json({ error: `Coupon code "${code}" already exists.` }, 409);
    }
    const { data, error } = await sb
      .from('tournament_coupons')
      .insert({
        id: `tcoup_${crypto.randomUUID().slice(0, 8)}`,
        code,
        tournament_id: b.tournamentId ? String(b.tournamentId) : null,
        discount_pct: discountPct,
        discount_inr: discountInr,
        max_uses: b.maxUses ? Number(b.maxUses) : null,
        used_count: 0,
        is_active: true,
        expires_at: b.expiresAt ? String(b.expiresAt) : null,
        created_by: auth.sub,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'coupon.create', 'tournament_coupons', (data as { id: string }).id, `Created tournament coupon ${code}`);
    return json({ coupon: data }, 201);
  }

  if (path.startsWith('/api/admin/tournaments/coupons/') && method === 'PATCH') {
    if (auth.role !== 'admin') {
      return json({ error: 'Only administrators can update tournament coupons.' }, 403);
    }
    const couponId = decodeURIComponent(path.replace('/api/admin/tournaments/coupons/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.code !== undefined) updates.code = String(b.code).trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (b.isActive !== undefined) updates.is_active = Boolean(b.isActive);
    if (b.discountPct !== undefined) updates.discount_pct = Math.min(100, Math.max(0, Number(b.discountPct)));
    if (b.discountInr !== undefined) updates.discount_inr = Math.max(0, Number(b.discountInr));
    if (b.maxUses !== undefined) updates.max_uses = b.maxUses ? Number(b.maxUses) : null;
    if (b.expiresAt !== undefined) updates.expires_at = b.expiresAt ? String(b.expiresAt) : null;
    if (b.tournamentId !== undefined) updates.tournament_id = b.tournamentId ? String(b.tournamentId) : null;
    const { data, error } = await sb
      .from('tournament_coupons')
      .update(updates)
      .eq('id', couponId)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ coupon: data });
  }

  if (path.startsWith('/api/admin/tournaments/coupons/') && method === 'DELETE') {
    if (auth.role !== 'admin') {
      return json({ error: 'Only administrators can delete tournament coupons.' }, 403);
    }
    const couponId = decodeURIComponent(path.replace('/api/admin/tournaments/coupons/', ''));
    const { error } = await sb.from('tournament_coupons').delete().eq('id', couponId);
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'coupon.delete', 'tournament_coupons', couponId, `Deleted tournament coupon ${couponId}`);
    return json({ ok: true });
  }

  // Req 13: Delete single pairing (protects recorded results), reset round pairings, withdraw player, delete seating plan
  if (path.startsWith('/api/admin/pairings/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/pairings/', ''));
    const { data: existing } = await sb.from('tournament_pairings').select('id, result, round_id').eq('id', id).maybeSingle();
    if (!existing) return json({ error: 'Pairing not found.' }, 404);
    if ((existing as { result?: string }).result !== 'pending') {
      return json({ error: 'Cannot delete a pairing with a recorded result. Use controlled round correction instead.' }, 409);
    }
    const { error } = await sb.from('tournament_pairings').delete().eq('id', id);
    if (error) return json({ error: error.message }, 400);
    await writeAudit(sb, auth, 'pairing.delete', 'tournament_pairings', id, `Deleted pending pairing ${id}`);
    return json({ ok: true, deletedId: id });
  }

  if (path.startsWith('/api/admin/rounds/') && path.endsWith('/pairings') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const roundId = decodeURIComponent(path.replace('/api/admin/rounds/', '').replace('/pairings', ''));
    const { data: round } = await sb.from('tournament_rounds').select('id, status').eq('id', roundId).maybeSingle();
    if (!round) return json({ error: 'Round not found.' }, 404);
    if ((round as { status?: string }).status === 'completed') {
      return json({ error: 'Completed rounds are protected and cannot be wiped.' }, 409);
    }
    const { data: recorded } = await sb.from('tournament_pairings').select('id').eq('round_id', roundId).neq('result', 'pending');
    if ((recorded ?? []).length > 0) {
      return json({ error: 'Round has recorded game results. Clear results via correction before resetting pairings.' }, 409);
    }
    await sb.from('tournament_pairings').delete().eq('round_id', roundId);
    await sb.from('tournament_rounds').update({ status: 'reset', is_published: false }).eq('id', roundId);
    await writeAudit(sb, auth, 'round.pairings_reset', 'tournament_rounds', roundId, `Reset pairings for round ${roundId}`);
    return json({ ok: true, roundId });
  }

  if (path.startsWith('/api/admin/registrations/') && path.endsWith('/withdraw') && method === 'POST') {
    if (!hasPanelAccess(auth, 'tournaments') && !hasPanelAccess(auth, 'registrations')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const regId = decodeURIComponent(path.replace('/api/admin/registrations/', '').replace('/withdraw', ''));
    const { data: reg } = await sb.from('tournament_registrations').select('*').eq('id', regId).maybeSingle();
    if (!reg) return json({ error: 'Registration not found.' }, 404);
    await sb.from('tournament_registrations').update({ registration_status: 'cancelled', admin_notes: 'Withdrawn by Arbiter/Admin' }).eq('id', regId);
    await sb.from('tournament_pairings').delete().or(`white_registration_id.eq.${regId},black_registration_id.eq.${regId}`).eq('result', 'pending');
    await writeAudit(sb, auth, 'registration.withdraw', 'tournament_registrations', regId, `Withdrew registration ${regId} (account & history preserved)`);
    return json({ ok: true, registrationId: regId, status: 'withdrawn' });
  }

  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/tables') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const tid = decodeURIComponent(path.replace('/api/admin/tournaments/', '').replace('/tables', ''));
    await sb.from('tournament_tables').delete().eq('tournament_id', tid);
    await sb.from('tournament_registrations').update({ table_id: null, table_code: null }).eq('tournament_id', tid);
    await writeAudit(sb, auth, 'tables.delete', 'tournament_tables', tid, `Deleted seating plan for ${tid}`);
    return json({ ok: true, tournamentId: tid });
  }

  // Req 17: Tournament Prospectus PDF Management (S3-backed Supabase Storage)
  if (path.startsWith('/api/admin/tournaments/') && path.endsWith('/prospectus')) {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const tid = decodeURIComponent(path.replace('/api/admin/tournaments/', '').replace('/prospectus', ''));
    if (method === 'POST') {
      const b = (await request.json().catch(() => ({}))) as { fileName?: string; dataBase64?: string; enabled?: boolean };
      const rawB64 = String(b.dataBase64 ?? '').replace(/^data:application\/pdf;base64,/i, '').trim();
      if (!rawB64) return json({ error: 'PDF file dataBase64 is required.' }, 400);
      const bytes = Uint8Array.from(atob(rawB64), (c) => c.charCodeAt(0));
      if (bytes.byteLength > 10 * 1024 * 1024) return json({ error: 'Prospectus PDF must be 10 MB or smaller.' }, 400);
      const storagePath = `prospectus/${tid}-${Date.now()}.pdf`;
      const up = await sb.storage.from('ckc-tournament-media').upload(storagePath, bytes, { contentType: 'application/pdf', upsert: true });
      if (up.error) return json({ error: up.error.message }, 400);
      const fileName = String(b.fileName ?? `${tid}-prospectus.pdf`).replace(/[^a-zA-Z0-9._-]/g, '_');
      const nowIso = new Date().toISOString();
      await sb.from('tournaments').update({
        prospectus_path: storagePath,
        prospectus_file_name: fileName,
        prospectus_size_bytes: bytes.byteLength,
        prospectus_updated_at: nowIso,
        prospectus_enabled: b.enabled !== false,
      }).eq('id', tid);
      await writeAudit(sb, auth, 'prospectus.upload', 'tournaments', tid, `Uploaded prospectus ${fileName} (${bytes.byteLength} bytes)`);
      return json({ ok: true, fileName, sizeBytes: bytes.byteLength, updatedAt: nowIso, enabled: b.enabled !== false });
    }
    if (method === 'PATCH') {
      const b = (await request.json().catch(() => ({}))) as { enabled?: boolean };
      await sb.from('tournaments').update({ prospectus_enabled: Boolean(b.enabled), prospectus_updated_at: new Date().toISOString() }).eq('id', tid);
      return json({ ok: true, enabled: Boolean(b.enabled) });
    }
    if (method === 'DELETE') {
      await sb.from('tournaments').update({ prospectus_path: null, prospectus_file_name: null, prospectus_size_bytes: null, prospectus_enabled: false }).eq('id', tid);
      await writeAudit(sb, auth, 'prospectus.delete', 'tournaments', tid, `Removed prospectus for ${tid}`);
      return json({ ok: true });
    }
  }

  // 9. TEAM & RBAC
  if (path === '/api/admin/team' && method === 'GET') {
    if (!hasPanelAccess(auth, 'team')) return json({ error: 'Permission denied.' }, 403);
    const { data } = await sb.from('users').select('*').neq('role', 'player').order('created_at', { ascending: false });
    return json({ members: (data ?? []).map((u) => ctx.sanitizeUser(u as Record<string, unknown>)) });
  }
  if (path === '/api/admin/team' && method === 'POST') {
    if (!hasPanelAccess(auth, 'team')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const email = String(b.email ?? '').trim().toLowerCase();
    const password = String(b.password ?? '');
    const emailVerificationToken = String(b.emailVerificationToken ?? '').trim();
    if (!email || password.length < 8) return json({ error: 'Valid email and 8+ char password required.' }, 400);
    const verified = emailVerificationToken ? ctx.verifyToken(emailVerificationToken) : null;
    if (!verified || verified.purpose !== 'register_verify' || verified.email !== email) {
      return json({ error: 'Email OTP verification is required or has expired. Please verify the staff email first.' }, 400);
    }
    const { data: existingEmail } = await sb.from('users').select('id').eq('email', email).maybeSingle();
    if (existingEmail) return json({ error: 'An account with this email already exists.' }, 409);
    const username = b.username ? String(b.username).trim().toLowerCase() : null;
    if (username) {
      const { data: existingUsername } = await sb.from('users').select('id').eq('username', username).maybeSingle();
      if (existingUsername) return json({ error: 'This username is already taken.' }, 409);
    }
    const ckcId = await ctx.allocateCkcId(sb, 2026);
    const row = {
      id: `usr_${crypto.randomUUID()}`,
      username,
      full_name: String(b.fullName ?? '').trim(),
      email,
      password_hash: ctx.hashPassword(password),
      phone: b.phone ? String(b.phone).trim() : null,
      role: String(b.role ?? 'custom'),
      panel_permissions: JSON.stringify(Array.isArray(b.panelPermissions) ? b.panelPermissions : []),
      designation: b.designation ? String(b.designation) : null,
      department: b.department ? String(b.department) : null,
      photo_url: b.photoUrl ? String(b.photoUrl).trim() : null,
      show_on_website: b.showOnWebsite !== false,
      is_active: true,
      ckc_player_id: ckcId,
      agreed_to_club_terms: true,
      created_at: new Date().toISOString(),
    };
    const { error } = await sb.from('users').insert(row);
    if (error) return json({ error: error.message }, 400);
    return json({ member: ctx.sanitizeUser(row) }, 201);
  }
  if (path.startsWith('/api/admin/team/') && path.endsWith('/activity') && method === 'GET') {
    if (!hasPanelAccess(auth, 'team')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/team/', '').replace('/activity', ''));
    const { data } = await sb.from('audit_logs').select('*').eq('actor_user_id', id).order('created_at', { ascending: false }).limit(50);
    return json({ logs: data ?? [] });
  }
  if (path.startsWith('/api/admin/team/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'team')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/team/', ''));
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.fullName !== undefined) updates.full_name = String(b.fullName).trim();
    if (b.phone !== undefined) updates.phone = b.phone ? String(b.phone).trim() : null;
    if (b.adminNotes !== undefined) updates.admin_notes = String(b.adminNotes);
    if (b.role !== undefined) updates.role = b.role;
    if (b.panelPermissions !== undefined) {
      updates.panel_permissions = JSON.stringify(
        Array.isArray(b.panelPermissions) ? b.panelPermissions : []
      );
    }
    if (b.designation !== undefined) updates.designation = b.designation;
    if (b.department !== undefined) updates.department = b.department;
    if (b.photoUrl !== undefined) updates.photo_url = b.photoUrl ? String(b.photoUrl).trim() : null;
    if (b.showOnWebsite !== undefined) updates.show_on_website = Boolean(b.showOnWebsite);
    if (b.isActive !== undefined) updates.is_active = Boolean(b.isActive);
    if (typeof b.newPassword === 'string' && b.newPassword.trim()) {
      if (b.newPassword.trim().length < 8) {
        return json({ error: 'New password must be at least 8 characters.' }, 400);
      }
      updates.password_hash = ctx.hashPassword(b.newPassword.trim());
    }
    const { data, error } = await sb.from('users').update(updates).eq('id', id).select('*').single();
    if (error) return json({ error: error.message }, 400);
    return json({ member: ctx.sanitizeUser(data as Record<string, unknown>) });
  }
  if (path.startsWith('/api/admin/team/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'team')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/team/', ''));
    await sb.from('users').update({ is_active: false }).eq('id', id);
    return json({ ok: true });
  }

  // 10. AUDIT LOGS
  if (path === '/api/admin/audit-logs' && method === 'GET') {
    if (!hasPanelAccess(auth, 'audit_logs')) return json({ error: 'Permission denied.' }, 403);
    const limit = Math.min(Math.max(Number(url.searchParams.get('limit') ?? 100), 1), 200);
    const { data } = await sb
      .from('audit_logs')
      .select('id, actor_user_id, actor_username, actor_name, actor_role, action, entity_type, entity_id, summary, ip_address, created_at')
      .order('created_at', { ascending: false })
      .limit(limit);
    const logs = ((data ?? []) as Array<Record<string, unknown>>).map((l) => ({
      ...l,
      actorName: l.actor_name ? String(l.actor_name) : undefined,
      actorEmail: l.actor_username ? String(l.actor_username) : undefined,
      createdAtIso: String(l.created_at ?? ''),
    }));
    return json({ logs });
  }

  // 11. CMS & MARKETING
  if (path === '/api/admin/cms' && method === 'GET') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const [draft, published] = await Promise.all([
      getSettingJson(sb, 'cms_draft_config', DEFAULT_SITE_CMS_CONFIG),
      getSettingJson(sb, 'cms_published_config', DEFAULT_SITE_CMS_CONFIG),
    ]);
    return json({
      draft,
      published,
      hasUnpublishedChanges: JSON.stringify(draft) !== JSON.stringify(published),
    });
  }
  if (path === '/api/admin/cms/upload-image' && method === 'POST') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as { slotKey?: string; dataUrl?: string };
    const slotKey = String(b.slotKey ?? 'site-image').replace(/[^a-zA-Z0-9_-]/g, '_');
    const image = decodeTournamentImage(b.dataUrl);
    const [url] = await uploadTournamentImages(sb, `website-cms-${slotKey}`, [{ kind: 'poster', image }]);
    return json({ url });
  }
  if (path === '/api/admin/cms/draft' && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as {
      draft?: Record<string, unknown>;
      heroBannerDataUrl?: string;
    };
    const draft = (b.draft ?? DEFAULT_SITE_CMS_CONFIG) as Record<string, unknown>;
    if (b.heroBannerDataUrl) {
      const [uploadedHeroUrl] = await uploadTournamentImages(sb, 'website-cms-hero', [
        { kind: 'poster', image: decodeTournamentImage(b.heroBannerDataUrl) },
      ]);
      if (uploadedHeroUrl) {
        const currentHero = (draft.hero as Record<string, unknown> | undefined) ?? {};
        const currentImages = (draft.images as Record<string, unknown> | undefined) ?? {};
        draft.hero = { ...currentHero, bannerImageUrl: uploadedHeroUrl };
        draft.images = { ...currentImages, heroBannerUrl: uploadedHeroUrl };
      }
    }
    await setSettingJson(sb, 'cms_draft_config', draft);
    const published = await getSettingJson(sb, 'cms_published_config', DEFAULT_SITE_CMS_CONFIG);
    return json({ draft, published, hasUnpublishedChanges: JSON.stringify(draft) !== JSON.stringify(published) });
  }
  if (path === '/api/admin/cms/publish' && method === 'POST') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const draft = await getSettingJson(sb, 'cms_draft_config', DEFAULT_SITE_CMS_CONFIG);
    await setSettingJson(sb, 'cms_published_config', draft);
    return json({ draft, published: draft, hasUnpublishedChanges: false });
  }
  if (path === '/api/admin/cms/discard' && method === 'POST') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const published = await getSettingJson(sb, 'cms_published_config', DEFAULT_SITE_CMS_CONFIG);
    await setSettingJson(sb, 'cms_draft_config', published);
    return json({ draft: published, published, hasUnpublishedChanges: false });
  }

  // 11A. TOURNAMENT EMAIL MARKETING LEADS
  if (path === '/api/admin/marketing/leads' && method === 'GET') {
    if (!hasPanelAccess(auth, 'marketing') && !hasPanelAccess(auth, 'emails')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const leads = await getSettingJson<Array<Record<string, unknown>>>(sb, 'marketing_tournament_leads_v1', []);
    return json({ leads });
  }

  if (path === '/api/admin/marketing/leads' && method === 'POST') {
    if (!hasPanelAccess(auth, 'marketing') && !hasPanelAccess(auth, 'emails')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const b = (await request.json().catch(() => ({}))) as {
      name?: string;
      email?: string;
      phone?: string;
      city?: string;
      source?: string;
      leads?: Array<{ name?: string; email?: string; phone?: string; city?: string; source?: string }>;
    };
    const incoming = Array.isArray(b.leads)
      ? b.leads
      : b.email
        ? [{ name: b.name, email: b.email, phone: b.phone, city: b.city, source: b.source }]
        : [];
    if (incoming.length === 0) return json({ error: 'Provide at least one lead with a valid email.' }, 400);

    const existing = await getSettingJson<Array<{
      id: string;
      name: string;
      email: string;
      phone?: string;
      city?: string;
      source?: string;
      createdAtIso: string;
    }>>(sb, 'marketing_tournament_leads_v1', []);
    const existingEmails = new Set(existing.map((l) => l.email.toLowerCase()));

    const nowIso = new Date().toISOString();
    const added: typeof existing = [];
    let skippedCount = 0;

    for (const item of incoming) {
      const emailClean = String(item.email ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean) || existingEmails.has(emailClean)) {
        skippedCount += 1;
        continue;
      }
      existingEmails.add(emailClean);
      const fallbackName = emailClean.split('@')[0].replace(/[._-]+/g, ' ');
      added.push({
        id: `lead_${crypto.randomUUID().slice(0, 10)}`,
        name: String(item.name ?? '').trim() || fallbackName || 'Chess Player',
        email: emailClean,
        phone: item.phone ? String(item.phone).trim() : undefined,
        city: item.city ? String(item.city).trim() : undefined,
        source: item.source ? String(item.source).trim() : 'Marketing Leads',
        createdAtIso: nowIso,
      });
    }

    const updated = [...added, ...existing];
    await setSettingJson(sb, 'marketing_tournament_leads_v1', updated);
    await writeAudit(sb, auth, 'marketing.leads_add', 'marketing_lead', 'bulk', `Added ${added.length} tournament marketing lead(s)`);
    return json({ leads: updated, addedCount: added.length, skippedCount });
  }

  if (path.startsWith('/api/admin/marketing/leads/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'marketing') && !hasPanelAccess(auth, 'emails')) {
      return json({ error: 'Permission denied.' }, 403);
    }
    const leadId = decodeURIComponent(path.replace('/api/admin/marketing/leads/', ''));
    const existing = await getSettingJson<Array<{ id: string }>>(sb, 'marketing_tournament_leads_v1', []);
    const updated = existing.filter((l) => l.id !== leadId);
    await setSettingJson(sb, 'marketing_tournament_leads_v1', updated);
    return json({ ok: true, leads: updated });
  }

  // 11B. BLOG / ARTICLES CMS
  if (path === '/api/admin/blog' && method === 'GET') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const articles = await getSettingJson<BlogArticle[]>(sb, 'blog_articles_v1', DEFAULT_BLOG_ARTICLES);
    return json({ articles });
  }
  if (path === '/api/admin/blog' && method === 'POST') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Partial<BlogArticle>;
    const title = String(b.title ?? '').trim();
    const slug = String(b.slug ?? title)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
    if (!title || !slug) return json({ error: 'Title and valid slug are required.' }, 400);
    const articles = await getSettingJson<BlogArticle[]>(sb, 'blog_articles_v1', DEFAULT_BLOG_ARTICLES);
    if (articles.some((a) => a.slug.toLowerCase() === slug)) {
      return json({ error: 'An article with this slug already exists.' }, 409);
    }
    const nowIso = new Date().toISOString();
    const created: BlogArticle = {
      id: `art_${crypto.randomUUID().slice(0, 8)}`,
      slug,
      title,
      seoTitle: String(b.seoTitle ?? title).trim() || title,
      metaDescription: String(b.metaDescription ?? b.excerpt ?? '').trim(),
      excerpt: String(b.excerpt ?? '').trim(),
      content: String(b.content ?? '').trim(),
      coverImage: String(b.coverImage ?? '/images/hero-chessboard.jpg').trim(),
      coverAlt: String(b.coverAlt ?? title).trim(),
      author: String(b.author ?? 'Chess Knight Club').trim(),
      category: String(b.category ?? 'Chess News').trim(),
      tags: Array.isArray(b.tags) ? b.tags.map((t) => String(t).trim()).filter(Boolean) : [],
      status: b.status === 'published' ? 'published' : 'draft',
      publishedAt: String(b.publishedAt ?? nowIso),
      updatedAt: nowIso,
    };
    const next = [created, ...articles];
    await setSettingJson(sb, 'blog_articles_v1', next);
    await writeAudit(sb, auth, 'blog.create', 'blog_article', created.id, `Created article "${created.title}" (${created.status})`);
    return json({ article: created }, 201);
  }
  if (path.startsWith('/api/admin/blog/') && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/blog/', ''));
    const b = (await request.json().catch(() => ({}))) as Partial<BlogArticle>;
    const articles = await getSettingJson<BlogArticle[]>(sb, 'blog_articles_v1', DEFAULT_BLOG_ARTICLES);
    const idx = articles.findIndex((a) => a.id === id);
    if (idx === -1) return json({ error: 'Article not found.' }, 404);
    const cur = articles[idx];
    const nextSlug = b.slug !== undefined
      ? String(b.slug).trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
      : cur.slug;
    const updated: BlogArticle = {
      ...cur,
      ...b,
      slug: nextSlug || cur.slug,
      tags: Array.isArray(b.tags) ? b.tags.map((t) => String(t).trim()).filter(Boolean) : cur.tags,
      updatedAt: new Date().toISOString(),
    };
    articles[idx] = updated;
    await setSettingJson(sb, 'blog_articles_v1', articles);
    await writeAudit(sb, auth, 'blog.update', 'blog_article', updated.id, `Updated article "${updated.title}" (${updated.status})`);
    return json({ article: updated });
  }
  if (path.startsWith('/api/admin/blog/') && method === 'DELETE') {
    if (!hasPanelAccess(auth, 'cms') && !hasPanelAccess(auth, 'marketing')) return json({ error: 'Permission denied.' }, 403);
    const id = decodeURIComponent(path.replace('/api/admin/blog/', ''));
    const articles = await getSettingJson<BlogArticle[]>(sb, 'blog_articles_v1', DEFAULT_BLOG_ARTICLES);
    const next = articles.filter((a) => a.id !== id);
    await setSettingJson(sb, 'blog_articles_v1', next);
    await writeAudit(sb, auth, 'blog.delete', 'blog_article', id, `Deleted article ${id}`);
    return json({ ok: true });
  }

  // 12. EMAIL CENTER (/api/admin/emails + aliases)
  if ((path === '/api/admin/emails' || path === '/api/admin/email-center') && method === 'GET') {
    const [usersRes, regsRes, waitRes, campRes, leadsList] = await Promise.all([
      sb.from('users').select('id, role'),
      sb.from('tournament_registrations').select('id, payment_status, category_id'),
      sb.from('academy_waitlist').select('id'),
      sb.from('email_campaigns').select('*').order('created_at', { ascending: false }).limit(25),
      getSettingJson<Array<Record<string, unknown>>>(sb, 'marketing_tournament_leads_v1', []),
    ]);
    const players = (usersRes.data ?? []).filter((u: Record<string, unknown>) => u.role === 'player');
    const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;
    return json({
      smtpStatus: {
        configured: Boolean(smtp.user && smtp.pass),
        host: smtp.host,
        port: smtp.port,
        user: smtp.user,
      },
      recipientCounts: {
        all_players: players.length,
        confirmed_players: regs.filter((r) => r.payment_status === 'paid_verified').length,
        pending_players: regs.filter((r) => r.payment_status === 'pending_payment').length,
        category_u19: regs.filter((r) => r.category_id === 'u19').length,
        category_u15: regs.filter((r) => r.category_id === 'u15').length,
        category_u13: regs.filter((r) => r.category_id === 'u13').length,
        category_open: regs.filter((r) => r.category_id === 'open').length,
        waitlist: (waitRes.data ?? []).length,
        marketing_leads: leadsList.length,
      },
      templates: [
        { key: 'welcome', label: 'Welcome Email', subject: 'Welcome to Chess Knight Club', bodyText: 'Dear {{player_name}},\n\nWelcome to Chess Knight Club! Your permanent CKC Player ID ({{ckc_player_id}}) is ready.' },
        {
          key: 'tournament_promo',
          label: 'Tournament Information & Invitation (With Poster)',
          subject: 'Join Chess Knight Club Tournament — Registrations Open!',
          bodyText:
            'Dear {{player_name}},\n\nYou are invited to participate in our upcoming Chess Knight Club Over-The-Board Tournament!\n\n• Categories: Under 13, Under 15, Under 19 & Open\n• Cash Prizes, Trophies, Medals & Official Certificates\n• Transparent Swiss Pairings & Live Standings\n\nReserve your seat now: https://www.chessknightclub.in/tournaments\n\nSee you at the board!\nTeam Chess Knight Club',
        },
        { key: 'registration', label: 'Registration Confirmation', subject: 'Tournament Registration Confirmed', bodyText: 'Dear {{player_name}},\n\nYour tournament registration is confirmed.' },
        { key: 'payment', label: 'Payment Confirmation', subject: 'Payment Verified — Chess Knight Club', bodyText: 'Dear {{player_name}},\n\nYour entry fee payment is verified.' },
        { key: 'schedule_change', label: 'Schedule Update', subject: 'Tournament Schedule Update', bodyText: 'Dear {{player_name}},\n\nImportant schedule update from Chess Knight Club.' },
        { key: 'winner_notice', label: 'Winner Announcement', subject: 'Congratulations — Chess Knight Club Results', bodyText: 'Dear {{player_name}},\n\nCongratulations on your tournament finish!' },
        { key: 'custom', label: 'Custom Announcement', subject: 'Chess Knight Club Update', bodyText: '' },
      ],
      campaigns: campRes.data ?? [],
    });
  }

  if (path === '/api/admin/emails/verify-smtp' && method === 'POST') {
    return json({
      configured: Boolean(smtp.user && smtp.pass),
      verified: Boolean(smtp.user && smtp.pass),
      host: smtp.host,
      port: smtp.port,
      user: smtp.user,
    });
  }

  if ((path === '/api/admin/emails/send' || path === '/api/admin/email-center/send') && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      targetGroup?: string;
      singleRecipientEmail?: string;
      singleEmail?: string;
      tournamentId?: string;
      templateKey?: string;
      subject?: string;
      bodyText?: string;
      imageUrl?: string;
      leadIds?: string[];
    };
    const subject = String(b.subject ?? 'Chess Knight Club Update').trim();
    const bodyText = String(b.bodyText ?? '').trim();
    if (!subject || !bodyText) return json({ error: 'Subject and bodyText are required.' }, 400);

    let resolvedImageUrl = b.imageUrl ? String(b.imageUrl).trim() : '';
    let tournamentTitle = '';
    if (b.tournamentId) {
      const { data: tourRow } = await sb
        .from('tournaments')
        .select('title, poster_path')
        .eq('id', b.tournamentId)
        .maybeSingle();
      if (tourRow) {
        tournamentTitle = String((tourRow as { title?: string }).title ?? '');
        if (!resolvedImageUrl) {
          resolvedImageUrl = String(
            (tourRow as { poster_path?: string }).poster_path || ''
          ).trim();
        }
      }
    }
    if (resolvedImageUrl && resolvedImageUrl.startsWith('/')) {
      resolvedImageUrl = `https://www.chessknightclub.in${resolvedImageUrl}`;
    }

    const recipientMap = new Map<string, { email: string; name: string; playerId: string }>();
    const addRecipient = (emailRaw: unknown, nameRaw?: unknown, playerIdRaw?: unknown) => {
      const emailClean = String(emailRaw ?? '').trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailClean)) return;
      if (!recipientMap.has(emailClean)) {
        recipientMap.set(emailClean, {
          email: emailClean,
          name: String(nameRaw ?? '').trim() || 'Chess Player',
          playerId: String(playerIdRaw ?? '').trim() || 'CKC Player',
        });
      }
    };

    const singleTarget = b.singleEmail || b.singleRecipientEmail;
    if (b.targetGroup === 'single' || singleTarget) {
      if (singleTarget) addRecipient(singleTarget, 'Player');
    } else if (b.targetGroup === 'marketing_leads') {
      const leads = await getSettingJson<Array<{ id: string; name?: string; email?: string }>>(
        sb,
        'marketing_tournament_leads_v1',
        []
      );
      const filterIds = Array.isArray(b.leadIds) && b.leadIds.length > 0 ? new Set(b.leadIds) : null;
      for (const lead of leads) {
        if (filterIds && !filterIds.has(lead.id)) continue;
        addRecipient(lead.email, lead.name);
      }
    } else if (b.targetGroup === 'all_players') {
      const { data } = await sb.from('users').select('email, full_name, ckc_player_id').eq('role', 'player');
      for (const u of (data ?? []) as Array<Record<string, unknown>>) {
        addRecipient(u.email, u.full_name, u.ckc_player_id);
      }
    } else if (b.targetGroup === 'waitlist') {
      const { data } = await sb.from('academy_waitlist').select('email, full_name');
      for (const w of (data ?? []) as Array<Record<string, unknown>>) {
        addRecipient(w.email, w.full_name);
      }
    } else {
      let query = sb
        .from('tournament_registrations')
        .select('email, player_name, ckc_player_id, payment_status, category_id, tournament_id');
      if (b.tournamentId) query = query.eq('tournament_id', b.tournamentId);
      const { data } = await query;
      for (const r of (data ?? []) as Array<Record<string, unknown>>) {
        if (b.targetGroup === 'confirmed_players' && r.payment_status !== 'paid_verified') continue;
        if (b.targetGroup === 'pending_players' && r.payment_status !== 'pending_payment') continue;
        if (b.targetGroup?.startsWith('category_') && r.category_id !== b.targetGroup.replace('category_', '')) continue;
        addRecipient(r.email, r.player_name, r.ckc_player_id);
      }
    }

    if (recipientMap.size === 0) return json({ error: 'No matching recipients found.' }, 400);

    const escapeHtml = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    const ctaHref = b.tournamentId
      ? `https://www.chessknightclub.in/tournaments/${encodeURIComponent(b.tournamentId)}`
      : 'https://www.chessknightclub.in/tournaments';

    let sentCount = 0;
    let failedCount = 0;
    let lastError = '';
    const recipientSample: string[] = [];

    for (const rec of recipientMap.values()) {
      if (recipientSample.length < 5) recipientSample.push(rec.email);
      const personalizedSubject = subject
        .replaceAll('{{player_name}}', rec.name)
        .replaceAll('{{ckc_player_id}}', rec.playerId);
      const personalizedBody = bodyText
        .replaceAll('{{player_name}}', rec.name)
        .replaceAll('{{ckc_player_id}}', rec.playerId);

      const safeBodyHtml = escapeHtml(personalizedBody).replace(/\n/g, '<br/>');
      const imageBlockHtml = resolvedImageUrl
        ? `<div style="margin:0 0 18px;overflow:hidden;border-radius:12px;border:1px solid #e4e4e7"><img src="${escapeHtml(resolvedImageUrl)}" alt="${escapeHtml(tournamentTitle || 'Chess Knight Club Tournament')}" style="display:block;width:100%;max-height:360px;object-fit:cover" /></div>`
        : '';

      const html = `<div style="font-family:Arial,sans-serif;background:#09090b;padding:28px 16px;color:#111"><div style="max-width:600px;margin:auto;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #27272a"><div style="background:#09090b;color:#ffffff;padding:22px 24px"><p style="margin:0;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#d4af37">Chess Knight Club &bull; Official Communication</p><h1 style="margin:8px 0 0;font-size:20px;line-height:1.3">${escapeHtml(personalizedSubject)}</h1></div><div style="padding:24px">${imageBlockHtml}<div style="font-size:14px;line-height:1.65;color:#27272a">${safeBodyHtml}</div><div style="margin:24px 0 8px"><a href="${ctaHref}" style="display:inline-block;background:#09090b;color:#ffffff;text-decoration:none;font-weight:700;font-size:13px;padding:12px 24px;border-radius:999px">View Tournament &amp; Register &rarr;</a></div><div style="margin-top:20px;padding:12px 14px;background:#f4f4f5;border-left:4px solid #09090b;border-radius:6px;font-size:12px;color:#52525b"><strong>Chess Knight Club Desk</strong> &bull; <a href="https://www.chessknightclub.in" style="color:#09090b">chessknightclub.in</a></div></div></div></div>`;

      const mail = await sendZohoSmtpWorker(smtp, {
        to: rec.email,
        subject: personalizedSubject,
        text: personalizedBody,
        html,
      });
      if (mail.sent) sentCount += 1;
      else {
        failedCount += 1;
        if (!lastError && mail.reason) lastError = mail.reason;
      }
    }

    const deliveryStatus =
      !smtp.user || !smtp.pass
        ? 'stored_smtp_unconfigured'
        : sentCount > 0 && failedCount === 0
          ? 'sent'
          : sentCount > 0
            ? 'partial'
            : 'failed';

    const campaignRow = {
      id: `camp_${crypto.randomUUID()}`,
      template_key: b.templateKey ?? 'custom',
      target_group: b.targetGroup ?? 'single',
      tournament_id: b.tournamentId || null,
      subject,
      body_text: bodyText,
      recipient_count: recipientMap.size,
      sent_count: sentCount,
      failed_count: failedCount,
      delivery_status: deliveryStatus,
      recipient_sample: recipientSample,
      error_summary: lastError || null,
      sent_by: auth.sub,
      created_at: new Date().toISOString(),
    };

    await sb
      .from('email_campaigns')
      .insert({
        id: campaignRow.id,
        template_key: campaignRow.template_key,
        target_group: campaignRow.target_group,
        subject: campaignRow.subject,
        body_text: campaignRow.body_text,
        recipient_count: campaignRow.recipient_count,
        sent_count: campaignRow.sent_count,
        failed_count: campaignRow.failed_count,
        sent_by: campaignRow.sent_by,
        created_at: campaignRow.created_at,
      })
      .then(() => undefined, () => undefined);

    return json({
      ok: sentCount > 0,
      sentCount,
      failedCount,
      totalRecipients: recipientMap.size,
      campaign: campaignRow,
    });
  }

  // 13. SETTINGS & CHANGE PASSWORD
  if (path === '/api/admin/settings' && method === 'GET') {
    const settings = await getSettingJson(sb, 'club_settings', {
      organizationName: 'Chess Knight Club',
      registrationCode: 'CKC-2026',
      allowPublicRegistrations: true,
      requireKycForTournament: false,
      maxRegistrationsPerEmail: 5,
      certificateSignatoryName: 'Aman Kumar',
      certificateSignatoryTitle: 'Founder, Chess Knight Club',
      maintenanceMode: false,
      maintenanceBannerText: '',
    });
    return json({
      settings,
      diagnostics: {
        storageEngine: 'supabase_postgres',
        hasExplicitJwtSecret: true,
        nodeEnv: 'production',
        smtpConfigured: Boolean(smtp.user && smtp.pass),
        smtpUser: smtp.user,
        gateways: { razorpay: false, cashfree: false, phonepe: false, payu: false },
      },
    });
  }

  if (path === '/api/admin/settings' && method === 'PATCH') {
    if (!hasPanelAccess(auth, 'settings')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as { settings?: Record<string, unknown> };
    if (b.settings) await setSettingJson(sb, 'club_settings', b.settings);
    return json({ settings: b.settings });
  }

  // 13B. SCHEDULED DOWNTIME / MAINTENANCE MODE
  if (path === '/api/admin/downtime' && method === 'GET') {
    if (!hasPanelAccess(auth, 'settings')) return json({ error: 'Permission denied.' }, 403);
    const downtime = await getSettingJson(sb, 'downtime_config_v1', {
      enabled: false,
      title: 'Website Under Development & Scheduled Maintenance',
      message:
        'Chess Knight Club is currently undergoing scheduled development and system upgrades. We will be back online shortly.',
      startsAt: '',
      endsAt: '',
      notifyUsers: true,
    });
    if (downtime.enabled && downtime.endsAt) {
      const endStr = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(downtime.endsAt)
        ? `${downtime.endsAt}:00+05:30`
        : downtime.endsAt;
      const endMs = new Date(endStr).getTime();
      if (Number.isFinite(endMs) && Date.now() >= endMs) {
        downtime.enabled = false;
        await setSettingJson(sb, 'downtime_config_v1', downtime).catch(() => {});
      }
    }
    return json({ downtime });
  }

  if (path === '/api/admin/downtime' && method === 'PUT') {
    if (auth.role !== 'admin') return json({ error: 'Only Super Admin can enable or disable website downtime.' }, 403);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const enabled = Boolean(b.enabled);
    const title = String(b.title ?? 'Website Under Development & Scheduled Maintenance').trim();
    const message = String(
      b.message ??
        'Chess Knight Club is currently undergoing scheduled development and system upgrades.'
    ).trim();
    const startsAt = String(b.startsAt ?? '').trim();
    const endsAt = String(b.endsAt ?? '').trim();
    const notifyUsers = b.notifyUsers !== false;
    const sendEmailsNow = Boolean(b.sendEmailsNow ?? (enabled && notifyUsers));

    const prev = await getSettingJson<Record<string, unknown>>(sb, 'downtime_config_v1', {});
    let emailsSentCount = 0;
    let lastNotifiedAt = typeof prev.lastNotifiedAt === 'string' ? prev.lastNotifiedAt : undefined;
    let lastNotifiedCount =
      typeof prev.lastNotifiedCount === 'number' ? prev.lastNotifiedCount : undefined;

    if (sendEmailsNow) {
      const { data: users } = await sb
        .from('users')
        .select('email, full_name, role')
        .eq('is_active', true);
      const recipients = (users ?? []) as Array<{
        email?: string;
        full_name?: string;
        role?: string;
      }>;
      const startLabel = startsAt ? new Date(startsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Immediately';
      const endLabel = endsAt ? new Date(endsAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) : 'Shortly';
      const subject = `Scheduled Maintenance Notice — Chess Knight Club`;
      const html = `<div style="font-family:Arial,sans-serif;background:#09090b;padding:32px 16px;color:#111"><div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;overflow:hidden"><div style="background:#000;color:#fff;padding:24px"><p style="margin:0;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#d4af37">Chess Knight Club • Maintenance Notice</p><h1 style="margin:8px 0 0;font-size:20px">${title}</h1></div><div style="padding:28px;color:#27272a"><p>${message}</p><div style="margin:18px 0;padding:14px;background:#f4f4f5;border-radius:10px;font-size:13px"><strong>Downtime Starts:</strong> ${startLabel} IST<br/><strong>Expected Back Online:</strong> ${endLabel} IST</div><p style="font-size:12px;color:#52525b">During this window, public services are paused while our team completes upgrades. Thank you for your patience.<br/><br/>— Chess Knight Club Team<br/>https://chessknightclub.in</p></div></div></div>`;
      const text = `${title}\n\n${message}\n\nDowntime Starts: ${startLabel} IST\nExpected Back Online: ${endLabel} IST\n\n— Chess Knight Club Team`;

      // Send in batches of 10 concurrently
      for (let i = 0; i < recipients.length; i += 10) {
        const batch = recipients.slice(i, i + 10);
        const results = await Promise.allSettled(
          batch
            .filter((u) => u.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email))
            .map((u) => sendZohoSmtpWorker(smtp, { to: String(u.email), subject, text, html }))
        );
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value.sent) emailsSentCount += 1;
        }
      }
      lastNotifiedAt = new Date().toISOString();
      lastNotifiedCount = emailsSentCount;
    }

    const downtime = {
      enabled,
      title,
      message,
      startsAt,
      endsAt,
      notifyUsers,
      lastNotifiedAt,
      lastNotifiedCount,
    };
    await setSettingJson(sb, 'downtime_config_v1', downtime);
    await writeAudit(
      sb,
      auth,
      enabled ? 'downtime.enable' : 'downtime.disable',
      'site_settings',
      'downtime_config_v1',
      `${enabled ? 'Enabled' : 'Disabled'} downtime (${startsAt || 'now'} -> ${endsAt || 'TBA'}). Emails sent: ${emailsSentCount}`
    );
    return json({ downtime, emailsSentCount });
  }

  if (path === '/api/admin/settings/change-password' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { currentPassword?: string; newPassword?: string };
    if (!b.currentPassword || !b.newPassword || b.newPassword.length < 8) {
      return json({ error: 'Current password and new password (8+ chars) are required.' }, 400);
    }
    const { data: row } = await sb.from('users').select('password_hash').eq('id', auth.sub).maybeSingle();
    if (!row || !ctx.verifyPassword(b.currentPassword, String((row as { password_hash: string }).password_hash))) {
      return json({ error: 'Current password is incorrect.' }, 401);
    }
    await sb.from('users').update({ password_hash: ctx.hashPassword(b.newPassword) }).eq('id', auth.sub);
    return json({ ok: true });
  }

  // 13. LICHESS ADMIN INTEGRATION
  if (path === '/api/admin/lichess/status' && method === 'GET') {
    const token = ctx.lichessToken?.trim();
    if (!token) {
      return json({
        configured: false,
        valid: false,
        message: 'LICHESS_API_TOKEN is not set in Cloudflare Worker secrets.',
      });
    }
    const acc = await lichessJson('/api/account', { LICHESS_API_TOKEN: token });
    if (!acc.ok || !acc.data) {
      return json({
        configured: true,
        valid: false,
        message: acc.error || 'Lichess token is invalid or revoked.',
      });
    }
    const username = String((acc.data as { id?: string; username?: string }).id ?? '');
    const teamsRes = await lichessJson<Array<{ id: string; name: string }>>(
      `/api/team/of/${encodeURIComponent(username)}`,
      { LICHESS_API_TOKEN: token }
    );
    return json({
      configured: true,
      valid: true,
      username: (acc.data as { username?: string }).username ?? username,
      url: (acc.data as { url?: string }).url ?? `https://lichess.org/@/${username}`,
      teams: Array.isArray(teamsRes.data) ? teamsRes.data : [],
    });
  }

  if (path === '/api/admin/lichess/puzzles/import-daily' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const res = await lichessJson<{
      game?: { id?: string; pgn?: string };
      puzzle?: { id?: string; rating?: number; themes?: string[]; solution?: string[]; initialPly?: number };
    }>('/api/puzzle/daily', { LICHESS_API_TOKEN: ctx.lichessToken });
    if (!res.ok || !res.data?.puzzle) {
      return json({ error: res.error || 'Failed to fetch Lichess daily puzzle.' }, 400);
    }
    const p = res.data.puzzle;
    const firstMove = p.solution?.[0] ?? 'e2e4';
    const motif = p.themes?.[0] ?? 'tactics';
    const title = `Lichess Daily #${p.id ?? 'Puzzle'} (${p.rating ?? 1500})`;
    const pgnMoves = res.data.game?.pgn ?? '';
    const { data: saved, error } = await sb
      .from('academy_puzzles')
      .insert({
        id: `puz_li_${p.id ?? crypto.randomUUID().slice(0, 8)}`,
        title,
        motif,
        difficulty: (p.rating ?? 1500) >= 1800 ? 'Advanced' : (p.rating ?? 1500) >= 1300 ? 'Intermediate' : 'Beginner',
        fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
        solution_move: firstMove,
        hint: `Lichess themes: ${(p.themes ?? []).join(', ')}. Game PGN: ${pgnMoves.slice(0, 120)}`,
        points: 15,
        is_published: true,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ puzzle: saved, lichessPuzzle: p }, 201);
  }

  if (path === '/api/admin/lichess/study/import' && method === 'POST') {
    if (!hasPanelAccess(auth, 'academy')) return json({ error: 'Permission denied.' }, 403);
    const b = (await request.json().catch(() => ({}))) as {
      studyId?: string;
      title?: string;
      courseId?: string;
    };
    const raw = String(b.studyId ?? '').trim();
    const match = raw.match(/([A-Za-z0-9]{8})/);
    const studyId = match ? match[1] : raw;
    if (!studyId || studyId.length < 6) {
      return json({ error: 'Valid 8-character Lichess Study ID or URL is required.' }, 400);
    }
    const headRes = await lichessFetch(`/api/study/${encodeURIComponent(studyId)}.pgn`, {
      LICHESS_API_TOKEN: ctx.lichessToken,
    });
    if (!headRes.ok) {
      return json({ error: `Could not access Lichess study ${studyId} (HTTP ${headRes.status}).` }, 400);
    }
    const studyUrl = `https://lichess.org/study/${studyId}`;
    const { data, error } = await sb
      .from('academy_library')
      .insert({
        id: `lib_${crypto.randomUUID().slice(0, 8)}`,
        course_id: b.courseId ? String(b.courseId) : null,
        title: String(b.title ?? `Lichess Study (${studyId})`).trim(),
        resource_type: 'pgn',
        url: studyUrl,
        description: `Imported from Lichess Study ${studyId}`,
        is_published: true,
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ item: data, studyUrl }, 201);
  }

  if (path === '/api/admin/lichess/tournaments/create' && method === 'POST') {
    if (!hasPanelAccess(auth, 'tournaments')) return json({ error: 'Permission denied.' }, 403);
    const token = ctx.lichessToken?.trim();
    if (!token) {
      return json(
        { error: 'LICHESS_API_TOKEN is not configured or invalid in Cloudflare Worker secrets.' },
        400
      );
    }
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const format = String(b.format ?? 'arena').toLowerCase();
    const name = String(b.name ?? 'CKC Online Tournament').trim().slice(0, 30);
    const ckcTournamentId = b.ckcTournamentId ? String(b.ckcTournamentId).trim() : '';

    const form = new URLSearchParams();
    form.set('name', name);
    form.set('rated', String(b.rated !== false));
    if (b.description) form.set('description', String(b.description));

    let endpoint = '/api/tournament';
    if (format === 'swiss') {
      const teamId = String(b.teamId ?? '').trim();
      if (!teamId) {
        return json({ error: 'Lichess Team ID is required to create a Swiss tournament.' }, 400);
      }
      endpoint = `/api/swiss/new/${encodeURIComponent(teamId)}`;
      form.set('clock.limit', String(Number(b.clockMinutes ?? 10) * 60));
      form.set('clock.increment', String(Number(b.clockIncrement ?? 5)));
      form.set('nbRounds', String(Number(b.nbRounds ?? 5)));
    } else {
      form.set('clockTime', String(Number(b.clockMinutes ?? 5)));
      form.set('clockIncrement', String(Number(b.clockIncrement ?? 3)));
      form.set('minutes', String(Number(b.durationMinutes ?? 60)));
      form.set('waitMinutes', String(Number(b.waitMinutes ?? 10)));
    }

    const res = await lichessJson<{ id?: string }>(
      endpoint,
      { LICHESS_API_TOKEN: token },
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      }
    );
    if (!res.ok || !res.data?.id) {
      return json({ error: res.error || 'Failed to create Lichess tournament.' }, 400);
    }
    const lichessId = res.data.id;
    const lichessUrl =
      format === 'swiss'
        ? `https://lichess.org/swiss/${lichessId}`
        : `https://lichess.org/tournament/${lichessId}`;

    if (ckcTournamentId) {
      await sb
        .from('tournaments')
        .update({ lichess_id: lichessId, lichess_url: lichessUrl })
        .eq('id', ckcTournamentId);
    }
    await writeAudit(
      sb,
      auth,
      'lichess.tournament_create',
      'tournament',
      ckcTournamentId || lichessId,
      `Created Lichess ${format} tournament ${lichessUrl}.`
    );
    return json({ ok: true, lichessId, lichessUrl, tournament: res.data }, 201);
  }

  return json({ error: `Admin endpoint ${method} ${path} is not yet implemented on Worker.` }, 404);
}
