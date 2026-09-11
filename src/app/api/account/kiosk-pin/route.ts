import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { setKioskPin, hasKioskPin, addAuditLog } from '@/lib/db';

// Is a PIN currently set for me?
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json({ has_pin: hasKioskPin(session.userId) });
}

// Set or replace my kiosk PIN
export async function PUT(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { pin } = await req.json();
  const clean = String(pin ?? '').trim();

  if (!/^\d{4,8}$/.test(clean)) {
    return NextResponse.json({ error: 'PIN must be 4 to 8 digits' }, { status: 400 });
  }
  // Reject the handful of PINs an over-the-shoulder guess would land on first
  if (/^(\d)\1+$/.test(clean) || '0123456789'.includes(clean) || '9876543210'.includes(clean)) {
    return NextResponse.json({ error: 'Pick a less predictable PIN — not repeated or sequential digits' }, { status: 400 });
  }

  setKioskPin(session.userId, clean);
  addAuditLog(session.userId, session.name || session.email || 'Staff', 'set_kiosk_pin', 'user', session.userId,
    'Set their kiosk exit PIN');
  return NextResponse.json({ ok: true, has_pin: true });
}

// Remove my PIN
export async function DELETE() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  setKioskPin(session.userId, null);
  addAuditLog(session.userId, session.name || session.email || 'Staff', 'clear_kiosk_pin', 'user', session.userId,
    'Removed their kiosk exit PIN');
  return NextResponse.json({ ok: true, has_pin: false });
}
