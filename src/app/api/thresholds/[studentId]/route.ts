import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getThresholdHistory, THRESHOLDS } from '@/lib/db';

// Readable by any signed-in leader; only admins can record an assessment
// (see the caution in ../route.ts).
export async function GET(req: NextRequest, { params }: { params: Promise<{ studentId: string }> }) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const { studentId } = await params;
  return NextResponse.json({
    thresholds: THRESHOLDS,
    can_edit: session.role === 'admin',
    history: getThresholdHistory(Number(studentId)),
  });
}
