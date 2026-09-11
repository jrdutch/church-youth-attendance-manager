'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import { THRESHOLD_NAMES, THRESHOLD_COLOR, THRESHOLD_BADGE } from '@/lib/discipleshipLabels';
import { Footprints, ShieldAlert, Search } from 'lucide-react';

interface Row {
  student_id: number; first_name: string; last_name: string; grade?: string;
  group_name?: string; threshold?: number; next_step?: string;
  ministry_connection?: string; assessed_on?: string; assessed_by_name?: string;
}
interface Group { id: number; name: string }

export default function PathPage() {
  const [roster, setRoster] = useState<Row[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [groupId, setGroupId] = useState('');
  const [filter, setFilter] = useState<'all' | 'unassessed' | '1' | '2' | '3' | '4' | '5'>('all');
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [canEdit, setCanEdit] = useState(false);

  useEffect(() => {
    fetch('/api/groups').then(r => r.json()).then(g => setGroups(Array.isArray(g) ? g : [])).catch(() => {});
  }, []);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (groupId) p.set('group_id', groupId);
    setLoading(true);
    fetch(`/api/thresholds?${p}`).then(r => r.json())
      .then(d => {
        if (d?.roster) setRoster(d.roster);
        setCanEdit(!!d?.can_edit);
      })
      .finally(() => setLoading(false));
  }, [groupId]);

  useEffect(() => { load(); }, [load]);

  const visible = roster.filter(r => {
    if (filter === 'unassessed' && r.threshold) return false;
    if (filter !== 'all' && filter !== 'unassessed' && r.threshold !== Number(filter)) return false;
    if (q && !`${r.first_name} ${r.last_name}`.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });

  const counts = [1, 2, 3, 4, 5].map(lv => ({ lv, n: roster.filter(r => r.threshold === lv).length }));
  const unassessed = roster.filter(r => !r.threshold).length;
  const assessed = roster.length - unassessed;

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          icon={<Footprints size={22} className="text-gold-400" />}
          title="Path of Discipleship"
          subtitle={`${assessed} of ${roster.length} assessed · Five Thresholds of Conversion`}
        />

        <div className="rounded-xl bg-primary-50 border border-primary-200 px-4 py-3 flex items-start gap-2.5">
          <ShieldAlert size={16} className="text-primary-600 flex-shrink-0 mt-0.5" />
          <p className="text-xs text-primary-900 leading-relaxed">
            <span className="font-semibold">A follow-up and care aid only.</span> Never share this as a label, and never
            use it to exclude anyone from a sacrament or ministry. Keep it among the leadership team — it is not shown
            to students or families, and never appears on printed rosters.
            {!canEdit && ' Only the DRE can record or change an assessment.'}
          </p>
        </div>

        {/* Distribution across the path */}
        <div className="card p-5">
          <p className="text-xs font-semibold text-primary-500 uppercase tracking-wider mb-3">Where the parish is clustering</p>
          <div className="flex items-end gap-2 h-28">
            {counts.map(({ lv, n }) => {
              const max = Math.max(...counts.map(c => c.n), 1);
              return (
                <button key={lv} onClick={() => setFilter(String(lv) as typeof filter)}
                  className="flex-1 flex flex-col items-center justify-end gap-1.5 h-full group">
                  <span className="text-sm font-bold text-gray-700">{n}</span>
                  <div className="w-full rounded-t transition-all group-hover:opacity-80"
                    style={{ height: `${Math.max((n / max) * 100, 4)}%`, backgroundColor: THRESHOLD_COLOR[lv], minHeight: '4px' }} />
                  <span className="text-[9px] text-gray-500 leading-tight text-center">{lv}. {THRESHOLD_NAMES[lv]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[180px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a student…" className="field-outlined pl-9 py-2 text-sm" />
          </div>
          <select value={filter} onChange={e => setFilter(e.target.value as typeof filter)} className="field-outlined py-2 text-sm w-auto bg-white">
            <option value="all">All students</option>
            <option value="unassessed">Not yet assessed ({unassessed})</option>
            {[1, 2, 3, 4, 5].map(lv => <option key={lv} value={lv}>{lv}. {THRESHOLD_NAMES[lv]}</option>)}
          </select>
          <select value={groupId} onChange={e => setGroupId(e.target.value)} className="field-outlined py-2 text-sm w-auto bg-white">
            <option value="">All groups</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" /></div>
        ) : (
          <div className="card overflow-hidden">
            <div className="divide-y divide-outline-variant/30">
              {visible.length === 0 ? (
                <p className="py-10 text-center text-sm text-gray-400">No students match</p>
              ) : visible.map(r => (
                <Link key={r.student_id} href={`/students/${r.student_id}`}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-surface-container transition-colors">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-900">{r.last_name}, {r.first_name}</p>
                    <p className="text-xs text-gray-400">
                      {r.grade ? (r.grade === 'K' ? 'Kind.' : `Gr ${r.grade}`) : '—'}
                      {r.group_name ? ` · ${r.group_name}` : ''}
                      {r.ministry_connection ? ` · ${r.ministry_connection}` : ''}
                    </p>
                    {r.next_step && <p className="text-xs text-primary-600 mt-0.5 truncate">Next: {r.next_step}</p>}
                  </div>
                  {r.threshold ? (
                    <div className="text-right flex-shrink-0">
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${THRESHOLD_BADGE[r.threshold]}`}>
                        {r.threshold}. {THRESHOLD_NAMES[r.threshold]}
                      </span>
                      {r.assessed_on && (
                        <p className="text-[10px] text-gray-400 mt-1">{new Date(r.assessed_on + 'T00:00:00').toLocaleDateString()}</p>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-300 italic flex-shrink-0">not assessed</span>
                  )}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
