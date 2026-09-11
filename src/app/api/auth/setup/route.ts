import { NextRequest, NextResponse } from 'next/server';
import { getSetupToken, consumeSetupToken, addAuditLog } from '@/lib/db';
import { validatePassword } from '@/lib/auth';

/** Look up whose setup link this is, so the page can greet them by name. */
export async function GET(req: NextRequest) {
  const token = req.nextUrl.searchParams.get('token') || '';
  const info = getSetupToken(token);
  if (!info) {
    return NextResponse.json({ error: 'This link has expired or already been used.' }, { status: 404 });
  }
  return NextResponse.json({ name: info.name, email: info.email });
}

export async function POST(req: NextRequest) {
  const { token, password } = await req.json();
  if (!token || !password) {
    return NextResponse.json({ error: 'Token and password are required' }, { status: 400 });
  }

  const policyError = validatePassword(password);
  if (policyError) return NextResponse.json({ error: policyError }, { status: 400 });

  const info = getSetupToken(token);
  if (!info || !consumeSetupToken(token, password)) {
    return NextResponse.json({ error: 'This link has expired or already been used.' }, { status: 404 });
  }

  addAuditLog(info.userId, info.name, 'password_set', 'user', info.userId,
    'Set their own password from a welcome link');
  return NextResponse.json({ ok: true });
}
