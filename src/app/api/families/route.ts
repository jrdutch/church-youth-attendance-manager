import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getAllFamilies, getFamiliesWithMembers, createFamily } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  // ?withMembers=1 returns families that have members, each with its student list
  if (new URL(req.url).searchParams.get('withMembers') === '1') {
    return NextResponse.json(getFamiliesWithMembers());
  }
  return NextResponse.json(getAllFamilies());
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  const { name, notes } = await req.json();
  if (!name?.trim()) return NextResponse.json({ error: 'Name required' }, { status: 400 });

  const id = createFamily(name.trim(), notes);
  return NextResponse.json({ id }, { status: 201 });
}
