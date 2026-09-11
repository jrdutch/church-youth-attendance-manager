import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getRosterData } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const groupId = req.nextUrl.searchParams.get('group');
  return NextResponse.json(getRosterData(groupId ? Number(groupId) : undefined));
}
