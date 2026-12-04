import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getLeaders, createLeader, addAuditLog } from '@/lib/db';

// Full records (incl. contact details) — signed-in staff only.
// The kiosk uses the trimmed public roster at /api/kiosk/leaders.
export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const subsOnly = req.nextUrl.searchParams.get('subs') === '1';
  return NextResponse.json(getLeaders({ approvedSubsOnly: subsOnly }));
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const body = await req.json();
  if (!body.name?.trim()) return NextResponse.json({ error: 'Name is required' }, { status: 400 });

  const id = createLeader({
    name: body.name,
    role: body.role,
    group_id: body.group_id ? Number(body.group_id) : null,
    is_approved_sub: body.is_approved_sub ? 1 : 0,
    safe_env_current: body.safe_env_current ? 1 : 0,
    phone: body.phone, email: body.email, notes: body.notes,
  });
  addAuditLog(session.userId, session.name || session.email || 'Admin', 'create_leader', 'leader', id,
    `Added leader ${body.name}`);
  return NextResponse.json({ ok: true, id });
}
