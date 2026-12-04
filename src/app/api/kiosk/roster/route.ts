import { NextRequest, NextResponse } from 'next/server';
import { getKioskCaller, kioskUnauthorized } from '@/lib/kioskAuth';
import { getStudents, getAllGroups } from '@/lib/db';

/**
 * The check-in roster: only what the tablet draws on screen — name, photo and
 * class. Deliberately not /api/students, which returns the whole record
 * (medical notes, custody, family details) and stays behind a person's login.
 */
export async function GET(req: NextRequest) {
  const caller = await getKioskCaller(req);
  if (!caller) return kioskUnauthorized();

  const students = getStudents().map(s => ({
    id: s.id,
    first_name: s.first_name,
    last_name: s.last_name,
    photo_url: s.photo_url,
    group_id: s.group_id,
    group_name: s.group_name,
    group_color: s.group_color,
  }));

  const groups = getAllGroups().map(g => ({ id: g.id, name: g.name, color: g.color }));
  return NextResponse.json({ students, groups });
}
