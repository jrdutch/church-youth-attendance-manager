import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getChecklists, createChecklist, addAuditLog } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  return NextResponse.json(getChecklists());
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { name, description, group_id } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: 'Give the checklist a name' }, { status: 400 });
  const id = createChecklist({
    name, description,
    group_id: group_id ? Number(group_id) : null,
    created_by: session.userId,
  });
  addAuditLog(session.userId, session.name || session.email || 'Staff', 'create_checklist', 'checklist', id,
    `Created checklist "${name}"`);
  return NextResponse.json({ ok: true, id });
}
