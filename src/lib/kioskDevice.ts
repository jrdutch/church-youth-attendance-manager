import { SignJWT, jwtVerify } from 'jose';
import { NextRequest } from 'next/server';

/**
 * A tablet signed in as a *device* rather than a person.
 *
 * It never expires, so nobody has to sign in before Sunday, and it reaches
 * only the kiosk — never student profiles, reports, settings or anything
 * else a stolen tablet could be walked away with.
 *
 * The cookie is a signed token so middleware can check it at the edge with
 * no database. Revoking is still immediate: the kiosk API routes re-check
 * the device against the database on every call.
 */

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error('SECURITY: JWT_SECRET is missing or too short.');
}
const SECRET = new TextEncoder().encode(process.env.JWT_SECRET);

export const KIOSK_COOKIE = 'church_kiosk_device';
const MAX_AGE = 60 * 60 * 24 * 365; // a year — a classroom tablet shouldn't log out

export interface KioskDeviceToken {
  deviceId: number;
  deviceName: string;
  /** Marks this as a device, never a person: nothing may treat it as a session. */
  kiosk: true;
}

export async function createKioskDeviceToken(deviceId: number, deviceName: string): Promise<string> {
  return new SignJWT({ deviceId, deviceName, kiosk: true })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('365d')
    .sign(SECRET);
}

export async function verifyKioskDeviceToken(token: string): Promise<KioskDeviceToken | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    if (payload.kiosk !== true || typeof payload.deviceId !== 'number') return null;
    return payload as unknown as KioskDeviceToken;
  } catch {
    return null;
  }
}

export async function getKioskDeviceFromRequest(req: NextRequest): Promise<KioskDeviceToken | null> {
  const token = req.cookies.get(KIOSK_COOKIE)?.value;
  if (!token) return null;
  return verifyKioskDeviceToken(token);
}

export function setKioskDeviceCookie(token: string) {
  return {
    name: KIOSK_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: MAX_AGE,
    path: '/',
  };
}

export function clearKioskDeviceCookie() {
  return { ...setKioskDeviceCookie(''), maxAge: 0 };
}
