import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import {
  checkInLeader, checkOutLeader, getLeaderById,
  getLeaderAttendanceByEvent, getRatioByGroup, addAuditLog,
} from '@/lib/db';

// Who's already checked in for an event (kiosk reads this without a session)
export async function GET(req: NextRequest) {
  const eventId = Number(req.nextUrl.searchParams.get('event_id'));
  if (!eventId) return NextResponse.json({ error: 'event_id required' }, { status: 400 });
  return NextResponse.json({
    attendance: getLeaderAttendanceByEvent(eventId),
    ratios: getRatioByGroup(eventId),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const body = await req.json();
  const { leader_id, event_id, is_sub, covering_group_id, covering_leader_id, kiosk_mode } = body;

  if (!leader_id) return NextResponse.json({ error: 'leader_id required' }, { status: 400 });
  if (!event_id) return NextResponse.json({ error: 'event_id required' }, { status: 400 });
  if (!session && !kiosk_mode) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const leader = getLeaderById(Number(leader_id));
  if (!leader) return NextResponse.json({ error: 'Leader not found' }, { status: 404 });

  // A substitute must say which class they are covering
  if (is_sub && !covering_group_id) {
    return NextResponse.json({ error: 'Tell us which class you are covering' }, { status: 400 });
  }
  // Only cleared, approved subs may stand in for a class
  if (is_sub && !leader.is_approved_sub) {
    return NextResponse.json({ error: `${leader.name} is not on the approved substitute list` }, { status: 403 });
  }

  checkInLeader({
    leaderId: Number(leader_id),
    eventId: Number(event_id),
    isSub: !!is_sub,
    coveringGroupId: covering_group_id ? Number(covering_group_id) : null,
    coveringLeaderId: covering_leader_id ? Number(covering_leader_id) : null,
  });

  addAuditLog(session?.userId ?? null, session?.name ?? 'Kiosk', 'leader_check_in', 'leader', Number(leader_id),
    `${leader.name} checked in${is_sub ? ' as a substitute' : ''}`);

  return NextResponse.json({ ok: true, name: leader.name, is_sub: !!is_sub });
}

export async function DELETE(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const { leader_id, event_id, kiosk_mode } = await req.json();
  if (!session && !kiosk_mode) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (!leader_id || !event_id) return NextResponse.json({ error: 'leader_id and event_id required' }, { status: 400 });
  checkOutLeader(Number(leader_id), Number(event_id));
  return NextResponse.json({ ok: true });
}
