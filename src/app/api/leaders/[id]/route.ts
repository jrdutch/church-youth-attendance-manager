import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getLeaderById, updateLeader, deleteLeader, addAuditLog } from '@/lib/db';

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  if (!getLeaderById(Number(id))) return NextResponse.json({ error: 'Not found' }, { status: 404 });

  const body = await req.json();
  const patch: Record<string, unknown> = {};
  if (body.name !== undefined) patch.name = String(body.name).trim();
  if (body.role !== undefined) patch.role = body.role;
  if (body.group_id !== undefined) patch.group_id = body.group_id ? Number(body.group_id) : null;
  if (body.is_approved_sub !== undefined) patch.is_approved_sub = body.is_approved_sub ? 1 : 0;
  if (body.safe_env_current !== undefined) patch.safe_env_current = body.safe_env_current ? 1 : 0;
  if (body.phone !== undefined) patch.phone = body.phone;
  if (body.email !== undefined) patch.email = body.email;
  if (body.notes !== undefined) patch.notes = body.notes;

  updateLeader(Number(id), patch);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  const leader = getLeaderById(Number(id));
  if (!leader) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  deleteLeader(Number(id));
  addAuditLog(session.userId, session.name || session.email || 'Admin', 'delete_leader', 'leader', Number(id),
    `Removed leader ${leader.name}`);
  return NextResponse.json({ ok: true });
}
