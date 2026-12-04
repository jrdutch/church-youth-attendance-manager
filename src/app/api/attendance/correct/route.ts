import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import {
  getStudentById, getEventById, userGroupPermissions, removeAttendance, addAuditLog,
} from '@/lib/db';

/** Server-local calendar date, matching how events.date is stored (YYYY-MM-DD). */
function todayLocal() {
  return new Date().toLocaleDateString('en-CA');
}

/**
 * Undo "present" for a student on an event (action "remove"): deletes the
 * attendance record so they don't count as present in any report.
 *
 * - Signed-in staff: any event, with the same permission as marking present.
 * - Kiosk (kiosk_mode, no session): today's events only, mirroring kiosk
 *   check-in, so a kiosk can never be used to rewrite past attendance.
 *
 * Every removal is audit-logged with the original time.
 */
export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const { student_id, event_id, action, kiosk_mode } = await req.json();

  if (!session && !kiosk_mode) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  if (!student_id || !event_id) {
    return NextResponse.json({ error: 'student_id and event_id are required' }, { status: 400 });
  }
  if (action !== 'remove') {
    return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
  }

  const student = getStudentById(Number(student_id));
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 });
  const event = getEventById(Number(event_id));
  if (!event) return NextResponse.json({ error: 'Event not found' }, { status: 404 });

  if (session) {
    if (session.role !== 'admin') {
      const perms = student.group_id
        ? userGroupPermissions(session.userId, student.group_id, session.role)
        : null;
      if (!perms?.can_take_attendance) return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }
  } else if (event.date !== todayLocal()) {
    return NextResponse.json(
      { error: "The kiosk can only change today's attendance — ask a leader" }, { status: 403 });
  }

  const removed = removeAttendance(Number(student_id), Number(event_id));
  if (!removed) {
    return NextResponse.json({ error: 'That student is not marked present' }, { status: 404 });
  }

  const name = `${student.first_name} ${student.last_name}`;
  addAuditLog(
    session?.userId ?? null,
    session ? (session.name || session.email || 'Staff') : 'Kiosk',
    'attendance_removed', 'student', Number(student_id),
    `${session ? '' : 'Kiosk: '}Undid present for ${name} on "${event.name}" (${removed.date}) — `
      + `had been marked present at ${removed.check_in_time ?? '—'}`,
  );
  return NextResponse.json({ ok: true });
}
