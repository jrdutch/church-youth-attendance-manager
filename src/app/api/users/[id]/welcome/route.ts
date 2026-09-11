import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getUserById, addAuditLog } from '@/lib/db';
import { sendWelcomeEmail } from '@/lib/welcome';

/** Resend the welcome email, issuing a fresh setup link and voiding the old one. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const { id } = await params;
  const user = getUserById(Number(id));
  if (!user) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  if (!user.is_active) {
    return NextResponse.json({ error: 'That account is deactivated.' }, { status: 400 });
  }

  try {
    await sendWelcomeEmail({ id: user.id, name: user.name, email: user.email, role: user.role });
    addAuditLog(session.userId, session.name, 'welcome_resent', 'user', user.id,
      `Resent the welcome email to ${user.email}`);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Send failed' }, { status: 500 });
  }
}
