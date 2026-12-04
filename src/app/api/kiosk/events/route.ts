import { NextRequest, NextResponse } from 'next/server';
import { getKioskCaller, kioskUnauthorized } from '@/lib/kioskAuth';
import { getEvents } from '@/lib/db';

/** Today's events, so the tablet can offer the right one to check into. */
export async function GET(req: NextRequest) {
  const caller = await getKioskCaller(req);
  if (!caller) return kioskUnauthorized();

  const today = new Date().toLocaleDateString('en-CA');
  const events = getEvents({ from: today, to: today }).map(e => ({
    id: e.id, name: e.name, date: e.date, ministry: e.ministry, type: e.type, location: e.location,
  }));
  return NextResponse.json(events);
}
