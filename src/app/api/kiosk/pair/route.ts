import { NextRequest, NextResponse } from 'next/server';
import { verifyKioskDeviceCode, touchKioskDevice, addAuditLog } from '@/lib/db';
import { createKioskDeviceToken, setKioskDeviceCookie, clearKioskDeviceCookie } from '@/lib/kioskDevice';
import { checkLoginAllowed, recordLoginFailure, recordLoginSuccess, clientIp } from '@/lib/ratelimit';

/**
 * Pair a tablet: it presents the code once, and keeps a long-lived cookie.
 * Rate limited like sign-in, so the code can't be guessed by brute force.
 */
export async function POST(req: NextRequest) {
  const { code } = await req.json().catch(() => ({ code: '' }));
  const ip = clientIp(req.headers);

  const limit = checkLoginAllowed('kiosk-pair', ip);
  if (limit.blocked) {
    return NextResponse.json(
      { error: `Too many attempts. Try again in ${limit.retryAfterMin} minute${limit.retryAfterMin !== 1 ? 's' : ''}.` },
      { status: 429 });
  }

  const device = verifyKioskDeviceCode(String(code || '').trim());
  if (!device) {
    recordLoginFailure('kiosk-pair', ip);
    return NextResponse.json({ error: 'That pairing code is not valid.' }, { status: 401 });
  }
  recordLoginSuccess('kiosk-pair');
  touchKioskDevice(device.id);
  addAuditLog(null, `Kiosk: ${device.name}`, 'kiosk_paired', 'kiosk_device', device.id,
    `Tablet "${device.name}" paired from ${ip}`);

  const res = NextResponse.json({ ok: true, name: device.name });
  res.cookies.set(setKioskDeviceCookie(await createKioskDeviceToken(device.id, device.name)));
  return res;
}

/** Unpair this tablet (clears its cookie). */
export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(clearKioskDeviceCookie());
  return res;
}
