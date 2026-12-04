import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { searchMoments, createMoment, MOMENT_TYPES, addAuditLog, getStudentById } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const p = req.nextUrl.searchParams;
  return NextResponse.json(searchMoments({
    q: p.get('q') || undefined,
    type: p.get('type') || undefined,
    studentId: p.get('student_id') ? Number(p.get('student_id')) : undefined,
  }));
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { student_id, occurred_on, type, body } = await req.json();
  if (!student_id) return NextResponse.json({ error: 'student_id required' }, { status: 400 });
  if (!body?.trim()) return NextResponse.json({ error: 'Write a note before saving' }, { status: 400 });
  const student = getStudentById(Number(student_id));
  if (!student) return NextResponse.json({ error: 'Student not found' }, { status: 404 });

  const id = createMoment({
    student_id: Number(student_id),
    occurred_on: /^\d{4}-\d{2}-\d{2}$/.test(occurred_on || '') ? occurred_on : new Date().toISOString().slice(0, 10),
    type: MOMENT_TYPES.includes(type) ? type : 'conversation',
    body,
    created_by: session.userId,
    created_by_name: session.name || session.email || 'Staff',
  });
  addAuditLog(session.userId, session.name || session.email || 'Staff', 'create_moment', 'student',
    Number(student_id), `Recorded a ministry moment for ${student.first_name} ${student.last_name}`);
  return NextResponse.json({ ok: true, id });
}
