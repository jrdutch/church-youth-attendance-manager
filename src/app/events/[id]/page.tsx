'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import Avatar from '@/components/Avatar';
import Badge from '@/components/Badge';
import Modal from '@/components/Modal';
import { toast, confirmDialog } from '@/components/Toast';
import { MINISTRY_LABELS, TYPE_LABELS, RECURRENCE_LABELS, TYPE_BADGE, MINISTRY_BADGE } from '@/lib/eventLabels';
import {
  ArrowLeft, CalendarCheck, CheckCircle, Clock, LogOut, Filter,
  MapPin, Repeat, Edit, Trash2, Printer, AlertTriangle,
} from 'lucide-react';
import { format } from 'date-fns';

interface EventInfo {
  id: number; name: string; ministry: string; type: string; date: string;
  location?: string; description?: string; recurrence: string; recurrence_group?: string;
}
interface AttendanceRecord {
  id: number; student_id: number; first_name: string; last_name: string;
  photo_url?: string; group_name?: string; group_color?: string;
  check_in_time?: string; check_out_time?: string; picked_up_by?: string;
}
interface Student {
  id: number; first_name: string; last_name: string;
  photo_url?: string; group_id?: number; group_name?: string; group_color?: string;
}
interface Group { id: number; name: string; color: string; }
interface StatSlice { label: string; count: number }
interface RatioRow { group_id: number; group_name: string; students: number; adults: number }
interface LeaderAtt {
  leader_id: number; name: string; role: string;
  check_in_time?: string; check_out_time?: string;
  is_sub: number; covering_group_name?: string;
}
interface EventStats {
  total: number; new_students: number;
  by_grade: StatSlice[]; by_gender: StatSlice[]; by_group: StatSlice[]; by_school: StatSlice[];
}

const MINISTRIES = ['religious_education', 'youth_group'];
const TYPES = ['class', 'retreat', 'conference', 'service', 'play'];

