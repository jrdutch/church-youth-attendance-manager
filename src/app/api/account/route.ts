import { NextRequest, NextResponse } from 'next/server';
import { getSession, validatePassword, createSession, setSessionCookie } from '@/lib/auth';
import { getUserById, updateOwnProfile, addAuditLog } from '@/lib/db';
import bcrypt from 'bcryptjs';

// GET /api/account — return own profile (name, email, role)
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const user = getUserById(session.userId);
  if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
  return NextResponse.json({
    id: user.id, name: user.name, email: user.email, role: user.role,
    must_change_password: user.must_change_password === 1,
  });
}

// PATCH /api/account — update own name, email, or password
export async function PATCH(req: NextRequest) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { name, email, current_password, new_password } = await req.json();

  // If changing password, verify current password first
  if (new_password) {
    if (!current_password) {
      return NextResponse.json({ error: 'Current password is required to set a new password' }, { status: 400 });
    }
    const user = getUserById(session.userId);
    if (!user) return NextResponse.json({ error: 'User not found' }, { status: 404 });
    const valid = await bcrypt.compare(current_password, user.password_hash);
    if (!valid) {
      return NextResponse.json({ error: 'Current password is incorrect' }, { status: 400 });
    }
    const policyError = validatePassword(new_password);
    if (policyError) {
      return NextResponse.json({ error: policyError }, { status: 400 });
    }
    if (new_password === current_password) {
      return NextResponse.json({ error: 'New password must be different from the current one' }, { status: 400 });
    }
  }

  updateOwnProfile(session.userId, { name, email, newPassword: new_password });

  const res = NextResponse.json({ ok: true });

  // Password changed → issue a fresh session without the must-change flag
  if (new_password) {
    addAuditLog(session.userId, session.name, 'password_changed', 'auth', session.userId, 'User changed their own password');
    const updated = getUserById(session.userId)!;
    const token = await createSession({
      userId: updated.id,
      email: updated.email,
      name: updated.name,
      role: updated.role,
    });
    res.cookies.set(setSessionCookie(token));
  }

  return res;
}
