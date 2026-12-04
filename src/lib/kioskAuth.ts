import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getKioskDeviceFromRequest } from '@/lib/kioskDevice';
import { isKioskDeviceActive, touchKioskDevice } from '@/lib/db';

export interface KioskCaller {
  kind: 'device' | 'user';
  deviceId?: number;
  userId?: number;
  name: string;
}

/**
 * Who is asking: a paired tablet, or a signed-in person. Middleware has
 * already let the request through, but a device's cookie lasts a year, so
 * this re-checks the database — revoking a tablet takes effect immediately.
 *
 * Returns null when neither, and the caller should answer 401.
 */
export async function getKioskCaller(req: NextRequest): Promise<KioskCaller | null> {
  const device = await getKioskDeviceFromRequest(req);
  if (device) {
    if (!isKioskDeviceActive(device.deviceId)) return null;   // revoked
    touchKioskDevice(device.deviceId);
    return { kind: 'device', deviceId: device.deviceId, name: device.deviceName };
  }
  const session = await getSessionFromRequest(req);
  if (session) {
    return { kind: 'user', userId: session.userId, name: session.name || session.email };
  }
  return null;
}

export const kioskUnauthorized = () =>
  NextResponse.json({ error: 'This tablet is no longer paired — ask an administrator.' }, { status: 401 });