export default function EventDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = Number(params.id);

  const [event, setEvent] = useState<EventInfo | null>(null);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [filterGroup, setFilterGroup] = useState<number | ''>('');
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [stats, setStats] = useState<EventStats | null>(null);
  const [seriesCount, setSeriesCount] = useState(0);
  const [ratios, setRatios] = useState<RatioRow[]>([]);
  const [leaderAttendance, setLeaderAttendance] = useState<LeaderAtt[]>([]);

  const loadAttendance = useCallback(() => {
    fetch(`/api/attendance?event_id=${id}`).then(r => r.json())
      .then(d => setRecords(Array.isArray(d) ? d : []));
    fetch(`/api/events/${id}/stats`).then(r => r.json())
      .then(d => setStats(d)).catch(() => {});
    fetch(`/api/leaders/checkin?event_id=${id}`).then(r => r.json())
      .then(d => {
        setRatios(Array.isArray(d.ratios) ? d.ratios : []);
        setLeaderAttendance(Array.isArray(d.attendance) ? d.attendance : []);
      }).catch(() => {});
  }, [id]);

  useEffect(() => {
    Promise.all([
      fetch(`/api/events/${id}`).then(r => r.json()),
      fetch('/api/students').then(r => r.json()),
      fetch('/api/groups').then(r => r.json()),
      fetch('/api/auth/me').then(r => r.json()).catch(() => null),
      fetch(`/api/events/${id}/stats`).then(r => r.json()).catch(() => null),
    ]).then(([ed, s, g, me, st]) => {
      if (ed.event) setEvent(ed.event);
      if (typeof ed.series_count === 'number') setSeriesCount(ed.series_count);
      if (st) setStats(st);
      setRecords(Array.isArray(ed.attendance) ? ed.attendance : []);
      setStudents(Array.isArray(s) ? s : []);
      setGroups(Array.isArray(g) ? g : []);
      setIsAdmin(me?.user?.role === 'admin');
    }).finally(() => setLoading(false));
  }, [id]);

  const checkedInIds = new Set(records.map(r => r.student_id));
  const visibleStudents = students.filter(s => !filterGroup || s.group_id === Number(filterGroup));
  const notCheckedIn = visibleStudents.filter(s => !checkedInIds.has(s.id));
  const present = records.filter(r => r.check_in_time && !r.check_out_time);
  const checkedOut = records.filter(r => r.check_out_time);

  async function checkIn(studentId: number) {
    setProcessing(studentId);
    try {
      const res = await fetch('/api/attendance/checkin', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, event_id: id }),
      });
      if (!res.ok) throw new Error();
      loadAttendance();
    } catch { toast.error('Check-in did not save — please try again'); }
    finally { setProcessing(null); }
  }

  async function checkOut(studentId: number) {
    setProcessing(studentId);
    try {
      const res = await fetch('/api/attendance/checkout', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ student_id: studentId, event_id: id }),
      });
      if (!res.ok) throw new Error();
      setRecords(prev => prev.map(r => r.student_id === studentId ? { ...r, check_out_time: new Date().toISOString() } : r));
    } catch { toast.error('Check-out did not save — please try again'); }
    finally { setProcessing(null); }
  }

  async function removeEvent() {
    const series = !!event?.recurrence_group && seriesCount > 1;
    const choice = await confirmDialog({
      title: 'Delete this event?',
      message: series
        ? `This is one of ${seriesCount} events in a repeating series. Attendance already recorded is hidden along with whatever you delete.`
        : 'Attendance recorded for this event will be hidden along with it.',
      confirmLabel: series ? 'Delete just this one' : 'Delete',
      secondaryLabel: series ? `Delete all ${seriesCount} in the series` : undefined,
      destructive: true,
    });
    if (!choice) return;

    const wholeSeries = choice === 'secondary';
    const res = await fetch(`/api/events/${id}${wholeSeries ? '?series=1' : ''}`, { method: 'DELETE' });
    if (res.ok) {
      toast.success(wholeSeries ? `Deleted all ${seriesCount} events in the series` : 'Event deleted');
      router.push('/events');
    } else {
      toast.error('Could not delete event');
    }
  }

  if (loading) {
    return <AppShell><div className="flex justify-center py-16"><div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" /></div></AppShell>;
  }
  if (!event) {
    return <AppShell><div className="text-center py-16 text-gray-400">Event not found</div></AppShell>;
  }

  const statChips = [
    { label: 'Present', count: present.length, color: '#16a34a' },
    { label: 'Checked Out', count: checkedOut.length, color: '#d97706' },
    { label: 'Not Arrived', count: notCheckedIn.length, color: '#6b7280' },
  ];

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl">
        <Link href="/events" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft size={15} /> All events
        </Link>

        {/* Event header banner */}
        <div className="rounded-xl overflow-hidden shadow-sm bg-primary-700 border-b-[3px] border-gold-400">
          <div className="p-6 flex items-start gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-bold text-white">{event.name}</h1>
                {event.recurrence !== 'none' && (
                  <span className="inline-flex items-center gap-1 text-xs text-primary-100"><Repeat size={12} /> {RECURRENCE_LABELS[event.recurrence]}</span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-2 flex-wrap">
                <span className="text-sm font-semibold text-gold-400">{format(new Date(event.date + 'T00:00:00'), 'EEEE, MMMM d, yyyy')}</span>
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${MINISTRY_BADGE[event.ministry]}`}>{MINISTRY_LABELS[event.ministry]}</span>
                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full ${TYPE_BADGE[event.type]}`}>{TYPE_LABELS[event.type]}</span>
                {event.location && <span className="text-sm text-primary-200 flex items-center gap-1"><MapPin size={13} /> {event.location}</span>}
              </div>
              {event.description && <p className="text-sm text-primary-100/90 mt-2">{event.description}</p>}
            </div>
            <div className="flex gap-2">
              <Link href={`/print?type=profiles`} className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors" title="Printable roster">
                <Printer size={16} />
              </Link>
              <button onClick={() => setEditing(true)} className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors" title="Edit event">
                <Edit size={16} />
              </button>
              {isAdmin && (
                <button onClick={removeEvent} className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors" title="Delete event">
                  <Trash2 size={16} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Stat chips */}
        <div className="grid grid-cols-3 gap-3">
          {statChips.map(s => (
            <div key={s.label} className="card p-4 text-center">
              <p className="text-3xl font-medium" style={{ color: s.color }}>{s.count}</p>
              <div className="flex items-center justify-center gap-1.5 mt-1">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: s.color }} />
                <p className="text-xs text-gray-500">{s.label}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Adults per class — the two-adult rule, made visible */}
        {ratios.some(r => r.students > 0 || r.adults > 0) && (
          <div className="card p-5">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-primary-500 uppercase tracking-wider">Adults per class</h3>
              <span className="text-xs text-gray-400">
                {leaderAttendance.filter(l => l.check_in_time && !l.check_out_time).length} adults checked in
              </span>
            </div>
            <div className="space-y-1.5">
              {ratios.filter(r => r.students > 0 || r.adults > 0).map(r => {
                const short = r.students > 0 && r.adults < 2;
                return (
                  <div key={r.group_id} className="flex items-center gap-3">
                    <span className="text-xs text-gray-600 w-36 truncate flex-shrink-0">{r.group_name}</span>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0
                      ${short ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-700'}`}>
                      {r.adults} {r.adults === 1 ? 'adult' : 'adults'}
                    </span>
                    <span className="text-xs text-gray-400 flex-shrink-0">{r.students} students</span>
                    {short && (
                      <span className="text-xs text-amber-700 flex items-center gap-1">
                        <AlertTriangle size={11} /> below two-adult rule
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
            {leaderAttendance.some(l => l.is_sub === 1) && (
              <p className="text-xs text-gray-500 mt-3 pt-3 border-t border-gray-100">
                Substituting today:{' '}
                {leaderAttendance.filter(l => l.is_sub === 1)
                  .map(l => `${l.name}${l.covering_group_name ? ` (${l.covering_group_name})` : ''}`).join(' · ')}
              </p>
            )}
          </div>
        )}

        {/* Quick stats — who actually came */}
        {stats && stats.total > 0 && (
          <div className="card p-5">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xs font-semibold text-primary-500 uppercase tracking-wider">Quick Stats</h3>
              {stats.new_students > 0 && (
                <span className="text-xs font-medium bg-emerald-100 text-emerald-700 px-2.5 py-1 rounded-full">
                  {stats.new_students} new {stats.new_students === 1 ? 'student' : 'students'}
                </span>
              )}
            </div>
            <div className="grid sm:grid-cols-2 gap-x-8 gap-y-5">
              <StatBreakdown title="By grade" rows={stats.by_grade} total={stats.total} />
              <StatBreakdown title="By group" rows={stats.by_group} total={stats.total} />
              <StatBreakdown title="By gender" rows={stats.by_gender} total={stats.total} />
              <StatBreakdown title="By school" rows={stats.by_school} total={stats.total} />
            </div>
          </div>
        )}

        {/* Group filter */}
        <div className="relative w-auto inline-block">
          <Filter size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <select value={filterGroup} onChange={e => setFilterGroup(e.target.value === '' ? '' : Number(e.target.value))}
            className="field-outlined pl-9 py-2 text-sm appearance-none bg-white cursor-pointer w-auto">
            <option value="">All Groups</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>

        <div className="grid lg:grid-cols-2 gap-5">
          {/* Present */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-outline-variant/40 flex items-center gap-2">
              <CheckCircle size={16} className="text-green-600" />
              <h2 className="font-medium text-gray-900 text-sm">Present ({present.length})</h2>
            </div>
            <div className="divide-y divide-outline-variant/30 max-h-96 overflow-y-auto">
              {present.length === 0
                ? <p className="py-8 text-center text-sm text-gray-400">No one checked in yet</p>
                : present.map(r => (
                  <AttendanceRow key={r.id} record={r} action="checkout" processing={processing === r.student_id} onAction={() => checkOut(r.student_id)} />
                ))}
            </div>
          </div>

          {/* Not arrived */}
          <div className="card overflow-hidden">
            <div className="px-5 py-3.5 border-b border-outline-variant/40 flex items-center gap-2">
              <Clock size={16} className="text-gray-400" />
              <h2 className="font-medium text-gray-900 text-sm">Not Arrived ({notCheckedIn.length})</h2>
            </div>
            <div className="divide-y divide-outline-variant/30 max-h-96 overflow-y-auto">
              {notCheckedIn.length === 0
                ? <p className="py-8 text-center text-sm text-gray-400">Everyone is checked in!</p>
                : notCheckedIn.map(s => (
                  <div key={s.id} className="flex items-center gap-3 px-5 py-3">
                    <Avatar name={`${s.first_name} ${s.last_name}`} photoUrl={s.photo_url} size="sm" color={s.group_color} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-gray-900 truncate">{s.first_name} {s.last_name}</p>
                      {s.group_name && <Badge label={s.group_name} color={s.group_color} />}
                    </div>
                    <button onClick={() => checkIn(s.id)} disabled={processing === s.id} className="btn-filled px-4 py-1.5 text-xs">
                      {processing === s.id ? <div className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" /> : <CalendarCheck size={13} />}
                      Check In
                    </button>
                  </div>
                ))}
            </div>
          </div>

          {/* Checked out */}
          {checkedOut.length > 0 && (
            <div className="card overflow-hidden lg:col-span-2">
              <div className="px-5 py-3.5 border-b border-outline-variant/40 flex items-center gap-2">
                <LogOut size={16} className="text-amber-500" />
                <h2 className="font-medium text-gray-900 text-sm">Checked Out ({checkedOut.length})</h2>
              </div>
              <div className="divide-y divide-outline-variant/30">
                {checkedOut.map(r => <AttendanceRow key={r.id} record={r} action="none" processing={false} onAction={() => {}} />)}
              </div>
            </div>
          )}
        </div>
      </div>

      {editing && <EditEventModal event={event} onClose={() => setEditing(false)} onSaved={(e) => { setEvent(e); setEditing(false); }} />}
    </AppShell>
  );
}

function StatBreakdown({ title, rows, total }: { title: string; rows: StatSlice[]; total: number }) {
  const shown = rows.filter(r => r.label !== 'Not set').slice(0, 6);
  if (shown.length === 0) return null;
  return (
    <div>
      <p className="text-[11px] font-semibold text-gray-400 uppercase tracking-wide mb-2">{title}</p>
      <div className="space-y-1.5">
        {shown.map(r => (
          <div key={r.label} className="flex items-center gap-2">
            <span className="text-xs text-gray-600 w-24 truncate flex-shrink-0">{r.label}</span>
            <div className="flex-1 bg-gray-100 rounded-full h-1.5">
              <div className="h-1.5 rounded-full bg-primary-400" style={{ width: `${total ? (r.count / total) * 100 : 0}%` }} />
            </div>
            <span className="text-xs font-medium text-gray-500 w-6 text-right flex-shrink-0">{r.count}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function AttendanceRow({ record, action, processing, onAction }: {
  record: AttendanceRecord; action: 'checkout' | 'none'; processing: boolean; onAction: () => void;
}) {
  return (
    <div className="flex items-center gap-3 px-5 py-3">
      <Avatar name={`${record.first_name} ${record.last_name}`} photoUrl={record.photo_url} size="sm" color={record.group_color} />
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 truncate">{record.first_name} {record.last_name}</p>
        <p className="text-xs text-gray-400">
          In: {record.check_in_time ? new Date(record.check_in_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'}
          {record.check_out_time && ` · Out: ${new Date(record.check_out_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`}
        </p>
        {record.picked_up_by && <p className="text-xs text-emerald-600 font-medium">Picked up by {record.picked_up_by}</p>}
      </div>
      {record.group_name && <Badge label={record.group_name} color={record.group_color} />}
      {action === 'checkout' && (
        <button onClick={onAction} disabled={processing} className="btn-outlined border-amber-400 text-amber-600 hover:bg-amber-50 px-3 py-1.5 text-xs">
          {processing ? <div className="w-3 h-3 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" /> : <LogOut size={12} />}
          Check Out
        </button>
      )}
      {action === 'none' && record.check_out_time && (
        <span className="text-xs text-gray-400 bg-surface-container px-3 py-1 rounded-full">Done</span>
      )}
    </div>
  );
}

function EditEventModal({ event, onClose, onSaved }: { event: EventInfo; onClose: () => void; onSaved: (e: EventInfo) => void }) {
  const [form, setForm] = useState({
    name: event.name, ministry: event.ministry, type: event.type, date: event.date,
    location: event.location || '', description: event.description || '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k: string, v: string) => setForm(p => ({ ...p, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/events/${event.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      toast.success('Event updated');
      onSaved({ ...event, ...form });
    } catch { toast.error('Could not save changes'); }
    finally { setSaving(false); }
  }

  return (
    <Modal title="Edit Event" onClose={onClose} size="lg">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Event Name<span className="text-red-500">*</span></label>
          <input value={form.name} onChange={e => set('name', e.target.value)} required className="field-outlined" />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Ministry</label>
            <select value={form.ministry} onChange={e => set('ministry', e.target.value)} className="field-outlined bg-white">
              {MINISTRIES.map(m => <option key={m} value={m}>{MINISTRY_LABELS[m]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Type</label>
            <select value={form.type} onChange={e => set('type', e.target.value)} className="field-outlined bg-white">
              {TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Date</label>
            <input type="date" value={form.date} onChange={e => set('date', e.target.value)} required className="field-outlined bg-white" />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Location</label>
            <input value={form.location} onChange={e => set('location', e.target.value)} className="field-outlined" />
          </div>
        </div>
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
          <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={2} className="field-outlined resize-none" />
        </div>
        <p className="text-xs text-gray-400">Editing changes this occurrence only.</p>
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose} className="btn-outlined flex-1">Cancel</button>
          <button type="submit" disabled={saving} className="btn-filled flex-1">{saving ? 'Saving…' : 'Save Changes'}</button>
        </div>
      </form>
    </Modal>
  );
}
