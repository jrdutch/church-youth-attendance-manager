import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getEvents, createEvent, EVENT_MINISTRIES, EVENT_TYPES, EVENT_RECURRENCES, addAuditLog } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const p = req.nextUrl.searchParams;
  const events = getEvents({
    q: p.get('q') || undefined,
    ministry: p.get('ministry') || undefined,
    type: p.get('type') || undefined,
    from: p.get('from') || undefined,
    to: p.get('to') || undefined,
  });
  return NextResponse.json(events);
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const body = await req.json();
  const { name, ministry, type, date, location, description, recurrence, recurrence_end } = body;

  if (!name?.trim()) return NextResponse.json({ error: 'Event name is required' }, { status: 400 });
  if (!EVENT_MINISTRIES.includes(ministry)) return NextResponse.json({ error: 'Invalid ministry' }, { status: 400 });
  if (!EVENT_TYPES.includes(type)) return NextResponse.json({ error: 'Invalid event type' }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return NextResponse.json({ error: 'A start date is required' }, { status: 400 });
  const rec = recurrence && EVENT_RECURRENCES.includes(recurrence) ? recurrence : 'none';
  if (rec !== 'none' && !/^\d{4}-\d{2}-\d{2}$/.test(recurrence_end || '')) {
    return NextResponse.json({ error: 'Recurring events need an end date' }, { status: 400 });
  }
  if (rec !== 'none' && recurrence_end < date) {
    return NextResponse.json({ error: 'End date must be on or after the start date' }, { status: 400 });
  }

  const { ids, recurrence_group } = createEvent({
    name: name.trim(), ministry, type, date,
    location: location?.trim() || undefined,
    description: description?.trim() || undefined,
    recurrence: rec, recurrence_end,
    created_by: session.userId,
  });

  addAuditLog(session.userId, session.name || session.email || 'Staff', 'create_event', 'event', ids[0],
    `Created event "${name}"${ids.length > 1 ? ` (${ids.length} occurrences)` : ''}`);

  return NextResponse.json({ ok: true, ids, count: ids.length, recurrence_group, first_id: ids[0] });
}
