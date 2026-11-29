/**
 * Canonical domain URLs for the 4-application Chess Knight Club ecosystem.
 * On localhost / workers.dev preview, falls back cleanly to local routes so dev & preview work seamlessly.
 */

export const DOMAINS = {
  landing: 'https://chessknightclub.in',
  public: 'https://www.chessknightclub.in',
  accounts: 'https://accounts.chessknightclub.in',
  admin: 'https://admin.chessknightclub.in',
} as const;

export function isProductionHost(): boolean {
  if (typeof window === 'undefined') return false;
  const host = window.location.hostname.toLowerCase();
  return host === 'chessknightclub.in' || host.endsWith('.chessknightclub.in');
}

export function getPublicUrl(path = '/'): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (isProductionHost()) {
    return `${DOMAINS.public}${clean}`;
  }
  return clean;
}

export function getAccountsUrl(path = '/login'): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (isProductionHost()) {
    return `${DOMAINS.accounts}${clean}`;
  }
  return clean;
}

export function getAdminUrl(path = '/'): string {
  const clean = path.startsWith('/') ? path : `/${path}`;
  if (isProductionHost()) {
    return `${DOMAINS.admin}${clean}`;
  }
  return clean === '/' ? '/admin' : `/admin${clean}`;
}

export function getLandingUrl(): string {
  if (isProductionHost()) {
    return `${DOMAINS.landing}/`;
  }
  return '/';
}

export function isAdminSubdomain(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.toLowerCase() === 'admin.chessknightclub.in';
}

export function getAdminRoutePath(subPath = ''): string {
  const clean = subPath ? (subPath.startsWith('/') ? subPath : `/${subPath}`) : '';
  if (isAdminSubdomain()) {
    return clean || '/';
  }
  return clean ? `/admin${clean}` : '/admin';
}
