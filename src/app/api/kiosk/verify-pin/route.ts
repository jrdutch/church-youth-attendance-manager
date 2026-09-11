import { NextRequest, NextResponse } from 'next/server';
import { verifyKioskPin, kioskPinCount, addAuditLog } from '@/lib/db';

/**
 * Public endpoint — the kiosk has no session, so exiting is verified against
 * every active leader's PIN. A short PIN checked publicly is brute-forceable,
 * so failed attempts are rate-limited and locked out with escalating delays.
 */
type Attempt = { fails: number; lockedUntil: number };
const attempts = new Map<string, Attempt>();

function keyFor(req: NextRequest): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || req.headers.get('x-real-ip')
    || 'kiosk';
}

function lockoutMs(fails: number): number {
  if (fails >= 10) return 15 * 60_000; // 15 minutes
  if (fails >= 5) return 60_000;       // 1 minute
  return 0;
}

// Does the kiosk even have a PIN to check against?
export async function GET() {
  return NextResponse.json({ pin_configured: kioskPinCount() > 0 });
}

export async function POST(req: NextRequest) {
  const key = keyFor(req);
  const now = Date.now();
  const state = attempts.get(key) ?? { fails: 0, lockedUntil: 0 };

  if (state.lockedUntil > now) {
    const secs = Math.ceil((state.lockedUntil - now) / 1000);
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${secs > 60 ? `${Math.ceil(secs / 60)} minutes` : `${secs} seconds`}.`, locked: true },
      { status: 429 }
    );
  }

  const { pin } = await req.json().catch(() => ({ pin: '' }));
  const clean = String(pin ?? '').trim();
  if (!/^\d{4,8}$/.test(clean)) {
    return NextResponse.json({ error: 'Enter your 4–8 digit PIN' }, { status: 400 });
  }

  if (kioskPinCount() === 0) {
    return NextResponse.json(
      { error: 'No exit PIN has been set yet. A leader can create one under Account settings.' },
      { status: 400 }
    );
  }

  const user = verifyKioskPin(clean);
  if (!user) {
    state.fails += 1;
    const wait = lockoutMs(state.fails);
    if (wait) state.lockedUntil = now + wait;
    attempts.set(key, state);
    if (state.fails === 5 || state.fails === 10) {
      addAuditLog(null, 'Kiosk', 'kiosk_pin_failed', 'kiosk', undefined,
        `${state.fails} failed kiosk exit PIN attempts`);
    }
    return NextResponse.json({ error: 'That PIN was not recognized' }, { status: 401 });
  }

  attempts.delete(key);
  addAuditLog(user.id, user.name, 'kiosk_exit', 'kiosk', undefined, `${user.name} exited Kiosk Mode`);
  return NextResponse.json({ ok: true, name: user.name });
}
