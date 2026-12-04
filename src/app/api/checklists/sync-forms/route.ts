import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { syncFormsFromDrive } from '@/lib/formSync';
import { addAuditLog } from '@/lib/db';

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const result = syncFormsFromDrive();
  if (result.ok) {
    addAuditLog(session.userId, session.name || session.email || 'Admin', 'sync_forms', 'checklist', undefined,
      `Form checklist sync: ${result.newly_ticked.length} newly ticked, ${result.files_seen} files seen`);
  }
  return NextResponse.json(result, { status: result.ok ? 200 : 400 });
}
