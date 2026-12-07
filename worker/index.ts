import crypto from 'node:crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { InvalidTournamentImage, tournamentMediaFields } from '../server/services/tournamentMedia';
import { DEFAULT_SITE_CMS_CONFIG } from '../src/data/cmsDefaults';
import { DEFAULT_BLOG_ARTICLES } from '../src/data/blogDefaults';
import type { BlogArticle } from '../src/types/ckc';
import { computeCategoryStandings, type EnginePairingInput } from '../src/lib/tournamentEngine';
import { handleAdminApi } from './admin';
import {
  handlePublicAppControlApi,
  handlePublicAppReleaseApi,
  type R2BucketLike,
} from './appReleases';
import { handleAppPushApi } from './pushNotifications';
import {
  getPlayerLiveSeatingCards,
  handleArbiterAndSeatingApi,
} from './arbiterAndSeating';
import { handleTeamConnectApi } from './teamConnect';
import { sendZohoSmtpWorker, type WorkerSmtpConfig } from './smtp';
import { lichessJson, lichessNdjson, lichessFetch } from './lichess';
import {
  cachedPublicJson,
  invalidatePublicCaches,
  rewriteDeepPublicMediaUrls,
  toCloudflareMediaProxyUrl,
} from './edgeCache';

export interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  BACKEND_ORIGIN?: string;
  SUPABASE_URL?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  CKC_JWT_SECRET?: string;
  ZOHO_SMTP_HOST?: string;
  ZOHO_SMTP_PORT?: string;
  ZOHO_SMTP_USER?: string;
  ZOHO_SMTP_PASS?: string;
  CKC_BUSINESS_EMAIL?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  LICHESS_API_TOKEN?: string;
  CKC_RELEASES_BUCKET?: R2BucketLike;
  R2_PUBLIC_BASE_URL?: string;
  LIVEKIT_URL?: string;
  LIVEKIT_API_KEY?: string;
  LIVEKIT_API_SECRET?: string;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function getSupabase(env: Env): SupabaseClient {
  if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error(
      'SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in Cloudflare Worker Variables/Secrets.'
    );
  }
  return createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

function getJwtSecret(env: Env): string {
  return env.CKC_JWT_SECRET?.trim() || 'ckc-worker-fallback-secret-set-CKC_JWT_SECRET';
}

function getSmtpConfig(env: Env): WorkerSmtpConfig {
  return {
    host: env.ZOHO_SMTP_HOST?.trim() || 'smtp.zoho.in',
    port: Number(env.ZOHO_SMTP_PORT ?? 465),
    user: env.ZOHO_SMTP_USER?.trim() || 'business@chessknightclub.in',
    pass: env.ZOHO_SMTP_PASS?.trim() || '',
  };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
}

function base64UrlDecode(input: string): string {
  const padded = input + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(
    padded.replaceAll('-', '+').replaceAll('_', '/'),
    'base64'
  ).toString('utf8');
}

function signJwt(payload: Record<string, unknown>, secret: string, ttlSeconds: number): string {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds }));
  const sig = base64UrlEncode(crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest());
  return `${header}.${body}.${sig}`;
}

function verifyJwt<T = Record<string, unknown>>(token: string, secret: string): T | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;
    const [header, body, sig] = parts;
    const expected = base64UrlEncode(
      crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest()
    );
    if (sig !== expected) return null;
    const parsed = JSON.parse(base64UrlDecode(body)) as { exp?: number } & T;
    if (!parsed.exp || Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function parseJsonArray<T = string>(raw: unknown): T[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw as T[];
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function sanitizeUser(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    username: (row.username as string | null) ?? null,
    fullName: String(row.full_name),
    firstName: (row.first_name as string | null) ?? null,
    lastName: (row.last_name as string | null) ?? null,
    fatherName: (row.father_name as string | null) ?? null,
    motherName: (row.mother_name as string | null) ?? null,
    dateOfBirth: (row.date_of_birth as string | null) ?? null,
    aadhaarMasked: (row.aadhaar_masked as string | null) ?? null,
    district: (row.district as string | null) ?? null,
    state: (row.state as string | null) ?? null,
    address: (row.address as string | null) ?? null,
    photoUploaded: Boolean(row.photo_path),
    photoUrl: (row.photo_url as string | null) ?? null,
    showOnWebsite: row.show_on_website !== false && row.show_on_website !== 0,
    lichessUsername: (row.lichess_username as string | null) ?? null,
    aadhaarUploaded: Boolean(row.aadhaar_photo_path),
    agreedToClubTerms: Boolean(row.agreed_to_club_terms),
    email: String(row.email),
    phone: (row.phone as string | null) ?? null,
    city: (row.city as string | null) ?? null,
    birthYear: (row.birth_year as number | null) ?? null,
    role: (row.role as string) || 'player',
    panelPermissions: parseJsonArray(row.panel_permissions as string | null),
    designation: (row.designation as string | null) ?? null,
    department: (row.department as string | null) ?? null,
    isActive: row.is_active !== false && row.is_active !== 0,
    ckcPlayerId: String(row.ckc_player_id),
    playerIdStatus: (row.player_id_status as string) || 'verified',
    adminNotes: (row.admin_notes as string) || '',
    createdAtIso: String(row.created_at),
  };
}

function formatOtpEmail(purpose: 'register_verify' | 'password_reset', code: string, email: string) {
  const isReset = purpose === 'password_reset';
  const title = isReset
    ? 'Password Reset Verification Code'
    : 'Verify Your Email — Chess Knight Club Registration';
  const subject = isReset
    ? `[Chess Knight Club] Password Reset OTP: ${code}`
    : `[Chess Knight Club] Email Verification OTP: ${code}`;
  const intro = isReset
    ? 'Enter the 6-digit code below to reset your Chess Knight Club account password.'
    : 'Enter the 6-digit code below to verify your email and complete your Chess Knight Club registration.';
  const html = `<div style="font-family:Arial,sans-serif;background:#09090b;padding:32px 16px;color:#111"><div style="max-width:520px;margin:auto;background:#fff;border-radius:16px;overflow:hidden"><div style="background:#000;color:#fff;padding:24px"><p style="margin:0;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#aaa">Chess Knight Club</p><h1 style="margin:8px 0 0;font-size:20px">${title}</h1></div><div style="padding:28px;text-align:center"><p style="font-size:14px;color:#27272a;text-align:left">${intro}</p><div style="margin:22px auto;display:inline-block;background:#09090b;color:#fff;border-radius:12px;padding:14px 32px;font-family:monospace;font-size:32px;font-weight:800;letter-spacing:8px">${code}</div><p style="font-size:12px;color:#52525b">Valid for 10 minutes. Sent to ${email}.</p></div></div></div>`;
  const text = `${title}\n\n${intro}\n\nYour 6-digit OTP code: ${code}\nValid for 10 minutes.`;
  return { subject, text, html };
}

function formatWelcomeEmail(playerName: string, ckcPlayerId: string, email: string) {
  const subject = `Welcome to Chess Knight Club — Your CKC Player ID: ${ckcPlayerId}`;
  const html = `<div style="font-family:Arial,sans-serif;background:#09090b;padding:32px 16px;color:#111"><div style="max-width:560px;margin:auto;background:#fff;border-radius:16px;overflow:hidden"><div style="background:#000;color:#fff;padding:24px"><p style="margin:0;font-size:10px;letter-spacing:2px;text-transform:uppercase;color:#aaa">Chess Knight Club • Official Player ID</p><h1 style="margin:8px 0 0;font-size:20px">Welcome to Chess Knight Club!</h1></div><div style="padding:28px"><p>Dear <strong>${playerName}</strong>,</p><p>Your permanent CKC Player ID is now active:</p><div style="margin:18px 0;padding:16px;background:#09090b;color:#fff;border-radius:12px;text-align:center;font-family:monospace;font-size:26px;font-weight:800">${ckcPlayerId}</div><p style="font-size:12px;color:#52525b">Registered Email: ${email}<br/>Website: https://chessknightclub.in</p></div></div></div>`;
  const text = `Dear ${playerName},\n\nWelcome to Chess Knight Club!\nYour Permanent CKC Player ID: ${ckcPlayerId}\nRegistered Email: ${email}\n\nhttps://chessknightclub.in`;
  return { subject, text, html };
}

function readCookie(request: Request, name: string): string {
  const cookieHeader = request.headers.get('Cookie') || '';
  if (!cookieHeader) return '';
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const k = part.slice(0, idx).trim();
    if (k === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return '';
}

function buildSessionCookie(token: string, maxAgeSeconds: number, request: Request): string {
  const host = new URL(request.url).hostname.toLowerCase();
  const isProd = host === 'chessknightclub.in' || host.endsWith('.chessknightclub.in');
  const domainPart = isProd ? '; Domain=.chessknightclub.in' : '';
  const securePart = isProd || new URL(request.url).protocol === 'https:' ? '; Secure' : '';
  return `ckc_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${domainPart}${securePart}`;
}

function jsonWithCookie(data: unknown, cookie: string, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Set-Cookie': cookie,
    },
  });
}

async function getAuthUser(request: Request, env: Env) {
  const auth = request.headers.get('Authorization') || '';
  const bearer = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  const queryToken = new URL(request.url).searchParams.get('token')?.trim() || '';
  const token = bearer || readCookie(request, 'ckc_session') || queryToken;
  if (!token) return null;
  const payload = verifyJwt<{ sub: string; email: string; role: string; panelPermissions?: string[]; ckcPlayerId?: string }>(token, getJwtSecret(env));
  if (!payload) return null;
  return payload;
}

async function readSiteSetting<T>(sb: SupabaseClient, key: string, fallback: T): Promise<T> {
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

function parseIstMs(value?: string): number | null {
  if (!value || !value.trim()) return null;
  const v = value.trim();
  const normalized = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) ? `${v}:00+05:30` : v;
  const ms = new Date(normalized).getTime();
  return Number.isFinite(ms) ? ms : null;
}

interface DowntimeState {
  enabled: boolean;
  title: string;
  message: string;
  startsAt: string;
  endsAt: string;
  notifyUsers?: boolean;
  lastNotifiedAt?: string;
  lastNotifiedCount?: number;
}

const DEFAULT_DOWNTIME: DowntimeState = {
  enabled: false,
  title: 'Website Under Development & Scheduled Maintenance',
  message: 'Chess Knight Club is undergoing scheduled upgrades.',
  startsAt: '',
  endsAt: '',
};

async function getActiveDowntime(sb: SupabaseClient): Promise<{ active: boolean; downtime: DowntimeState }> {
  const dt = await readSiteSetting<DowntimeState>(sb, 'downtime_config_v1', DEFAULT_DOWNTIME);
  if (!dt.enabled) return { active: false, downtime: dt };
  const now = Date.now();
  const endMs = parseIstMs(dt.endsAt);
  if (endMs !== null && now >= endMs) {
    const disabled = { ...dt, enabled: false };
    await sb
      .from('site_settings')
      .upsert(
        { id: 'downtime_config_v1', draft_config: disabled, published_config: disabled, updated_at: new Date().toISOString() },
        { onConflict: 'id' }
      )
      .then(() => undefined, () => undefined);
    return { active: false, downtime: disabled };
  }
  const startMs = parseIstMs(dt.startsAt);
  if (startMs !== null && now < startMs) {
    return { active: false, downtime: dt };
  }
  return { active: true, downtime: dt };
}

async function allocateCkcId(sb: SupabaseClient, year = 2026): Promise<string> {
  const { data, error } = await sb.rpc('allocate_ckc_player_id', { p_year: year });
  if (error || typeof data !== 'string') {
    throw new Error(`Failed to allocate CKC Player ID: ${error?.message ?? 'unknown error'}`);
  }
  return data;
}

