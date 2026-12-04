'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import Modal from '@/components/Modal';
import { toast } from '@/components/Toast';
import { MINISTRY_LABELS, TYPE_LABELS, RECURRENCE_LABELS, TYPE_BADGE, MINISTRY_BADGE } from '@/lib/eventLabels';
import { CalendarPlus, Search, Repeat, MapPin, Users, ChevronRight } from 'lucide-react';
import { format } from 'date-fns';

interface EventItem {
  id: number;
  name: string;
  ministry: string;
  type: string;
  date: string;
  location?: string;
  recurrence: string;
  recurrence_group?: string;
  attendance_count: number;
}

const MINISTRIES = ['religious_education', 'youth_group'];
const TYPES = ['class', 'retreat', 'conference', 'service', 'play'];
const RECURRENCES = ['none', 'daily', 'weekdays', 'weekly', 'monthly'];

export default function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [ministry, setMinistry] = useState('');
  const [type, setType] = useState('');
  const [showCreate, setShowCreate] = useState(false);

  const load = useCallback(() => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (ministry) params.set('ministry', ministry);
    if (type) params.set('type', type);
    setLoading(true);
    fetch(`/api/events?${params}`).then(r => r.json())
      .then(d => setEvents(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [q, ministry, type]);

  useEffect(() => {
    const t = setTimeout(load, 200); // debounce search
    return () => clearTimeout(t);
  }, [load]);

  const today = format(new Date(), 'yyyy-MM-dd');

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          title="Events"
          subtitle="Every session you take attendance for — searchable by name, ministry, or type"
          actions={
            <button onClick={() => setShowCreate(true)} className="btn-on-navy">
              <CalendarPlus size={16} /> New Event
            </button>
          }
        />

        {/* Search + filters */}
        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              value={q}
              onChange={e => setQ(e.target.value)}
              placeholder="Search events by name or location…"
              className="field-outlined pl-9 py-2 text-sm"
            />
          </div>
          <select value={ministry} onChange={e => setMinistry(e.target.value)} className="field-outlined py-2 text-sm w-auto bg-white">
            <option value="">All ministries</option>
            {MINISTRIES.map(m => <option key={m} value={m}>{MINISTRY_LABELS[m]}</option>)}
          </select>
          <select value={type} onChange={e => setType(e.target.value)} className="field-outlined py-2 text-sm w-auto bg-white">
            <option value="">All types</option>
            {TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
          </select>
        </div>

        {/* List */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" />
          </div>
        ) : events.length === 0 ? (
          <div className="card py-14 text-center text-gray-400">
            <CalendarPlus size={36} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium text-gray-500">No events yet</p>
            <p className="text-xs mt-1">Create your first event to start taking attendance</p>
          </div>
        ) : (
          <div className="space-y-2">
            {events.map(ev => (
              <Link key={ev.id} href={`/events/${ev.id}`}
                className="card p-4 flex items-center gap-4 hover:shadow-el2 transition-shadow">
                <div className="flex flex-col items-center justify-center w-14 flex-shrink-0 text-center">
                  <span className="text-xs text-gray-400 uppercase">{format(new Date(ev.date + 'T00:00:00'), 'MMM')}</span>
                  <span className="text-xl font-bold text-primary-700 leading-none">{format(new Date(ev.date + 'T00:00:00'), 'd')}</span>
                  <span className="text-[10px] text-gray-400">{format(new Date(ev.date + 'T00:00:00'), 'EEE')}</span>
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-semibold text-gray-900 truncate">{ev.name}</p>
                    {ev.date === today && <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">TODAY</span>}
                    {ev.recurrence !== 'none' && <Repeat size={12} className="text-gray-400" />}
                  </div>
                  <div className="flex items-center gap-2 mt-1 flex-wrap">
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${MINISTRY_BADGE[ev.ministry]}`}>{MINISTRY_LABELS[ev.ministry]}</span>
                    <span className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${TYPE_BADGE[ev.type]}`}>{TYPE_LABELS[ev.type]}</span>
                    {ev.location && <span className="text-xs text-gray-400 flex items-center gap-1"><MapPin size={11} /> {ev.location}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 text-sm text-gray-500 flex-shrink-0">
                  <Users size={14} /> {ev.attendance_count}
                </div>
                <ChevronRight size={18} className="text-gray-300 flex-shrink-0" />
              </Link>
            ))}
          </div>
        )}
      </div>

      {showCreate && <CreateEventModal onClose={() => setShowCreate(false)} onCreated={load} />}
    </AppShell>
  );
}

function CreateEventModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const [form, setForm] = useState({
    name: '', ministry: 'religious_education', type: 'class',
    date: format(new Date(), 'yyyy-MM-dd'), location: '', description: '',
    recurrence: 'none', recurrence_end: '',
  });
  const [saving, setSaving] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) { toast.error(data.error || 'Could not create event'); return; }
      toast.success(data.count > 1 ? `Created ${data.count} occurrences` : 'Event created');
      onCreated();
      onClose();
    } catch {
      toast.error('Could not create event — please try again');
    } finally {
      setSaving(false);
    }
  }

  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  return (
    <Modal title="New Event" onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Event Name<span className="text-red-500">*</span></label>
          <input value={form.name} onChange={e => set('name', e.target.value)} required
            placeholder="e.g. Sunday RE Class, Fall Retreat" className="field-outlined" />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Ministry<span className="text-red-500">*</span></label>
            <select value={form.ministry} onChange={e => set('ministry', e.target.value)} className="field-outlined bg-white">
              {MINISTRIES.map(m => <option key={m} value={m}>{MINISTRY_LABELS[m]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Type<span className="text-red-500">*</span></label>
            <select value={form.type} onChange={e => set('type', e.target.value)} className="field-outlined bg-white">
              {TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">{form.recurrence === 'none' ? 'Date' : 'Starts'}<span className="text-red-500">*</span></label>
            <input type="date" value={form.date} onChange={e => set('date', e.target.value)} required className="field-outlined bg-white" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
            <input value={form.location} onChange={e => set('location', e.target.value)} placeholder="e.g. Parish Hall" className="field-outlined" />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Repeats</label>
            <select value={form.recurrence} onChange={e => set('recurrence', e.target.value)} className="field-outlined bg-white">
              {RECURRENCES.map(r => <option key={r} value={r}>{RECURRENCE_LABELS[r]}</option>)}
            </select>
          </div>
          {form.recurrence !== 'none' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Repeat until<span className="text-red-500">*</span></label>
              <input type="date" value={form.recurrence_end} min={form.date}
                onChange={e => set('recurrence_end', e.target.value)} required className="field-outlined bg-white" />
            </div>
          )}
        </div>
        {form.recurrence !== 'none' && (
          <p className="text-xs text-gray-500 -mt-2">
            One event will be created for each occurrence between the start and end dates — each keeps its own attendance.
          </p>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2}
            className="field-outlined resize-none" />
        </div>

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-outlined flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-filled flex-1">{saving ? 'Creating…' : 'Create Event'}</button>
        </div>
      </form>
    </Modal>
  );
}
