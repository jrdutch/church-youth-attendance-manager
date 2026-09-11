import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { NextRequest } from 'next/server';
import type { Role } from './roles';

// Refuse to run without a real secret — a guessable secret means anyone
// can forge admin sessions. Generate one with:  openssl rand -hex 32
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
  throw new Error(
    'SECURITY: JWT_SECRET is missing or too short. Add a line to .env.local:\n' +
    '  JWT_SECRET=<paste output of: openssl rand -hex 32>'
  );
}
const SECRET = new TextEncoder().encode(process.env.JWT_SECRET);

const COOKIE_NAME = 'church_session';
const MAX_AGE = 60 * 60 * 12; // 12 hours

export interface SessionPayload {
  userId: number;
  email: string;
  name: string;
  role: Role;
  mustChangePassword?: boolean;
}

export async function createSession(payload: SessionPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('12h')
    .sign(SECRET);
}

export async function verifySession(token: string): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, SECRET);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token);
}

export async function getSessionFromRequest(req: NextRequest): Promise<SessionPayload | null> {
  const token = req.cookies.get(COOKIE_NAME)?.value;
  if (!token) return null;
  return verifySession(token);
}

export function setSessionCookie(token: string) {
  return {
    name: COOKIE_NAME,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: MAX_AGE,
    path: '/',
  };
}

export function clearSessionCookie() {
  return {
    name: COOKIE_NAME,
    value: '',
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: 0,
    path: '/',
  };
}

// ─── Password policy ───────────────────────────────────────────
const COMMON_PASSWORDS = new Set([
  'admin123', 'password', 'password1', 'password123', '12345678', '123456789',
  'qwerty123', 'letmein1', 'welcome1', 'church123', 'jesus123', 'iloveyou',
]);

/** Returns an error message, or null if the password is acceptable. */
export function validatePassword(password: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters';
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return 'That password is too common — please pick something harder to guess';
  }
  return null;
}