async function handleApi(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();
  const sb = getSupabase(env);
  const smtp = getSmtpConfig(env);
  const jwtSecret = getJwtSecret(env);

  // Edge-cached Public Media Proxy (offloads public Supabase Storage posters/APKs to CDN)
  if (path === '/api/media/public' && method === 'GET') {
    const pathParam = url.searchParams.get('p')?.trim() ?? '';
    const targetRaw = url.searchParams.get('u')?.trim() ?? '';
    let fetchUrl = '';

    if (pathParam) {
      if (!pathParam.startsWith('/storage/v1/object/public/') || pathParam.includes('..')) {
        return json({ error: 'Only public club media paths are permitted.' }, 403);
      }
      const supaBase = String(env.SUPABASE_URL ?? '').replace(/\/+$/, '');
      if (!supaBase) return json({ error: 'Storage backend not configured.' }, 500);
      fetchUrl = `${supaBase}${pathParam}`;
    } else {
      let parsedTarget: URL;
      try {
        parsedTarget = new URL(targetRaw);
      } catch {
        return json({ error: 'Invalid media URL.' }, 400);
      }
      const supaOrigin = env.SUPABASE_URL ? new URL(env.SUPABASE_URL).origin : '';
      const isAllowedSupabase =
        (parsedTarget.protocol === 'https:' && parsedTarget.hostname.endsWith('.supabase.co')) ||
        (supaOrigin && parsedTarget.origin === supaOrigin) ||
        parsedTarget.hostname === 'api.chessknightclub.in';
      const isPublicMediaCdn =
        parsedTarget.protocol === 'https:' && parsedTarget.hostname === 'media.chessknightclub.in';
      if (
        !isPublicMediaCdn &&
        (!isAllowedSupabase || !parsedTarget.pathname.startsWith('/storage/v1/object/public/'))
      ) {
        return json({ error: 'Only public club media URLs are permitted.' }, 403);
      }
      fetchUrl = parsedTarget.toString();
    }

    const edgeCache =
      typeof caches !== 'undefined' && 'default' in caches
        ? (caches as unknown as { default: Cache }).default
        : null;
    const cacheKey = new Request(url.toString(), { method: 'GET' });
    if (edgeCache) {
      const cached = await edgeCache.match(cacheKey);
      if (cached) {
        const headers = new Headers(cached.headers);
        headers.set('X-CKC-Cache', 'HIT-EDGE');
        return new Response(cached.body, { status: cached.status, headers });
      }
    }

    const upstream = await fetch(fetchUrl);
    if (!upstream.ok) {
      return new Response(upstream.body, { status: upstream.status });
    }
    const headers = new Headers();
    headers.set('Content-Type', upstream.headers.get('Content-Type') || 'application/octet-stream');
    const len = upstream.headers.get('Content-Length');
    if (len) headers.set('Content-Length', len);
    headers.set('Cache-Control', 'public, max-age=604800, s-maxage=2592000, immutable');
    headers.set('X-CKC-Cache', 'MISS');
    const res = new Response(upstream.body, { status: 200, headers });
    if (edgeCache) {
      const putPromise = edgeCache.put(cacheKey, res.clone()).catch(() => undefined);
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(putPromise);
      } else {
        await putPromise;
      }
    }
    return res;
  }

  // Health
  if (path === '/api/health' && method === 'GET') {
    return json({
      ok: true,
      service: 'chess-knight-club-worker',
      database: 'supabase_postgres',
      supabaseConfigured: Boolean(env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY),
      smtpConfigured: Boolean(smtp.user && smtp.pass),
      timestamp: new Date().toISOString(),
    });
  }

  // Site Config (Edge cached 5m, purged on admin CMS save)
  if (path === '/api/site-config' && method === 'GET') {
    return cachedPublicJson(
      request,
      url.origin,
      '/api/site-config',
      300,
      async () => {
        const cfg = await readSiteSetting(sb, 'cms_published_config', DEFAULT_SITE_CMS_CONFIG);
        return { config: rewriteDeepPublicMediaUrls(cfg, url.origin) };
      },
      ctx
    );
  }

  // Public Downtime Status (never cached so enable/disable takes effect immediately)
  if (path === '/api/downtime' && method === 'GET') {
    const { active, downtime } = await getActiveDowntime(sb);
    return new Response(JSON.stringify({ downtime: { ...downtime, active } }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store, no-cache, must-revalidate',
      },
    });
  }

  // Enforce Scheduled Downtime / Maintenance Mode on non-admin public/player APIs
  {
    const { active: downtimeActive, downtime: dt } = await getActiveDowntime(sb);
    const isExemptPath =
      path === '/api/health' ||
      path === '/api/downtime' ||
      path.startsWith('/api/auth/') ||
      path.startsWith('/api/admin/') ||
      path.startsWith('/api/payments/') ||
      path === '/api/verify-payment' ||
      path.startsWith('/api/verify') ||
      path.startsWith('/api/app/releases/');
    if (downtimeActive && !isExemptPath) {
      const authCheck = await getAuthUser(request, env).catch(() => null);
      const isPrivileged = authCheck && authCheck.role !== 'player';
      if (!isPrivileged) {
        return new Response(
          JSON.stringify({
            error: dt.message || 'Chess Knight Club is currently undergoing scheduled maintenance.',
            maintenance: true,
            downtime: { ...dt, active: true },
          }),
          {
            status: 503,
            headers: {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
            },
          }
        );
      }
    }
  }

  // Mobile App Hybrid Release & Update Management (Public)
  if (path === '/api/app/releases/latest' && method === 'GET') {
    return cachedPublicJson(
      request,
      url.origin,
      `${path}${url.search}`,
      120,
      async () => {
        const res = await handlePublicAppReleaseApi({
          request,
          path,
          method,
          url,
          sb,
          r2Bucket: env.CKC_RELEASES_BUCKET,
        });
        const data = (await res?.json().catch(() => ({ release: null }))) as Record<string, unknown>;
        if (data?.release && typeof data.release === 'object') {
          const rel = data.release as Record<string, unknown>;
          if (typeof rel.apkDownloadUrl === 'string') {
            rel.apkDownloadUrl = toCloudflareMediaProxyUrl(rel.apkDownloadUrl, url.origin);
          }
        }
        return data;
      },
      ctx
    );
  }

  const appReleaseRes = await handlePublicAppReleaseApi({
    request,
    path,
    method,
    url,
    sb,
    r2Bucket: env.CKC_RELEASES_BUCKET,
  });
  if (appReleaseRes) return appReleaseRes;

  if (path === '/api/app/control' && method === 'GET') {
    return cachedPublicJson(
      request,
      url.origin,
      '/api/app/control',
      120,
      async () => {
        const res = await handlePublicAppControlApi({ path, method, sb });
        return res ? res.json().catch(() => ({})) : {};
      },
      ctx
    );
  }

  const appControlRes = await handlePublicAppControlApi({ path, method, sb });
  if (appControlRes) return appControlRes;

  if (path.startsWith('/api/app/push/') || path.startsWith('/api/app/notifications')) {
    const pushAuth = await getAuthUser(request, env);
    const pushRes = await handleAppPushApi({ request, path, method, sb, auth: pushAuth });
    if (pushRes) return pushRes;
  }

  // Public Blog Articles (Edge cached 5m)
  if (path === '/api/blog' && method === 'GET') {
    return cachedPublicJson(
      request,
      url.origin,
      '/api/blog',
      300,
      async () => {
        const articles = await readSiteSetting<BlogArticle[]>(sb, 'blog_articles_v1', DEFAULT_BLOG_ARTICLES);
        const published = articles
          .filter((a) => a.status === 'published')
          .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
          .map((a) => rewriteDeepPublicMediaUrls(a, url.origin));
        return { articles: published };
      },
      ctx
    );
  }

  if (path.startsWith('/api/blog/') && method === 'GET') {
    const slug = decodeURIComponent(path.replace('/api/blog/', '')).trim().toLowerCase();
    const articles = await readSiteSetting<BlogArticle[]>(sb, 'blog_articles_v1', DEFAULT_BLOG_ARTICLES);
    const article = articles.find((a) => a.status === 'published' && a.slug.toLowerCase() === slug);
    if (!article) return json({ error: 'Article not found.' }, 404);
    return json({ article: rewriteDeepPublicMediaUrls(article, url.origin) });
  }

  // Public Announcements (Edge cached 2m)
  if (path === '/api/announcements' && method === 'GET') {
    return cachedPublicJson(
      request,
      url.origin,
      '/api/announcements',
      120,
      async () => {
        const { data } = await sb
          .from('announcements')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(50);
        const list = (data ?? []).map((a: Record<string, unknown>) => ({
          id: a.id,
          category: a.category,
          title: a.title,
          dateLabel: a.date_label,
          statusTag: a.status_tag,
          summary: a.summary,
          details: parseJsonArray((a.details ?? a.details_json) as string | null),
          isPublished: a.is_published !== false && a.is_published !== 0,
          scheduledFor: a.scheduled_for ?? null,
          imageUrl: toCloudflareMediaProxyUrl(a.image_url as string | null, url.origin),
          targetGroup: a.target_group ?? 'all_players',
        }));
        return { announcements: list };
      },
      ctx
    );
  }

  // Public CKC Team Members (Edge cached 5m; offload inline base64 photos to binary photo endpoint)
  if (path.startsWith('/api/team/') && path.endsWith('/photo') && method === 'GET') {
    const memberId = decodeURIComponent(path.slice('/api/team/'.length, -'/photo'.length)).trim();
    if (!memberId) return json({ error: 'Member ID required.' }, 400);
    const { data: member } = await sb
      .from('users')
      .select('id, role, is_active, show_on_website, photo_url')
      .eq('id', memberId)
      .maybeSingle();
    const row = member as Record<string, unknown> | null;
    if (!row || row.role === 'player' || !row.is_active || row.show_on_website === false || row.show_on_website === 0) {
      return json({ error: 'Team member photo not found.' }, 404);
    }
    const raw = String(row.photo_url ?? '').trim();
    if (!raw) return json({ error: 'Photo not found.' }, 404);
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return Response.redirect(raw, 302);
    }
    const match = raw.match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return json({ error: 'Unsupported photo format.' }, 404);
    const bytes = Buffer.from(match[2], 'base64');
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': match[1],
        'Content-Length': String(bytes.byteLength),
        'Cache-Control': 'public, max-age=604800, immutable',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  if (path === '/api/team' && method === 'GET') {
    return cachedPublicJson(
      request,
      url.origin,
      '/api/team',
      300,
      async () => {
        const { data } = await sb
          .from('users')
          .select('id, full_name, role, designation, department, email, photo_url, is_active, show_on_website, created_at')
          .neq('role', 'player')
          .eq('is_active', true)
          .order('created_at', { ascending: true });
        const members = ((data ?? []) as Array<Record<string, unknown>>)
          .filter((m) => m.show_on_website !== false && m.show_on_website !== 0)
          .map((m) => {
            const rawPhoto = m.photo_url as string | null;
            let resolvedPhoto: string | null = null;
            if (rawPhoto && rawPhoto.startsWith('data:image/')) {
              const ver = crypto.createHash('sha1').update(rawPhoto).digest('hex').slice(0, 8);
              resolvedPhoto = `${url.origin}/api/team/${encodeURIComponent(String(m.id))}/photo?v=${ver}`;
            } else {
              resolvedPhoto = toCloudflareMediaProxyUrl(rawPhoto, url.origin);
            }
            return {
              id: String(m.id),
              fullName: String(m.full_name ?? ''),
              role: String(m.role ?? 'staff'),
              designation: (m.designation as string | null) ?? null,
              department: (m.department as string | null) ?? null,
              email: String(m.email ?? ''),
              photoUrl: resolvedPhoto,
            };
          });
        return { members };
      },
      ctx
    );
  }

  // Public Tournaments (Edge cached 2m, media URLs routed through Cloudflare CDN proxy)
  if (path === '/api/tournaments' && method === 'GET') {
    return cachedPublicJson(
      request,
      url.origin,
      '/api/tournaments',
      120,
      async () => {
        const { data: tours } = await sb
          .from('tournaments')
          .select('*')
          .neq('status', 'draft')
          .order('start_date_iso', { ascending: true });
        const { data: cats } = await sb
          .from('tournament_categories')
          .select('*')
          .order('sort_order', { ascending: true });
        const tournaments = (tours ?? []).map((t: Record<string, unknown>) => {
          const media = tournamentMediaFields(t);
          return {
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
            registrationOpenAt: t.registration_open_at ?? t.registration_opens_at ?? null,
            registrationCloseAt: t.registration_close_at ?? t.registration_closes_at ?? null,
            registrationOpensAt: t.registration_open_at ?? t.registration_opens_at ?? null,
            registrationClosesAt: t.registration_close_at ?? t.registration_closes_at ?? null,
            capacity: t.capacity,
            prizePoolInr: Number(t.prize_pool_inr ?? 0),
            prizeSummaryNote: t.prize_summary_note,
            rulesText: t.rules_text,
            eligibilitySummary: t.eligibility_summary,
            organizer: t.organizer,
            contactEmail: t.contact_email,
            contactPhone: t.contact_phone,
            ...media,
            posterUrl: toCloudflareMediaProxyUrl(media.posterUrl, url.origin),
            galleryUrls: Array.isArray(media.galleryUrls)
              ? media.galleryUrls.map((g) => toCloudflareMediaProxyUrl(g, url.origin) || g)
              : [],
            sponsors: parseJsonArray(t.sponsors ?? t.sponsors_json),
            status: t.status,
            isFeatured: Boolean(t.is_featured),
            isArchived: Boolean(t.is_archived),
            updatedAt: t.updated_at,
            categories: (cats ?? [])
              .filter((c: Record<string, unknown>) => c.tournament_id === t.id)
              .map((c: Record<string, unknown>) => ({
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
          };
        });
        return { tournaments };
      },
      ctx
    );
  }

  // Account-linked Tournament Registration Draft (owner-only, safe fields, 24h TTL)
  if (path.startsWith('/api/tournaments/') && path.endsWith('/draft')) {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const tid = decodeURIComponent(path.replace('/api/tournaments/', '').replace('/draft', '')).trim();
    if (!tid) return json({ error: 'Tournament ID is required.' }, 400);
    const draftKey = `reg_draft:${auth.sub}:${tid}`;

    if (method === 'GET') {
      const { data } = await sb
        .from('site_settings')
        .select('published_config, draft_config')
        .eq('id', draftKey)
        .maybeSingle();
      const row = data as { published_config?: unknown; draft_config?: unknown } | null;
      const raw = row?.draft_config ?? row?.published_config;
      if (!raw) return json({ draft: null });
      const parsed =
        typeof raw === 'string'
          ? (() => {
              try {
                return JSON.parse(raw) as Record<string, unknown>;
              } catch {
                return null;
              }
            })()
          : (raw as Record<string, unknown>);
      if (!parsed || parsed.userId !== auth.sub || parsed.tournamentId !== tid) {
        return json({ draft: null });
      }
      const expiresAtMs = Number(parsed.expiresAtMs ?? 0);
      if (!Number.isFinite(expiresAtMs) || Date.now() >= expiresAtMs) {
        await sb.from('site_settings').delete().eq('id', draftKey).then(() => undefined, () => undefined);
        return json({ draft: null });
      }
      return json({ draft: parsed });
    }

    if (method === 'PUT') {
      const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const nowMs = Date.now();
      const ttlMs = 24 * 60 * 60 * 1000;
      const safeDraft = {
        userId: auth.sub,
        tournamentId: tid,
        categoryId: String(b.categoryId ?? 'open').slice(0, 64),
        step: String(b.step ?? 'details').slice(0, 32),
        playerName: String(b.playerName ?? '').slice(0, 120),
        email: String(b.email ?? '').slice(0, 160),
        phone: String(b.phone ?? '').slice(0, 40),
        city: String(b.city ?? '').slice(0, 80),
        preferredGateway: String(b.preferredGateway ?? 'razorpay').slice(0, 32),
        couponCode: String(b.couponCode ?? '').slice(0, 40),
        updatedAtMs: nowMs,
        expiresAtMs: nowMs + ttlMs,
      };
      const nowIso = new Date(nowMs).toISOString();
      const { error } = await sb.from('site_settings').upsert(
        {
          id: draftKey,
          published_config: safeDraft,
          draft_config: safeDraft,
          updated_at: nowIso,
        },
        { onConflict: 'id' }
      );
      if (error) return json({ error: error.message }, 400);
      return json({ draft: safeDraft });
    }

    if (method === 'DELETE') {
      await sb.from('site_settings').delete().eq('id', draftKey).then(() => undefined, () => undefined);
      return json({ ok: true });
    }
  }

  // Public Tournament Results
  if (path.startsWith('/api/tournaments/') && path.endsWith('/results') && method === 'GET') {
    const tid = decodeURIComponent(path.replace('/api/tournaments/', '').replace('/results', ''));
    const { data } = await sb
      .from('tournament_results')
      .select('*')
      .eq('tournament_id', tid)
      .eq('is_published', true)
      .order('rank_position', { ascending: true });
    return json({ results: data ?? [] });
  }

  // Public Live Rounds, Pairings & Standings (Edge cached 30s, purged on admin mutations)
  if (path.startsWith('/api/tournaments/') && path.endsWith('/live') && method === 'GET') {
    const tid = decodeURIComponent(path.replace('/api/tournaments/', '').replace('/live', ''));
    const categoryKey = url.searchParams.get('categoryKey')?.trim() || 'open';
    return cachedPublicJson(
      request,
      url.origin,
      `${path}?categoryKey=${encodeURIComponent(categoryKey)}`,
      30,
      async () => {
        const { data: pubRounds } = await sb
          .from('tournament_rounds')
          .select('*')
          .eq('tournament_id', tid)
          .eq('category_key', categoryKey)
          .eq('is_published', true)
          .order('round_number', { ascending: true });
        const roundIds = ((pubRounds ?? []) as Array<Record<string, unknown>>).map((r) => String(r.id));
        if (roundIds.length === 0) {
          return { rounds: [], pairings: [], standings: [] };
        }
        const [pairingsRes, regsRes] = await Promise.all([
          sb
            .from('tournament_pairings')
            .select('*')
            .in('round_id', roundIds)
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
        return { rounds: pubRounds ?? [], pairings: pairingsRes.data ?? [], standings };
      },
      ctx
    );
  }

  // Public Tournament Registration
  if (path === '/api/registrations' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const tournamentId = String(b.tournamentId ?? 'mind-masters-open-s2').trim();
    const categoryId = String(b.categoryId ?? 'open').trim();
    const playerName = String(b.playerName ?? '').trim();
    const email = String(b.email ?? '').trim().toLowerCase();
    const phone = String(b.phone ?? '').trim();
    const city = String(b.city ?? 'India').trim() || 'India';
    const rawGateway = String(
      b.preferredPaymentGateway ?? b.preferredGateway ?? ''
    )
      .trim()
      .toLowerCase();
    const hasLiveOnlineGateway = Boolean(
      env.RAZORPAY_KEY_ID?.trim() && env.RAZORPAY_KEY_SECRET?.trim()
    );
    const requestedGateway =
      !rawGateway || rawGateway === 'pending'
        ? hasLiveOnlineGateway
          ? 'razorpay'
          : 'offline'
        : rawGateway === 'cashfree' || rawGateway === 'phonepe' || rawGateway === 'payu'
          ? 'razorpay'
          : rawGateway;
    const isOfflineMode =
      ['offline', 'venue', 'cash', 'upi', 'bank_transfer', 'pending'].includes(requestedGateway) ||
      !hasLiveOnlineGateway;
    const joinWaitlist = Boolean(b.joinWaitlist);

    if (
      ![
        'razorpay',
        'offline',
        'venue',
        'cash',
        'upi',
        'bank_transfer',
        'pending',
      ].includes(requestedGateway)
    ) {
      return json({ error: 'Unsupported payment option.' }, 400);
    }
    if (playerName.length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || phone.length < 7) {
      return json({ error: 'Valid player name, email, and phone are required.' }, 400);
    }

    const safeTournamentLookup = tournamentId.replace(/[,()]/g, '').trim();
    let { data: tour } = safeTournamentLookup
      ? await sb
          .from('tournaments')
          .select('*')
          .or(`id.eq.${safeTournamentLookup},slug.eq.${safeTournamentLookup}`)
          .maybeSingle()
      : { data: null };
    if (!tour && safeTournamentLookup) {
      const { data: allTours } = await sb.from('tournaments').select('*');
      const needle = safeTournamentLookup.toLowerCase();
      tour =
        ((allTours ?? []) as Array<Record<string, unknown>>).find(
          (t) =>
            String(t.id ?? '').toLowerCase() === needle ||
            String(t.slug ?? '').toLowerCase() === needle
        ) ?? null;
    }
    if (!tour) {
      return json({ error: 'Selected tournament was not found.' }, 404);
    }
    const tRow = tour as {
      id: string;
      title: string;
      status: string;
      is_published?: boolean | number;
      is_archived?: boolean | number;
      registration_open_at?: string | null;
      registration_close_at?: string | null;
      registration_opens_at?: string | null;
      registration_closes_at?: string | null;
    };
    const resolvedTournamentId = tRow.id;
    if (
      Boolean(tRow.is_archived) ||
      tRow.is_published === false ||
      tRow.is_published === 0 ||
      !['upcoming', 'registration_open'].includes(tRow.status)
    ) {
      return json(
        {
          error: `Registrations are not currently open for ${tRow.title} (status: ${tRow.status}).`,
        },
        400
      );
    }
    const openAtRaw = tRow.registration_open_at ?? tRow.registration_opens_at;
    if (openAtRaw) {
      const opensMs = Date.parse(openAtRaw);
      if (!Number.isNaN(opensMs) && Date.now() < opensMs) {
        return json({ error: `Registrations have not opened yet for ${tRow.title}.` }, 400);
      }
    }
    const closeAtRaw = tRow.registration_close_at ?? tRow.registration_closes_at;
    if (closeAtRaw) {
      const closesMs = Date.parse(closeAtRaw);
      if (!Number.isNaN(closesMs) && Date.now() > closesMs) {
        return json({ error: `Registration deadline has passed for ${tRow.title}.` }, 400);
      }
    }

    const { data: cat } = await sb
      .from('tournament_categories')
      .select('*')
      .eq('tournament_id', resolvedTournamentId)
      .or(`category_key.eq.${categoryId},id.eq.${categoryId}`)
      .maybeSingle();
    if (!cat) {
      return json({ error: 'Invalid tournament category selected.' }, 400);
    }
    const cRow = cat as {
      category_key?: string;
      name: string;
      entry_fee_inr: number;
      max_seats?: number | null;
      is_enabled?: boolean | number;
      registration_open?: boolean | number;
    };
    const resolvedCategoryKey = String(cRow.category_key ?? categoryId);
    if (
      cRow.is_enabled === false ||
      cRow.is_enabled === 0 ||
      cRow.registration_open === false ||
      cRow.registration_open === 0
    ) {
      return json({ error: `Registration is currently closed for ${cRow.name}.` }, 400);
    }

    const rawCkcInput = b.ckcPlayerIdInput ?? b.ckcPlayerId;
    const requestedCkcId = rawCkcInput ? String(rawCkcInput).trim().toUpperCase() : '';
    const { data: existingRegs } = await sb
      .from('tournament_registrations')
      .select('id, email, phone, player_name, ckc_player_id, payment_status, registration_status, is_waitlisted')
      .eq('tournament_id', resolvedTournamentId)
      .eq('category_id', resolvedCategoryKey);
    const activeRegs = (existingRegs ?? []).filter(
      (r: Record<string, unknown>) =>
        r.payment_status !== 'cancelled' &&
        r.payment_status !== 'refunded' &&
        r.registration_status !== 'cancelled' &&
        r.registration_status !== 'rejected'
    );
    const normPhone = phone.replace(/\D/g, '').slice(-10);
    const normName = playerName.toLowerCase().replace(/\s+/g, ' ').trim();
    const duplicate = activeRegs.find((r: Record<string, unknown>) => {
      if (String(r.email ?? '').toLowerCase() === email) return true;
      if (requestedCkcId && String(r.ckc_player_id ?? '').toUpperCase() === requestedCkcId) return true;
      const rPhone = String(r.phone ?? '').replace(/\D/g, '').slice(-10);
      const rName = String(r.player_name ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
      return Boolean(normPhone && rPhone === normPhone && rName === normName);
    });
    if (duplicate) {
      return json(
        {
          error: `An active registration already exists for ${playerName} (${email}) in ${cRow.name}.`,
        },
        409
      );
    }

    const confirmedCount = activeRegs.filter(
      (r: Record<string, unknown>) => !r.is_waitlisted
    ).length;
    const isFull = cRow.max_seats != null && confirmedCount >= Number(cRow.max_seats);
    if (isFull && !joinWaitlist) {
      return json(
        {
          error: `${cRow.name} has reached its maximum seat capacity (${cRow.max_seats}).`,
          full: true,
        },
        409
      );
    }

    const catName = String(cRow.name ?? categoryId.toUpperCase());
    let fee = Number(cRow.entry_fee_inr ?? 400);
    const couponCode = b.couponCode ? String(b.couponCode).trim().toUpperCase() : '';
    if (couponCode) {
      const { data: coup } = await sb
        .from('tournament_coupons')
        .select('*')
        .eq('code', couponCode)
        .eq('is_active', true)
        .maybeSingle();
      if (coup) {
        const cp = coup as {
          id: string;
          tournament_id?: string | null;
          discount_pct?: number;
          discount_inr?: number;
          max_uses?: number | null;
          used_count?: number;
          expires_at?: string | null;
        };
        const notExpired = !cp.expires_at || Date.parse(cp.expires_at) > Date.now();
        const underLimit = cp.max_uses == null || Number(cp.used_count ?? 0) < Number(cp.max_uses);
        const matchesTour =
          !cp.tournament_id ||
          cp.tournament_id === resolvedTournamentId ||
          cp.tournament_id === tournamentId;
        if (notExpired && underLimit && matchesTour) {
          const pctDiscount = Math.round((fee * Number(cp.discount_pct ?? 0)) / 100);
          const flatDiscount = Number(cp.discount_inr ?? 0);
          fee = Math.max(0, fee - Math.max(pctDiscount, flatDiscount));
          await sb
            .from('tournament_coupons')
            .update({ used_count: Number(cp.used_count ?? 0) + 1 })
            .eq('id', cp.id);
        }
      }
    }
    const auth = await getAuthUser(request, env);
    const { data: u } = await sb
      .from('users')
      .select('id, ckc_player_id')
      .eq('email', email)
      .maybeSingle();
    const regId = `reg_${crypto.randomUUID()}`;
    const orderGatewayLabel = isOfflineMode ? 'offline' : requestedGateway;
    const orderId = `ckc_${orderGatewayLabel}_${Date.now()}`;
    const ckcId = requestedCkcId || ((u as { ckc_player_id?: string } | null)?.ckc_player_id ?? null);
    const nowIso = new Date().toISOString();
    const isFreeCoupon = !isFull && fee === 0 && Boolean(couponCode);
    const registrationStatus = isFull ? 'waitlisted' : isFreeCoupon ? 'approved' : 'pending';
    const verificationMode = isFreeCoupon
      ? 'coupon_100'
      : isOfflineMode
        ? 'offline_pending'
        : 'gateway_pending';
    const paymentState = isFull
      ? 'waitlisted'
      : isFreeCoupon
        ? 'verified'
        : 'pending_payment';
    const insertPayload = {
      id: regId,
      user_id: auth?.sub ?? (u as { id?: string } | null)?.id ?? null,
      ckc_player_id: ckcId,
      tournament_id: resolvedTournamentId,
      category_id: resolvedCategoryKey,
      category_name: catName,
      entry_fee_inr: fee,
      player_name: playerName,
      email,
      phone,
      city,
      preferred_gateway: requestedGateway,
      order_id: orderId,
      payment_status: paymentState,
      registration_status: registrationStatus,
      is_waitlisted: isFull,
      verification_mode: verificationMode,
      admin_notes: isFreeCoupon
        ? `100% coupon discount applied (${couponCode}).`
        : isOfflineMode
          ? `Offline/venue payment selected (${requestedGateway}). Awaiting staff/finance payment verification.`
          : couponCode
            ? `Coupon applied: ${couponCode}`
            : null,
      created_at: nowIso,
    };

    let { error } = await sb.from('tournament_registrations').insert(insertPayload);
    if (
      error &&
      (error.code === '23514' ||
        error.code === 'PGRST204' ||
        /check constraint|preferred_gateway|entry_fee_inr|verification_mode/i.test(
          error.message ?? ''
        ))
    ) {
      const legacyGateway = requestedGateway === 'razorpay' ? 'razorpay' : 'razorpay';
      const legacyPayload: Record<string, unknown> = {
        ...insertPayload,
        preferred_gateway: legacyGateway,
        entry_fee_inr: fee > 0 ? fee : 1,
        admin_notes: [
          insertPayload.admin_notes,
          isOfflineMode ? `[OFFLINE_MODE:${requestedGateway}]` : null,
          fee === 0 ? '[WAIVED_FEE_INR:0]' : null,
        ]
          .filter(Boolean)
          .join(' ') || null,
      };
      if (/verification_mode/i.test(error.message ?? '') || error.code === 'PGRST204') {
        delete legacyPayload.verification_mode;
      }
      const retry = await sb.from('tournament_registrations').insert(legacyPayload);
      if (
        retry.error &&
        (retry.error.code === 'PGRST204' || /verification_mode/i.test(retry.error.message ?? ''))
      ) {
        delete legacyPayload.verification_mode;
        const retry2 = await sb.from('tournament_registrations').insert(legacyPayload);
        error = retry2.error;
      } else {
        error = retry.error;
      }
    }
    if (error) return json({ error: error.message }, 400);

    await sendZohoSmtpWorker(getSmtpConfig(env), {
      to: email,
      subject: `[Chess Knight Club] Tournament Registration Confirmed (${isOfflineMode ? 'Offline Payment' : 'Pending Payment'}) — ${tRow.title}`,
      text: `Dear ${playerName},\n\nYour registration for ${tRow.title} (${catName}) has been recorded.\nRegistration ID: ${regId}\nOrder Ref: ${orderId}\nEntry Fee: INR ${fee}\nStatus: ${isFull ? 'Waitlisted' : isOfflineMode ? 'Pending Offline Payment / Verification' : 'Pending Payment'}\nPayment Mode: ${isOfflineMode ? 'Offline (Cash / UPI / Bank Transfer / Venue Desk)' : requestedGateway.toUpperCase()}\nCKC Player ID: ${ckcId || 'Pending / Guest'}\n\nhttps://www.chessknightclub.in`,
    }).catch(() => undefined);

    return json(
      {
        registration: {
          id: regId,
          tournamentId: resolvedTournamentId,
          tournamentTitle: tRow.title,
          categoryId: resolvedCategoryKey,
          categoryName: catName,
          entryFeeInr: fee,
          playerName,
          email,
          phone,
          city,
          ckcPlayerId: ckcId,
          preferredPaymentGateway: requestedGateway,
          preferredGateway: requestedGateway,
          orderId,
          paymentStatus: 'pending_payment',
          registrationStatus,
          paymentState,
          verificationMode,
          isOfflinePayment: isOfflineMode,
          gatewayConfigured: hasLiveOnlineGateway,
          isWaitlisted: isFull,
          gatewayMessage: isFull
            ? `Added to waitlist for ${catName} (${regId}). We will notify you if a seat opens.`
            : isOfflineMode
              ? `Registration ${regId} confirmed for ${catName} (INR ${fee}). Online payments are currently inactive — complete payment offline (Cash / UPI / Venue Desk) referencing ${orderId}.`
              : `Order ${orderId} recorded for ${catName} (INR ${fee}).`,
          createdAtIso: nowIso,
        },
      },
      201
    );
  }

  // Create Razorpay Order (Standard Web Checkout)
  if (path === '/api/create-order' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const amount = Math.round(Number(b.amount ?? 0));
    const currency = String(b.currency ?? 'INR').trim().toUpperCase() || 'INR';
    const receipt = String(b.receipt ?? `ckc_rcpt_${Date.now()}`).trim().slice(0, 40);

    if (!Number.isFinite(amount) || amount < 100) {
      return json({ error: 'Amount must be at least 100 paise (INR 1).' }, 400);
    }

    const keyId = env.RAZORPAY_KEY_ID?.trim();
    const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      return json({ error: 'Razorpay credentials are not configured on server.' }, 401);
    }

    const basicAuth = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
    try {
      const rzpRes = await fetch('https://api.razorpay.com/v1/orders', {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basicAuth}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ amount, currency, receipt }),
      });

      const rzpBody = (await rzpRes.json().catch(() => ({}))) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (rzpRes.status === 401 || rzpRes.status === 403) {
        return json(
          { error: rzpBody.error?.description ?? 'Razorpay authentication failed.' },
          401
        );
      }
      if (!rzpRes.ok || !rzpBody.id) {
        return json(
          { error: rzpBody.error?.description ?? 'Failed to create Razorpay order.' },
          500
        );
      }

      return json({
        order_id: rzpBody.id,
        amount: rzpBody.amount ?? amount,
        currency: rzpBody.currency ?? currency,
        key_id: keyId,
      });
    } catch (err) {
      return json(
        { error: err instanceof Error ? err.message : 'Razorpay API request failed.' },
        500
      );
    }
  }

  // Retry / Resume Pending or Failed Razorpay Payment (Req 01 — Idempotent, No Duplicate Registrations)
  if (path === '/api/payments/retry-order' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const registrationId = String(b.registrationId ?? '').trim();
    if (!registrationId) {
      return json({ error: 'registrationId is required.' }, 400);
    }
    const auth = await getAuthUser(request, env);
    const { data: reg, error: regErr } = await sb
      .from('tournament_registrations')
      .select('*')
      .eq('id', registrationId)
      .maybeSingle();
    if (regErr || !reg) {
      return json({ error: 'Registration not found.' }, 404);
    }
    const r = reg as {
      id: string;
      user_id?: string | null;
      email: string;
      player_name: string;
      phone: string;
      tournament_id: string;
      category_name: string;
      entry_fee_inr: number;
      order_id?: string | null;
      payment_status: string;
      registration_status: string;
    };
    const reqEmail = String(b.email ?? '').trim().toLowerCase();
    const isOwner =
      (auth && (auth.role !== 'player' || auth.sub === r.user_id || auth.email.toLowerCase() === r.email.toLowerCase())) ||
      (reqEmail && reqEmail === r.email.toLowerCase());
    if (!isOwner) {
      return json({ error: 'Not authorized to retry payment for this registration.' }, 403);
    }
    if (r.payment_status === 'paid_verified') {
      return json({ alreadyPaid: true, order_id: r.order_id, registration: r });
    }

    const keyId = env.RAZORPAY_KEY_ID?.trim();
    const keySecret = env.RAZORPAY_KEY_SECRET?.trim();
    if (!keyId || !keySecret) {
      return json({ error: 'Razorpay credentials are not configured on server.' }, 401);
    }
    const basicAuth = Buffer.from(`${keyId}:${keySecret}`, 'utf8').toString('base64');
    const amountPaise = Math.max(100, Math.round(Number(r.entry_fee_inr ?? 0) * 100));
    const existingOrderId = String(r.order_id ?? '').trim();

    if (existingOrderId.startsWith('order_')) {
      const checkRes = await fetch(`https://api.razorpay.com/v1/orders/${encodeURIComponent(existingOrderId)}`, {
        headers: { Authorization: `Basic ${basicAuth}` },
      }).catch(() => null);
      if (checkRes && checkRes.ok) {
        const ordData = (await checkRes.json().catch(() => ({}))) as {
          id?: string;
          status?: string;
          amount?: number;
          currency?: string;
        };
        if (ordData.status === 'paid') {
          await sb
            .from('tournament_registrations')
            .update({ payment_status: 'paid_verified', registration_status: 'approved', preferred_gateway: 'razorpay' })
            .eq('id', r.id);
          return json({ alreadyPaid: true, reconciled: true, order_id: existingOrderId });
        }
        if ((ordData.status === 'created' || ordData.status === 'attempted') && Number(ordData.amount) === amountPaise) {
          return json({
            order_id: existingOrderId,
            amount: ordData.amount,
            currency: ordData.currency || 'INR',
            key_id: keyId,
            reused: true,
          });
        }
      }
    }

    const createRes = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: { Authorization: `Basic ${basicAuth}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: `${r.id}`.slice(0, 40),
      }),
    });
    const newOrd = (await createRes.json().catch(() => ({}))) as {
      id?: string;
      amount?: number;
      currency?: string;
      error?: { description?: string };
    };
    if (!createRes.ok || !newOrd.id) {
      return json({ error: newOrd.error?.description || 'Failed to create replacement Razorpay order.' }, 500);
    }
    await sb
      .from('tournament_registrations')
      .update({ order_id: newOrd.id, preferred_gateway: 'razorpay', payment_status: 'pending_payment' })
      .eq('id', r.id);

    return json({
      order_id: newOrd.id,
      amount: newOrd.amount ?? amountPaise,
      currency: newOrd.currency ?? 'INR',
      key_id: keyId,
      reused: false,
    });
  }

  // Razorpay Server Webhook Reconciliation (Req 01 — Always active even during maintenance)
  if (path === '/api/payments/razorpay/webhook' && method === 'POST') {
    const rawBody = await request.text();
    const sigHeader = request.headers.get('x-razorpay-signature') || '';
    const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET?.trim() || env.RAZORPAY_KEY_SECRET?.trim();
    if (!webhookSecret || !sigHeader) {
      return json({ error: 'Webhook signature verification failed.' }, 400);
    }
    const expectedSig = crypto.createHmac('sha256', webhookSecret).update(rawBody).digest('hex');
    const a = Buffer.from(sigHeader);
    const bBuf = Buffer.from(expectedSig);
    if (a.length !== bBuf.length || !crypto.timingSafeEqual(a, bBuf)) {
      return json({ error: 'Invalid webhook signature.' }, 400);
    }
    const payload = JSON.parse(rawBody || '{}') as {
      event?: string;
      payload?: {
        payment?: { entity?: { id?: string; order_id?: string; status?: string } };
        order?: { entity?: { id?: string; status?: string } };
      };
    };
    const event = payload.event || '';
    const payEnt = payload.payload?.payment?.entity;
    const ordEnt = payload.payload?.order?.entity;
    const orderId = payEnt?.order_id || ordEnt?.id || '';
    const paymentId = payEnt?.id || '';

    if (orderId) {
      if (event === 'payment.captured' || event === 'order.paid') {
        await sb
          .from('tournament_registrations')
          .update({
            payment_status: 'paid_verified',
            registration_status: 'approved',
            ...(paymentId ? { payment_id: paymentId } : {}),
            preferred_gateway: 'razorpay',
          })
          .eq('order_id', orderId);
      } else if (event === 'payment.failed') {
        await sb
          .from('tournament_registrations')
          .update({ payment_status: 'failed' })
          .eq('order_id', orderId)
          .neq('payment_status', 'paid_verified');
      } else if (event === 'refund.processed') {
        await sb
          .from('tournament_registrations')
          .update({ payment_status: 'refunded', registration_status: 'cancelled' })
          .eq('order_id', orderId);
      }
    }
    return json({ ok: true, event, orderId: orderId || null });
  }

  function buildBrandedReceiptHtml(r: Record<string, unknown>) {
    const year = new Date(String(r.created_at ?? Date.now())).getFullYear();
    const receiptNo = `CKC-RCPT-${year}-${String(r.id).slice(-6).toUpperCase()}`;
    const feePaid = Number(r.entry_fee_inr ?? 0);
    const discountInr = Number(r.discount_inr ?? 0);
    const originalFee = feePaid + discountInr;
    const html = `<!doctype html><html><head><meta charset="utf-8"/><title>${receiptNo}</title><style>body{font-family:Inter,system-ui,sans-serif;background:#F5F7F9;padding:32px;color:#171717}.sheet{max-width:680px;margin:0 auto;background:#fff;border:1px solid #E5E7EB;border-top:5px solid #C8A45D;border-radius:16px;padding:32px}.head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #EEE;padding-bottom:18px}.brand{display:flex;align-items:center;gap:12px}.brand img{width:46px;height:46px;border-radius:10px;object-fit:cover}.title{font-size:20px;font-weight:800}.sub{font-size:12px;color:#6B7280}.badge{background:#E5F8EE;color:#059669;padding:5px 12px;border-radius:999px;font-size:11px;font-weight:800;text-transform:uppercase}table{width:100%;border-collapse:collapse;margin-top:20px;font-size:13px}td{padding:10px 6px;border-bottom:1px solid #F3F4F6}td.lbl{color:#6B7280;width:42%;font-weight:600}.total{font-size:20px;font-weight:800;color:#171717}.foot{margin-top:24px;display:flex;justify-content:space-between;align-items:center;font-size:11.5px;color:#6B7280}@media print{.noprint{display:none}body{background:#fff;padding:0}}</style></head><body><div class="sheet"><div class="head"><div class="brand"><img src="https://www.chessknightclub.in/images/ckc-logo.jpg" alt="CKC"/><div><div class="title">Chess Knight Club</div><div class="sub">Official Registration &amp; Payment Receipt • business@chessknightclub.in</div></div></div><div style="text-align:right"><span class="badge">${String(r.payment_status ?? 'pending')}</span><div class="sub" style="margin-top:6px">${receiptNo}</div></div></div><table><tr><td class="lbl">Issue Date</td><td>${new Date(String(r.created_at ?? Date.now())).toLocaleString('en-IN')}</td></tr><tr><td class="lbl">Player Name</td><td>${String(r.player_name ?? '')}</td></tr><tr><td class="lbl">CKC Player ID</td><td>${String(r.ckc_player_id ?? 'Guest / Pending')}</td></tr><tr><td class="lbl">Registration ID</td><td>${String(r.id)}</td></tr><tr><td class="lbl">Tournament &amp; Category</td><td>${String(r.tournament_id)} — ${String(r.category_name)}</td></tr><tr><td class="lbl">Finance / Gateway Account</td><td>Ankit (Chess Knight Club Finance)</td></tr><tr><td class="lbl">Original Entry Fee</td><td>INR ${originalFee.toLocaleString('en-IN')}</td></tr><tr><td class="lbl">Coupon Discount${r.coupon_code ? ` (${String(r.coupon_code)})` : ''}</td><td>- INR ${discountInr.toLocaleString('en-IN')}</td></tr><tr><td class="lbl">Razorpay Order / Payment ID</td><td>${String(r.order_id ?? '—')} / ${String(r.payment_id ?? 'Pending')}</td></tr><tr><td class="lbl">Final Amount Paid</td><td class="total">INR ${feePaid.toLocaleString('en-IN')}</td></tr></table><div class="foot"><span>Tax Notice: Non-GST Club Event Entry Receipt</span><button class="noprint" onclick="window.print()" style="padding:8px 16px;background:#171717;color:#fff;border:none;border-radius:8px;font-weight:700;cursor:pointer">Print / Save PDF</button></div></div></body></html>`;
    return { receiptNo, html };
  }

  // Authenticated Branded CKC Receipt Endpoint (Req 12 & Req 19 — Never exposed unauthenticated)
  if ((path.startsWith('/api/payments/receipt/') || path.startsWith('/api/admin/registrations/') && path.endsWith('/receipt')) && method === 'GET') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const regId = decodeURIComponent(
      path
        .replace('/api/payments/receipt/', '')
        .replace('/api/admin/registrations/', '')
        .replace('/receipt', '')
    ).trim();
    const { data: reg } = await sb
      .from('tournament_registrations')
      .select('*')
      .eq('id', regId)
      .maybeSingle();
    if (!reg) return json({ error: 'Receipt record not found.' }, 404);
    const r = reg as Record<string, unknown>;
    const isAdminOrStaff = auth.role !== 'player';
    const isOwner = auth.sub === r.user_id || auth.email.toLowerCase() === String(r.email ?? '').toLowerCase();
    if (!isAdminOrStaff && !isOwner) {
      return json({ error: 'Not authorized to access this private receipt.' }, 403);
    }
    const { receiptNo, html } = buildBrandedReceiptHtml(r);
    if (url.searchParams.get('format') === 'html') {
      return new Response(html, {
        status: 200,
        headers: {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'private, no-store',
        },
      });
    }
    return new Response(JSON.stringify({ receiptNo, html, registration: r }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'private, no-store',
      },
    });
  }

  // Public Verification Portal Lookup (Req 06 — Minimal Disclosure, Rate-Safe, No PII)
  if (path === '/api/verify/lookup' && method === 'GET') {
    const code = (url.searchParams.get('code') || '').trim();
    const docType = (url.searchParams.get('type') || 'auto').trim().toLowerCase();
    if (!code || code.length < 3 || code.length > 120) {
      return json({ status: 'invalid', error: 'Enter a valid Verification Code or CKC ID.' }, 400);
    }

    // 1. CKC Player / Membership / Staff ID lookup
    if (docType === 'auto' || docType === 'player' || docType === 'staff' || docType === 'membership') {
      const { data: u } = await sb
        .from('users')
        .select('ckc_player_id, full_name, role, designation, department, player_id_status, is_active, created_at')
        .ilike('ckc_player_id', code)
        .maybeSingle();
      if (u) {
        const usr = u as Record<string, unknown>;
        const active = Boolean(usr.is_active);
        const idStatus = String(usr.player_id_status ?? 'active').toLowerCase();
        const status = !active || idStatus === 'revoked' ? 'revoked' : idStatus === 'expired' ? 'expired' : 'verified';
        return json({
          status,
          recordType: usr.role === 'player' ? 'CKC Player ID & Membership' : 'CKC Official Staff ID',
          documentId: usr.ckc_player_id,
          holderName: usr.full_name,
          roleOrCategory: usr.role === 'player' ? 'Registered Club Member' : String(usr.designation || usr.role || 'Official').toUpperCase(),
          issuedAt: usr.created_at,
          details: {
            status: idStatus,
            department: usr.department || null,
          },
        });
      }
    }

    // 2. Tournament Registration / Event Pass lookup
    if (docType === 'auto' || docType === 'pass' || docType === 'registration') {
      const { data: reg } = await sb
        .from('tournament_registrations')
        .select('id, tournament_id, category_name, player_name, ckc_player_id, registration_status, payment_status, pass_revoked, created_at')
        .eq('id', code)
        .maybeSingle();
      if (reg) {
        const r = reg as Record<string, unknown>;
        const revoked = Boolean(r.pass_revoked) || r.registration_status === 'cancelled' || r.registration_status === 'withdrawn';
        const verified = !revoked && r.payment_status === 'paid_verified';
        return json({
          status: revoked ? 'revoked' : verified ? 'verified' : 'invalid',
          recordType: 'Tournament Event Pass',
          documentId: r.id,
          holderName: r.player_name,
          tournamentName: r.tournament_id,
          roleOrCategory: r.category_name,
          issuedAt: r.created_at,
          details: {
            ckcPlayerId: r.ckc_player_id || null,
            registrationStatus: r.registration_status,
            paymentStatus: r.payment_status,
          },
        });
      }
    }

    // 3. Tournament / Academy Certificate lookup
    if (docType === 'auto' || docType === 'certificate') {
      const [{ data: tCert }, { data: aCert }] = await Promise.all([
        sb
          .from('tournament_results')
          .select('id, certificate_code, player_name, tournament_id, category_name, position_label, rank, issued_at, created_at')
          .ilike('certificate_code', code)
          .maybeSingle(),
        sb
          .from('academy_certificates')
          .select('id, certificate_code, student_name, course_title, status, issued_at')
          .ilike('certificate_code', code)
          .maybeSingle(),
      ]);
      if (tCert) {
        const c = tCert as Record<string, unknown>;
        return json({
          status: 'verified',
          recordType: 'Tournament Certificate',
          documentId: c.certificate_code || c.id,
          holderName: c.player_name,
          tournamentName: c.tournament_id,
          roleOrCategory: `${String(c.category_name ?? '')} • ${String(c.position_label || `Rank #${c.rank ?? ''}`)}`,
          issuedAt: c.issued_at || c.created_at,
        });
      }
      if (aCert) {
        const c = aCert as Record<string, unknown>;
        return json({
          status: c.status === 'revoked' ? 'revoked' : 'verified',
          recordType: 'CKC Academy Certificate',
          documentId: c.certificate_code || c.id,
          holderName: c.student_name,
          tournamentName: c.course_title,
          roleOrCategory: 'Academy Completion',
          issuedAt: c.issued_at,
        });
      }
    }

    return json({ status: 'invalid', error: 'No matching CKC verification record found.' }, 404);
  }

  // Public Tournament Prospectus PDF (Req 17)
  if (path.startsWith('/api/tournaments/') && path.endsWith('/prospectus') && method === 'GET') {
    const tid = decodeURIComponent(path.replace('/api/tournaments/', '').replace('/prospectus', ''));
    const { data: tRow } = await sb
      .from('tournaments')
      .select('id, prospectus_path, prospectus_file_name, prospectus_enabled')
      .eq('id', tid)
      .maybeSingle();
    const row = tRow as { prospectus_path?: string | null; prospectus_file_name?: string | null; prospectus_enabled?: boolean } | null;
    if (!row || !row.prospectus_enabled || !row.prospectus_path) {
      return json({ error: 'Prospectus is not currently published for this tournament.' }, 404);
    }
    const dl = await sb.storage.from('ckc-tournament-media').download(row.prospectus_path);
    if (dl.error || !dl.data) return json({ error: 'Unable to load prospectus PDF.' }, 404);
    const buf = await dl.data.arrayBuffer();
    return new Response(buf, {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="${row.prospectus_file_name || `${tid}-prospectus.pdf`}"`,
        'Cache-Control': 'public, max-age=300, must-revalidate',
      },
    });
  }

  // Verify Razorpay Payment Signature (Standard Checkout & Registration)
  if ((path === '/api/verify-payment' || path === '/api/payments/verify') && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const registrationId = String(b.registrationId ?? '').trim();
    const orderId = String(b.razorpay_order_id ?? b.orderId ?? '').trim();
    const paymentId = String(b.razorpay_payment_id ?? b.paymentId ?? '').trim();
    const signature = String(b.razorpay_signature ?? b.signature ?? '').trim();

    if (!orderId || !paymentId || !signature) {
      return json(
        { verified: false, error: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.' },
        400
      );
    }

    const secret = env.RAZORPAY_KEY_SECRET?.trim();
    if (!secret) {
      return json(
        { verified: false, error: 'Razorpay key secret is not configured on server.' },
        401
      );
    }

    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${orderId}|${paymentId}`)
      .digest('hex');

    const a = Buffer.from(signature);
    const bBuf = Buffer.from(expected);
    const valid = a.length === bBuf.length && crypto.timingSafeEqual(a, bBuf);
    if (!valid) {
      return json({ verified: false, error: 'Invalid RAZORPAY payment signature.' }, 400);
    }

    const keyId = env.RAZORPAY_KEY_ID?.trim();
    if (keyId) {
      const rzpAuth = `Basic ${Buffer.from(`${keyId}:${secret}`).toString('base64')}`;
      const rzpRes = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}`, {
        headers: { Authorization: rzpAuth },
      }).catch(() => null);
      if (rzpRes && rzpRes.ok) {
        const rzpPay = (await rzpRes.json().catch(() => ({}))) as {
          status?: string;
          amount?: number;
          currency?: string;
        };
        if (rzpPay.status === 'authorized' && rzpPay.amount) {
          await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(paymentId)}/capture`, {
            method: 'POST',
            headers: {
              Authorization: rzpAuth,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              amount: rzpPay.amount,
              currency: rzpPay.currency || 'INR',
            }),
          }).catch(() => undefined);
        } else if (rzpPay.status && rzpPay.status !== 'captured') {
          return json(
            { verified: false, error: `Payment status is "${rzpPay.status}". Payment not successful, please retry.` },
            400
          );
        }
      }
    }

    const verifiedAt = new Date().toISOString();
    let updatedReg: Record<string, unknown> | null = null;
    if (registrationId) {
      const { data: upData, error: upErr } = await sb
        .from('tournament_registrations')
        .update({
          order_id: orderId,
          payment_id: paymentId,
          payment_status: 'paid_verified',
          verified_at: verifiedAt,
          registration_status: 'approved',
          verification_mode: 'gateway_signature_verified',
          preferred_gateway: 'razorpay',
        })
        .eq('id', registrationId)
        .select('*')
        .maybeSingle();
      if (upErr) return json({ error: upErr.message }, 400);
      updatedReg = (upData as Record<string, unknown> | null) ?? null;
    }

    let receiptNo: string | null = null;
    let emailSent = false;
    if (updatedReg && typeof updatedReg.email === 'string' && updatedReg.email.includes('@')) {
      const { receiptNo: rNo, html: receiptHtml } = buildBrandedReceiptHtml(updatedReg);
      receiptNo = rNo;
      const tourneyId = String(updatedReg.tournament_id || 'mind-masters-open-s2');
      const { data: tRow } = await sb
        .from('tournaments')
        .select('title, venue, start_date_label, format_summary')
        .or(`id.eq.${tourneyId},slug.eq.${tourneyId}`)
        .maybeSingle();
      const tInfo = (tRow as { title?: string; venue?: string; start_date_label?: string; format_summary?: string } | null) ?? {};
      const tourneyTitle = tInfo.title || 'Mind Masters Open Chess Tournament — Season 2';
      const venue = tInfo.venue || 'A.K. College, Shikohabad — Multi Purpose Hall';
      const reportingTime = '09:00 AM IST (Player Reporting & Verification)';
      const categoryName = String(updatedReg.category_name || '');
      const playerName = String(updatedReg.player_name || 'Player');
      const feeInr = Number(updatedReg.entry_fee_inr ?? 0);

      const textBody = [
        `Dear ${playerName},`,
        '',
        `Your payment is complete and your registration is CONFIRMED for ${tourneyTitle}.`,
        '',
        `Category: ${categoryName}`,
        `Reporting Time: ${reportingTime}`,
        `Venue: ${venue}`,
        `Registration ID: ${registrationId}`,
        `Receipt Number: ${receiptNo}`,
        `Order ID: ${orderId}`,
        `Payment ID: ${paymentId}`,
        `Amount Paid: INR ${feeInr.toLocaleString('en-IN')}`,
        `Finance / Gateway Account: Ankit (Chess Knight Club Finance)`,
        '',
        'Your official payment receipt is attached to this email.',
        'Please bring your Event Pass / CKC Player ID and report on time.',
        '',
        'Chess Knight Club • https://www.chessknightclub.in',
      ].join('\n');

      const htmlBody = `<div style="font-family:Inter,system-ui,sans-serif;max-width:600px;margin:0 auto;padding:24px;color:#111827;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;">
        <h2 style="margin:0 0 8px;color:#6D4AFF;">Registration Confirmed &amp; Payment Verified</h2>
        <p style="margin:0 0 16px;font-size:14px;color:#374151;">Dear <strong>${playerName}</strong>, your entry fee payment has been verified and your seat is confirmed.</p>
        <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:16px;">
          <tr><td style="padding:8px 0;color:#6B7280;border-bottom:1px solid #F3F4F6;">Tournament</td><td style="padding:8px 0;font-weight:600;border-bottom:1px solid #F3F4F6;">${tourneyTitle}</td></tr>
          <tr><td style="padding:8px 0;color:#6B7280;border-bottom:1px solid #F3F4F6;">Category</td><td style="padding:8px 0;font-weight:600;border-bottom:1px solid #F3F4F6;">${categoryName}</td></tr>
          <tr><td style="padding:8px 0;color:#6B7280;border-bottom:1px solid #F3F4F6;">Reporting Time</td><td style="padding:8px 0;font-weight:600;border-bottom:1px solid #F3F4F6;">${reportingTime}</td></tr>
          <tr><td style="padding:8px 0;color:#6B7280;border-bottom:1px solid #F3F4F6;">Venue</td><td style="padding:8px 0;font-weight:600;border-bottom:1px solid #F3F4F6;">${venue}</td></tr>
          <tr><td style="padding:8px 0;color:#6B7280;border-bottom:1px solid #F3F4F6;">Receipt / Payment ID</td><td style="padding:8px 0;font-family:monospace;border-bottom:1px solid #F3F4F6;">${receiptNo} • ${paymentId}</td></tr>
          <tr><td style="padding:8px 0;color:#6B7280;border-bottom:1px solid #F3F4F6;">Finance Account</td><td style="padding:8px 0;font-weight:600;border-bottom:1px solid #F3F4F6;">Ankit (Chess Knight Club Finance)</td></tr>
          <tr><td style="padding:8px 0;color:#6B7280;">Amount Paid</td><td style="padding:8px 0;font-weight:700;color:#059669;">INR ${feeInr.toLocaleString('en-IN')}</td></tr>
        </table>
        <p style="font-size:13px;color:#374151;margin:0;">Your official payment receipt (<strong>${receiptNo}.html</strong>) is attached to this email.</p>
      </div>`;

      const mailRes = await sendZohoSmtpWorker(getSmtpConfig(env), {
        to: updatedReg.email,
        subject: `[Chess Knight Club] Registration Confirmed & Receipt (${receiptNo}) — ${categoryName}`,
        text: textBody,
        html: htmlBody,
        attachments: [
          {
            filename: `${receiptNo}.html`,
            contentType: 'text/html; charset=utf-8',
            content: receiptHtml,
          },
        ],
      }).catch(() => ({ sent: false }));
      emailSent = Boolean(mailRes?.sent);
    }

    if (path === '/api/verify-payment') {
      return json({
        ok: true,
        verified: true,
        order_id: orderId,
        payment_id: paymentId,
        registrationId: registrationId || null,
        paymentStatus: 'paid_verified',
        receiptNo,
        emailSent,
        verifiedAt,
      });
    }

    if (!registrationId) {
      return json({ error: 'registrationId is required for /api/payments/verify.' }, 400);
    }
    if (!updatedReg) {
      return json({ error: 'Matching registration not found.' }, 404);
    }

    return json({
      verified: true,
      message: 'RAZORPAY signature verified.',
      registrationId,
      paymentStatus: 'paid_verified',
      receiptNo,
      emailSent,
      verifiedAt,
    });
  }

  // Validate Tournament Coupon
  if (path === '/api/tournaments/coupons/validate' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as {
      code?: string;
      tournamentId?: string;
      entryFeeInr?: number;
    };
    const code = String(b.code ?? '').trim().toUpperCase();
    const tournamentId = String(b.tournamentId ?? '').trim();
    const baseFee = Math.max(0, Number(b.entryFeeInr ?? 0));
    if (!code) return json({ valid: false, error: 'Coupon code is required.' }, 400);
    const { data: coup } = await sb
      .from('tournament_coupons')
      .select('*')
      .eq('code', code)
      .eq('is_active', true)
      .maybeSingle();
    if (!coup) return json({ valid: false, error: 'Invalid or inactive coupon code.' }, 404);
    const cp = coup as {
      id: string;
      code: string;
      tournament_id?: string | null;
      discount_pct?: number;
      discount_inr?: number;
      max_uses?: number | null;
      used_count?: number;
      expires_at?: string | null;
    };
    let resolvedTidForCoupon = tournamentId;
    if (tournamentId) {
      const cleanTid = tournamentId.replace(/[,()]/g, '').trim();
      const { data: tMatch } = await sb
        .from('tournaments')
        .select('id')
        .or(`id.eq.${cleanTid},slug.eq.${cleanTid}`)
        .maybeSingle();
      if (tMatch && typeof (tMatch as { id?: string }).id === 'string') {
        resolvedTidForCoupon = (tMatch as { id: string }).id;
      }
    }
    if (
      cp.tournament_id &&
      tournamentId &&
      cp.tournament_id !== tournamentId &&
      cp.tournament_id !== resolvedTidForCoupon
    ) {
      return json({ valid: false, error: 'This coupon is not valid for this tournament.' }, 400);
    }
    if (cp.expires_at && Date.parse(cp.expires_at) <= Date.now()) {
      return json({ valid: false, error: 'This coupon has expired.' }, 400);
    }
    if (cp.max_uses != null && Number(cp.used_count ?? 0) >= Number(cp.max_uses)) {
      return json({ valid: false, error: 'This coupon has reached its maximum usage limit.' }, 400);
    }
    const pctDiscount = Math.round((baseFee * Number(cp.discount_pct ?? 0)) / 100);
    const discountInr = Math.min(baseFee, Math.max(pctDiscount, Number(cp.discount_inr ?? 0)));
    return json({
      valid: true,
      coupon: cp,
      discountInr,
      finalFeeInr: Math.max(0, baseFee - discountInr),
    });
  }

  // Public Tournament Certificate Verification
  if (path.startsWith('/api/tournaments/certificates/verify/') && method === 'GET') {
    const code = decodeURIComponent(path.replace('/api/tournaments/certificates/verify/', ''))
      .trim()
      .toUpperCase();
    if (!code) return json({ valid: false, message: 'Certificate code is required.' }, 400);
    const { data } = await sb
      .from('tournament_results')
      .select('*')
      .eq('certificate_code', code)
      .eq('is_published', true)
      .maybeSingle();
    if (!data) {
      return json({ valid: false, message: 'Published tournament certificate code not found.' });
    }
    const r = data as Record<string, unknown>;
    const { data: tour } = await sb
      .from('tournaments')
      .select('title, season_label, start_date_label, venue')
      .eq('id', String(r.tournament_id ?? ''))
      .maybeSingle();
    return json({
      valid: true,
      certificate: {
        ...r,
        tournament_title: (tour as { title?: string } | null)?.title ?? r.tournament_id,
        season_label: (tour as { season_label?: string } | null)?.season_label ?? '',
        start_date_label: (tour as { start_date_label?: string } | null)?.start_date_label ?? '',
      },
    });
  }

  // Verify Player ID
  if (path.startsWith('/api/players/verify/') && method === 'GET') {
    const id = decodeURIComponent(path.replace('/api/players/verify/', '')).trim().toUpperCase();
    const formatValid = /^CKC-\d{4}-\d{6}$/.test(id);
    if (!formatValid) {
      return json({ ckcPlayerId: id, formatValid: false, registered: false, message: 'Invalid CKC Player ID format.' });
    }
    const { data: player } = await sb.from('users').select('full_name, ckc_player_id').eq('ckc_player_id', id).maybeSingle();
    if (!player) {
      return json({ ckcPlayerId: id, formatValid: true, registered: false, message: 'CKC Player ID not found.' });
    }
    return json({
      ckcPlayerId: (player as { ckc_player_id: string }).ckc_player_id,
      formatValid: true,
      registered: true,
      playerName: (player as { full_name: string }).full_name,
      message: 'Verified CKC Player ID.',
    });
  }

  // Public Paginated Player Rankings (minimal public columns, Edge cached 5m)
  if (path === '/api/rankings' && method === 'GET') {
    const page = Math.max(1, Number(url.searchParams.get('page') ?? 1));
    const limit = Math.min(50, Math.max(10, Number(url.searchParams.get('limit') ?? 25)));
    const offset = (page - 1) * limit;
    return cachedPublicJson(
      request,
      url.origin,
      `/api/rankings?page=${page}&limit=${limit}`,
      300,
      async () => {
        const { data, count } = await sb
          .from('users')
          .select('ckc_player_id, full_name, district, state, birth_year', { count: 'exact' })
          .eq('role', 'player')
          .eq('is_active', true)
          .order('created_at', { ascending: false })
          .range(offset, offset + limit - 1);
        const rankings = (data ?? []).map((r: Record<string, unknown>, idx: number) => ({
          rank: offset + idx + 1,
          ckcPlayerId: String(r.ckc_player_id ?? ''),
          fullName: String(r.full_name ?? ''),
          district: String(r.district ?? ''),
          state: String(r.state ?? ''),
          fideRating: null,
        }));
        return { rankings, page, limit, total: count ?? rankings.length };
      },
      ctx
    );
  }

  // Auth: Register Send OTP
  if (path === '/api/auth/register/send-otp' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { email?: string };
    const email = String(body.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: 'Please provide a valid email address.' }, 400);
    }
    const { data: existing } = await sb.from('users').select('id').eq('email', email).maybeSingle();
    if (existing) {
      return json(
        { error: 'This email account has already been used. Please sign in or use a different email.' },
        409
      );
    }
    const { data: latest } = await sb
      .from('email_otps')
      .select('*')
      .eq('email', email)
      .eq('purpose', 'register_verify')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest && !(latest as { consumed_at?: string | null }).consumed_at) {
      const avail = new Date((latest as { resend_available_at: string }).resend_available_at).getTime();
      if (Date.now() < avail) {
        return json({ error: 'Please wait before requesting a new code.', resendCooldownSeconds: Math.ceil((avail - Date.now()) / 1000) }, 429);
      }
    }
    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = crypto.createHash('sha256').update(code).digest('hex');
    const now = new Date();
    await sb.from('email_otps').insert({
      id: `otp_${crypto.randomUUID()}`,
      email,
      purpose: 'register_verify',
      code_hash: codeHash,
      expires_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
      resend_available_at: new Date(now.getTime() + 2 * 60 * 1000).toISOString(),
      attempts: 0,
      created_at: now.toISOString(),
    });
    const mail = await sendZohoSmtpWorker(smtp, { to: email, ...formatOtpEmail('register_verify', code, email) });
    if (!mail.sent) {
      return json({ error: mail.errorMessage || 'Failed to send OTP via Zoho SMTP.' }, 502);
    }
    return json({ ok: true, resendCooldownSeconds: 120, mailStatus: mail.mailStatus });
  }

  // Auth: Register Verify OTP
  if (path === '/api/auth/register/verify-otp' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as { email?: string; otp?: string };
    const email = String(body.email ?? '').trim().toLowerCase();
    const otp = String(body.otp ?? '').trim();
    const { data: rec } = await sb
      .from('email_otps')
      .select('*')
      .eq('email', email)
      .eq('purpose', 'register_verify')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!rec) return json({ error: 'No verification code found.' }, 400);
    const r = rec as { id: string; code_hash: string; expires_at: string; consumed_at: string | null; attempts: number };
    if (r.consumed_at) return json({ error: 'Code already used. Request a new code.' }, 400);
    if (new Date(r.expires_at).getTime() < Date.now()) return json({ error: 'Code expired. Request a new code.' }, 400);
    if (r.attempts >= 5) return json({ error: 'Too many attempts. Request a new code.' }, 400);
    await sb.from('email_otps').update({ attempts: r.attempts + 1 }).eq('id', r.id);
    if (crypto.createHash('sha256').update(otp).digest('hex') !== r.code_hash) {
      return json({ error: 'Incorrect verification code.' }, 400);
    }
    const nowIso = new Date().toISOString();
    await sb.from('email_otps').update({ verified_at: nowIso, consumed_at: nowIso }).eq('id', r.id);
    const verificationToken = signJwt({ email, purpose: 'register_verify' }, jwtSecret, 15 * 60);
    return json({ verified: true, verificationToken });
  }

  // Auth: Register Account
  if (path === '/api/auth/register' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const email = String(b.email ?? '').trim().toLowerCase();
    const firstName = String(b.firstName ?? '').trim();
    const lastName = String(b.lastName ?? '').trim();
    const password = String(b.password ?? '');
    const emailVerificationToken = String(b.emailVerificationToken ?? '').trim();
    const verified = verifyJwt<{ email: string; purpose: string }>(emailVerificationToken, jwtSecret);
    if (!verified || verified.purpose !== 'register_verify' || verified.email !== email) {
      return json({ error: 'Email verification is required or has expired.' }, 400);
    }
    if (firstName.length < 2 || !lastName || password.length < 8) {
      return json({ error: 'Valid name and password (8+ chars) are required.' }, 400);
    }
    const { data: existing } = await sb.from('users').select('id').eq('email', email).maybeSingle();
    if (existing) return json({ error: 'An account with this email already exists.' }, 409);

    const aadhaarDigits = String(b.aadhaarNumber ?? '').replace(/\D/g, '');
    const aadhaarHash = aadhaarDigits ? crypto.createHash('sha256').update(aadhaarDigits).digest('hex') : null;
    if (aadhaarHash) {
      const { data: exA } = await sb.from('users').select('id').eq('aadhaar_hash', aadhaarHash).maybeSingle();
      if (exA) return json({ error: 'This Aadhaar Card Number is already registered.' }, 409);
    }

    const ckcPlayerId = await allocateCkcId(sb, 2026);
    const userId = `usr_${crypto.randomUUID()}`;
    const fullName = `${firstName} ${lastName}`.trim();
    const nowIso = new Date().toISOString();
    const row = {
      id: userId,
      username: null,
      full_name: fullName,
      first_name: firstName,
      last_name: lastName,
      father_name: String(b.fatherName ?? '').trim() || null,
      mother_name: String(b.motherName ?? '').trim() || null,
      date_of_birth: String(b.dateOfBirth ?? '').trim() || null,
      aadhaar_masked: aadhaarDigits ? `XXXX-XXXX-${aadhaarDigits.slice(-4)}` : null,
      aadhaar_hash: aadhaarHash,
      district: String(b.district ?? '').trim() || null,
      state: String(b.state ?? '').trim() || null,
      address: String(b.address ?? '').trim() || null,
      photo_path: typeof b.playerPhotoDataUrl === 'string' && b.playerPhotoDataUrl.startsWith('data:') ? b.playerPhotoDataUrl : null,
      aadhaar_photo_path: typeof b.aadhaarPhotoDataUrl === 'string' && b.aadhaarPhotoDataUrl.startsWith('data:') ? b.aadhaarPhotoDataUrl : null,
      agreed_to_club_terms: true,
      agreed_at: nowIso,
      email,
      password_hash: hashPassword(password),
      phone: String(b.phone ?? '').trim() || null,
      city: `${String(b.district ?? '').trim()}, ${String(b.state ?? '').trim()}`,
      role: 'player',
      panel_permissions: '[]',
      is_active: true,
      ckc_player_id: ckcPlayerId,
      created_at: nowIso,
    };
    const { error: insErr } = await sb.from('users').insert(row);
    if (insErr) return json({ error: insErr.message }, 500);

    await Promise.race([
      sendZohoSmtpWorker(smtp, {
        to: email,
        ...formatWelcomeEmail(fullName, ckcPlayerId, email),
      }).catch(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, 1800)),
    ]);

    const token = signJwt({ sub: userId, email, role: 'player', ckcPlayerId }, jwtSecret, 60 * 60 * 24 * 7);
    const cookie = buildSessionCookie(token, 60 * 60 * 24 * 7, request);
    return jsonWithCookie({ mode: 'live_backend', storageEngine: 'supabase_postgres', token, user: sanitizeUser(row) }, cookie, 201);
  }

  // Auth: Login
  if (path === '/api/auth/login' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { identifier?: string; email?: string; password?: string };
    const identifier = String(b.identifier ?? b.email ?? '').trim().toLowerCase();
    const password = String(b.password ?? '');
    if (!identifier || !password) return json({ error: 'Email/username and password are required.' }, 400);

    const { data: byEmail } = await sb.from('users').select('*').eq('email', identifier).maybeSingle();
    const { data: byUser } = byEmail ? { data: null } : await sb.from('users').select('*').eq('username', identifier).maybeSingle();
    const row = (byEmail ?? byUser) as Record<string, unknown> | null;
    if (!row || !verifyPassword(password, String(row.password_hash))) {
      return json({ error: 'Invalid credentials.' }, 401);
    }
    if (row.is_active === false || row.is_active === 0) {
      return json({ error: 'Account is disabled.' }, 403);
    }
    const user = sanitizeUser(row);
    // During active downtime, allow only Admin & Staff to sign in
    const { active: downtimeActive, downtime: dt } = await getActiveDowntime(sb);
    const isStaffOrAdmin =
      user.role === 'admin' ||
      user.role !== 'player' ||
      (Array.isArray(user.panelPermissions) && user.panelPermissions.length > 0);
    if (downtimeActive && !isStaffOrAdmin) {
      const endMs = parseIstMs(dt.endsAt);
      const endStr = endMs
        ? ` Expected back online: ${new Date(endMs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST.`
        : '';
      return json(
        {
          error: `Downtime is enabled — website is currently under development.${endStr} Only Admin & Staff can sign in right now.`,
        },
        503
      );
    }
    const token = signJwt({ sub: user.id, email: user.email, role: user.role, panelPermissions: user.panelPermissions, ckcPlayerId: user.ckcPlayerId }, jwtSecret, 60 * 60 * 24 * 7);
    const cookie = buildSessionCookie(token, 60 * 60 * 24 * 7, request);
    return jsonWithCookie({ mode: 'live_backend', storageEngine: 'supabase_postgres', token, user }, cookie, 200);
  }

  // Auth: Logout
  if (path === '/api/auth/logout' && method === 'POST') {
    const cookie = buildSessionCookie('', 0, request);
    return jsonWithCookie({ ok: true }, cookie, 200);
  }

  // Auth: Me (explicit non-secret columns — excludes password_hash & base64 upload blobs)
  if (path === '/api/auth/me' && method === 'GET') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const [{ data: row }, { data: hasPhoto }, { data: hasAadhaar }] = await Promise.all([
      sb
        .from('users')
        .select('id, ckc_player_id, full_name, first_name, last_name, father_name, mother_name, date_of_birth, aadhaar_masked, username, email, phone, city, district, state, address, agreed_to_club_terms, birth_year, role, panel_permissions, designation, department, player_id_status, is_active, show_on_website, photo_url, lichess_username, admin_notes, created_at')
        .eq('id', auth.sub)
        .maybeSingle(),
      sb.from('users').select('id').eq('id', auth.sub).not('photo_path', 'is', null).maybeSingle(),
      sb.from('users').select('id').eq('id', auth.sub).not('aadhaar_photo_path', 'is', null).maybeSingle(),
    ]);
    if (!row) return json({ error: 'User not found.' }, 404);
    const user = {
      ...sanitizeUser(row as Record<string, unknown>),
      photoUploaded: Boolean(hasPhoto),
      aadhaarUploaded: Boolean(hasAadhaar),
    };
    const bearer = (request.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '').trim();
    const activeToken = bearer || readCookie(request, 'ckc_session');
    return json({ mode: 'live_backend', storageEngine: 'supabase_postgres', token: activeToken, user });
  }

  // Time-limited HMAC-signed Private Document / Receipt / Certificate Download
  if (path === '/api/media/private' && method === 'GET') {
    const token = url.searchParams.get('token')?.trim() ?? '';
    const payload = token
      ? verifyJwt<{ kind: string; userId: string; scope: string }>(token, jwtSecret)
      : null;
    if (!payload || payload.scope !== 'private_media' || !payload.userId) {
      return json({ error: 'Invalid or expired signed media URL.' }, 403);
    }
    if (payload.kind !== 'player_photo' && payload.kind !== 'aadhaar_photo') {
      return json({ error: 'Unsupported private media kind.' }, 400);
    }
    const col = payload.kind === 'player_photo' ? 'photo_path' : 'aadhaar_photo_path';
    const { data: userRow } = await sb.from('users').select(col).eq('id', payload.userId).maybeSingle();
    const raw = userRow ? String((userRow as Record<string, unknown>)[col] ?? '') : '';
    if (!raw) return json({ error: 'Document not found.' }, 404);
    if (raw.startsWith('http://') || raw.startsWith('https://')) {
      return Response.redirect(raw, 302);
    }
    const dataMatch = raw.match(/^data:([^;]+);base64,(.+)$/);
    if (!dataMatch) return json({ error: 'Document unavailable.' }, 404);
    const bytes = Buffer.from(dataMatch[2], 'base64');
    return new Response(bytes, {
      status: 200,
      headers: {
        'Content-Type': dataMatch[1],
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  // Forgot Password: Send OTP
  if (path === '/api/auth/forgot-password/send-otp' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { email?: string };
    const email = String(b.email ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Valid email is required.' }, 400);
    const { data: latest } = await sb
      .from('email_otps')
      .select('*')
      .eq('email', email)
      .eq('purpose', 'password_reset')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (latest && !(latest as { consumed_at?: string | null }).consumed_at) {
      const avail = new Date((latest as { resend_available_at: string }).resend_available_at).getTime();
      if (Date.now() < avail) {
        return json({ error: 'Please wait before requesting a new reset code.', resendCooldownSeconds: Math.ceil((avail - Date.now()) / 1000) }, 429);
      }
    }
    const { data: user } = await sb.from('users').select('id').eq('email', email).maybeSingle();
    if (!user) return json({ ok: true, resendCooldownSeconds: 120, mailStatus: 'sent_zoho_smtp' });

    const code = String(crypto.randomInt(100000, 1000000));
    const now = new Date();
    await sb.from('email_otps').insert({
      id: `otp_${crypto.randomUUID()}`,
      email,
      purpose: 'password_reset',
      code_hash: crypto.createHash('sha256').update(code).digest('hex'),
      expires_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
      resend_available_at: new Date(now.getTime() + 2 * 60 * 1000).toISOString(),
      attempts: 0,
      created_at: now.toISOString(),
    });
    const mail = await sendZohoSmtpWorker(smtp, { to: email, ...formatOtpEmail('password_reset', code, email) });
    if (!mail.sent) return json({ error: mail.errorMessage || 'Failed to send reset email.' }, 502);
    return json({ ok: true, resendCooldownSeconds: 120, mailStatus: mail.mailStatus });
  }

  // Forgot Password: Verify OTP
  if (path === '/api/auth/forgot-password/verify-otp' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { email?: string; otp?: string };
    const email = String(b.email ?? '').trim().toLowerCase();
    const otp = String(b.otp ?? '').trim();
    const { data: rec } = await sb
      .from('email_otps')
      .select('*')
      .eq('email', email)
      .eq('purpose', 'password_reset')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!rec) return json({ error: 'No reset code found.' }, 400);
    const r = rec as { id: string; code_hash: string; expires_at: string; consumed_at: string | null; attempts: number };
    if (r.consumed_at) return json({ error: 'Code already used.' }, 400);
    if (new Date(r.expires_at).getTime() < Date.now()) return json({ error: 'Code expired.' }, 400);
    if (r.attempts >= 5) return json({ error: 'Too many attempts.' }, 400);
    await sb.from('email_otps').update({ attempts: r.attempts + 1 }).eq('id', r.id);
    if (crypto.createHash('sha256').update(otp).digest('hex') !== r.code_hash) {
      return json({ error: 'Incorrect reset code.' }, 400);
    }
    const nowIso = new Date().toISOString();
    await sb.from('email_otps').update({ verified_at: nowIso, consumed_at: nowIso }).eq('id', r.id);
    const resetToken = signJwt({ email, purpose: 'password_reset' }, jwtSecret, 15 * 60);
    return json({ verified: true, resetToken });
  }

  // Forgot Password: Reset
  if (path === '/api/auth/forgot-password/reset' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { email?: string; resetToken?: string; newPassword?: string };
    const email = String(b.email ?? '').trim().toLowerCase();
    const resetToken = String(b.resetToken ?? '').trim();
    const newPassword = String(b.newPassword ?? '');
    if (newPassword.length < 8) return json({ error: 'New password must be at least 8 characters.' }, 400);
    const verified = verifyJwt<{ email: string; purpose: string }>(resetToken, jwtSecret);
    if (!verified || verified.purpose !== 'password_reset' || verified.email !== email) {
      return json({ error: 'Invalid or expired reset token.' }, 401);
    }
    await sb.from('users').update({ password_hash: hashPassword(newPassword) }).eq('email', email);
    return json({ ok: true });
  }

  // Public Academy Certificate Verification
  if (path.startsWith('/api/academy/certificates/verify/') && method === 'GET') {
    const code = decodeURIComponent(path.replace('/api/academy/certificates/verify/', '')).trim().toUpperCase();
    const { data } = await sb.from('academy_certificates').select('*').eq('certificate_code', code).maybeSingle();
    if (!data) return json({ valid: false, message: 'Certificate code not found.' });
    const c = data as Record<string, unknown>;
    return json({
      valid: !c.revoked,
      revoked: Boolean(c.revoked),
      certificate: c,
    });
  }

  // Validate Academy Coupon
  if (path === '/api/academy/coupons/validate' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as { code?: string };
    const code = String(b.code ?? '').trim().toUpperCase();
    const { data } = await sb.from('academy_coupons').select('*').eq('code', code).eq('is_active', true).maybeSingle();
    if (!data) return json({ error: 'Invalid or expired coupon code.' }, 404);
    return json({ coupon: data });
  }

  // Student: Attempt Tactical Puzzle
  if (path.startsWith('/api/player/academy/puzzles/') && path.endsWith('/attempt') && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const puzzleId = decodeURIComponent(path.replace('/api/player/academy/puzzles/', '').replace('/attempt', ''));
    const b = (await request.json().catch(() => ({}))) as { move?: string };
    const { data: puz } = await sb.from('academy_puzzles').select('*').eq('id', puzzleId).maybeSingle();
    if (!puz) return json({ error: 'Puzzle not found.' }, 404);
    const p = puz as { solution_move: string; points: number };
    const solved = String(b.move ?? '').trim().toLowerCase() === p.solution_move.trim().toLowerCase();
    const pointsEarned = solved ? Number(p.points ?? 10) : 0;
    await sb.from('academy_puzzle_attempts').insert({
      id: `pa_${crypto.randomUUID().slice(0, 8)}`,
      puzzle_id: puzzleId,
      user_id: auth.sub,
      ckc_player_id: auth.ckcPlayerId ?? null,
      solved,
      points_earned: pointsEarned,
      attempted_at: new Date().toISOString(),
    });
    return json({ solved, pointsEarned });
  }

  // Student: Submit Quiz / Final Exam
  if (path.startsWith('/api/player/academy/quizzes/') && path.endsWith('/submit') && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const quizId = decodeURIComponent(path.replace('/api/player/academy/quizzes/', '').replace('/submit', ''));
    const b = (await request.json().catch(() => ({}))) as { enrollmentId?: string; answers?: number[] };
    const { data: qz } = await sb.from('academy_quizzes').select('*').eq('id', quizId).maybeSingle();
    if (!qz) return json({ error: 'Quiz not found.' }, 404);
    const q = qz as { questions_json: Array<{ correctIndex: number }>; passing_pct: number };
    const questions = Array.isArray(q.questions_json) ? q.questions_json : [];
    const answers = Array.isArray(b.answers) ? b.answers : [];
    let correct = 0;
    questions.forEach((item, idx) => {
      if (answers[idx] === item.correctIndex) correct += 1;
    });
    const scorePct = questions.length > 0 ? Math.round((correct / questions.length) * 100) : 0;
    const passed = scorePct >= Number(q.passing_pct ?? 60);
    const { data } = await sb
      .from('academy_quiz_attempts')
      .insert({
        id: `qa_${crypto.randomUUID().slice(0, 8)}`,
        quiz_id: quizId,
        enrollment_id: String(b.enrollmentId ?? ''),
        user_id: auth.sub,
        score_pct: scorePct,
        passed,
        answers_json: answers,
        attempted_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    return json({ attempt: data, scorePct, passed });
  }

  // Student: Course Review
  if (path === '/api/player/academy/reviews' && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as { courseId?: string; rating?: number; reviewText?: string };
    const { data: userRow } = await sb.from('users').select('full_name').eq('id', auth.sub).maybeSingle();
    const { data, error } = await sb
      .from('academy_reviews')
      .insert({
        id: `rev_${crypto.randomUUID().slice(0, 8)}`,
        course_id: String(b.courseId ?? ''),
        user_id: auth.sub,
        student_name: String((userRow as { full_name?: string } | null)?.full_name ?? 'Student'),
        rating: Math.max(1, Math.min(5, Number(b.rating ?? 5))),
        review_text: String(b.reviewText ?? ''),
        created_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ review: data }, 201);
  }

  // Student Portal: Self-enroll in Academy Batch (with capacity check)
  if (path === '/api/academy/enroll' && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Please sign in to enroll in an Academy batch.' }, 401);
    const b = (await request.json().catch(() => ({}))) as { batchId?: string; courseId?: string };
    const batchId = String(b.batchId ?? '').trim();
    const courseId = String(b.courseId ?? '').trim();
    if (!batchId || !courseId) return json({ error: 'batchId and courseId are required.' }, 400);

    const [{ data: userRow }, { data: batchRow }, { count: currentCount }] = await Promise.all([
      sb.from('users').select('*').eq('id', auth.sub).maybeSingle(),
      sb.from('academy_batches').select('*').eq('id', batchId).maybeSingle(),
      sb.from('academy_enrollments').select('*', { count: 'exact', head: true }).eq('batch_id', batchId).eq('enrollment_status', 'active'),
    ]);
    if (!userRow || !batchRow) return json({ error: 'User or batch not found.' }, 404);
    const maxSeats = Number((batchRow as { max_seats?: number }).max_seats ?? 20);
    if ((currentCount ?? 0) >= maxSeats) {
      return json({ error: 'This batch is full. Please choose another batch or join the waitlist.' }, 409);
    }
    const u = userRow as Record<string, unknown>;
    const { data: existing } = await sb
      .from('academy_enrollments')
      .select('id')
      .eq('batch_id', batchId)
      .eq('student_email', String(u.email).toLowerCase())
      .maybeSingle();
    if (existing) return json({ error: 'You are already enrolled in this batch.' }, 409);

    const { data: enrolled, error } = await sb
      .from('academy_enrollments')
      .insert({
        id: `enr_${crypto.randomUUID().slice(0, 8)}`,
        batch_id: batchId,
        course_id: courseId,
        user_id: String(u.id),
        ckc_player_id: String(u.ckc_player_id ?? ''),
        student_name: String(u.full_name),
        student_email: String(u.email).toLowerCase(),
        student_phone: u.phone ? String(u.phone) : null,
        enrollment_status: 'active',
        payment_status: 'pending',
        enrolled_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ enrollment: enrolled }, 201);
  }

  // Student Portal: Mark Lesson Complete
  if (path.startsWith('/api/player/academy/lessons/') && path.endsWith('/complete') && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const lessonId = decodeURIComponent(path.replace('/api/player/academy/lessons/', '').replace('/complete', ''));
    const b = (await request.json().catch(() => ({}))) as { enrollmentId?: string };
    if (!b.enrollmentId) return json({ error: 'enrollmentId is required.' }, 400);
    const { error } = await sb.from('academy_lesson_progress').upsert(
      {
        id: `lp_${crypto.randomUUID().slice(0, 8)}`,
        enrollment_id: b.enrollmentId,
        lesson_id: lessonId,
        status: 'completed',
        completed_at: new Date().toISOString(),
      },
      { onConflict: 'enrollment_id,lesson_id' }
    );
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true });
  }

  // Student Portal: Submit Assignment / Homework
  if (path.startsWith('/api/player/academy/assignments/') && path.endsWith('/submit') && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const assignmentId = decodeURIComponent(path.replace('/api/player/academy/assignments/', '').replace('/submit', ''));
    const b = (await request.json().catch(() => ({}))) as { enrollmentId?: string; submissionText?: string; pgnText?: string };
    if (!b.enrollmentId || (!b.submissionText && !b.pgnText)) {
      return json({ error: 'enrollmentId and submission answer/PGN are required.' }, 400);
    }
    const { data: userRow } = await sb.from('users').select('full_name, email').eq('id', auth.sub).maybeSingle();
    const { data, error } = await sb
      .from('academy_submissions')
      .insert({
        id: `sub_${crypto.randomUUID().slice(0, 8)}`,
        assignment_id: assignmentId,
        enrollment_id: b.enrollmentId,
        student_name: String((userRow as { full_name?: string } | null)?.full_name ?? 'Student'),
        student_email: String((userRow as { email?: string } | null)?.email ?? auth.email),
        submission_text: String(b.submissionText ?? ''),
        pgn_text: b.pgnText ? String(b.pgnText) : null,
        status: 'submitted',
        submitted_at: new Date().toISOString(),
      })
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ submission: data }, 201);
  }

  // Enforce strict portal separation: Admin accounts cannot access player-only endpoints
  if (path.startsWith('/api/player/')) {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    if (auth.role === 'admin') {
      return json(
        { error: 'Administrator accounts must use the Admin Panel, not Player Portal.' },
        403
      );
    }
  }

  // Player Portal (scoped queries + explicit non-secret columns — never publicly cached)
  if (path === '/api/player/portal' && method === 'GET') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const [{ data: userRow }, { data: hasPhoto }, { data: hasAadhaar }] = await Promise.all([
      sb
        .from('users')
        .select('id, ckc_player_id, full_name, first_name, last_name, father_name, mother_name, date_of_birth, aadhaar_masked, username, email, phone, city, district, state, address, agreed_to_club_terms, birth_year, role, panel_permissions, designation, department, player_id_status, is_active, show_on_website, photo_url, lichess_username, admin_notes, created_at')
        .eq('id', auth.sub)
        .maybeSingle(),
      sb.from('users').select('id').eq('id', auth.sub).not('photo_path', 'is', null).maybeSingle(),
      sb.from('users').select('id').eq('id', auth.sub).not('aadhaar_photo_path', 'is', null).maybeSingle(),
    ]);
    if (!userRow) return json({ error: 'Player not found.' }, 404);
    const profile = {
      ...sanitizeUser(userRow as Record<string, unknown>),
      photoUploaded: Boolean(hasPhoto),
      aadhaarUploaded: Boolean(hasAadhaar),
    };
    const { data: myEnrollmentsRaw } = await sb
      .from('academy_enrollments')
      .select('*')
      .or(`user_id.eq.${profile.id},student_email.eq.${profile.email}`)
      .then((r) => r, () => ({ data: [] }));
    const myEnrollmentIds = ((myEnrollmentsRaw ?? []) as Array<Record<string, unknown>>)
      .map((e) => String(e.id ?? ''))
      .filter(Boolean);

    const [regsRes, resultsRes, toursRes, catsRes, annRes, waitRes, inqRes, batRes, crsRes, attRes, modRes, lesRes, lpRes, asgRes, subRes, puzRes, paRes, libRes, qzRes, qaRes, certRes] = await Promise.all([
      sb.from('tournament_registrations').select('id, user_id, ckc_player_id, tournament_id, category_id, category_name, entry_fee_inr, player_name, email, phone, city, preferred_gateway, order_id, payment_id, payment_status, registration_status, attendance_status, is_waitlisted, created_at').or(`user_id.eq.${profile.id},email.eq.${profile.email}`).order('created_at', { ascending: false }),
      sb.from('tournament_results').select('id, tournament_id, category_key, registration_id, ckc_player_id, player_name, rank_position, score_points, cash_prize_inr, award_title, certificate_code, is_published, notes, created_at').eq('is_published', true),
      sb.from('tournaments').select('id, slug, title, season_label, description, venue, format_summary, time_control, rounds, start_date_label, start_date_iso, prize_pool_inr, status, poster_path, is_featured, is_archived, updated_at').neq('status', 'draft'),
      sb.from('tournament_categories').select('id, tournament_id, category_key, name, day_label, entry_fee_inr, is_enabled, registration_open, sort_order').order('sort_order', { ascending: true }),
      sb.from('announcements').select('id, category, title, date_label, status_tag, summary, details, created_at').order('created_at', { ascending: false }).limit(25),
      sb.from('academy_waitlist').select('id, full_name, email, phone, program_id, status, created_at').eq('email', profile.email),
      sb.from('inquiries').select('id, name, email, category, message, status, created_at').eq('email', profile.email).order('created_at', { ascending: false }).limit(20),
      sb.from('academy_batches').select('id, course_id, name, coach_name, coach_email, schedule_text, max_seats, status, playback_url, live_status, live_topic, live_notes, live_started_at').then((r) => r, () => ({ data: [] })),
      sb.from('academy_courses').select('id, title, level, description, fee_inr, sessions_count, status, is_published').then((r) => r, () => ({ data: [] })),
      myEnrollmentIds.length > 0
        ? sb.from('academy_attendance').select('id, enrollment_id, session_date, status, notes').in('enrollment_id', myEnrollmentIds).order('session_date', { ascending: false }).then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      sb.from('academy_modules').select('id, course_id, title, sort_order').order('sort_order', { ascending: true }).then((r) => r, () => ({ data: [] })),
      sb.from('academy_lessons').select('id, course_id, module_id, title, lesson_type, duration_minutes, sort_order, is_published').order('sort_order', { ascending: true }).then((r) => r, () => ({ data: [] })),
      myEnrollmentIds.length > 0
        ? sb.from('academy_lesson_progress').select('id, enrollment_id, lesson_id, status, completed_at').in('enrollment_id', myEnrollmentIds).then((r) => r, () => ({ data: [] }))
        : Promise.resolve({ data: [] }),
      sb.from('academy_assignments').select('id, batch_id, course_id, title, due_date, max_marks, created_at').order('created_at', { ascending: false }).limit(30).then((r) => r, () => ({ data: [] })),
      sb.from('academy_submissions').select('id, assignment_id, enrollment_id, student_email, marks_awarded, status, submitted_at').eq('student_email', profile.email).then((r) => r, () => ({ data: [] })),
      sb.from('academy_puzzles').select('id, title, fen, motif, points, hint, created_at').order('created_at', { ascending: false }).limit(30).then((r) => r, () => ({ data: [] })),
      sb.from('academy_puzzle_attempts').select('id, puzzle_id, user_id, ckc_player_id, solved, points_earned, attempted_at').eq('user_id', profile.id).then((r) => r, () => ({ data: [] })),
      sb.from('academy_library').select('id, course_id, title, resource_type, url, description, created_at').order('created_at', { ascending: false }).limit(30).then((r) => r, () => ({ data: [] })),
      sb.from('academy_quizzes').select('id, course_id, title, created_at').order('created_at', { ascending: false }).limit(30).then((r) => r, () => ({ data: [] })),
      sb.from('academy_quiz_attempts').select('id, quiz_id, enrollment_id, user_id, score_pct, passed, attempted_at').eq('user_id', profile.id).then((r) => r, () => ({ data: [] })),
      sb.from('academy_certificates').select('id, user_id, course_id, certificate_code, issued_at, revoked').eq('user_id', profile.id).eq('revoked', false).then((r) => r, () => ({ data: [] })),
    ]);
    const enrRes = { data: myEnrollmentsRaw ?? [] };
    const regs = (regsRes.data ?? []) as Array<Record<string, unknown>>;
    const allResults = (resultsRes.data ?? []) as Array<Record<string, unknown>>;
    const cats = (catsRes.data ?? []) as Array<Record<string, unknown>>;
    const enrollmentsRaw = (enrRes.data ?? []) as Array<Record<string, unknown>>;
    const batchesRaw = (batRes.data ?? []) as Array<Record<string, unknown>>;
    const coursesRaw = (crsRes.data ?? []) as Array<Record<string, unknown>>;
    const attendanceRaw = (attRes.data ?? []) as Array<Record<string, unknown>>;
    const modulesRaw = (modRes.data ?? []) as Array<Record<string, unknown>>;
    const lessonsRaw = (lesRes.data ?? []) as Array<Record<string, unknown>>;
    const lpRaw = (lpRes.data ?? []) as Array<Record<string, unknown>>;
    const assignmentsRaw = (asgRes.data ?? []) as Array<Record<string, unknown>>;
    const submissionsRaw = (subRes.data ?? []) as Array<Record<string, unknown>>;

    const academyCatalogue = coursesRaw
      .filter((c) => c.is_published !== false)
      .map((c) => ({
        course: c,
        modules: modulesRaw.filter((m) => m.course_id === c.id),
        lessons: lessonsRaw.filter((l) => l.course_id === c.id && l.is_published !== false),
        batches: batchesRaw
          .filter((b) => b.course_id === c.id && b.status !== 'completed')
          .map((b) => ({ ...b, enrolledCount: 0 })),
      }));

    const academyEnrollments = enrollmentsRaw.map((enr) => {
      const batch = batchesRaw.find((b) => b.id === enr.batch_id) ?? {};
      const course = coursesRaw.find((c) => c.id === enr.course_id) ?? {};
      const myAtt = attendanceRaw.filter((a) => a.enrollment_id === enr.id);
      const presentCount = myAtt.filter((a) => a.status === 'present' || a.status === 'late').length;
      const totalSess = Number((course as { sessions_count?: number }).sessions_count ?? 12);
      const attendancePct = myAtt.length > 0 ? Math.round((presentCount / myAtt.length) * 100) : 0;
      const courseModules = modulesRaw.filter((m) => m.course_id === enr.course_id);
      const courseLessons = lessonsRaw.filter((l) => l.course_id === enr.course_id && l.is_published !== false);
      const completedLessonIds = lpRaw.filter((p) => p.enrollment_id === enr.id && p.status === 'completed').map((p) => String(p.lesson_id));
      const progressPct =
        courseLessons.length > 0
          ? Math.round((completedLessonIds.length / courseLessons.length) * 100)
          : totalSess > 0
            ? Math.min(100, Math.round((presentCount / totalSess) * 100))
            : 0;
      const liveStatus = String((batch as { live_status?: string }).live_status ?? 'offline');
      return {
        enrollmentId: String(enr.id),
        courseId: String(enr.course_id),
        courseTitle: String((course as { title?: string }).title ?? 'CKC Academy Course'),
        courseLevel: String((course as { level?: string }).level ?? 'Beginner'),
        feeInr: Number((course as { fee_inr?: number }).fee_inr ?? 0),
        sessionsCount: totalSess,
        batchId: String(enr.batch_id),
        batchName: String((batch as { name?: string }).name ?? 'Active Batch'),
        coachName: String((batch as { coach_name?: string }).coach_name ?? 'CKC Coach'),
        coachEmail: (batch as { coach_email?: string | null }).coach_email ?? null,
        scheduleText: String((batch as { schedule_text?: string }).schedule_text ?? ''),
        enrollmentStatus: String(enr.enrollment_status ?? 'active'),
        paymentStatus: String(enr.payment_status ?? 'pending'),
        enrolledAt: String(enr.enrolled_at ?? ''),
        liveStatus,
        liveTopic: (batch as { live_topic?: string | null }).live_topic ?? null,
        liveNotes: (batch as { live_notes?: string | null }).live_notes ?? null,
        playbackUrl:
          liveStatus === 'live' || liveStatus === 'scheduled'
            ? ((batch as { playback_url?: string | null }).playback_url ?? null)
            : null,
        modules: courseModules,
        lessons: courseLessons,
        completedLessonIds,
        assignments: assignmentsRaw.filter((a) => a.batch_id === enr.batch_id),
        submissions: submissionsRaw.filter((s) => s.enrollment_id === enr.id),
        attendanceRecords: myAtt,
        progressPct,
        attendancePct,
      };
    });
    const avgProgressPct =
      academyEnrollments.length > 0
        ? Math.round(academyEnrollments.reduce((s, e) => s + e.progressPct, 0) / academyEnrollments.length)
        : 0;
    const puzzleAttempts = (paRes.data ?? []) as Array<Record<string, unknown>>;
    const mySolvedIds = Array.from(new Set(puzzleAttempts.filter((a) => a.user_id === profile.id && a.solved).map((a) => String(a.puzzle_id))));
    const myPuzzleScore = puzzleAttempts.filter((a) => a.user_id === profile.id).reduce((s, a) => s + Number(a.points_earned ?? 0), 0);

    // Academy Leaderboard & Badges (Phase 3)
    const leaderMap = new Map<string, { studentName: string; ckcPlayerId: string | null; points: number }>();
    for (const a of puzzleAttempts) {
      if (!a.solved) continue;
      const uid = String(a.user_id);
      const cur = leaderMap.get(uid) ?? {
        studentName: uid === profile.id ? profile.fullName : `Player ${String(a.ckc_player_id || uid.slice(0, 6))}`,
        ckcPlayerId: (a.ckc_player_id as string | null) ?? null,
        points: 0,
      };
      cur.points += Number(a.points_earned ?? 0);
      leaderMap.set(uid, cur);
    }
    const academyLeaderboard = Array.from(leaderMap.values())
      .sort((a, b) => b.points - a.points)
      .slice(0, 15)
      .map((x, idx) => ({ rank: idx + 1, ...x }));

    const totalCompletedLessons = academyEnrollments.reduce((s, e) => s + e.completedLessonIds.length, 0);
    const quizAttempts = (qaRes.data ?? []) as Array<Record<string, unknown>>;
    const passedQuizzes = quizAttempts.filter((q) => q.passed).length;
    const myCerts = (certRes.data ?? []) as Array<Record<string, unknown>>;
    const academyBadges = [
      { id: 'first_lesson', title: 'First Lesson', description: 'Complete your first Academy lesson', earned: totalCompletedLessons >= 1 },
      { id: 'puzzle_solver', title: 'Tactical Solver', description: 'Solve your first tactical puzzle', earned: mySolvedIds.length >= 1 },
      { id: 'quiz_master', title: 'Quiz Passer', description: 'Pass an Academy quiz or final exam', earned: passedQuizzes >= 1 },
      { id: 'enrolled', title: 'Academy Scholar', description: 'Enroll in a CKC Academy batch', earned: academyEnrollments.length >= 1 },
      { id: 'graduate', title: 'CKC Graduate', description: 'Earn an official Academy Certificate', earned: myCerts.length >= 1 },
    ];
    const academySkills = {
      tactics: Math.min(100, mySolvedIds.length * 20 + passedQuizzes * 15),
      openings: Math.min(100, totalCompletedLessons * 15),
      endgames: Math.min(100, totalCompletedLessons * 12),
      fundamentals: Math.min(100, avgProgressPct),
    };
    const myResults = allResults.filter(
      (r) => String(r.ckc_player_id ?? '').toUpperCase() === profile.ckcPlayerId.toUpperCase()
    );
    const myRegIds = regs.map((r) => String(r.id)).filter(Boolean);
    let livePairings: Array<Record<string, unknown>> = [];
    if (myRegIds.length > 0) {
      const { data: pubRounds } = await sb
        .from('tournament_rounds')
        .select('id')
        .eq('is_published', true);
      const pubRoundIds = ((pubRounds ?? []) as Array<Record<string, unknown>>).map((r) => String(r.id));
      if (pubRoundIds.length > 0) {
        const { data: pRows } = await sb
          .from('tournament_pairings')
          .select('*')
          .in('round_id', pubRoundIds)
          .order('round_number', { ascending: false })
          .order('board_number', { ascending: true });
        livePairings = ((pRows ?? []) as Array<Record<string, unknown>>).filter(
          (p) =>
            myRegIds.includes(String(p.white_registration_id ?? '')) ||
            myRegIds.includes(String(p.black_registration_id ?? ''))
        );
      }
    }
    const liveSeatingCards = await getPlayerLiveSeatingCards(sb, myRegIds).catch(() => []);
    const tournaments = ((toursRes.data ?? []) as Array<Record<string, unknown>>).map((t) => ({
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
      prizePoolInr: Number(t.prize_pool_inr ?? 0),
      status: t.status,
      isFeatured: Boolean(t.is_featured),
      isArchived: Boolean(t.is_archived),
      updatedAt: t.updated_at,
      categories: cats
        .filter((c) => c.tournament_id === t.id)
        .map((c) => ({
          id: c.id,
          tournamentId: c.tournament_id,
          categoryKey: c.category_key,
          name: c.name,
          dayLabel: c.day_label,
          entryFeeInr: Number(c.entry_fee_inr ?? 0),
          isEnabled: c.is_enabled !== false && c.is_enabled !== 0,
          registrationOpen: c.registration_open !== false && c.registration_open !== 0,
          sortOrder: Number(c.sort_order ?? 0),
        })),
    }));
    return json({
      profile,
      photoDataUrl: null,
      stats: {
        totalTournamentsPlayed: new Set(myResults.map((r) => r.tournament_id)).size,
        upcomingTournaments: tournaments.length,
        confirmedRegistrations: regs.filter((r) => r.payment_status === 'paid_verified').length,
        totalWins: 0,
        totalDraws: 0,
        totalLosses: 0,
        bestTournamentRank: myResults.length > 0 ? Math.min(...myResults.map((r) => Number(r.rank_position))) : null,
        totalMedals: myResults.filter((r) => Number(r.rank_position) <= 10).length,
        certificatesEarned: myResults.filter((r) => Boolean(r.certificate_code)).length,
        academyCoursesEnrolled: academyEnrollments.length || (waitRes.data ?? []).length,
        learningProgressPct: avgProgressPct,
        pendingPayments: regs.filter((r) => r.payment_status === 'pending_payment').length,
      },
      registrations: regs,
      results: myResults,
      livePairings,
      liveSeatingCards,
      leaderboard: [],
      tournaments,
      announcements: (annRes.data ?? []).map((a: Record<string, unknown>) => ({
        id: a.id,
        category: a.category,
        title: a.title,
        dateLabel: a.date_label,
        statusTag: a.status_tag,
        summary: a.summary,
        details: parseJsonArray(a.details_json as string | null),
      })),
      academyWaitlist: waitRes.data ?? [],
      academyEnrollments,
      academyCatalogue,
      academyPuzzles: puzRes.data ?? [],
      academyPuzzleScore: myPuzzleScore,
      academySolvedPuzzleIds: mySolvedIds,
      academyLibrary: libRes.data ?? [],
      academyQuizzes: qzRes.data ?? [],
      academyQuizAttempts: qaRes.data ?? [],
      academyCertificates: certRes.data ?? [],
      academyLeaderboard,
      academyBadges,
      academySkills,
      inquiries: inqRes.data ?? [],
    });
  }

  // Player Profile Update, Verified Email Change & Change Password
  if (path === '/api/player/profile' && method === 'PATCH') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const updates: Record<string, unknown> = {};
    if (b.firstName !== undefined) updates.first_name = b.firstName ? String(b.firstName).trim() : null;
    if (b.lastName !== undefined) updates.last_name = b.lastName ? String(b.lastName).trim() : null;
    if (b.fullName !== undefined && String(b.fullName).trim().length >= 2) {
      updates.full_name = String(b.fullName).trim();
    } else if (updates.first_name !== undefined || updates.last_name !== undefined) {
      const fn = String(updates.first_name ?? '').trim();
      const ln = String(updates.last_name ?? '').trim();
      if (`${fn} ${ln}`.trim().length >= 2) updates.full_name = `${fn} ${ln}`.trim();
    }
    if (b.fatherName !== undefined) updates.father_name = b.fatherName ? String(b.fatherName).trim() : null;
    if (b.motherName !== undefined) updates.mother_name = b.motherName ? String(b.motherName).trim() : null;
    if (b.phone !== undefined) updates.phone = b.phone ? String(b.phone).trim() : null;
    if (b.district !== undefined) updates.district = b.district ? String(b.district).trim() : null;
    if (b.state !== undefined) updates.state = b.state ? String(b.state).trim() : null;
    if (b.city !== undefined) updates.city = b.city ? String(b.city).trim() : null;
    else if (updates.district || updates.state) {
      updates.city = [updates.district, updates.state].filter(Boolean).join(', ') || null;
    }
    if (b.address !== undefined) updates.address = b.address ? String(b.address).trim() : null;
    if (b.lichessUsername !== undefined) {
      updates.lichess_username = b.lichessUsername ? String(b.lichessUsername).trim() : null;
    }
    if (b.showOnWebsite !== undefined) updates.show_on_website = Boolean(b.showOnWebsite);
    if (typeof b.photoDataUrl === 'string' && b.photoDataUrl.startsWith('data:image/')) {
      if (b.photoDataUrl.length > 750_000) {
        return json({ error: 'Profile image is too large (max ~500 KB compressed JPEG/PNG).' }, 400);
      }
      updates.photo_url = b.photoDataUrl;
      updates.photo_path = b.photoDataUrl;
    }

    if (Object.keys(updates).length === 0) {
      return json({ error: 'No permitted profile fields supplied.' }, 400);
    }

    const { data: updated, error } = await sb
      .from('users')
      .update(updates)
      .eq('id', auth.sub)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);

    await sb
      .from('audit_logs')
      .insert({
        id: `aud_${crypto.randomUUID()}`,
        actor_user_id: auth.sub,
        actor_name: auth.email,
        actor_role: auth.role,
        action: 'player.self_profile_updated',
        entity_type: 'user',
        entity_id: auth.sub,
        summary: `Updated own profile fields: ${Object.keys(updates).join(', ')}`,
        created_at: new Date().toISOString(),
      })
      .then(() => undefined, () => undefined);

    return json({ profile: sanitizeUser(updated as Record<string, unknown>) });
  }

  if (path === '/api/player/email/send-otp' && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as { newEmail?: string };
    const newEmail = String(b.newEmail ?? '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail)) {
      return json({ error: 'Please enter a valid new email address.' }, 400);
    }
    const { data: taken } = await sb
      .from('users')
      .select('id')
      .eq('email', newEmail)
      .neq('id', auth.sub)
      .maybeSingle();
    if (taken) {
      return json({ error: 'That email address is already registered with another CKC account.' }, 409);
    }
    const code = String(crypto.randomInt(100000, 1000000));
    const now = new Date();
    await sb.from('email_otps').insert({
      id: `otp_${crypto.randomUUID()}`,
      email: newEmail,
      purpose: 'register_verify',
      code_hash: crypto.createHash('sha256').update(code).digest('hex'),
      expires_at: new Date(now.getTime() + 10 * 60 * 1000).toISOString(),
      resend_available_at: new Date(now.getTime() + 60 * 1000).toISOString(),
      attempts: 0,
      created_at: now.toISOString(),
    });
    const mail = await sendZohoSmtpWorker(getSmtpConfig(env), {
      to: newEmail,
      subject: '[Chess Knight Club] Verify Your New Account Email Address',
      text: `Your Chess Knight Club email change verification OTP is: ${code}\n\nThis code expires in 10 minutes.\n\nhttps://www.chessknightclub.in`,
    });
    if (!mail.sent) return json({ error: mail.errorMessage || 'Failed to send verification code.' }, 502);
    return json({ ok: true });
  }

  if (path === '/api/player/email/verify-otp' && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as { newEmail?: string; otp?: string };
    const newEmail = String(b.newEmail ?? '').trim().toLowerCase();
    const otp = String(b.otp ?? '').trim();
    if (!newEmail || !otp) return json({ error: 'newEmail and otp are required.' }, 400);

    const { data: otpRow } = await sb
      .from('email_otps')
      .select('*')
      .eq('email', newEmail)
      .eq('purpose', 'register_verify')
      .is('consumed_at', null)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!otpRow) return json({ error: 'No active verification code found for this email.' }, 400);
    const r = otpRow as { id: string; code_hash: string; expires_at: string };
    if (Date.now() > new Date(r.expires_at).getTime()) {
      return json({ error: 'Verification OTP has expired.' }, 400);
    }
    const candidateHash = crypto.createHash('sha256').update(otp).digest('hex');
    if (candidateHash !== r.code_hash) {
      return json({ error: 'Incorrect verification OTP.' }, 400);
    }
    await sb.from('email_otps').update({ consumed_at: new Date().toISOString() }).eq('id', r.id);
    const { data: updated, error } = await sb
      .from('users')
      .update({ email: newEmail })
      .eq('id', auth.sub)
      .select('*')
      .single();
    if (error) return json({ error: error.message }, 400);
    return json({ ok: true, profile: sanitizeUser(updated as Record<string, unknown>) });
  }

  if (path === '/api/player/change-password' && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as { currentPassword?: string; newPassword?: string };
    if (!b.currentPassword || !b.newPassword || b.newPassword.length < 8) {
      return json({ error: 'Current password and new password (8+ chars) are required.' }, 400);
    }
    const { data: row } = await sb.from('users').select('password_hash').eq('id', auth.sub).maybeSingle();
    if (!row || !verifyPassword(b.currentPassword, String((row as { password_hash: string }).password_hash))) {
      return json({ error: 'Current password is incorrect.' }, 401);
    }
    await sb.from('users').update({ password_hash: hashPassword(b.newPassword) }).eq('id', auth.sub);
    return json({ ok: true });
  }

  // Public Inquiries & Academy Waitlist
  if (path === '/api/inquiries' && method === 'POST') {
    const b = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const name = String(b.name ?? '').trim();
    const email = String(b.email ?? '').trim().toLowerCase();
    const phone = String(b.phone ?? '').trim();
    const organization = String(b.organization ?? '').trim();
    const category = String(b.category ?? 'General Inquiry').trim() || 'General Inquiry';
    const targetMailbox = String(b.targetMailbox ?? 'business@chessknightclub.in').trim() || 'business@chessknightclub.in';
    const message = String(b.message ?? '').trim();

    if (name.length < 2) return json({ error: 'Please enter your full name (at least 2 characters).' }, 400);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: 'Please enter a valid email address.' }, 400);
    if (message.length < 5) return json({ error: 'Please enter a message describing your inquiry.' }, 400);

    const id = `inq_${crypto.randomUUID()}`;
    const nowIso = new Date().toISOString();
    const smtp = getSmtpConfig(env);
    let mailStatus: 'sent_zoho_smtp' | 'stored_smtp_unconfigured' | 'smtp_error' = 'stored_smtp_unconfigured';
    let mailError: string | null = null;

    if (smtp.user && smtp.pass) {
      const mailRes = await sendZohoSmtpWorker(smtp, {
        to: targetMailbox,
        subject: `[CKC Inquiry: ${category}] from ${name}`,
        text: `Inquiry ID: ${id}\nName: ${name}\nEmail: ${email}\nPhone: ${phone || 'N/A'}\nOrganization: ${organization || 'N/A'}\nCategory: ${category}\n\nMessage:\n${message}`,
      }).catch((e) => ({ sent: false, reason: e instanceof Error ? e.message : 'SMTP error' }));
      if (mailRes.sent) {
        mailStatus = 'sent_zoho_smtp';
      } else {
        mailStatus = 'smtp_error';
        mailError = mailRes.reason || 'SMTP delivery failed';
      }
    }

    const { error } = await sb.from('inquiries').insert({
      id,
      name,
      email,
      phone: phone || null,
      organization: organization || null,
      category,
      target_mailbox: targetMailbox,
      message,
      status: 'new',
      mail_status: mailStatus,
      mail_error: mailError,
      created_at: nowIso,
    });
    if (error) return json({ error: error.message }, 400);
    return json(
      {
        id,
        name,
        email,
        phone,
        organization,
        category,
        targetMailbox,
        message,
        submittedAtIso: nowIso,
        deliveryMode: 'live_backend',
        mailStatus,
      },
      201
    );
  }

  // Player live seating card endpoint
  if (path === '/api/player/seating' && method === 'GET') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const { data: myRegs } = await sb
      .from('tournament_registrations')
      .select('id')
      .eq('user_id', auth.sub);
    const regIds = ((myRegs ?? []) as Array<{ id?: string }>)
      .map((r) => String(r.id ?? ''))
      .filter(Boolean);
    const seatingCards = await getPlayerLiveSeatingCards(sb, regIds).catch(() => []);
    return json({ seatingCards });
  }

  // Staff Table QR & Seating Operations API (Fresh RBAC validation)
  if (path.startsWith('/api/staff/table-qr/')) {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const { data: freshUser } = await sb
      .from('users')
      .select('role, panel_permissions, is_active')
      .eq('id', auth.sub)
      .maybeSingle();
    if (freshUser) {
      const fu = freshUser as { role?: string; panel_permissions?: unknown; is_active?: boolean | number };
      if (fu.is_active === false || fu.is_active === 0) {
        return json({ error: 'Account is disabled.' }, 403);
      }
      if (fu.role) auth.role = fu.role;
      auth.panelPermissions = parseJsonArray<string>(fu.panel_permissions);
    }
    const staffRes = await handleArbiterAndSeatingApi({ request, path, method, url, sb, auth });
    if (staffRes) return staffRes;
  }

  // CKC Team Connect (Staff-Only Private Persistent Chat & Group Calling)
  if (path.startsWith('/api/staff/connect')) {
    const auth = await getAuthUser(request, env);
    const connectRes = await handleTeamConnectApi({
      request,
      path,
      method,
      url,
      sb,
      auth,
      r2Bucket: env.CKC_RELEASES_BUCKET,
      jwtSecret,
      livekitUrl: env.LIVEKIT_URL,
      livekitApiKey: env.LIVEKIT_API_KEY,
      livekitApiSecret: env.LIVEKIT_API_SECRET,
    });
    if (connectRes) return connectRes;
  }

  // Admin Panel API
  if (path.startsWith('/api/admin/')) {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const { data: freshUser } = await sb
      .from('users')
      .select('role, panel_permissions, is_active')
      .eq('id', auth.sub)
      .maybeSingle();
    if (freshUser) {
      const fu = freshUser as { role?: string; panel_permissions?: unknown; is_active?: boolean | number };
      if (fu.is_active === false || fu.is_active === 0) {
        return json({ error: 'Account is disabled.' }, 403);
      }
      if (fu.role) auth.role = fu.role;
      auth.panelPermissions = parseJsonArray<string>(fu.panel_permissions);
    }
    const adminRes = await handleAdminApi({
      request,
      path,
      method,
      url,
      sb,
      smtp,
      auth,
      lichessToken: env.LICHESS_API_TOKEN,
      r2Bucket: env.CKC_RELEASES_BUCKET,
      r2PublicBaseUrl: env.R2_PUBLIC_BASE_URL,
      hashPassword,
      verifyPassword,
      signPrivateMediaToken: (userId: string, kind: 'player_photo' | 'aadhaar_photo', ttlSeconds = 300) =>
        signJwt({ scope: 'private_media', userId, kind }, jwtSecret, ttlSeconds),
      verifyToken: (token: string) => verifyJwt<{ email: string; purpose: string }>(token, jwtSecret),
      sanitizeUser,
      allocateCkcId,
    });
    if (method !== 'GET' && adminRes.ok) {
      const purge = invalidatePublicCaches(url.origin);
      if (ctx && typeof ctx.waitUntil === 'function') {
        ctx.waitUntil(purge);
      } else {
        await purge;
      }
    }
    return adminRes;
  }

  // Public & Player Lichess Integration Endpoints
  if (path === '/api/lichess/puzzle/daily' && method === 'GET') {
    const res = await lichessJson('/api/puzzle/daily', env);
    if (!res.ok) return json({ error: res.error || 'Failed to fetch Lichess daily puzzle.' }, res.status);
    return json(res.data);
  }

  if (path === '/api/lichess/eval' && method === 'GET') {
    const fen = url.searchParams.get('fen')?.trim() ?? '';
    if (!fen) return json({ error: 'FEN is required.' }, 400);
    const res = await lichessJson(
      `/api/cloud-eval?fen=${encodeURIComponent(fen)}&multiPv=3`,
      env
    );
    if (!res.ok) {
      return json({
        available: false,
        message:
          res.status === 404
            ? 'Position not in Lichess cloud evaluation database yet.'
            : res.error,
      });
    }
    return json({ available: true, ...(res.data ?? {}) });
  }

  if (path.startsWith('/api/lichess/user/') && method === 'GET') {
    const username = decodeURIComponent(path.replace('/api/lichess/user/', '')).trim();
    if (!username) return json({ error: 'Lichess username is required.' }, 400);
    const [userRes, games] = await Promise.all([
      lichessJson(`/api/user/${encodeURIComponent(username)}`, env),
      lichessNdjson(
        `/api/games/user/${encodeURIComponent(username)}?max=5&moves=false&opening=true`,
        env,
        { headers: { Accept: 'application/x-ndjson' } }
      ),
    ]);
    if (!userRes.ok || !userRes.data) {
      return json({ error: userRes.error || `Lichess user "${username}" not found.` }, userRes.status || 404);
    }
    return json({ user: userRes.data, recentGames: games });
  }

  if (path === '/api/player/lichess' && method === 'POST') {
    const auth = await getAuthUser(request, env);
    if (!auth) return json({ error: 'Authentication required.' }, 401);
    const b = (await request.json().catch(() => ({}))) as { username?: string };
    const username = String(b.username ?? '').trim();
    if (!username) return json({ error: 'Lichess username is required.' }, 400);
    const userRes = await lichessJson(`/api/user/${encodeURIComponent(username)}`, env);
    if (!userRes.ok || !userRes.data) {
      return json({ error: `Lichess user "${username}" was not found.` }, 404);
    }
    const canonical = String((userRes.data as { username?: string }).username ?? username);
    await sb.from('users').update({ lichess_username: canonical }).eq('id', auth.sub);
    return json({ ok: true, lichessUsername: canonical, user: userRes.data });
  }

  if (path.startsWith('/api/lichess/tournament/') && method === 'GET') {
    const parts = path.replace('/api/lichess/tournament/', '').split('/');
    const type = parts[0] === 'swiss' ? 'swiss' : 'tournament';
    const tid = decodeURIComponent(parts[1] ?? '').trim();
    if (!tid) return json({ error: 'Tournament ID required.' }, 400);
    const [infoRes, results] = await Promise.all([
      lichessJson(`/api/${type}/${encodeURIComponent(tid)}`, env),
      lichessNdjson(`/api/${type}/${encodeURIComponent(tid)}/results?nb=15`, env),
    ]);
    if (!infoRes.ok) return json({ error: infoRes.error || 'Lichess tournament not found.' }, infoRes.status);
    return json({ tournament: infoRes.data, results });
  }

  if (path === '/api/lichess/study/pgn' && method === 'GET') {
    const studyId = url.searchParams.get('studyId')?.trim() ?? '';
    if (!studyId) return json({ error: 'studyId is required.' }, 400);
    const res = await lichessFetch(`/api/study/${encodeURIComponent(studyId)}.pgn`, env);
    if (!res.ok) return json({ error: `Could not fetch study (${res.status}).` }, res.status);
    const pgn = await res.text();
    return json({ studyId, pgn });
  }

  return json({ error: `Endpoint ${method} ${path} is not available on Cloudflare Worker without BACKEND_ORIGIN.` }, 404);
}

