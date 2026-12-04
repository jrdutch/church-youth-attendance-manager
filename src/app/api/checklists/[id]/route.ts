import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getChecklistById, getChecklistRoster, setChecklistItem, deleteChecklist, addAuditLog } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const checklist = getChecklistById(Number(id));
  if (!checklist) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({ checklist, roster: getChecklistRoster(Number(id)) });
}

// Toggle one student's box
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const { student_id, done, note } = await req.json();
  if (!student_id) return NextResponse.json({ error: 'student_id required' }, { status: 400 });
  setChecklistItem(Number(id), Number(student_id), !!done, session.userId, note);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  deleteChecklist(Number(id));
  addAuditLog(session.userId, session.name || session.email || 'Admin', 'delete_checklist', 'checklist', Number(id),
    'Deleted a checklist');
  return NextResponse.json({ ok: true });
}
