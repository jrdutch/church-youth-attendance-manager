import { NextRequest, NextResponse } from 'next/server';
import { getSession, validatePassword } from '@/lib/auth';
import { updateUser, deleteUser } from '@/lib/db';
import { isValidRole } from '@/lib/roles';
import bcrypt from 'bcryptjs';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id: idStr } = await params;
  const data = await req.json();
  const update: Record<string, unknown> = {};

  if (data.name) update.name = data.name;
  if (data.email) update.email = data.email.toLowerCase().trim();
  if (data.role) {
    if (!isValidRole(data.role)) return NextResponse.json({ error: 'Unknown role' }, { status: 400 });
    update.role = data.role;
  }
  if (typeof data.is_active === 'number') update.is_active = data.is_active;
  if (data.password) {
    const policyError = validatePassword(data.password);
    if (policyError) return NextResponse.json({ error: policyError }, { status: 400 });
    update.password_hash = bcrypt.hashSync(data.password, 10);
    // Admin set this password — the user must pick their own at next login
    update.must_change_password = 1;
  }

  updateUser(Number(idStr), update as Parameters<typeof updateUser>[1]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id: idStr } = await params;
  if (Number(idStr) === session.userId) {
    return NextResponse.json({ error: 'Cannot delete your own account' }, { status: 400 });
  }
  deleteUser(Number(idStr));
  return NextResponse.json({ ok: true });
}
