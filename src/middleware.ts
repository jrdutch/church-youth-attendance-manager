import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { routeAccess } from '@/lib/access-policy';
import { getKioskDeviceFromRequest } from '@/lib/kioskDevice';

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const access = routeAccess(pathname);
  if (access === 'public') {
    return NextResponse.next();
  }

  // A paired tablet reaches the kiosk and nothing else. The routes themselves
  // re-check that the device hasn't been revoked, so revoking takes effect at
  // once even though the cookie is long-lived.
  if (access === 'kiosk' && await getKioskDeviceFromRequest(req)) {
    return NextResponse.next();
  }

  const session = await getSessionFromRequest(req);
  if (!session) {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Send them to sign in, then back to the page they wanted (e.g. /kiosk)
    const login = new URL('/', req.url);
    login.searchParams.set('next', pathname);
    return NextResponse.redirect(login);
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

  if (access === 'admin' && session.role !== 'admin') {
    if (pathname.startsWith('/api/')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
    return NextResponse.redirect(new URL('/dashboard', req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico).*)',
  ],
};
