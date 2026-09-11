import { NextRequest, NextResponse } from 'next/server';
import { timingSafeEqual } from 'crypto';
import { maybeAutoBackup } from '@/lib/backup';
import { maybeSendWeeklySummary, maybeSendRoleSummary } from '@/lib/summary';
import { maybeAutoSync } from '@/lib/flocknote';

export const dynamic = 'force-dynamic';

/**
 * Scheduled housekeeping tick. Runs the same opportunistic jobs that used to
 * only fire when somebody signed in (auto-backup, weekly summary, Flocknote
 * sync), so they happen whether or not anyone opens the app.
 *
 * Driven by the `church.cron` launchd agent. Authenticated with CRON_SECRET
 * rather than a session, so it deliberately sits outside the login wall —
 * each job keeps its own "has enough time passed?" guard, making repeat calls
 * harmless.
 */
export async function POST(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: 'CRON_SECRET is not set' }, { status: 503 });
  }

  const supplied = req.headers.get('x-cron-key') || '';
  const a = Buffer.from(supplied);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
  }

  const ran: Record<string, string> = {};
  for (const [name, job] of [
    ['backup', maybeAutoBackup],
    ['summary', maybeSendWeeklySummary],
    // No-ops unless today is the role's weekday (catechists Wed, core team Mon)
    ['catechist_recap', () => maybeSendRoleSummary('catechist')],
    ['core_team_recap', () => maybeSendRoleSummary('core_team')],
    ['flocknote', maybeAutoSync],
  ] as const) {
    try {
      await job();
      ran[name] = 'ok';
    } catch (err) {
      ran[name] = err instanceof Error ? err.message : 'failed';
    }
  }

  return NextResponse.json({ ok: true, at: new Date().toISOString(), ran });
}
