export interface LichessEnv {
  LICHESS_API_TOKEN?: string;
}

const LICHESS_BASE = 'https://lichess.org';
const CKC_USER_AGENT = 'https://chessknightclub.in/ (business@chessknightclub.in)';

export async function lichessFetch(
  path: string,
  env: LichessEnv,
  init: RequestInit = {}
): Promise<Response> {
  const headers = new Headers(init.headers ?? {});
  headers.set('User-Agent', CKC_USER_AGENT);
  const token = env.LICHESS_API_TOKEN?.trim();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(`${LICHESS_BASE}${path}`, {
    ...init,
    headers,
  });
}

export async function lichessJson<T = Record<string, unknown>>(
  path: string,
  env: LichessEnv,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const res = await lichessFetch(path, env, init);
  const text = await res.text();
  if (!res.ok) {
    let errMsg = `Lichess API error (${res.status})`;
    try {
      const parsed = JSON.parse(text) as { error?: string };
      if (parsed.error) errMsg = parsed.error;
    } catch {
      if (text) errMsg = text.slice(0, 200);
    }
    return { ok: false, status: res.status, data: null, error: errMsg };
  }
  try {
    return { ok: true, status: res.status, data: JSON.parse(text) as T };
  } catch {
    return { ok: true, status: res.status, data: null };
  }
}

export async function lichessNdjson<T = Record<string, unknown>>(
  path: string,
  env: LichessEnv,
  init: RequestInit = {}
): Promise<T[]> {
  const res = await lichessFetch(path, env, init);
  if (!res.ok) return [];
  const text = await res.text();
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      try {
        return JSON.parse(line) as T;
      } catch {
        return null;
      }
    })
    .filter((x): x is T => x !== null);
}
