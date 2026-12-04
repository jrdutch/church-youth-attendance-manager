'use client';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import Link from 'next/link';
import { Church, ArrowLeft, Printer } from 'lucide-react';
import { ListSkeleton } from '@/components/Skeleton';

interface Row {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  group_name?: string;
  sacraments_received?: string;
  sacrament_prep?: string;
  age: number | null;
  missing: string[];
}

const SACRAMENT_COLORS: Record<string, string> = {
  'Baptism': 'bg-sky-100 text-sky-700 border-sky-200',
  'Reconciliation': 'bg-violet-100 text-violet-700 border-violet-200',
  'First Communion': 'bg-amber-100 text-amber-700 border-amber-200',
  'Confirmation': 'bg-rose-100 text-rose-700 border-rose-200',
};

const SACRAMENTS = ['Baptism', 'Reconciliation', 'First Communion', 'Confirmation'];

// Values match the Sacramental Prep dropdown on the student profile
const PREP_PROGRAMS = [
  { value: 'First Communion', label: 'First Communion Prep' },
  { value: 'Confirmation', label: 'Confirmation Prep' },
  { value: 'OCIC', label: 'OCIC' },
];

// 'needs' = everyone who still needs something; 'need:X' / 'prep:Y' narrow it.
type Filter = 'needs' | `need:${string}` | `prep:${string}`;

export default function SacramentPrepPage() {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('needs');

  useEffect(() => {
    fetch('/api/reports/sacraments')
      .then(r => r.json())
      .then(d => setRows(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  const needing = rows.filter(r => r.missing.length > 0);
  const filtered =
    filter === 'needs' ? needing
    : filter.startsWith('need:') ? rows.filter(r => r.missing.includes(filter.slice(5)))
    : rows.filter(r => r.sacrament_prep === filter.slice(5));

  const needCounts = SACRAMENTS.map(s => ({ name: s, count: rows.filter(r => r.missing.includes(s)).length }));
  const prepCounts = PREP_PROGRAMS.map(p => ({ ...p, count: rows.filter(r => r.sacrament_prep === p.value).length }));
  const viewingPrep = filter.startsWith('prep:');
  const prepLabel = PREP_PROGRAMS.find(p => `prep:${p.value}` === filter)?.label;

  const chip = (active: boolean) =>
    `px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
      active ? 'bg-primary-500 text-white border-primary-500' : 'border-gray-200 text-gray-600 hover:border-primary-300'
    }`;

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl">
        <Link href="/reports" className="flex items-center gap-1.5 text-sm text-gray-400 hover:text-gray-600 print:hidden">
          <ArrowLeft size={14} /> Reports
        </Link>
        <PageHeader
          icon={<Church size={22} className="text-gold-400" />}
          title="Sacrament Preparation"
          subtitle={viewingPrep ? `Currently enrolled in ${prepLabel}` : 'Students who may still need a sacrament for their age'}
          actions={
            <button onClick={() => window.print()} className="btn-on-navy-outline text-sm print:hidden">
              <Printer size={15} /> Print
            </button>
          }
        />

        {/* Guideline note */}
        <div className="card p-4 text-xs text-gray-500 print:hidden">
          Shown by age: <strong>Baptism</strong> at any age ·{' '}
          <strong>Reconciliation &amp; First Communion</strong> age 7 and older ·{' '}
          <strong>Confirmation</strong> age 15 and older. Students with no birthdate on file
          are judged by grade instead. Update a student&apos;s profile when a sacrament is received
          and they&apos;ll drop off this list.
        </div>

        {/* Filters */}
        <div className="space-y-3 print:hidden">
          <div className="flex gap-2 flex-wrap items-center">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide w-28">Still needs</span>
            <button onClick={() => setFilter('needs')} className={chip(filter === 'needs')}>
              All ({needing.length})
            </button>
            {needCounts.filter(c => c.count > 0).map(c => (
              <button key={c.name} onClick={() => setFilter(`need:${c.name}`)} className={chip(filter === `need:${c.name}`)}>
                {c.name} ({c.count})
              </button>
            ))}
          </div>
          <div className="flex gap-2 flex-wrap items-center">
            <span className="text-xs font-semibold text-gray-400 uppercase tracking-wide w-28">Enrolled in</span>
            {prepCounts.map(p => (
              <button key={p.value} onClick={() => setFilter(`prep:${p.value}`)} className={chip(filter === `prep:${p.value}`)}>
                {p.label} ({p.count})
              </button>
            ))}
          </div>
        </div>

        {/* Print heading — says which list this is */}
        <p className="hidden print:block text-sm text-gray-600">
          {filter === 'needs' ? 'All students still needing a sacrament'
            : viewingPrep ? `Enrolled in ${prepLabel}`
            : `Still needs ${filter.slice(5)}`} · {filtered.length} students
        </p>

        {loading ? (
          <ListSkeleton rows={6} />
        ) : filtered.length === 0 ? (
          <div className="card py-16 text-center">
            <Church size={36} className="mx-auto mb-3 text-gray-300" />
            <p className="text-sm font-medium text-gray-600">
              {viewingPrep ? `No one is enrolled in ${prepLabel} yet`
                : needing.length === 0 ? 'Everyone is up to date!'
                : 'No students match this filter'}
            </p>
            {viewingPrep && (
              <p className="text-xs text-gray-400 mt-1">
                Set enrollment under Sacramental Prep on a student&apos;s profile
              </p>
            )}
          </div>
        ) : (
          <div className="card overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50 text-left">
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Student</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-16">Age</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide w-20">Grade</th>
                  <th className="px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wide">Still Needs</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {filtered.map(r => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="px-5 py-3">
                      <Link href={`/students/${r.id}`} className="font-medium text-gray-900 hover:text-primary-600">
                        {r.first_name} {r.last_name}
                      </Link>
                      {r.group_name && <span className="text-xs text-gray-400 ml-2">{r.group_name}</span>}
                      {r.sacrament_prep && (
                        <span className="ml-2 px-2 py-0.5 rounded-full text-xs font-medium bg-violet-100 text-violet-700">
                          ✝ In {r.sacrament_prep}{r.sacrament_prep === 'OCIC' ? '' : ' Prep'}
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-gray-600 tabular-nums">
                      {r.age ?? <span className="text-xs text-amber-600" title="No birthdate on file — judged by grade">unknown</span>}
                    </td>
                    <td className="px-5 py-3 text-gray-600">{r.grade === 'K' ? 'K' : r.grade || '—'}</td>
                    <td className="px-5 py-3">
                      {r.missing.length === 0 ? (
                        <span className="text-xs text-gray-400">—</span>
                      ) : (
                        <div className="flex gap-1.5 flex-wrap">
                          {r.missing.map(m => (
                            <span key={m} className={`px-2.5 py-0.5 rounded-full text-xs font-medium border ${SACRAMENT_COLORS[m]}`}>
                              {m}
                            </span>
                          ))}
                        </div>
                      )}
                    </td>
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
