import { NextRequest, NextResponse } from 'next/server';
import { getLeaders } from '@/lib/db';

/**
 * Public, read-only roster for the kiosk tablet (which has no session).
 * Exposes only what the check-in screen needs — name, role, class, and
 * whether they're an approved substitute. No phone, email, or notes.
 */
export async function GET(req: NextRequest) {
  const subsOnly = req.nextUrl.searchParams.get('subs') === '1';
  const leaders = getLeaders({ approvedSubsOnly: subsOnly }).map(l => ({
    id: l.id,
    name: l.name,
    role: l.role,
    group_id: l.group_id,
    group_name: l.group_name,
    group_color: l.group_color,
    is_approved_sub: l.is_approved_sub,
  }));
  return NextResponse.json(leaders);
}
