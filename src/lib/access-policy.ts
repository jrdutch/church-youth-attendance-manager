/**
 * Who may reach which URL. Pure functions with no imports, so the rules can be
 * unit-tested without starting Next.js (see tests/access-policy.test.mjs).
 *
 * Everything under /api/ needs a signed-in session unless it is listed in
 * PUBLIC_API below. The kiosk is NOT public: its endpoints answer with
 * children's names, authorized pickup adults and service records, and the
 * tablet has always needed a session to load its roster anyway.
 */

export type RouteAccess = 'public' | 'signed-in' | 'admin';

/** Pages anyone may open: the sign-in screen, the password-setup link and the guide. */
export const PUBLIC_PAGES = ['/'];
export const PUBLIC_PAGE_PREFIXES = ['/setup/', '/guide'];

/**
 * API routes that answer without a session. Each one protects itself:
 *  - login:   rate limited, checks the password
 *  - setup:   the welcome link's one-time token IS the credential
 *  - webhook: requires WEBHOOK_SECRET
 *  - cron:    requires the CRON_SECRET header
 */
export const PUBLIC_API = [
  '/api/auth/login',
  '/api/auth/setup',
  '/api/webhook/registration',
  '/api/cron',
];

/** Page sections that need a signed-in user. */
const SIGNED_IN_PAGES = [
  '/dashboard', '/students', '/attendance', '/reports', '/admin', '/account',
  '/print', '/service', '/families', '/events', '/moments', '/checklists',
  '/path', '/kiosk',
];

/** True when `pathname` is `prefix` itself or something beneath it. */
function under(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(prefix + '/');
}

export function routeAccess(pathname: string): RouteAccess {
  if (PUBLIC_PAGES.includes(pathname)) return 'public';
  if (PUBLIC_PAGE_PREFIXES.some(p => pathname.startsWith(p))) return 'public';
  if (PUBLIC_API.some(p => under(pathname, p))) return 'public';

  if (under(pathname, '/admin') || under(pathname, '/api/admin')) return 'admin';
  if (pathname.startsWith('/api/')) return 'signed-in';
  if (SIGNED_IN_PAGES.some(p => under(pathname, p))) return 'signed-in';

  // Static assets (logo, manifest, service worker, uploads) stay public.
  return 'public';
}

/**
 * Where to send someone after they sign in. Only same-site paths are allowed,
 * so a crafted link can't bounce a user to another website.
 */
export function safeNextPath(next: string | null | undefined): string | null {
  if (!next) return null;
  if (!next.startsWith('/')) return null;
  if (next.startsWith('//') || next.startsWith('/\\')) return null;
  if (/[\u0000-\u001f]/.test(next)) return null;
  return next;
}
