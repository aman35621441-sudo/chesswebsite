import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import workerDefault, { type Env } from './index';

const DIST_DIR = path.resolve(process.cwd(), 'dist');
const PORT = Number(process.env.PORT ?? 4000);
const HOST = process.env.HOST ?? '0.0.0.0';

const MIME_MAP: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

const env: Env = {
  ASSETS: {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
      const resolved = path.resolve(DIST_DIR, rel);
      if (!resolved.startsWith(DIST_DIR) || !fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
        return new Response('Not found', { status: 404 });
      }
      const ext = path.extname(resolved).toLowerCase();
      const body = fs.readFileSync(resolved);
      return new Response(body, {
        status: 200,
        headers: {
          'Content-Type': MIME_MAP[ext] ?? 'application/octet-stream',
          'Content-Length': String(body.byteLength),
        },
      });
    },
  },
  BACKEND_ORIGIN: process.env.BACKEND_ORIGIN,
  SUPABASE_URL: process.env.SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY,
  CKC_JWT_SECRET: process.env.CKC_JWT_SECRET,
  ZOHO_SMTP_HOST: process.env.ZOHO_SMTP_HOST,
  ZOHO_SMTP_PORT: process.env.ZOHO_SMTP_PORT,
  ZOHO_SMTP_USER: process.env.ZOHO_SMTP_USER,
  ZOHO_SMTP_PASS: process.env.ZOHO_SMTP_PASS,
  CKC_BUSINESS_EMAIL: process.env.CKC_BUSINESS_EMAIL,
  RAZORPAY_KEY_SECRET: process.env.RAZORPAY_KEY_SECRET,
  CASHFREE_CLIENT_SECRET: process.env.CASHFREE_CLIENT_SECRET,
  PHONEPE_SALT_KEY: process.env.PHONEPE_SALT_KEY,
  PAYU_SALT: process.env.PAYU_SALT,
  LICHESS_API_TOKEN: process.env.LICHESS_API_TOKEN,
  R2_PUBLIC_BASE_URL: process.env.R2_PUBLIC_BASE_URL,
  LIVEKIT_URL: process.env.LIVEKIT_URL,
  LIVEKIT_API_KEY: process.env.LIVEKIT_API_KEY,
  LIVEKIT_API_SECRET: process.env.LIVEKIT_API_SECRET,
};

const server = http.createServer(async (req, res) => {
  try {
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'api.chessknightclub.in');
    const url = `${proto}://${host}${req.url || '/'}`;
    const headers = new Headers();
    for (const [k, v] of Object.entries(req.headers)) {
      if (v === undefined) continue;
      if (Array.isArray(v)) headers.set(k, v.join(', '));
      else headers.set(k, v);
    }

    const method = (req.method || 'GET').toUpperCase();
    const hasBody = method !== 'GET' && method !== 'HEAD';
    const webReq = new Request(url, {
      method,
      headers,
      body: hasBody ? (Readable.toWeb(req) as unknown as BodyInit) : undefined,
      ...(hasBody ? { duplex: 'half' } : {}),
    } as RequestInit);

    const pendingPromises: Promise<unknown>[] = [];
    const ctx = {
      waitUntil(p: Promise<unknown>) {
        pendingPromises.push(p.catch(() => undefined));
      },
      passThroughOnException() {
        // Not applicable on Node runtime
      },
    };

    const webRes = await workerDefault.fetch(webReq, env, ctx);
    if (pendingPromises.length > 0) {
      void Promise.allSettled(pendingPromises);
    }

    res.statusCode = webRes.status;
    const setCookies =
      typeof (webRes.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie === 'function'
        ? (webRes.headers as Headers & { getSetCookie: () => string[] }).getSetCookie()
        : [];
    webRes.headers.forEach((value, key) => {
      if (key.toLowerCase() === 'set-cookie') return;
      res.setHeader(key, value);
    });
    if (setCookies.length > 0) {
      res.setHeader('Set-Cookie', setCookies);
    } else if (webRes.headers.has('set-cookie')) {
      res.setHeader('Set-Cookie', webRes.headers.get('set-cookie')!);
    }
    if (!webRes.body) {
      res.end();
      return;
    }
    const buf = Buffer.from(await webRes.arrayBuffer());
    res.end(buf);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'Server error' }));
  }
});

server.listen(PORT, HOST, () => {
  console.log(`CKC AWS Node API listening on http://${HOST}:${PORT}`);
});

function shutdown() {
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 8000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
