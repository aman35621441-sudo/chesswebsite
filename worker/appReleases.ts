import crypto from 'node:crypto';
import { Buffer } from 'node:buffer';
import type { SupabaseClient } from '@supabase/supabase-js';

export interface AppReleaseWorkerAuthUser {
  sub: string;
  email: string;
  role: string;
}

export type ReleasePlatform = 'android' | 'ios';
export type DistributionChannel = 'production' | 'preview' | 'development';
export type ReleaseUpdateType = 'ota' | 'apk' | 'play_store' | 'hybrid';
export type ReleasePublicationStatus =
  | 'draft'
  | 'preview'
  | 'published'
  | 'withdrawn'
  | 'rolled_back';

export interface AppReleaseRecord {
  id: string;
  platform: ReleasePlatform;
  distributionChannel: DistributionChannel;
  appVersion: string;
  nativeVersionCode: number;
  runtimeVersion: string;
  otaUpdateId: string | null;
  updateType: ReleaseUpdateType;
  releaseNotes: string;
  apkDownloadUrl: string | null;
  playStoreUrl: string | null;
  apkChecksumSha256: string | null;
  downloadSizeBytes: number | null;
  minSupportedVersion: string;
  minSupportedVersionCode: number;
  isMandatory: boolean;
  maintenanceMode: boolean;
  maintenanceMessage: string | null;
  publicationStatus: ReleasePublicationStatus;
  rolloutPercentage: number;
  verifiedAt: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AppUpdateEventRecord {
  id: string;
  releaseId: string | null;
  platform: ReleasePlatform;
  distributionChannel: string;
  installedVersion: string;
  installedVersionCode: number;
  runtimeVersion: string | null;
  otaUpdateId: string | null;
  eventType:
    | 'check'
    | 'prompt_shown'
    | 'download_started'
    | 'install_launched'
    | 'ota_applied'
    | 'dismissed'
    | 'error';
  detail: string | null;
  createdAt: string;
}

export interface MobileMaintenanceConfig {
  enabled: boolean;
  message: string;
  updatedAt: string | null;
}

interface RegistryFallbackState {
  releases: AppReleaseRecord[];
  events: AppUpdateEventRecord[];
  maintenance: MobileMaintenanceConfig;
}

export interface R2BucketLike {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array | string,
    options?: { httpMetadata?: { contentType?: string } }
  ): Promise<unknown>;
  get(key: string): Promise<{
    body: ReadableStream;
    httpMetadata?: { contentType?: string };
    size?: number;
  } | null>;
}

const REGISTRY_SETTING_KEY = 'app_releases_registry_v1';
const STORAGE_BUCKET = 'ckc-app-releases';
const MAX_WORKER_APK_UPLOAD_BYTES = 50 * 1024 * 1024;
const VALID_EVENTS = new Set([
  'check',
  'prompt_shown',
  'download_started',
  'install_launched',
  'ota_applied',
  'dismissed',
  'error',
]);

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function isMissingRelationError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  const msg = String(error.message ?? '').toLowerCase();
  return (
    error.code === '42P01' ||
    error.code === 'PGRST205' ||
    msg.includes('does not exist') ||
    msg.includes('could not find the table')
  );
}

function isHttpsUrl(value?: string | null): boolean {
  if (!value) return false;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function normalizeSha256(value?: unknown): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().toLowerCase();
  if (!cleaned) return null;
  return /^[a-f0-9]{64}$/.test(cleaned) ? cleaned : null;
}

