import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getStreaks } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const to = p.get('to') || new Date().toISOString().slice(0, 10);
  const from = p.get('from') || new Date(Date.now() - 120 * 86400000).toISOString().slice(0, 10);
  return NextResponse.json(getStreaks({
    from, to,
    ministry: p.get('ministry') || undefined,
    type: p.get('type') || undefined,
    groupId: p.get('group_id') ? Number(p.get('group_id')) : undefined,
  }));
}
