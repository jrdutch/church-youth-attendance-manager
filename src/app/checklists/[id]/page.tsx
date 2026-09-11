'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import Avatar from '@/components/Avatar';
import Badge from '@/components/Badge';
import { toast } from '@/components/Toast';
import { ArrowLeft, ListChecks, Search, Check } from 'lucide-react';

interface Row {
  student_id: number; first_name: string; last_name: string; grade?: string; photo_url?: string;
  group_name?: string; group_color?: string; done: number; note?: string; done_at?: string;
}
interface Checklist { id: number; name: string; description?: string; group_name?: string }

export default function ChecklistDetailPage() {
  const params = useParams();
  const id = Number(params.id);
  const [checklist, setChecklist] = useState<Checklist | null>(null);
  const [roster, setRoster] = useState<Row[]>([]);
  const [q, setQ] = useState('');
  const [loading, setLoading] = useState(true);
  const [onlyPending, setOnlyPending] = useState(false);

  useEffect(() => {
    fetch(`/api/checklists/${id}`).then(r => r.json()).then(d => {
      if (d.checklist) setChecklist(d.checklist);
      setRoster(Array.isArray(d.roster) ? d.roster : []);
    }).finally(() => setLoading(false));
  }, [id]);

  async function toggle(studentId: number, next: boolean) {
    setRoster(prev => prev.map(r => r.student_id === studentId ? { ...r, done: next ? 1 : 0 } : r));
    const res = await fetch(`/api/checklists/${id}`, {
      method: 'PATCH', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ student_id: studentId, done: next }),
    });
    if (!res.ok) {
      setRoster(prev => prev.map(r => r.student_id === studentId ? { ...r, done: next ? 0 : 1 } : r));
      toast.error('Could not save — please try again');
    }
  }

  const visible = roster.filter(r => {
    if (onlyPending && r.done) return false;
    if (!q) return true;
    return `${r.first_name} ${r.last_name}`.toLowerCase().includes(q.toLowerCase());
  });
  const doneCount = roster.filter(r => r.done).length;
  const pct = roster.length ? Math.round((doneCount / roster.length) * 100) : 0;

  if (loading) {
    return <AppShell><div className="flex justify-center py-16"><div className="w-8 h-8 border-4 border-primary-500 border-t-transparent rounded-full animate-spin" /></div></AppShell>;
  }

  return (
    <AppShell>
      <div className="space-y-5 max-w-3xl">
        <Link href="/checklists" className="inline-flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft size={15} /> All checklists
        </Link>

        <div className="rounded-xl overflow-hidden shadow-sm bg-primary-700 border-b-[3px] border-gold-400">
          <div className="p-6">
            <h1 className="text-2xl font-bold text-white flex items-center gap-2">
              <ListChecks size={22} className="text-gold-400" /> {checklist?.name}
            </h1>
            <p className="text-sm text-primary-200 mt-1">
              {checklist?.group_name || 'All students'}{checklist?.description ? ` · ${checklist.description}` : ''}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <div className="flex-1 bg-white/20 rounded-full h-2.5">
                <div className="h-2.5 rounded-full bg-gold-400 transition-all" style={{ width: `${pct}%` }} />
              </div>
              <span className="text-sm font-semibold text-white whitespace-nowrap">{doneCount} / {roster.length}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-3 items-center">
          <div className="relative flex-1 min-w-[200px]">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Find a student…" className="field-outlined pl-9 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-600 cursor-pointer">
            <input type="checkbox" checked={onlyPending} onChange={e => setOnlyPending(e.target.checked)} className="rounded" />
            Only show not done
          </label>
        </div>

        <div className="card overflow-hidden">
          <div className="divide-y divide-outline-variant/30">
            {visible.length === 0 ? (
              <p className="py-10 text-center text-sm text-gray-400">
                {onlyPending ? 'Everyone is checked off!' : 'No students match'}
              </p>
            ) : visible.map(r => (
              <button key={r.student_id} onClick={() => toggle(r.student_id, !r.done)}
                className="w-full flex items-center gap-3 px-5 py-3 hover:bg-surface-container text-left transition-colors">
                <div className={`w-6 h-6 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-colors
                  ${r.done ? 'bg-primary-500 border-primary-500' : 'border-gray-300'}`}>
                  {r.done === 1 && <Check size={15} className="text-white" strokeWidth={3} />}
                </div>
                <Avatar name={`${r.first_name} ${r.last_name}`} photoUrl={r.photo_url} size="sm" color={r.group_color} />
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-medium truncate ${r.done ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                    {r.last_name}, {r.first_name}
                  </p>
                  <p className="text-xs text-gray-400">{r.grade ? (r.grade === 'K' ? 'Kindergarten' : `Grade ${r.grade}`) : 'No grade'}</p>
                </div>
                {r.group_name && <Badge label={r.group_name} color={r.group_color} />}
              </button>
            ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
