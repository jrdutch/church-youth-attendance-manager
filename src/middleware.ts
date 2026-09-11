import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';

const PUBLIC_PATHS = ['/', '/kiosk'];
const API_PUBLIC = [
  '/api/auth/login', '/api/attendance/checkin', '/api/attendance/checkout',
  '/api/guests/checkin', '/api/webhook/registration', '/api/service/lookup',
  // Kiosk runs without a session; this verifies a leader's exit PIN (rate-limited)
  '/api/kiosk/verify-pin',
  // Catechist / substitute check-in at the kiosk tablet
  '/api/leaders/checkin', '/api/kiosk/leaders',
  // Scheduled housekeeping (backup / weekly summary / Flocknote sync).
  // Runs without a session by design; guarded by the CRON_SECRET header.
  '/api/cron/',
  // Choosing a password from a welcome link — the whole point is that the
  // person has no credentials yet. Guarded by the one-time token itself.
  '/api/auth/setup',
];

// Reachable before signing in: the welcome link's password page and the guide
// a new user is pointed at from that email.
const PUBLIC_PREFIXES = ['/setup/', '/guide'];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (PUBLIC_PATHS.includes(pathname)
      || PUBLIC_PREFIXES.some(p => pathname.startsWith(p))
      || API_PUBLIC.some(p => pathname.startsWith(p))) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/kiosk')) {
    return NextResponse.next();
  }

  if (pathname.startsWith('/api/') || pathname.startsWith('/dashboard') ||
      pathname.startsWith('/students') || pathname.startsWith('/attendance') ||
      pathname.startsWith('/reports') || pathname.startsWith('/admin') ||
      pathname.startsWith('/account') || pathname.startsWith('/print') ||
      pathname.startsWith('/service') || pathname.startsWith('/families') ||
      pathname.startsWith('/events') || pathname.startsWith('/moments') ||
      pathname.startsWith('/checklists') || pathname.startsWith('/path')) {
    const session = await getSessionFromRequest(req);
    if (!session) {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }
      return NextResponse.redirect(new URL('/', req.url));
    }

    // Users flagged to change their password can only reach the account page
    if (session.mustChangePassword) {
      const allowed = ['/account', '/api/account', '/api/auth/logout', '/api/auth/me'];
      if (!allowed.some(p => pathname.startsWith(p))) {
        if (pathname.startsWith('/api/')) {
          return NextResponse.json({ error: 'Password change required' }, { status: 403 });
        }
        return NextResponse.redirect(new URL('/account', req.url));
      }
    }

    // The Path of Discipleship is readable by any signed-in leader; recording an
    // assessment is admin-only and is enforced in the route handler itself.
    if (pathname.startsWith('/admin') && session.role !== 'admin') {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
      }
      return NextResponse.redirect(new URL('/dashboard', req.url));
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
