import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { getUserGroupAccess, recordUserSeen } from '@/lib/db';
import { maybeAutoBackup } from '@/lib/backup';
import { maybeSendWeeklySummary } from '@/lib/summary';
import { maybeAutoSync } from '@/lib/flocknote';

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  recordUserSeen(session.userId);

  // Opportunistic daily backup + weekly summary + Flocknote sync — fire and forget
  void maybeAutoBackup();
  void maybeSendWeeklySummary();
  void maybeAutoSync();

  const groupAccess = session.role === 'admin' ? [] : getUserGroupAccess(session.userId);
  return NextResponse.json({ user: session, groupAccess });
}
