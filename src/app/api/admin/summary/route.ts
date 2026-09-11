import { NextRequest, NextResponse } from 'next/server';
import { getSessionFromRequest } from '@/lib/auth';
import { getSummaryStatus, sendWeeklySummary, sendRoleSummaries } from '@/lib/summary';
import { getWeeklySummaryData, getSummaryRecipients, addAuditLog } from '@/lib/db';

export async function GET(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  return NextResponse.json({
    status: getSummaryStatus(),
    preview: getWeeklySummaryData(),
    teams: {
      catechist: { day: 'Wednesday', recipients: getSummaryRecipients('catechist').map(r => r.name) },
      core_team: { day: 'Monday', recipients: getSummaryRecipients('core_team').map(r => r.name) },
    },
  });
}

export async function POST(req: NextRequest) {
  const session = await getSessionFromRequest(req);
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  if (session.role !== 'admin') return NextResponse.json({ error: 'Forbidden' }, { status: 403 });

  try {
    // { role: 'catechist' | 'core_team' } sends that team's scoped recap instead
    // of the DRE summary. Each person only ever gets their own groups.
    const body = await req.json().catch(() => ({}));
    const role = body?.role;
    if (role === 'catechist' || role === 'core_team') {
      const res = await sendRoleSummaries(role);
      addAuditLog(session.userId, session.name, 'summary_sent', 'email', undefined,
        `${role} recap sent manually — ${res.sent} sent, ${res.skipped} skipped`);
      return NextResponse.json({ ok: true, ...res });
    }

    await sendWeeklySummary();
    addAuditLog(session.userId, session.name, 'summary_sent', 'email', undefined, 'Weekly summary sent manually');
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : 'Send failed' }, { status: 500 });
  }
}