const ALLOWED_ORIGINS = new Set([
  'https://chessknightclub.in',
  'https://www.chessknightclub.in',
  'https://accounts.chessknightclub.in',
  'https://admin.chessknightclub.in',
  'https://api.chessknightclub.in',
]);

function applyCors(response: Response, request: Request): Response {
  const origin = request.headers.get('Origin');
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return response;
  const headers = new Headers(response.headers);
  headers.set('Access-Control-Allow-Origin', origin);
  headers.set('Access-Control-Allow-Credentials', 'true');
  headers.set('Vary', 'Origin');
  return new Response(response.body, { status: response.status, headers });
}

function withSecurityHeaders(response: Response, extraHeaders?: Record<string, string>): Response {
  const headers = new Headers(response.headers);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'SAMEORIGIN');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  if (extraHeaders) {
    for (const [k, v] of Object.entries(extraHeaders)) {
      headers.set(k, v);
    }
  }
  return new Response(response.body, { status: response.status, headers });
}

function resolveAppType(url: URL): 'landing' | 'public' | 'accounts' | 'admin' {
  const host = url.hostname.toLowerCase();
  if (host === 'chessknightclub.in') return 'landing';
  if (host === 'accounts.chessknightclub.in') return 'accounts';
  if (host === 'admin.chessknightclub.in') return 'admin';
  if (host === 'www.chessknightclub.in') return 'public';
  const appOverride = url.searchParams.get('app');
  if (appOverride === 'landing' || appOverride === 'accounts' || appOverride === 'admin' || appOverride === 'public') {
    return appOverride;
  }
  if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) return 'admin';
  return 'public';
}

