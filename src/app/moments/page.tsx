'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import { MOMENT_TYPE_LABELS, MOMENT_TYPE_BADGE } from '@/lib/discipleshipLabels';
import { MessageCircle, Search } from 'lucide-react';

interface Moment {
  id: number; student_id: number; first_name: string; last_name: string; grade?: string;
  occurred_on: string; type: string; body: string; created_by_name?: string;
}

export default function MomentsPage() {
  const [moments, setMoments] = useState<Moment[]>([]);
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (q) p.set('q', q);
    if (type) p.set('type', type);
    setLoading(true);
    fetch(`/api/moments?${p}`).then(r => r.json())
      .then(d => setMoments(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, [q, type]);

  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  return (
    <AppShell>
      <div className="space-y-5 max-w-3xl">
        <PageHeader
          icon={<MessageCircle size={22} className="text-gold-400" />}
          title="Ministry Moments"
          subtitle="Every conversation, decision, and milestone your team has recorded"
        />

        <div className="flex flex-wrap gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={e => setQ(e.target.value)}
              placeholder="Search moments or student names…" className="field-outlined pl-9 py-2 text-sm" />
          </div>
          <select value={type} onChange={e => setType(e.target.value)} className="field-outlined py-2 text-sm w-auto bg-white">
            <option value="">All types</option>
            {Object.entries(MOMENT_TYPE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" /></div>
        ) : moments.length === 0 ? (
          <div className="card py-14 text-center text-gray-400">
            <MessageCircle size={36} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium text-gray-500">
              {q || type ? 'No moments match your search' : 'No moments recorded yet'}
            </p>
            <p className="text-xs mt-1">
              {q || type ? 'Try different words or clear the filter' : 'Open a student and tap Record Moment to start'}
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {moments.map(m => (
              <div key={m.id} className="card p-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <Link href={`/students/${m.student_id}`} className="font-semibold text-primary-600 hover:text-primary-800 text-sm">
                    {m.first_name} {m.last_name}
                  </Link>
                  {m.grade && <span className="text-xs text-gray-400">Gr {m.grade}</span>}
                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${MOMENT_TYPE_BADGE[m.type] || 'bg-gray-100 text-gray-700'}`}>
                    {MOMENT_TYPE_LABELS[m.type] || m.type}
                  </span>
                  <span className="text-xs text-gray-400">
                    {new Date(m.occurred_on + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                </div>
                <p className="text-sm text-gray-800 mt-2 whitespace-pre-wrap">{m.body}</p>
                {m.created_by_name && <p className="text-xs text-gray-400 mt-2">Recorded by {m.created_by_name}</p>}
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
