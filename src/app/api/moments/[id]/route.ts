import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { deleteMoment, addAuditLog } from '@/lib/db';

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  deleteMoment(Number(id));
  addAuditLog(session.userId, session.name || session.email || 'Staff', 'delete_moment', 'moment', Number(id),
    'Deleted a ministry moment');
  return NextResponse.json({ ok: true });
}
