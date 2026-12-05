/**
 * Cloudflare Edge + Isolate Cache helpers for public read-only endpoints.
 * NEVER use these helpers for authenticated, user-specific, or sensitive endpoints.
 */

interface IsolateCacheEntry {
  body: string;
  contentType: string;
  expiresAtMs: number;
}

const ISOLATE_CACHE = new Map<string, IsolateCacheEntry>();
const MAX_ISOLATE_ENTRIES = 64;

const PUBLIC_CACHE_PATHS = [
  '/api/site-config',
  '/api/downtime',
  '/api/tournaments',
  '/api/announcements',
  '/api/team',
  '/api/blog',
  '/api/app/control',
  '/api/app/releases/latest',
];

function getEdgeCache(): Cache | null {
  try {
    if (typeof caches !== 'undefined' && 'default' in caches) {
      return (caches as unknown as { default: Cache }).default;
    }
  } catch {
    // Ignore in Node unit test environments
  }
  return null;
}

export async function cachedPublicJson(
  request: Request,
  origin: string,
  cachePath: string,
  ttlSeconds: number,
  loader: () => Promise<unknown>,
  ctx?: ExecutionContext
): Promise<Response> {
  const bypass = request.headers.get('X-CKC-No-Cache') === '1';
  const cacheUrl = new URL(cachePath, origin).toString();
  const now = Date.now();

  if (!bypass) {
    const local = ISOLATE_CACHE.get(cacheUrl);
    if (local && local.expiresAtMs > now) {
      return new Response(local.body, {
        status: 200,
        headers: {
          'Content-Type': local.contentType,
          'Cache-Control': `public, max-age=${Math.min(60, ttlSeconds)}, s-maxage=${ttlSeconds}, stale-while-revalidate=${ttlSeconds}`,
          'X-CKC-Cache': 'HIT-ISOLATE',
        },
      });
    }

    const edge = getEdgeCache();
    if (edge) {
      const cached = await edge.match(cacheUrl);
      if (cached) {
        const text = await cached.text();
        if (ISOLATE_CACHE.size >= MAX_ISOLATE_ENTRIES) {
          const firstKey = ISOLATE_CACHE.keys().next().value;
          if (firstKey) ISOLATE_CACHE.delete(firstKey);
        }
        ISOLATE_CACHE.set(cacheUrl, {
          body: text,
          contentType: 'application/json; charset=utf-8',
          expiresAtMs: now + Math.min(30_000, ttlSeconds * 1000),
        });
        const headers = new Headers(cached.headers);
        headers.set('X-CKC-Cache', 'HIT-EDGE');
        return new Response(text, { status: 200, headers });
      }
    }
  }

  const data = await loader();
  const body = JSON.stringify(data);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': `public, max-age=${Math.min(60, ttlSeconds)}, s-maxage=${ttlSeconds}, stale-while-revalidate=${ttlSeconds}`,
    'X-CKC-Cache': 'MISS',
  };

  if (ISOLATE_CACHE.size >= MAX_ISOLATE_ENTRIES) {
    const firstKey = ISOLATE_CACHE.keys().next().value;
    if (firstKey) ISOLATE_CACHE.delete(firstKey);
  }
  ISOLATE_CACHE.set(cacheUrl, {
    body,
    contentType: 'application/json; charset=utf-8',
    expiresAtMs: now + Math.min(30_000, ttlSeconds * 1000),
  });

  const edge = getEdgeCache();
  if (edge) {
    const cacheRes = new Response(body, { status: 200, headers });
    const putPromise = edge.put(cacheUrl, cacheRes).catch(() => undefined);
    if (ctx && typeof ctx.waitUntil === 'function') {
      ctx.waitUntil(putPromise);
    } else {
      await putPromise;
    }
  }

  return new Response(body, { status: 200, headers });
}

export async function invalidatePublicCaches(origin: string, extraPaths: string[] = []): Promise<void> {
  ISOLATE_CACHE.clear();
  const edge = getEdgeCache();
  if (!edge) return;
  const targets = [...PUBLIC_CACHE_PATHS, ...extraPaths];
  await Promise.all(
    targets.map((p) => edge.delete(new URL(p, origin).toString()).catch(() => false))
  );
}

/**
 * Rewrites public Supabase Storage URLs to route through Cloudflare's edge-cached
 * `/api/media/public` proxy so repeated image/poster/APK views hit Cloudflare CDN
 * instead of Supabase Storage egress.
 */
export function toCloudflareMediaProxyUrl(rawUrl: string | null | undefined, origin: string): string | null {
  const clean = String(rawUrl ?? '').trim();
  if (!clean) return null;
  if (clean.startsWith('/api/media/public')) return `${origin}${clean}`;
  const cdnBase = (typeof process !== 'undefined' ? process.env?.R2_PUBLIC_BASE_URL : undefined)
    ?.trim()
    .replace(/\/+$/, '');
  try {
    const parsed = new URL(clean);
    if (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'media.chessknightclub.in'
    ) {
      return cdnBase ? `${cdnBase}${parsed.pathname}` : clean;
    }
    if (parsed.pathname.startsWith('/storage/v1/object/public/')) {
      const relPath = parsed.pathname.slice('/storage/v1/object/public/'.length);
      if (parsed.hostname.endsWith('.supabase.co') && cdnBase) {
        return `${cdnBase}/${relPath}`;
      }
      if (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost') {
        return `${origin}/api/media/public?p=${encodeURIComponent(parsed.pathname)}`;
      }
      if (parsed.hostname.endsWith('.supabase.co') || parsed.hostname === 'api.chessknightclub.in') {
        return `${origin}/api/media/public?u=${encodeURIComponent(clean)}`;
      }
    }
  } catch {
    // Ignore non-URL strings
  }
  return clean;
}

export function rewriteDeepPublicMediaUrls<T>(value: T, origin: string): T {
  if (typeof value === 'string') {
    if (value.includes('/storage/v1/object/public/') || value.includes('media.chessknightclub.in')) {
      return (toCloudflareMediaProxyUrl(value, origin) ?? value) as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => rewriteDeepPublicMediaUrls(item, origin)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = rewriteDeepPublicMediaUrls(v, origin);
    }
    return out as T;
  }
  return value;
}
