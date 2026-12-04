'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import { MINISTRY_LABELS, TYPE_LABELS } from '@/lib/eventLabels';
import { Flame, ArrowLeft } from 'lucide-react';
import { format, subDays } from 'date-fns';

interface StreakRow {
  student_id: number; first_name: string; last_name: string; grade?: string;
  group_name?: string; attended: number; sessions: number; rate: number;
  current_streak: number; longest_streak: number; last_seen?: string;
}
interface Group { id: number; name: string }

const MINISTRIES = ['religious_education', 'youth_group'];
const TYPES = ['class', 'retreat', 'conference', 'service', 'play'];

export default function StreaksPage() {
  const [rows, setRows] = useState<StreakRow[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [from, setFrom] = useState(format(subDays(new Date(), 120), 'yyyy-MM-dd'));
  const [to, setTo] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [ministry, setMinistry] = useState('');
  const [type, setType] = useState('');
  const [groupId, setGroupId] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/groups').then(r => r.json()).then(g => setGroups(Array.isArray(g) ? g : []));
  }, []);

  const load = useCallback(() => {
    const p = new URLSearchParams({ from, to });
    if (ministry) p.set('ministry', ministry);
    if (type) p.set('type', type);
    if (groupId) p.set('group_id', groupId);
    setLoading(true);
    fetch(`/api/streaks?${p}`).then(r => r.json())
      .then(d => setRows(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [from, to, ministry, type, groupId]);

  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const sessions = rows[0]?.sessions ?? 0;
  const sorted = [...rows].sort((a, b) => b.rate - a.rate || b.current_streak - a.current_streak);

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl">
        <Link href="/reports" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft size={15} /> Reports
        </Link>
        <PageHeader
          icon={<Flame size={22} className="text-gold-400" />}
          title="Streaks &amp; Consistency"
          subtitle={sessions ? `${sessions} sessions in this range` : 'Pick a date range and event filter'}
        />

        <div className="card p-5 grid sm:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">From</label>
            <input type="date" value={from} onChange={e => setFrom(e.target.value)} className="field-outlined py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">To</label>
            <input type="date" value={to} onChange={e => setTo(e.target.value)} className="field-outlined py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Ministry</label>
            <select value={ministry} onChange={e => setMinistry(e.target.value)} className="field-outlined py-2 text-sm bg-white">
              <option value="">All</option>
              {MINISTRIES.map(m => <option key={m} value={m}>{MINISTRY_LABELS[m]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Event type</label>
            <select value={type} onChange={e => setType(e.target.value)} className="field-outlined py-2 text-sm bg-white">
              <option value="">All</option>
              {TYPES.map(t => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-gray-500 mb-1.5">Group</label>
            <select value={groupId} onChange={e => setGroupId(e.target.value)} className="field-outlined py-2 text-sm bg-white">
              <option value="">All</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" /></div>
        ) : sorted.length === 0 ? (
          <div className="card py-14 text-center text-gray-400">
            <Flame size={36} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium text-gray-500">No sessions in this range</p>
            <p className="text-xs mt-1">Widen the dates or clear the event filters</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50">
                  <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Student</th>
                  <th className="text-right px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Attended</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-36">Rate</th>
                  <th className="text-right px-3 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Current</th>
                  <th className="text-right px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Best</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {sorted.map(r => (
                  <tr key={r.student_id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-5 py-3">
                      <Link href={`/students/${r.student_id}`} className="font-medium text-gray-900 hover:text-primary-600">
                        {r.last_name}, {r.first_name}
                      </Link>
                      <p className="text-xs text-gray-400">
                        {r.grade ? (r.grade === 'K' ? 'Kind.' : `Gr ${r.grade}`) : '—'}
                        {r.group_name ? ` · ${r.group_name}` : ''}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-right text-gray-600">{r.attended}/{r.sessions}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 bg-gray-100 rounded-full h-2">
                          <div className={`h-2 rounded-full ${r.rate >= 80 ? 'bg-green-500' : r.rate >= 50 ? 'bg-amber-500' : 'bg-red-400'}`}
                            style={{ width: `${r.rate}%` }} />
                        </div>
                        <span className="text-xs font-medium w-9 text-right text-gray-500">{r.rate}%</span>
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right">
                      {r.current_streak > 0 ? (
                        <span className="inline-flex items-center gap-1 text-sm font-semibold text-gold-600">
                          <Flame size={13} /> {r.current_streak}
                        </span>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="px-5 py-3 text-right text-gray-500">{r.longest_streak}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </AppShell>
  );
}
