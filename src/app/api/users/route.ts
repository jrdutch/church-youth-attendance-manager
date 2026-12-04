import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { getSession, validatePassword } from '@/lib/auth';
import { getAllUsers, createUser, setUserGroupAccess, addAuditLog } from '@/lib/db';
import { sendWelcomeEmail } from '@/lib/welcome';
import { isValidRole } from '@/lib/roles';

export async function GET() {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return NextResponse.json(getAllUsers());
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { name, email, password, role, sendWelcome, groupIds } = await req.json();
  if (!name || !email) {
    return NextResponse.json({ error: 'Name and email are required' }, { status: 400 });
  }

  // Everyone except an admin sees only the groups they're granted, and a user
  // with none sees nothing at all — so refuse to create an account that would
  // be dead on arrival rather than letting the assignment be forgotten.
  const wantedGroups: number[] = Array.isArray(groupIds) ? groupIds.map(Number).filter(Boolean) : [];
  const needsGroups = (role || 'catechist') !== 'admin';
  if (needsGroups && wantedGroups.length === 0) {
    return NextResponse.json(
      { error: 'Choose at least one class or group — without one they would not be able to see any students.' },
      { status: 400 });
  }

  // With a welcome email the person picks their own password, so the admin
  // doesn't supply one — the account is seeded with an unusable random secret
  // that only the emailed one-time link can replace.
  const emailFlow = sendWelcome !== false;
  if (!emailFlow && !password) {
    return NextResponse.json({ error: 'Password required when not sending a welcome email' }, { status: 400 });
  }
  if (password) {
    const policyError = validatePassword(password);
    if (policyError) return NextResponse.json({ error: policyError }, { status: 400 });
  }

  if (role && !isValidRole(role)) {
    return NextResponse.json({ error: 'Unknown role' }, { status: 400 });
  }

  try {
    const cleanEmail = email.toLowerCase().trim();
    const initial = password || randomBytes(24).toString('hex');
    const id = createUser(name, cleanEmail, initial, role || 'catechist');

    // Same defaults the permissions screen uses when you tick a group: they can
    // take attendance and see contacts, but not medical notes or student edits.
    for (const gid of wantedGroups) {
      setUserGroupAccess(id, gid, {
        can_view_medical: 0, can_view_contacts: 1,
        can_edit_students: 0, can_take_attendance: 1,
      });
    }

    if (emailFlow) {
      try {
        await sendWelcomeEmail({ id, name, email: cleanEmail, role: role || 'catechist' });
        addAuditLog(session.userId, session.name, 'user_created', 'user', id,
          `Created ${name} (${role || 'catechist'}) and sent a welcome email`);
        return NextResponse.json({ id, welcomeSent: true }, { status: 201 });
      } catch (mailErr) {
        // The account exists — say so plainly rather than implying it failed.
        addAuditLog(session.userId, session.name, 'user_created', 'user', id,
          `Created ${name} (${role || 'catechist'}); welcome email failed`);
        return NextResponse.json({
          id,
          welcomeSent: false,
          warning: `Account created, but the welcome email could not be sent: ${
            mailErr instanceof Error ? mailErr.message : 'unknown error'
          }. Use "Resend welcome email" once that's fixed.`,
        }, { status: 201 });
      }
    }

    addAuditLog(session.userId, session.name, 'user_created', 'user', id,
      `Created ${name} (${role || 'catechist'}) with a temporary password`);
    return NextResponse.json({ id, welcomeSent: false }, { status: 201 });
  } catch (err: unknown) {
    if ((err as { code?: string }).code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return NextResponse.json({ error: 'Email already exists' }, { status: 409 });
    }
    throw err;
  }
}
