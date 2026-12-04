import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getEventById, getAttendanceByEvent, updateEvent, deleteEvent, countSeriesEvents, addAuditLog } from '@/lib/db';

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const event = getEventById(Number(id));
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  return NextResponse.json({
    event,
    series_count: countSeriesEvents(event.recurrence_group),
    attendance: getAttendanceByEvent(Number(id)),
  });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { id } = await params;
  const event = getEventById(Number(id));
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const body = await req.json();
  updateEvent(Number(id), body);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session || session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  const { id } = await params;
  const event = getEventById(Number(id));
  if (!event) return NextResponse.json({ error: 'Not found' }, { status: 404 });
  const deleteSeries = req.nextUrl.searchParams.get('series') === '1';
  deleteEvent(Number(id), deleteSeries);
  addAuditLog(session.userId, session.name || session.email || 'Admin', 'delete_event', 'event', Number(id),
    `Deleted event "${event.name}"${deleteSeries ? ' (whole series)' : ''}`);
  return NextResponse.json({ ok: true });
}
