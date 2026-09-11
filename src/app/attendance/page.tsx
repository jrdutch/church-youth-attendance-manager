'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import { MINISTRY_LABELS, TYPE_LABELS, TYPE_BADGE, MINISTRY_BADGE } from '@/lib/eventLabels';
import { CalendarCheck, CalendarPlus, MapPin, Users, ChevronRight, Repeat } from 'lucide-react';
import { format } from 'date-fns';

interface EventItem {
  id: number; name: string; ministry: string; type: string; date: string;
  location?: string; recurrence: string; attendance_count: number;
}

export default function AttendancePage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const today = format(new Date(), 'yyyy-MM-dd');

  useEffect(() => {
    fetch('/api/events').then(r => r.json())
      .then(d => setEvents(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  const todays = events.filter(e => e.date === today);
  const upcoming = events.filter(e => e.date > today).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 8);
  const recent = events.filter(e => e.date < today).slice(0, 8);

  return (
    <AppShell>
      <div className="space-y-6 max-w-3xl">
        <PageHeader
          title="Take Attendance"
          subtitle="Pick a session to check students in"
          actions={<Link href="/events" className="btn-on-navy-outline text-sm">All events</Link>}
        />

        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" /></div>
        ) : (
          <>
            <Section title="Today" empty="No events scheduled for today">
              {todays.map(ev => <EventCard key={ev.id} ev={ev} highlight />)}
              {todays.length === 0 && (
                <Link href="/events" className="card p-5 flex items-center justify-center gap-2 text-sm text-primary-600 hover:shadow-el2 transition-shadow border-2 border-dashed border-primary-200">
                  <CalendarPlus size={16} /> Create an event to take attendance
                </Link>
              )}
            </Section>

            {upcoming.length > 0 && (
              <Section title="Upcoming"><>{upcoming.map(ev => <EventCard key={ev.id} ev={ev} />)}</></Section>
            )}
            {recent.length > 0 && (
              <Section title="Recent"><>{recent.map(ev => <EventCard key={ev.id} ev={ev} />)}</></Section>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}

function Section({ title, empty, children }: { title: string; empty?: string; children: React.ReactNode }) {
  const arr = Array.isArray(children) ? children : [children];
  const isEmpty = arr.filter(Boolean).length === 0;
  return (
    <div>
      <h2 className="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-2">{title}</h2>
      {isEmpty && empty ? <p className="text-sm text-gray-400">{empty}</p> : <div className="space-y-2">{children}</div>}
    </div>
  );
}

function EventCard({ ev, highlight }: { ev: EventItem; highlight?: boolean }) {
  return (
    <Link href={`/events/${ev.id}`}
      className={`card p-4 flex items-center gap-4 hover:shadow-el2 transition-shadow ${highlight ? 'border-2 border-primary-300' : ''}`}>
      <div className="flex flex-col items-center justify-center w-12 flex-shrink-0 text-center">
        <span className="text-xs text-gray-400 uppercase">{format(new Date(ev.date + 'T00:00:00'), 'MMM')}</span>
        <span className="text-xl font-bold text-primary-700 leading-none">{format(new Date(ev.date + 'T00:00:00'), 'd')}</span>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-semibold text-gray-900 truncate">{ev.name}</p>
          {ev.recurrence !== 'none' && <Repeat size={12} className="text-gray-400" />}
        </div>
        <div className="flex items-center gap-2 mt-1 flex-wrap">
          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${MINISTRY_BADGE[ev.ministry]}`}>{MINISTRY_LABELS[ev.ministry]}</span>
          <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${TYPE_BADGE[ev.type]}`}>{TYPE_LABELS[ev.type]}</span>
          {ev.location && <span className="text-xs text-gray-400 flex items-center gap-1"><MapPin size={11} /> {ev.location}</span>}
        </div>
      </div>
      <span className="flex items-center gap-1.5 text-sm text-gray-500 flex-shrink-0"><Users size={14} /> {ev.attendance_count}</span>
      {highlight
        ? <span className="btn-filled px-4 py-1.5 text-xs flex-shrink-0"><CalendarCheck size={13} /> Take</span>
        : <ChevronRight size={18} className="text-gray-300 flex-shrink-0" />}
    </Link>
  );
}