export default {
  async fetch(request: Request, env: Env, ctx?: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS' && url.pathname.startsWith('/api/')) {
      const origin = request.headers.get('Origin') || '';
      if (ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, {
          status: 204,
          headers: {
            'Access-Control-Allow-Origin': origin,
            'Access-Control-Allow-Credentials': 'true',
            'Access-Control-Allow-Methods': 'GET, POST, PATCH, PUT, DELETE, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type, Authorization',
            'Access-Control-Max-Age': '86400',
          },
        });
      }
    }

    if (url.pathname.startsWith('/api/')) {
      const backendOrigin = (env.BACKEND_ORIGIN ?? '').trim().replace(/\/+$/, '');
      if (backendOrigin) {
        const targetUrl = `${backendOrigin}${url.pathname}${url.search}`;
        const proxyHeaders = new Headers(request.headers);
        proxyHeaders.set('X-Forwarded-Host', url.host);
        proxyHeaders.set('X-Forwarded-Proto', url.protocol.replace(':', ''));
        proxyHeaders.delete('host');

        const init: RequestInit = {
          method: request.method,
          headers: proxyHeaders,
          redirect: 'manual',
        };
        if (request.method !== 'GET' && request.method !== 'HEAD') {
          init.body = request.body;
        }
        return applyCors(await fetch(targetUrl, init), request);
      }

      try {
        return applyCors(await handleApi(request, env, ctx), request);
      } catch (err) {
        return applyCors(
          json(
            { error: err instanceof Error ? err.message : 'Cloudflare Worker API error.' },
            err instanceof InvalidTournamentImage ? 400 : 500
          ),
          request
        );
      }
    }

    const appType = resolveAppType(url);

    // Domain-specific robots.txt
    if (url.pathname === '/robots.txt') {
      if (appType === 'accounts' || appType === 'admin') {
        return new Response('User-agent: *\nDisallow: /\n', {
          headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
        });
      }
      if (appType === 'landing') {
        return new Response(
          'User-agent: *\nAllow: /\nSitemap: https://chessknightclub.in/sitemap.xml\n',
          { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } }
        );
      }
      return new Response(
        'User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /profile\nDisallow: /login\nDisallow: /register\nDisallow: /forgot-password\nDisallow: /reset-password\nDisallow: /api/\nSitemap: https://www.chessknightclub.in/sitemap.xml\n',
        { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } }
      );
    }

    // Domain-specific dynamic sitemap.xml
    if (url.pathname === '/sitemap.xml') {
      if (appType === 'accounts' || appType === 'admin') {
        return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>', {
          headers: { 'Content-Type': 'application/xml; charset=utf-8' },
        });
      }
      if (appType === 'landing') {
        return new Response(
          '<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://chessknightclub.in/</loc><changefreq>weekly</changefreq><priority>1.0</priority></url></urlset>',
          { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } }
        );
      }
      const staticPublicPaths = [
        '/', '/about', '/events', '/tournaments', '/chess-tournaments',
        '/chess-tournaments/uttar-pradesh', '/chess-tournaments/firozabad', '/chess-tournaments/shikohabad',
        '/past-events', '/results', '/academy', '/chess-academy', '/learn-chess', '/ckc-id',
        '/coaches', '/rankings', '/news', '/blog', '/gallery', '/community',
        '/sponsorship', '/partnerships', '/contact', '/faq', '/terms', '/privacy',
      ];
      const dynamicEntries: Array<{ loc: string; priority: string; lastmod?: string }> = staticPublicPaths.map((p) => ({
        loc: `https://www.chessknightclub.in${p}`,
        priority: p === '/' ? '1.0' : '0.8',
      }));
      try {
        const sb = getSupabase(env);
        const [tourRes, articles] = await Promise.all([
          sb.from('tournaments').select('id, updated_at').eq('is_archived', false),
          readSiteSetting<BlogArticle[]>(sb, 'blog_articles_v1', DEFAULT_BLOG_ARTICLES),
        ]);
        for (const t of (tourRes.data ?? []) as Array<{ id: string; updated_at?: string }>) {
          dynamicEntries.push({
            loc: `https://www.chessknightclub.in/tournaments/${encodeURIComponent(t.id)}`,
            priority: '0.85',
            lastmod: t.updated_at ? t.updated_at.slice(0, 10) : undefined,
          });
        }
        for (const a of articles.filter((x) => x.status === 'published')) {
          dynamicEntries.push({
            loc: `https://www.chessknightclub.in/blog/${encodeURIComponent(a.slug)}`,
            priority: '0.75',
            lastmod: (a.updatedAt || a.publishedAt || '').slice(0, 10) || undefined,
          });
        }
      } catch {}
      const urlsXml = dynamicEntries
        .map((e) => `<url><loc>${e.loc}</loc>${e.lastmod ? `<lastmod>${e.lastmod}</lastmod>` : ''}<changefreq>weekly</changefreq><priority>${e.priority}</priority></url>`)
        .join('');
      return new Response(
        `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urlsXml}</urlset>`,
        { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=1800' } }
      );
    }

    // Direct static files (/assets/*, /images/*, etc.)
    const hasFileExt = /\.[a-zA-Z0-9]{2,8}$/.test(url.pathname) && !url.pathname.endsWith('.html');
    if (hasFileExt) {
      const assetRes = await env.ASSETS.fetch(request);
      if (url.pathname.startsWith('/assets/')) {
        return withSecurityHeaders(assetRes, { 'Cache-Control': 'public, max-age=31536000, immutable' });
      }
      if (url.pathname.startsWith('/images/')) {
        return withSecurityHeaders(assetRes, { 'Cache-Control': 'public, max-age=604800' });
      }
      return withSecurityHeaders(assetRes);
    }

    // Scheduled Downtime / Maintenance Edge Gate (admin & /login always remain accessible)
    const isAuthLoginPath =
      url.pathname === '/login' ||
      url.pathname === '/forgot-password' ||
      url.pathname === '/reset-password';
    if (appType !== 'admin' && !isAuthLoginPath) {
      try {
        const downtimeData = await cachedPublicJson(
          request,
          url.origin,
          '/api/downtime',
          60,
          async () => {
            const sb = getSupabase(env);
            const { active: isDown, downtime: dtRow } = await getActiveDowntime(sb);
            return { downtime: { ...dtRow, active: isDown } };
          },
          ctx
        ).then((r) => r.json() as Promise<{ downtime: { active: boolean; title?: string; message?: string; startsAt?: string | null; endsAt?: string | null } }>);
        const active = Boolean(downtimeData?.downtime?.active);
        const dt = downtimeData?.downtime ?? {};
        if (active) {
          const startMs = parseIstMs(dt.startsAt);
          const endMs = parseIstMs(dt.endsAt);
          const startText = startMs
            ? new Date(startMs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
            : 'In Progress';
          const endText = endMs
            ? new Date(endMs).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }) + ' IST'
            : 'Shortly';
          const loginHref =
            url.hostname.endsWith('chessknightclub.in')
              ? 'https://admin.chessknightclub.in/login'
              : '/login';
          const endAttr = endMs ? String(endMs) : '';
          const maintenanceHtml = `<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=device-width,initial-scale=1.0"/><meta name="robots" content="noindex,nofollow"/><link rel="icon" type="image/jpeg" href="/images/ckc-logo.jpg"/><title>${dt.title || 'Website Under Development'} — Chess Knight Club</title><style>
*{box-sizing:border-box}
body{margin:0;background:#000;color:#fff;font-family:Inter,system-ui,sans-serif;min-height:100vh;display:flex;align-items:center;justify-content:center;padding:24px;overflow:hidden;position:relative}
.grid-bg{position:fixed;inset:0;background-image:linear-gradient(45deg,rgba(255,255,255,.03) 25%,transparent 25%),linear-gradient(-45deg,rgba(255,255,255,.03) 25%,transparent 25%),linear-gradient(45deg,transparent 75%,rgba(255,255,255,.03) 75%),linear-gradient(-45deg,transparent 75%,rgba(255,255,255,.03) 75%);background-size:64px 64px;pointer-events:none}
.glow{position:fixed;inset:0;background:radial-gradient(circle at 50% 45%,rgba(212,175,55,.16),transparent 58%);animation:pulseGlow 5s ease-in-out infinite;pointer-events:none}
.piece{position:fixed;user-select:none;pointer-events:none;color:rgba(212,175,55,.16);font-size:120px;line-height:1}
.p1{top:8%;left:8%;animation:floatA 7s ease-in-out infinite}
.p2{bottom:10%;right:10%;font-size:140px;color:rgba(255,255,255,.09);animation:floatB 9s ease-in-out infinite}
.p3{top:14%;right:12%;font-size:90px;animation:floatB 8s ease-in-out infinite}
.p4{bottom:12%;left:12%;font-size:95px;color:rgba(255,255,255,.08);animation:floatA 10s ease-in-out infinite}
@keyframes floatA{0%,100%{transform:translateY(0) rotate(-4deg)}50%{transform:translateY(-22px) rotate(6deg)}}
@keyframes floatB{0%,100%{transform:translateY(0) rotate(4deg)}50%{transform:translateY(20px) rotate(-6deg)}}
@keyframes pulseGlow{0%,100%{opacity:.65}50%{opacity:1}}
@keyframes knightPulse{0%,100%{transform:scale(1);box-shadow:0 0 0 0 rgba(212,175,55,.45)}50%{transform:scale(1.04);box-shadow:0 0 28px 4px rgba(212,175,55,.25)}}
.card{position:relative;z-index:10;max-width:580px;width:100%;background:linear-gradient(150deg,rgba(255,255,255,.07),rgba(10,10,14,.92));border:1px solid rgba(212,175,55,.42);border-radius:26px;padding:36px 30px;text-align:center;box-shadow:0 24px 70px rgba(0,0,0,.85);backdrop-filter:blur(12px)}
.logo{width:74px;height:74px;border-radius:999px;object-fit:cover;border:2px solid rgba(212,175,55,.6);margin:0 auto 14px;display:block;animation:knightPulse 3s ease-in-out infinite}
.badge{display:inline-flex;align-items:center;gap:6px;padding:5px 14px;border-radius:999px;background:rgba(212,175,55,.15);border:1px solid rgba(212,175,55,.45);color:#f3d98b;font-size:11px;font-weight:700;letter-spacing:.16em;text-transform:uppercase}
h1{font-size:26px;margin:14px 0 10px;line-height:1.25}
p{color:#d4d4d8;font-size:14px;line-height:1.6;margin:0}
.countdown{margin:18px auto 0;display:inline-block;padding:8px 18px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.15);font-family:monospace;font-size:14px;font-weight:700;color:#f3d98b}
.times{margin:18px 0;padding:14px 16px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.12);border-radius:14px;font-size:13px;color:#e4e4e7;text-align:left}
.times div{margin:5px 0}
.note{font-size:11px;color:#a1a1aa;margin-top:8px}
.actions{margin-top:22px;display:flex;gap:12px;justify-content:center;flex-wrap:wrap}
a.btn{display:inline-block;padding:11px 22px;border-radius:999px;font-size:12px;font-weight:700;text-decoration:none;transition:opacity .2s}
a.btn:hover{opacity:.88}
.primary{background:#fff;color:#000}
.secondary{border:1px solid rgba(255,255,255,.25);color:#fff}
</style></head><body>
<div class="grid-bg"></div><div class="glow"></div>
<div class="piece p1">♘</div><div class="piece p2">♔</div><div class="piece p3">♕</div><div class="piece p4">♖</div>
<div class="card">
  <img src="/images/ckc-logo.jpg" alt="Chess Knight Club" class="logo"/>
  <div class="badge"><span>♞</span> Website Under Development</div>
  <h1>${dt.title || 'Website Under Development'}</h1>
  <p>${dt.message || 'We are upgrading Chess Knight Club systems and will be back online shortly.'}</p>
  <div id="cd" class="countdown" style="display:none"></div>
  <div class="times">
    <div><strong>Downtime Starts:</strong> ${startText}</div>
    <div><strong>Expected Back Online:</strong> ${endText}</div>
  </div>
  <p class="note">Only Admin &amp; Staff can log in during maintenance. Player access resumes automatically when maintenance ends.</p>
  <div class="actions">
    <a href="${loginHref}" class="btn primary">Admin &amp; Staff Login</a>
    <a href="mailto:business@chessknightclub.in" class="btn secondary">Contact Support</a>
  </div>
</div>
<script>
(function(){var end=Number("${endAttr}");var el=document.getElementById("cd");if(!end||!el)return;el.style.display="inline-block";function tick(){var diff=end-Date.now();if(diff<=0){el.textContent="Maintenance window ended — refreshing...";setTimeout(function(){location.reload();},1500);return;}var s=Math.floor(diff/1000),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sec=s%60;el.textContent="Resuming in "+String(h).padStart(2,"0")+"h : "+String(m).padStart(2,"0")+"m : "+String(sec).padStart(2,"0")+"s";setTimeout(tick,1000);}tick();})();
</script>
</body></html>`;
          return withSecurityHeaders(
            new Response(maintenanceHtml, {
              status: 503,
              headers: {
                'Content-Type': 'text/html; charset=utf-8',
                'Cache-Control': 'no-store',
              },
            })
          );
        }
      } catch {}
    }

    // Host-based HTML entrypoint routing
    const entryMap: Record<typeof appType, string> = {
      landing: '/landing.html',
      public: '/index.html',
      accounts: '/accounts.html',
      admin: '/admin.html',
    };
    const targetHtml = entryMap[appType];
    const htmlReq = new Request(new URL(targetHtml, request.url).toString(), {
      method: 'GET',
      headers: request.headers,
    });
    const htmlRes = await env.ASSETS.fetch(htmlReq);
    const extra: Record<string, string> = {
      'Cache-Control': 'public, max-age=60, must-revalidate',
    };
    if (appType === 'accounts' || appType === 'admin') {
      extra['X-Robots-Tag'] = 'noindex, nofollow';
    }
    return withSecurityHeaders(htmlRes, extra);
  },
};
