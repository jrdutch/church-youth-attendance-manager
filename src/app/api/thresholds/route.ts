import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getThresholdRoster, createThresholdAssessment, getStudentById, addAuditLog, THRESHOLDS } from '@/lib/db';

/**
 * Path of Discipleship — SENSITIVE pastoral information.
 * Read: any signed-in leader (catechists and Core Team need to know where their
 * students are, so they can offer the next faithful step).
 * Write: admin only — only the DRE/clergy record or change an assessment.
 */
function denyNonAdmin(session: { role?: string } | null) {
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  return null;
}

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const p = req.nextUrl.searchParams;
  return NextResponse.json({
    thresholds: THRESHOLDS,
    can_edit: session.role === 'admin',
    roster: getThresholdRoster({
      groupId: p.get('group_id') ? Number(p.get('group_id')) : undefined,
      threshold: p.get('threshold') ? Number(p.get('threshold')) : undefined,
      unassessed: p.get('unassessed') === '1',
    }),
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  const denied = denyNonAdmin(session);
  if (denied) return denied;

  const { student_id, threshold, next_step, notes, ministry_connection, assessed_on } = await req.json();
  if (!student_id) return NextResponse.json({ error: 'student_id required' }, { status: 400 });
  const level = Number(threshold);
  if (!(level >= 1 && level <= 5)) return NextResponse.json({ error: 'Pick a threshold from 1 to 5' }, { status: 400 });
  const student = getStudentById(Number(student_id));
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 });

  const id = createThresholdAssessment({
    student_id: Number(student_id),
    threshold: level,
    next_step, notes, ministry_connection,
    assessed_on: /^\d{4}-\d{2}-\d{2}$/.test(assessed_on || '') ? assessed_on : new Date().toISOString().slice(0, 10),
    assessed_by: session!.userId,
    assessed_by_name: session!.name || session!.email || 'Staff',
  });
  // Audit records that an assessment happened, never the pastoral content.
  addAuditLog(session!.userId, session!.name || session!.email || 'Staff', 'threshold_assessment', 'student',
    Number(student_id), `Recorded a Path of Discipleship assessment for ${student.first_name} ${student.last_name}`);
  return NextResponse.json({ ok: true, id });
}