function mapDbRowToRelease(row: Record<string, unknown>): AppReleaseRecord {
  const rawNotes = String(row.release_notes ?? '');
  return {
    id: String(row.id),
    platform: row.platform === 'ios' ? 'ios' : 'android',
    distributionChannel:
      row.distribution_channel === 'preview' || row.distribution_channel === 'development'
        ? row.distribution_channel
        : 'production',
    appVersion: String(row.app_version ?? '1.0.0'),
    nativeVersionCode: Number(row.native_version_code ?? 1),
    runtimeVersion: String(row.runtime_version ?? row.app_version ?? '1.0.0'),
    otaUpdateId: row.ota_update_id ? String(row.ota_update_id) : null,
    updateType:
      row.update_type === 'ota' ||
      row.update_type === 'apk' ||
      row.update_type === 'play_store' ||
      row.update_type === 'hybrid'
        ? row.update_type
        : 'apk',
    releaseNotes: rawNotes,
    apkDownloadUrl: row.apk_download_url ? String(row.apk_download_url) : null,
    playStoreUrl: null,
    apkChecksumSha256: row.apk_checksum_sha256 ? String(row.apk_checksum_sha256) : null,
    downloadSizeBytes:
      row.download_size_bytes !== null && row.download_size_bytes !== undefined
        ? Number(row.download_size_bytes)
        : null,
    minSupportedVersion: String(row.min_supported_version ?? '1.0.0'),
    minSupportedVersionCode: Number(row.min_supported_version_code ?? 1),
    isMandatory: Boolean(row.is_mandatory),
    maintenanceMode: Boolean(row.maintenance_mode),
    maintenanceMessage: row.maintenance_message ? String(row.maintenance_message) : null,
    publicationStatus:
      row.publication_status === 'preview' ||
      row.publication_status === 'published' ||
      row.publication_status === 'withdrawn' ||
      row.publication_status === 'rolled_back'
        ? row.publication_status
        : 'draft',
    rolloutPercentage: Number(row.rollout_percentage ?? 100),
    verifiedAt: row.verified_at ? String(row.verified_at) : null,
    publishedAt: row.published_at ? String(row.published_at) : null,
    publishedBy: row.published_by ? String(row.published_by) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

function mapReleaseToDbRow(r: AppReleaseRecord): Record<string, unknown> {
  return {
    id: r.id,
    platform: r.platform,
    distribution_channel: r.distributionChannel,
    app_version: r.appVersion,
    native_version_code: r.nativeVersionCode,
    runtime_version: r.runtimeVersion,
    ota_update_id: r.otaUpdateId,
    update_type: r.updateType,
    release_notes: r.releaseNotes,
    apk_download_url: r.apkDownloadUrl,
    apk_checksum_sha256: r.apkChecksumSha256,
    download_size_bytes: r.downloadSizeBytes,
    min_supported_version: r.minSupportedVersion,
    min_supported_version_code: r.minSupportedVersionCode,
    is_mandatory: r.isMandatory,
    maintenance_mode: r.maintenanceMode,
    maintenance_message: r.maintenanceMessage,
    publication_status: r.publicationStatus,
    rollout_percentage: r.rolloutPercentage,
    verified_at: r.verifiedAt,
    published_at: r.publishedAt,
    published_by: r.publishedBy,
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

function mapDbRowToEvent(row: Record<string, unknown>): AppUpdateEventRecord {
  return {
    id: String(row.id),
    releaseId: row.release_id ? String(row.release_id) : null,
    platform: row.platform === 'ios' ? 'ios' : 'android',
    distributionChannel: String(row.distribution_channel ?? 'production'),
    installedVersion: String(row.installed_version ?? '1.0.0'),
    installedVersionCode: Number(row.installed_version_code ?? 1),
    runtimeVersion: row.runtime_version ? String(row.runtime_version) : null,
    otaUpdateId: row.ota_update_id ? String(row.ota_update_id) : null,
    eventType: VALID_EVENTS.has(String(row.event_type))
      ? (String(row.event_type) as AppUpdateEventRecord['eventType'])
      : 'check',
    detail: row.detail ? String(row.detail) : null,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

const DEFAULT_FALLBACK_STATE: RegistryFallbackState = {
  releases: [],
  events: [],
  maintenance: {
    enabled: false,
    message: '',
    updatedAt: null,
  },
};

async function readFallbackState(sb: SupabaseClient): Promise<RegistryFallbackState> {
  const { data } = await sb
    .from('site_settings')
    .select('published_config, draft_config')
    .eq('id', REGISTRY_SETTING_KEY)
    .maybeSingle();
  const row = data as { published_config?: unknown; draft_config?: unknown } | null;
  const raw = row?.published_config ?? row?.draft_config;
  if (!raw || typeof raw !== 'object') {
    return {
      releases: [],
      events: [],
      maintenance: { ...DEFAULT_FALLBACK_STATE.maintenance },
    };
  }
  const obj = raw as Record<string, unknown>;
  return {
    releases: Array.isArray(obj.releases) ? (obj.releases as AppReleaseRecord[]) : [],
    events: Array.isArray(obj.events) ? (obj.events as AppUpdateEventRecord[]) : [],
    maintenance:
      obj.maintenance && typeof obj.maintenance === 'object'
        ? {
            enabled: Boolean((obj.maintenance as Record<string, unknown>).enabled),
            message: String((obj.maintenance as Record<string, unknown>).message ?? ''),
            updatedAt: (obj.maintenance as Record<string, unknown>).updatedAt
              ? String((obj.maintenance as Record<string, unknown>).updatedAt)
              : null,
          }
        : { ...DEFAULT_FALLBACK_STATE.maintenance },
  };
}

async function writeFallbackState(sb: SupabaseClient, state: RegistryFallbackState): Promise<void> {
  const { error } = await sb.from('site_settings').upsert(
    {
      id: REGISTRY_SETTING_KEY,
      draft_config: state,
      published_config: state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' }
  );
  if (error) {
    throw new Error(`Failed to persist app release state: ${error.message}`);
  }
}

async function loadStoreState(sb: SupabaseClient): Promise<{
  schemaReady: boolean;
  storageMode: 'supabase_table' | 'site_settings_fallback';
  releases: AppReleaseRecord[];
  events: AppUpdateEventRecord[];
  maintenance: MobileMaintenanceConfig;
  fallbackState: RegistryFallbackState;
}> {
  const fallbackState = await readFallbackState(sb);
  const { data: relRows, error: relErr } = await sb
    .from('app_releases')
    .select('*')
    .order('native_version_code', { ascending: false })
    .order('created_at', { ascending: false });

  if (relErr && isMissingRelationError(relErr)) {
    const sorted = [...fallbackState.releases].sort((a, b) => {
      if (b.nativeVersionCode !== a.nativeVersionCode) {
        return b.nativeVersionCode - a.nativeVersionCode;
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
    return {
      schemaReady: false,
      storageMode: 'site_settings_fallback',
      releases: sorted,
      events: fallbackState.events,
      maintenance: fallbackState.maintenance,
      fallbackState,
    };
  }
  if (relErr) {
    throw new Error(`Failed to query app_releases: ${relErr.message}`);
  }

  const { data: evtRows } = await sb
    .from('app_update_events')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(400);

  return {
    schemaReady: true,
    storageMode: 'supabase_table',
    releases: ((relRows ?? []) as Array<Record<string, unknown>>).map(mapDbRowToRelease),
    events: ((evtRows ?? []) as Array<Record<string, unknown>>).map(mapDbRowToEvent),
    maintenance: fallbackState.maintenance,
    fallbackState,
  };
}

async function saveReleaseRecord(
  sb: SupabaseClient,
  schemaReady: boolean,
  fallbackState: RegistryFallbackState,
  release: AppReleaseRecord,
  isNew: boolean
): Promise<void> {
  if (schemaReady) {
    const dbRow = mapReleaseToDbRow(release);
    if (isNew) {
      const { error } = await sb.from('app_releases').insert(dbRow);
      if (error) throw new Error(error.message);
    } else {
      const { error } = await sb.from('app_releases').update(dbRow).eq('id', release.id);
      if (error) throw new Error(error.message);
    }
    return;
  }

  const idx = fallbackState.releases.findIndex((r) => r.id === release.id);
  if (idx >= 0) {
    fallbackState.releases[idx] = release;
  } else {
    fallbackState.releases.unshift(release);
  }
  await writeFallbackState(sb, fallbackState);
}

async function appendUpdateEvent(
  sb: SupabaseClient,
  evt: AppUpdateEventRecord
): Promise<void> {
  const { error } = await sb.from('app_update_events').insert({
    id: evt.id,
    release_id: evt.releaseId,
    platform: evt.platform,
    distribution_channel: evt.distributionChannel,
    installed_version: evt.installedVersion,
    installed_version_code: evt.installedVersionCode,
    runtime_version: evt.runtimeVersion,
    ota_update_id: evt.otaUpdateId,
    event_type: evt.eventType,
    detail: evt.detail,
    created_at: evt.createdAt,
  });

  if (!error) return;
  if (!isMissingRelationError(error)) return;

  const fallback = await readFallbackState(sb);
  fallback.events = [evt, ...fallback.events].slice(0, 400);
  await writeFallbackState(sb, fallback).catch(() => undefined);
}

async function writeReleaseAudit(
  sb: SupabaseClient,
  auth: AppReleaseWorkerAuthUser,
  action: string,
  entityId: string | null,
  summary: string
): Promise<void> {
  await sb
    .from('audit_logs')
    .insert({
      id: `aud_${crypto.randomUUID()}`,
      actor_user_id: auth.sub,
      actor_name: auth.email,
      actor_role: auth.role,
      action,
      entity_type: 'app_release',
      entity_id: entityId,
      summary,
      created_at: new Date().toISOString(),
    })
    .then(() => undefined, () => undefined);
}

function toPublicRelease(r: AppReleaseRecord, maintenance?: MobileMaintenanceConfig) {
  const maintenanceActive = Boolean(maintenance?.enabled || r.maintenanceMode);
  return {
    id: r.id,
    platform: r.platform,
    distributionChannel: r.distributionChannel,
    appVersion: r.appVersion,
    nativeVersionCode: r.nativeVersionCode,
    runtimeVersion: r.runtimeVersion,
    otaUpdateId: r.otaUpdateId,
    updateType: r.updateType,
    releaseNotes: r.releaseNotes,
    apkDownloadUrl: r.apkDownloadUrl,
    playStoreUrl: r.playStoreUrl,
    apkChecksumSha256: r.apkChecksumSha256,
    downloadSizeBytes: r.downloadSizeBytes,
    minSupportedVersion: r.minSupportedVersion,
    minSupportedVersionCode: r.minSupportedVersionCode,
    isMandatory: r.isMandatory || maintenanceActive,
    maintenanceMode: maintenanceActive,
    maintenanceMessage:
      (maintenance?.enabled ? maintenance.message : r.maintenanceMessage) || null,
    publicationStatus: r.publicationStatus,
    rolloutPercentage: r.rolloutPercentage,
    publishedAtIso: r.publishedAt,
  };
}

async function verifyRemoteUrlReachable(
  urlStr: string
): Promise<{ ok: boolean; contentLength: number | null; status: number; error?: string }> {
  if (!isHttpsUrl(urlStr)) {
    return { ok: false, contentLength: null, status: 400, error: 'Download URL must use HTTPS.' };
  }
  try {
    let resp = await fetch(urlStr, { method: 'HEAD', redirect: 'follow' });
    if (resp.status === 405 || resp.status === 403 || !resp.ok) {
      resp = await fetch(urlStr, {
        method: 'GET',
        headers: { Range: 'bytes=0-0' },
        redirect: 'follow',
      });
    }
    if (!resp.ok && resp.status !== 206) {
      return {
        ok: false,
        contentLength: null,
        status: resp.status,
        error: `Artifact URL returned HTTP ${resp.status}.`,
      };
    }
    const contentRange = resp.headers.get('content-range');
    let totalBytes: number | null = null;
    if (contentRange && /\/(\d+)$/.test(contentRange)) {
      totalBytes = Number(RegExp.$1);
    } else {
      const cl = resp.headers.get('content-length');
      if (cl && /^\d+$/.test(cl)) totalBytes = Number(cl);
    }
    return { ok: true, contentLength: totalBytes, status: resp.status };
  } catch (err) {
    return {
      ok: false,
      contentLength: null,
      status: 502,
      error: err instanceof Error ? err.message : 'Unable to reach artifact URL.',
    };
  }
}

export async function handlePublicAppReleaseApi(params: {
  request: Request;
  path: string;
  method: string;
  url: URL;
  sb: SupabaseClient;
  r2Bucket?: R2BucketLike;
}): Promise<Response | null> {
  const { request, path, method, url, sb, r2Bucket } = params;

  if (path === '/api/app/releases/latest' && method === 'GET') {
    const platformParam = url.searchParams.get('platform')?.toLowerCase() === 'ios' ? 'ios' : 'android';
    const rawChannel = url.searchParams.get('channel')?.toLowerCase() ?? 'production';
    const channel: DistributionChannel =
      rawChannel === 'preview' || rawChannel === 'development' ? rawChannel : 'production';
    const installedVersion = url.searchParams.get('version')?.trim() || '1.0.0';
    const installedBuildCode = Math.max(1, Number(url.searchParams.get('buildCode') ?? 1) || 1);
    const runtimeVersion = url.searchParams.get('runtimeVersion')?.trim() || installedVersion;

    const store = await loadStoreState(sb);
    const allowedStatuses =
      channel === 'production' ? new Set<ReleasePublicationStatus>(['published']) : new Set<ReleasePublicationStatus>(['published', 'preview']);

    const matching = store.releases.filter(
      (r) =>
        r.platform === platformParam &&
        r.distributionChannel === channel &&
        allowedStatuses.has(r.publicationStatus)
    );
    const latest = matching[0] ?? null;

    if (store.maintenance.enabled) {
      if (latest) {
        return json({ release: toPublicRelease(latest, store.maintenance) });
      }
      return json({
        release: {
          id: 'maintenance_lock',
          platform: platformParam,
          distributionChannel: channel,
          appVersion: installedVersion,
          nativeVersionCode: installedBuildCode,
          runtimeVersion,
          otaUpdateId: null,
          updateType: 'ota',
          releaseNotes: '',
          apkDownloadUrl: null,
          playStoreUrl: null,
          apkChecksumSha256: null,
          downloadSizeBytes: null,
          minSupportedVersion: installedVersion,
          minSupportedVersionCode: installedBuildCode,
          isMandatory: true,
          maintenanceMode: true,
          maintenanceMessage:
            store.maintenance.message ||
            'Chess Knight Club mobile services are undergoing maintenance. Please retry shortly.',
          publicationStatus: 'published',
          rolloutPercentage: 100,
          publishedAtIso: store.maintenance.updatedAt,
        },
      });
    }

    if (!latest) {
      return json({ release: null });
    }

    return json({ release: toPublicRelease(latest, store.maintenance) });
  }

  if (path === '/api/app/releases/telemetry' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const eventType = String(body.eventType ?? 'check');
    if (!VALID_EVENTS.has(eventType)) {
      return json({ error: 'Unsupported telemetry eventType.' }, 400);
    }

    const evt: AppUpdateEventRecord = {
      id: `apv_${crypto.randomUUID()}`,
      releaseId: typeof body.releaseId === 'string' && body.releaseId.trim() ? body.releaseId.trim().slice(0, 80) : null,
      platform: body.platform === 'ios' ? 'ios' : 'android',
      distributionChannel: String(body.distributionChannel ?? 'production').slice(0, 32),
      installedVersion: String(body.installedVersion ?? '1.0.0').slice(0, 32),
      installedVersionCode: Math.max(1, Number(body.installedVersionCode ?? 1) || 1),
      runtimeVersion: typeof body.runtimeVersion === 'string' ? body.runtimeVersion.slice(0, 32) : null,
      otaUpdateId: typeof body.otaUpdateId === 'string' ? body.otaUpdateId.slice(0, 128) : null,
      eventType: eventType as AppUpdateEventRecord['eventType'],
      detail: typeof body.detail === 'string' ? body.detail.slice(0, 300) : null,
      createdAt: new Date().toISOString(),
    };

    await appendUpdateEvent(sb, evt);
    return json({ ok: true });
  }

  if (path.startsWith('/api/app/releases/artifact/') && method === 'GET' && r2Bucket) {
    const key = decodeURIComponent(path.replace('/api/app/releases/artifact/', '')).trim();
    if (!key || key.includes('..')) {
      return json({ error: 'Invalid artifact key.' }, 400);
    }
    const obj = await r2Bucket.get(key);
    if (!obj) {
      return json({ error: 'Release artifact not found.' }, 404);
    }
    const headers = new Headers();
    headers.set(
      'Content-Type',
      obj.httpMetadata?.contentType || 'application/vnd.android.package-archive'
    );
    if (typeof obj.size === 'number') {
      headers.set('Content-Length', String(obj.size));
    }
    headers.set('Cache-Control', 'public, max-age=3600');
    return new Response(obj.body, { status: 200, headers });
  }

  return null;
}

export async function handleAdminAppReleaseApi(params: {
  request: Request;
  path: string;
  method: string;
  url: URL;
  sb: SupabaseClient;
  auth: AppReleaseWorkerAuthUser;
  r2Bucket?: R2BucketLike;
  r2PublicBaseUrl?: string;
}): Promise<Response | null> {
  const { request, path, method, url, sb, auth, r2Bucket, r2PublicBaseUrl } = params;
  if (!path.startsWith('/api/admin/app-releases')) {
    return null;
  }

  // Strict RBAC guard: only Super Admin (`role === 'admin'`) can manage mobile releases.
  if (auth.role !== 'admin') {
    return json({ error: 'Only Super Admin can access Mobile App Release Management.' }, 403);
  }

  if (path === '/api/admin/app-releases' && method === 'GET') {
    const store = await loadStoreState(sb);
    const byEvent: Record<string, number> = {
      check: 0,
      prompt_shown: 0,
      download_started: 0,
      install_launched: 0,
      ota_applied: 0,
      dismissed: 0,
      error: 0,
    };
    const versionCounts: Record<string, number> = {};
    for (const evt of store.events) {
      byEvent[evt.eventType] = (byEvent[evt.eventType] ?? 0) + 1;
      const verKey = `${evt.installedVersion} (${evt.installedVersionCode})`;
      versionCounts[verKey] = (versionCounts[verKey] ?? 0) + 1;
    }

    return json({
      releases: store.releases,
      events: store.events.slice(0, 60),
      maintenance: store.maintenance,
      analytics: {
        totalReleases: store.releases.length,
        publishedReleases: store.releases.filter((r) => r.publicationStatus === 'published').length,
        previewReleases: store.releases.filter((r) => r.publicationStatus === 'preview').length,
        byEvent,
        versionCounts,
      },
      schemaReady: store.schemaReady,
      storageMode: store.storageMode,
      r2Enabled: Boolean(r2Bucket),
    });
  }

  if (path === '/api/admin/app-releases/maintenance' && method === 'PUT') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const enabled = Boolean(body.enabled);
    const message = String(
      body.message ??
        'Chess Knight Club mobile services are paused briefly for maintenance. Please try again in a few minutes.'
    )
      .trim()
      .slice(0, 400);

    const fallback = await readFallbackState(sb);
    fallback.maintenance = {
      enabled,
      message,
      updatedAt: new Date().toISOString(),
    };
    await writeFallbackState(sb, fallback);
    await writeReleaseAudit(
      sb,
      auth,
      'app_release.maintenance',
      'mobile_maintenance',
      `${enabled ? 'Enabled' : 'Disabled'} mobile maintenance mode.`
    );
    return json({ maintenance: fallback.maintenance });
  }

  if (path === '/api/admin/app-releases/upload-apk' && method === 'POST') {
    const filenameParam =
      url.searchParams.get('filename')?.replace(/[^a-zA-Z0-9._-]/g, '_') ||
      `ckc-release-${Date.now()}.apk`;
    const contentType = request.headers.get('Content-Type') || '';
    let bytes: Buffer;

    if (contentType.includes('multipart/form-data')) {
      const formData = await request.formData();
      const file = formData.get('file');
      if (!file || typeof file === 'string') {
        return json({ error: 'APK file field "file" is required.' }, 400);
      }
      const arr = await file.arrayBuffer();
      bytes = Buffer.from(arr);
    } else {
      const arr = await request.arrayBuffer();
      bytes = Buffer.from(arr);
    }

    if (!bytes.length) {
      return json({ error: 'Uploaded APK file is empty.' }, 400);
    }
    if (bytes.length > MAX_WORKER_APK_UPLOAD_BYTES) {
      return json(
        {
          error:
            'APK exceeds the 50 MB direct Worker upload limit. Upload the signed APK to Cloudflare R2 or GitHub Releases and paste its HTTPS download URL instead.',
        },
        413
      );
    }

    const sha256 = crypto.createHash('sha256').update(bytes).digest('hex');
    const objectKey = `android/${Date.now()}-${filenameParam}`;

    if (r2Bucket) {
      await r2Bucket.put(objectKey, bytes, {
        httpMetadata: { contentType: 'application/vnd.android.package-archive' },
      });
      const base = r2PublicBaseUrl?.trim().replace(/\/+$/, '');
      const apkDownloadUrl = base
        ? `${base}/${objectKey}`
        : `${url.origin}/api/app/releases/artifact/${encodeURIComponent(objectKey)}`;
      await writeReleaseAudit(
        sb,
        auth,
        'app_release.upload_apk',
        objectKey,
        `Uploaded signed APK (${bytes.length} bytes, sha256 ${sha256.slice(0, 12)}...) to R2.`
      );
      return json({
        apkDownloadUrl,
        apkChecksumSha256: sha256,
        downloadSizeBytes: bytes.length,
        storageProvider: 'cloudflare_r2',
      });
    }

    const existingBucket = await sb.storage.getBucket(STORAGE_BUCKET);
    if (!existingBucket.data) {
      const { error: createErr } = await sb.storage.createBucket(STORAGE_BUCKET, {
        public: true,
        fileSizeLimit: MAX_WORKER_APK_UPLOAD_BYTES,
      });
      if (createErr && !(await sb.storage.getBucket(STORAGE_BUCKET)).data?.public) {
        return json(
          {
            error: `Could not create Supabase Storage bucket "${STORAGE_BUCKET}": ${createErr.message}. Enable Cloudflare R2 or paste an HTTPS APK URL from GitHub Releases.`,
          },
          500
        );
      }
    }

    const { error: upErr } = await sb.storage.from(STORAGE_BUCKET).upload(objectKey, bytes, {
      contentType: 'application/vnd.android.package-archive',
      upsert: true,
    });
    if (upErr) {
      return json(
        {
          error: `Supabase APK upload failed (${upErr.message}). Enable Cloudflare R2 or host the APK on GitHub Releases and paste its HTTPS URL.`,
        },
        500
      );
    }

    const apkDownloadUrl = sb.storage.from(STORAGE_BUCKET).getPublicUrl(objectKey).data.publicUrl;
    await writeReleaseAudit(
      sb,
      auth,
      'app_release.upload_apk',
      objectKey,
      `Uploaded signed APK (${bytes.length} bytes, sha256 ${sha256.slice(0, 12)}...) to Supabase Storage.`
    );
    return json({
      apkDownloadUrl,
      apkChecksumSha256: sha256,
      downloadSizeBytes: bytes.length,
      storageProvider: 'supabase_storage',
    });
  }

  if (path === '/api/admin/app-releases' && method === 'POST') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const appVersion = String(body.appVersion ?? '').trim();
    const nativeVersionCode = Number(body.nativeVersionCode ?? 0);
    const runtimeVersion = String(body.runtimeVersion ?? appVersion).trim();
    const updateType: ReleaseUpdateType =
      body.updateType === 'ota' ||
      body.updateType === 'apk' ||
      body.updateType === 'play_store' ||
      body.updateType === 'hybrid'
        ? body.updateType
        : 'apk';

    if (!/^\d+\.\d+\.\d+$/.test(appVersion)) {
      return json({ error: 'Application version must follow semantic versioning (e.g. 1.0.2).' }, 400);
    }
    if (!Number.isInteger(nativeVersionCode) || nativeVersionCode < 1) {
      return json({ error: 'Android version code must be a positive integer.' }, 400);
    }

    const apkDownloadUrl =
      typeof body.apkDownloadUrl === 'string' && body.apkDownloadUrl.trim()
        ? body.apkDownloadUrl.trim()
        : null;
    if (apkDownloadUrl && !isHttpsUrl(apkDownloadUrl)) {
      return json({ error: 'APK Download URL must start with https://.' }, 400);
    }

    const rawChecksum =
      typeof body.apkChecksumSha256 === 'string' && body.apkChecksumSha256.trim()
        ? body.apkChecksumSha256.trim()
        : null;
    const apkChecksumSha256 = rawChecksum ? normalizeSha256(rawChecksum) : null;
    if (rawChecksum && !apkChecksumSha256) {
      return json({ error: 'APK SHA-256 checksum must be a 64-character hex string.' }, 400);
    }

    const store = await loadStoreState(sb);
    const now = new Date().toISOString();
    const record: AppReleaseRecord = {
      id: `rel_${crypto.randomUUID()}`,
      platform: body.platform === 'ios' ? 'ios' : 'android',
      distributionChannel:
        body.distributionChannel === 'preview' || body.distributionChannel === 'development'
          ? body.distributionChannel
          : 'production',
      appVersion,
      nativeVersionCode,
      runtimeVersion: runtimeVersion || appVersion,
      otaUpdateId:
        typeof body.otaUpdateId === 'string' && body.otaUpdateId.trim()
          ? body.otaUpdateId.trim()
          : null,
      updateType,
      releaseNotes: String(body.releaseNotes ?? '').trim(),
      apkDownloadUrl,
      playStoreUrl:
        typeof body.playStoreUrl === 'string' && isHttpsUrl(body.playStoreUrl)
          ? body.playStoreUrl.trim()
          : null,
      apkChecksumSha256,
      downloadSizeBytes:
        typeof body.downloadSizeBytes === 'number' && body.downloadSizeBytes > 0
          ? Math.round(body.downloadSizeBytes)
          : null,
      minSupportedVersion: String(body.minSupportedVersion ?? '1.0.0').trim() || '1.0.0',
      minSupportedVersionCode: Math.max(1, Number(body.minSupportedVersionCode ?? 1) || 1),
      isMandatory: Boolean(body.isMandatory),
      maintenanceMode: Boolean(body.maintenanceMode),
      maintenanceMessage:
        typeof body.maintenanceMessage === 'string' && body.maintenanceMessage.trim()
          ? body.maintenanceMessage.trim()
          : null,
      publicationStatus: 'draft',
      rolloutPercentage: Math.min(100, Math.max(0, Number(body.rolloutPercentage ?? 100) || 100)),
      verifiedAt: null,
      publishedAt: null,
      publishedBy: auth.sub,
      createdAt: now,
      updatedAt: now,
    };

    await saveReleaseRecord(sb, store.schemaReady, store.fallbackState, record, true);
    await writeReleaseAudit(
      sb,
      auth,
      'app_release.create',
      record.id,
      `Created ${record.updateType} draft release v${record.appVersion} (build ${record.nativeVersionCode}) for ${record.distributionChannel}.`
    );
    return json({ release: record }, 201);
  }

  const singleMatch = /^\/api\/admin\/app-releases\/([^/]+)$/.exec(path);
  if (singleMatch && method === 'PATCH') {
    const id = decodeURIComponent(singleMatch[1]);
    const store = await loadStoreState(sb);
    const existing = store.releases.find((r) => r.id === id);
    if (!existing) {
      return json({ error: 'Release not found.' }, 404);
    }

    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const nextApkUrl =
      body.apkDownloadUrl !== undefined
        ? body.apkDownloadUrl
          ? String(body.apkDownloadUrl).trim()
          : null
        : existing.apkDownloadUrl;
    if (nextApkUrl && !isHttpsUrl(nextApkUrl)) {
      return json({ error: 'APK Download URL must use HTTPS.' }, 400);
    }

    const nextSha =
      body.apkChecksumSha256 !== undefined
        ? body.apkChecksumSha256
          ? normalizeSha256(body.apkChecksumSha256)
          : null
        : existing.apkChecksumSha256;
    if (body.apkChecksumSha256 && !nextSha) {
      return json({ error: 'APK SHA-256 checksum must be 64 hex characters.' }, 400);
    }

    const nextOtaId =
      body.otaUpdateId !== undefined
        ? body.otaUpdateId
          ? String(body.otaUpdateId).trim()
          : null
        : existing.otaUpdateId;

    const artifactChanged =
      nextApkUrl !== existing.apkDownloadUrl ||
      nextSha !== existing.apkChecksumSha256 ||
      nextOtaId !== existing.otaUpdateId ||
      (body.updateType !== undefined && body.updateType !== existing.updateType);

    const updated: AppReleaseRecord = {
      ...existing,
      appVersion:
        typeof body.appVersion === 'string' && /^\d+\.\d+\.\d+$/.test(body.appVersion.trim())
          ? body.appVersion.trim()
          : existing.appVersion,
      nativeVersionCode:
        typeof body.nativeVersionCode === 'number' && body.nativeVersionCode >= 1
          ? Math.round(body.nativeVersionCode)
          : existing.nativeVersionCode,
      runtimeVersion:
        typeof body.runtimeVersion === 'string' && body.runtimeVersion.trim()
          ? body.runtimeVersion.trim()
          : existing.runtimeVersion,
      otaUpdateId: nextOtaId,
      updateType:
        body.updateType === 'ota' ||
        body.updateType === 'apk' ||
        body.updateType === 'play_store' ||
        body.updateType === 'hybrid'
          ? body.updateType
          : existing.updateType,
      releaseNotes:
        typeof body.releaseNotes === 'string' ? body.releaseNotes.trim() : existing.releaseNotes,
      apkDownloadUrl: nextApkUrl,
      apkChecksumSha256: nextSha,
      downloadSizeBytes:
        typeof body.downloadSizeBytes === 'number' && body.downloadSizeBytes >= 0
          ? Math.round(body.downloadSizeBytes)
          : existing.downloadSizeBytes,
      minSupportedVersion:
        typeof body.minSupportedVersion === 'string' && body.minSupportedVersion.trim()
          ? body.minSupportedVersion.trim()
          : existing.minSupportedVersion,
      minSupportedVersionCode:
        typeof body.minSupportedVersionCode === 'number' && body.minSupportedVersionCode >= 1
          ? Math.round(body.minSupportedVersionCode)
          : existing.minSupportedVersionCode,
      isMandatory:
        body.isMandatory !== undefined ? Boolean(body.isMandatory) : existing.isMandatory,
      rolloutPercentage:
        typeof body.rolloutPercentage === 'number'
          ? Math.min(100, Math.max(0, Math.round(body.rolloutPercentage)))
          : existing.rolloutPercentage,
      verifiedAt: artifactChanged ? null : existing.verifiedAt,
      updatedAt: new Date().toISOString(),
    };

    await saveReleaseRecord(sb, store.schemaReady, store.fallbackState, updated, false);
    await writeReleaseAudit(
      sb,
      auth,
      'app_release.update',
      updated.id,
      `Updated release v${updated.appVersion} (build ${updated.nativeVersionCode}).`
    );
    return json({ release: updated });
  }

  const actionMatch = /^\/api\/admin\/app-releases\/([^/]+)\/(verify|publish|withdraw|rollback)$/.exec(path);
  if (actionMatch && method === 'POST') {
    const id = decodeURIComponent(actionMatch[1]);
    const action = actionMatch[2];
    const store = await loadStoreState(sb);
    const existing = store.releases.find((r) => r.id === id);
    if (!existing) {
      return json({ error: 'Release not found.' }, 404);
    }

    if (action === 'verify') {
      let nextSize = existing.downloadSizeBytes;

      if (existing.updateType === 'apk' || existing.updateType === 'hybrid') {
        if (!existing.apkDownloadUrl) {
          return json({ error: 'APK Download URL is required before verifying an APK release.' }, 400);
        }
        const check = await verifyRemoteUrlReachable(existing.apkDownloadUrl);
        if (!check.ok) {
          return json({ error: `Artifact verification failed: ${check.error}` }, 400);
        }
        if (check.contentLength && (!nextSize || nextSize <= 0)) {
          nextSize = check.contentLength;
        }
      }

      if (existing.updateType === 'ota' && !existing.otaUpdateId) {
        return json(
          { error: 'EAS OTA Update ID / Group ID is required before verifying an OTA release.' },
          400
        );
      }

      const verified: AppReleaseRecord = {
        ...existing,
        downloadSizeBytes: nextSize,
        verifiedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      await saveReleaseRecord(sb, store.schemaReady, store.fallbackState, verified, false);
      await writeReleaseAudit(
        sb,
        auth,
        'app_release.verify',
        verified.id,
        `Verified release artifact for v${verified.appVersion} (${verified.updateType}).`
      );
      return json({ release: verified });
    }

    if (action === 'publish') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const targetStatus: ReleasePublicationStatus =
        body.status === 'preview' ? 'preview' : 'published';

      if (!existing.verifiedAt) {
        return json(
          { error: 'Verify the APK URL / OTA artifact before publishing this release.' },
          400
        );
      }
      if (existing.apkDownloadUrl) {
        const liveCheck = await verifyRemoteUrlReachable(existing.apkDownloadUrl);
        if (!liveCheck.ok) {
          return json(
            {
              error: `Publish blocked because APK download URL is currently unreachable: ${liveCheck.error}`,
            },
            400
          );
        }
      }

      const published: AppReleaseRecord = {
        ...existing,
        publicationStatus: targetStatus,
        publishedAt: new Date().toISOString(),
        publishedBy: auth.sub,
        updatedAt: new Date().toISOString(),
      };
      await saveReleaseRecord(sb, store.schemaReady, store.fallbackState, published, false);
      await writeReleaseAudit(
        sb,
        auth,
        'app_release.publish',
        published.id,
        `Published release v${published.appVersion} (build ${published.nativeVersionCode}) as ${targetStatus} on ${published.distributionChannel}.`
      );
      return json({ release: published });
    }

    if (action === 'withdraw') {
      const withdrawn: AppReleaseRecord = {
        ...existing,
        publicationStatus: 'withdrawn',
        updatedAt: new Date().toISOString(),
      };
      await saveReleaseRecord(sb, store.schemaReady, store.fallbackState, withdrawn, false);
      await writeReleaseAudit(
        sb,
        auth,
        'app_release.withdraw',
        withdrawn.id,
        `Withdrew release v${withdrawn.appVersion} (build ${withdrawn.nativeVersionCode}).`
      );
      return json({ release: withdrawn });
    }

    if (action === 'rollback') {
      const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
      const targetReleaseId =
        typeof body.targetReleaseId === 'string' && body.targetReleaseId.trim()
          ? body.targetReleaseId.trim()
          : null;

      const rolledBack: AppReleaseRecord = {
        ...existing,
        publicationStatus: 'rolled_back',
        updatedAt: new Date().toISOString(),
      };
      await saveReleaseRecord(sb, store.schemaReady, store.fallbackState, rolledBack, false);

      let restored: AppReleaseRecord | null = null;
      if (targetReleaseId) {
        const prior = store.releases.find((r) => r.id === targetReleaseId);
        if (!prior) {
          return json({ error: 'Target rollback release not found.' }, 404);
        }
        if (!prior.verifiedAt) {
          return json({ error: 'Target rollback release must be verified first.' }, 400);
        }
        restored = {
          ...prior,
          publicationStatus: 'published',
          publishedAt: new Date().toISOString(),
          publishedBy: auth.sub,
          updatedAt: new Date().toISOString(),
        };
        await saveReleaseRecord(sb, store.schemaReady, store.fallbackState, restored, false);
      }

      await writeReleaseAudit(
        sb,
        auth,
        'app_release.rollback',
        rolledBack.id,
        `Rolled back release v${rolledBack.appVersion}${
          restored ? ` and restored v${restored.appVersion}` : ''
        }.`
      );
      return json({ release: rolledBack, restored });
    }
  }

  return null;
}

export interface AppControlConfig {
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  tagline: string;
  announcementBannerEnabled: boolean;
  announcementBannerText: string;
  announcementBannerTone: 'gold' | 'info' | 'warning';
  allowGuestMode: boolean;
  allowNewRegistrations: boolean;
  allowTournamentRegistration: boolean;
  enableAcademy: boolean;
  enableLivePairings: boolean;
  enableDigitalWallet: boolean;
  enableLichessTools: boolean;
  enableStaffWorkspace: boolean;
  enableQrCheckInScanner: boolean;
  enableBlogAndArticles: boolean;
  allowCoupons: boolean;
  requireBiometricForStaff: boolean;
  readOnlyMode: boolean;
  readOnlyMessage: string;
  defaultThemeMode: 'system' | 'dark' | 'light';
  allowPaymentGateways: {
    razorpay: boolean;
    cashfree: boolean;
    phonepe: boolean;
    payu: boolean;
  };
  supportEmail: string;
  supportPhone: string;
  whatsappInviteUrl: string;
  instagramHandle: string;
  officialWebsiteUrl: string;
  updatedAt: string | null;
  updatedBy: string | null;
}

const APP_CONTROL_SETTING_KEY = 'app_remote_control_v1';

export const DEFAULT_APP_CONTROL_CONFIG: AppControlConfig = {
  heroBadge: 'Guest Preview Mode',
  heroTitle: 'Competitive Over-The-Board Chess, Engineered Cleanly',
  heroSubtitle:
    'Explore upcoming tournaments, official club rankings, and verify CKC IDs or certificates without signing in.',
  tagline: 'THINK. COMPETE. CONQUER.',
  announcementBannerEnabled: false,
  announcementBannerText: '',
  announcementBannerTone: 'gold',
  allowGuestMode: true,
  allowNewRegistrations: true,
  allowTournamentRegistration: true,
  enableAcademy: true,
  enableLivePairings: true,
  enableDigitalWallet: true,
  enableLichessTools: true,
  enableStaffWorkspace: true,
  enableQrCheckInScanner: true,
  enableBlogAndArticles: true,
  allowCoupons: true,
  requireBiometricForStaff: false,
  readOnlyMode: false,
  readOnlyMessage: 'Mobile submissions are temporarily paused for tournament sync.',
  defaultThemeMode: 'system',
  allowPaymentGateways: {
    razorpay: true,
    cashfree: true,
    phonepe: true,
    payu: true,
  },
  supportEmail: 'business@chessknightclub.in',
  supportPhone: '',
  whatsappInviteUrl: '',
  instagramHandle: '@chessknightclub',
  officialWebsiteUrl: 'https://www.chessknightclub.in',
  updatedAt: null,
  updatedBy: null,
};

function sanitizeAppControlConfig(
  raw: unknown,
  fallback: AppControlConfig = DEFAULT_APP_CONTROL_CONFIG
): AppControlConfig {
  if (!raw || typeof raw !== 'object') return { ...fallback };
  const b = raw as Record<string, unknown>;
  const gw =
    b.allowPaymentGateways && typeof b.allowPaymentGateways === 'object'
      ? (b.allowPaymentGateways as Record<string, unknown>)
      : {};
  return {
    heroBadge: typeof b.heroBadge === 'string' ? b.heroBadge.trim().slice(0, 60) : fallback.heroBadge,
    heroTitle: typeof b.heroTitle === 'string' ? b.heroTitle.trim().slice(0, 140) : fallback.heroTitle,
    heroSubtitle:
      typeof b.heroSubtitle === 'string' ? b.heroSubtitle.trim().slice(0, 280) : fallback.heroSubtitle,
    tagline: typeof b.tagline === 'string' ? b.tagline.trim().slice(0, 80) : fallback.tagline,
    announcementBannerEnabled:
      b.announcementBannerEnabled !== undefined
        ? Boolean(b.announcementBannerEnabled)
        : fallback.announcementBannerEnabled,
    announcementBannerText:
      typeof b.announcementBannerText === 'string'
        ? b.announcementBannerText.trim().slice(0, 220)
        : fallback.announcementBannerText,
    announcementBannerTone:
      b.announcementBannerTone === 'info' || b.announcementBannerTone === 'warning'
        ? b.announcementBannerTone
        : 'gold',
    allowGuestMode: b.allowGuestMode !== undefined ? Boolean(b.allowGuestMode) : fallback.allowGuestMode,
    allowNewRegistrations:
      b.allowNewRegistrations !== undefined
        ? Boolean(b.allowNewRegistrations)
        : fallback.allowNewRegistrations,
    allowTournamentRegistration:
      b.allowTournamentRegistration !== undefined
        ? Boolean(b.allowTournamentRegistration)
        : fallback.allowTournamentRegistration,
    enableAcademy: b.enableAcademy !== undefined ? Boolean(b.enableAcademy) : fallback.enableAcademy,
    enableLivePairings:
      b.enableLivePairings !== undefined
        ? Boolean(b.enableLivePairings)
        : fallback.enableLivePairings,
    enableDigitalWallet:
      b.enableDigitalWallet !== undefined
        ? Boolean(b.enableDigitalWallet)
        : fallback.enableDigitalWallet,
    enableLichessTools:
      b.enableLichessTools !== undefined
        ? Boolean(b.enableLichessTools)
        : fallback.enableLichessTools,
    enableStaffWorkspace:
      b.enableStaffWorkspace !== undefined
        ? Boolean(b.enableStaffWorkspace)
        : fallback.enableStaffWorkspace,
    enableQrCheckInScanner:
      b.enableQrCheckInScanner !== undefined
        ? Boolean(b.enableQrCheckInScanner)
        : fallback.enableQrCheckInScanner,
    enableBlogAndArticles:
      b.enableBlogAndArticles !== undefined
        ? Boolean(b.enableBlogAndArticles)
        : fallback.enableBlogAndArticles,
    allowCoupons: b.allowCoupons !== undefined ? Boolean(b.allowCoupons) : fallback.allowCoupons,
    requireBiometricForStaff:
      b.requireBiometricForStaff !== undefined
        ? Boolean(b.requireBiometricForStaff)
        : fallback.requireBiometricForStaff,
    readOnlyMode: b.readOnlyMode !== undefined ? Boolean(b.readOnlyMode) : fallback.readOnlyMode,
    readOnlyMessage:
      typeof b.readOnlyMessage === 'string'
        ? b.readOnlyMessage.trim().slice(0, 240)
        : fallback.readOnlyMessage,
    defaultThemeMode:
      b.defaultThemeMode === 'dark' || b.defaultThemeMode === 'light'
        ? b.defaultThemeMode
        : 'system',
    allowPaymentGateways: {
      razorpay: gw.razorpay !== undefined ? Boolean(gw.razorpay) : fallback.allowPaymentGateways.razorpay,
      cashfree: gw.cashfree !== undefined ? Boolean(gw.cashfree) : fallback.allowPaymentGateways.cashfree,
      phonepe: gw.phonepe !== undefined ? Boolean(gw.phonepe) : fallback.allowPaymentGateways.phonepe,
      payu: gw.payu !== undefined ? Boolean(gw.payu) : fallback.allowPaymentGateways.payu,
    },
    supportEmail:
      typeof b.supportEmail === 'string' && b.supportEmail.trim()
        ? b.supportEmail.trim().slice(0, 120)
        : fallback.supportEmail,
    supportPhone:
      typeof b.supportPhone === 'string' ? b.supportPhone.trim().slice(0, 40) : fallback.supportPhone,
    whatsappInviteUrl:
      typeof b.whatsappInviteUrl === 'string'
        ? b.whatsappInviteUrl.trim().slice(0, 200)
        : fallback.whatsappInviteUrl,
    instagramHandle:
      typeof b.instagramHandle === 'string'
        ? b.instagramHandle.trim().slice(0, 80)
        : fallback.instagramHandle,
    officialWebsiteUrl:
      typeof b.officialWebsiteUrl === 'string' && b.officialWebsiteUrl.trim()
        ? b.officialWebsiteUrl.trim().slice(0, 200)
        : fallback.officialWebsiteUrl,
    updatedAt: typeof b.updatedAt === 'string' ? b.updatedAt : fallback.updatedAt,
    updatedBy: typeof b.updatedBy === 'string' ? b.updatedBy : fallback.updatedBy,
  };
}

async function readAppControlConfig(sb: SupabaseClient): Promise<AppControlConfig> {
  const { data } = await sb
    .from('site_settings')
    .select('published_config, draft_config')
    .eq('id', APP_CONTROL_SETTING_KEY)
    .maybeSingle();
  const row = data as { published_config?: unknown; draft_config?: unknown } | null;
  const raw = row?.published_config ?? row?.draft_config;
  return sanitizeAppControlConfig(raw, DEFAULT_APP_CONTROL_CONFIG);
}

export async function handlePublicAppControlApi(params: {
  path: string;
  method: string;
  sb: SupabaseClient;
}): Promise<Response | null> {
  if (params.path === '/api/app/control' && params.method === 'GET') {
    const control = await readAppControlConfig(params.sb);
    return json({ control });
  }
  return null;
}

export async function handleAdminAppControlApi(params: {
  request: Request;
  path: string;
  method: string;
  sb: SupabaseClient;
  auth: AppReleaseWorkerAuthUser;
}): Promise<Response | null> {
  const { request, path, method, sb, auth } = params;
  if (path !== '/api/admin/app-control') {
    return null;
  }
  if (auth.role !== 'admin') {
    return json({ error: 'Only Super Admin can manage Mobile App Control settings.' }, 403);
  }
  if (method === 'GET') {
    const control = await readAppControlConfig(sb);
    return json({ control });
  }
  if (method === 'PUT') {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const current = await readAppControlConfig(sb);
    const next = sanitizeAppControlConfig(body.control ?? body, current);
    next.updatedAt = new Date().toISOString();
    next.updatedBy = auth.email;
    const { error } = await sb.from('site_settings').upsert(
      {
        id: APP_CONTROL_SETTING_KEY,
        draft_config: next,
        published_config: next,
        updated_at: next.updatedAt,
      },
      { onConflict: 'id' }
    );
    if (error) {
      return json({ error: `Failed to save app control config: ${error.message}` }, 500);
    }
    await writeReleaseAudit(
      sb,
      auth,
      'app_control.update',
      APP_CONTROL_SETTING_KEY,
      `Updated mobile App Control configuration (readOnly=${next.readOnlyMode}, reg=${next.allowTournamentRegistration}, academy=${next.enableAcademy}).`
    );
    return json({ control: next });
  }
  return null;
}
