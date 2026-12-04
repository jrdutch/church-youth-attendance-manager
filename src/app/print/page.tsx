'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { Printer, ArrowLeft, AlertTriangle } from 'lucide-react';
import { medicalValue } from '@/lib/medical';
import Link from 'next/link';

interface Student {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  group_id?: number;
  group_name?: string;
}
interface RosterContact {
  first_name: string;
  last_name: string;
  relationship: string;
  phone?: string;
  email?: string;
  is_primary: number;
  can_pickup: number;
}
interface RosterStudent {
  id: number;
  first_name: string;
  last_name: string;
  grade?: string;
  gender?: string;
  date_of_birth?: string;
  photo_url?: string;
  group_name?: string;
  group_color?: string;
  school?: string;
  shirt_size?: string;
  enrolled_date?: string;
  is_new_student?: number;
  family_last_name?: string;
  re_last_year?: string;
  custody?: string;
  limited_release?: number;
  safe_env_training?: number;
  sacrament_prep?: string;
  sacraments_received?: string;
  photo_release?: number;
  parents_are_members?: number;
  notes?: string;
  allergies?: string;
  food_allergies?: string;
  conditions?: string;
  special_needs?: string;
  medications?: string;
  doctor_name?: string;
  doctor_phone?: string;
  insurance_info?: string;
  medical_notes?: string;
  contacts: RosterContact[];
}

const CUSTODY_LABELS: Record<string, string> = { both: 'Both parents', one: 'One parent', guardian: 'Legal guardian' };
const RE_LAST_YEAR_LABELS: Record<string, string> = { yes: 'Yes', no: 'No', new: 'New — first year' };
interface Group { id: number; name: string; parent_id?: number | null; }

type PrintType = 'profiles' | 'roster' | 'signin';
type PaperSize = 'letter' | 'tabloid';
type Orientation = 'portrait' | 'landscape';

// Exact dimensions, not the CSS names: browsers disagree on whether "tabloid"
// and "ledger" mean 11x17 or 17x11.
const PAPER_INCHES: Record<PaperSize, [number, number]> = {
  letter: [8.5, 11],
  tabloid: [11, 17],
};

function pageSizeCss(paper: PaperSize, orientation: Orientation): string {
  const [w, h] = PAPER_INCHES[paper];
  return orientation === 'landscape' ? `${h}in ${w}in` : `${w}in ${h}in`;
}

/** Columns that comfortably fit across the page when left on "auto". */
function autoColumns(paper: PaperSize, orientation: Orientation): number {
  if (paper === 'tabloid') return orientation === 'landscape' ? 4 : 3;
  return orientation === 'landscape' ? 3 : 2;
}

function age(dob?: string): string {
  if (!dob) return '';
  const d = new Date(dob + 'T00:00:00');
  if (isNaN(d.getTime())) return '';
  const now = new Date();
  let a = now.getFullYear() - d.getFullYear();
  if (now.getMonth() < d.getMonth() || (now.getMonth() === d.getMonth() && now.getDate() < d.getDate())) a--;
  return a >= 0 && a < 30 ? `${a} yrs` : '';
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[8px] font-bold uppercase tracking-wider text-primary-500 mb-0.5">
      {children}
    </div>
  );
}

function PrintSheet() {
  const params = useSearchParams();
  const initialType = (['profiles', 'signin', 'roster'].includes(params.get('type') || '')
    ? params.get('type') : 'profiles') as PrintType;
  const initialGroup = params.get('group') || '';

  const [students, setStudents] = useState<Student[]>([]);
  const [roster, setRoster] = useState<RosterStudent[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [type, setType] = useState<PrintType>(initialType);
  const [groupId, setGroupId] = useState(initialGroup);
  const [contacts, setContacts] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  // Profile-sheet page setup. 11x17 landscape by default — it fits the most
  // students per sheet, so catechists carry fewer pages.
  const [paper, setPaper] = useState<PaperSize>('tabloid');
  const [orientation, setOrientation] = useState<Orientation>('landscape');
  const [columns, setColumns] = useState<'auto' | '2' | '3' | '4' | '5'>('auto');

  useEffect(() => {
    Promise.all([
      fetch('/api/students').then(r => r.json()),
      fetch('/api/groups').then(r => r.json()),
    ]).then(([s, g]) => {
      setStudents(Array.isArray(s) ? s : []);
      setGroups(Array.isArray(g) ? g : []);
    }).finally(() => setLoading(false));
  }, []);

  // Profile-sheet data (student + medical + contacts) for the current group
  useEffect(() => {
    if (type !== 'profiles') return;
    fetch(`/api/print/roster${groupId ? `?group=${groupId}` : ''}`)
      .then(r => r.json())
      .then(d => setRoster(Array.isArray(d) ? d : []));
  }, [type, groupId]);

  // Emergency phone numbers for the table roster variant
  useEffect(() => {
    if (type !== 'roster' || students.length === 0) return;
    let cancelled = false;
    (async () => {
      const map: Record<number, string> = {};
      const vis = students.filter(s => !groupId || s.group_id === Number(groupId) || (s.group_id != null
        && groups.some(g => g.id === s.group_id && g.parent_id === Number(groupId))));
      await Promise.all(vis.map(async s => {
        try {
          const res = await fetch(`/api/students/${s.id}/contacts`);
          if (res.ok) {
            const list = await res.json();
            const c = Array.isArray(list) ? list.find((x: { phone?: string }) => x.phone) : null;
            if (c) map[s.id] = `${c.first_name} ${c.last_name} · ${c.phone}`;
          }
        } catch { /* leave blank */ }
      }));
      if (!cancelled) setContacts(map);
    })();
    return () => { cancelled = true; };
  }, [type, students, groupId, groups]);

  // Picking a parent group ("Religious Education") includes its classes.
  const selectedGroupIds = (() => {
    if (!groupId) return null;
    const out = new Set<number>([Number(groupId)]);
    let added = true;
    while (added) {
      added = false;
      for (const g of groups) {
        if (g.parent_id != null && out.has(g.parent_id) && !out.has(g.id)) { out.add(g.id); added = true; }
      }
    }
    return out;
  })();
  const inSelection = (gid?: number) => !selectedGroupIds || (gid != null && selectedGroupIds.has(gid));

  const visible = students
    .filter(s => inSelection(s.group_id))
    .sort((a, b) => a.last_name.localeCompare(b.last_name));
  const groupName = groupId ? groups.find(g => g.id === Number(groupId))?.name : 'All Groups';
  const today = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const cols = columns === 'auto' ? autoColumns(paper, orientation) : Number(columns);
  // Packing 4+ across leaves less room, so tighten the type and padding.
  const compact = cols >= 4;

  return (
    <div className="min-h-screen bg-white text-gray-900">
      {/* Controls — hidden when printing */}
      <div className="print:hidden bg-gray-50 border-b border-gray-200 px-6 py-4 flex items-center gap-4 flex-wrap">
        <Link href="/reports" className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-gray-800">
          <ArrowLeft size={15} /> Back to Reports
        </Link>
        <select value={type} onChange={e => setType(e.target.value as PrintType)}
          className="px-4 py-2 border border-gray-300 rounded-lg text-sm bg-white">
          <option value="profiles">Class Profile Sheet (medical &amp; contacts)</option>
          <option value="roster">Roster (with contacts)</option>
          <option value="signin">Attendance Sheet</option>
        </select>
        <select value={groupId} onChange={e => setGroupId(e.target.value)}
          className="px-4 py-2 border border-gray-300 rounded-lg text-sm bg-white">
          <option value="">All Groups</option>
          {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
        </select>
        {type === 'profiles' && (
          <>
            <select value={paper} onChange={e => setPaper(e.target.value as PaperSize)}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm bg-white" aria-label="Paper size">
              <option value="tabloid">11 × 17 (tabloid)</option>
              <option value="letter">8.5 × 11 (letter)</option>
            </select>
            <select value={orientation} onChange={e => setOrientation(e.target.value as Orientation)}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm bg-white" aria-label="Orientation">
              <option value="landscape">Landscape</option>
              <option value="portrait">Portrait</option>
            </select>
            <select value={columns} onChange={e => setColumns(e.target.value as typeof columns)}
              className="px-4 py-2 border border-gray-300 rounded-lg text-sm bg-white" aria-label="Columns across">
              <option value="auto">Auto ({autoColumns(paper, orientation)} across)</option>
              {['2', '3', '4', '5'].map(n => <option key={n} value={n}>{n} across</option>)}
            </select>
          </>
        )}
        <button onClick={() => window.print()} className="btn-filled ml-auto">
          <Printer size={16} /> Print
        </button>
      </div>

      {type === 'profiles' && (
        <>
          {/* Drives the printer's paper size and orientation */}
          <style>{`@page { size: ${pageSizeCss(paper, orientation)}; margin: 0.3in; }`}</style>
          <p className="print:hidden px-6 pt-3 text-xs text-gray-500">
            Set your printer to <strong>{paper === 'tabloid' ? '11 × 17 / Tabloid' : 'Letter'}</strong>{' '}
            {orientation}. In the print dialog, leave scaling at 100% and turn on background graphics
            so the medical boxes print in colour.
          </p>
        </>
      )}

      {/* ── Profile Sheet ─────────────────────────────────────── */}
      {type === 'profiles' ? (
        <div className="mx-auto px-8 py-8 print:px-0 print:py-0 print:max-w-none"
          style={{ maxWidth: paper === 'tabloid' ? '96rem' : '56rem' }}>
          <div className="mb-5 border-b-[3px] border-gold-400 pb-3 flex items-end justify-between">
            <div>
              <h1 className="text-2xl font-bold text-primary-700">Class Profile Sheet</h1>
              <p className="text-sm text-gray-600 mt-1">{groupName} · {roster.length} students · Printed {today}</p>
            </div>
            <p className="text-xs text-gray-500 flex items-center gap-1">
              <AlertTriangle size={12} className="text-red-500" /> = allergy / medical / special need
            </p>
          </div>

          {loading ? (
            <p className="text-gray-400 text-sm">Loading…</p>
          ) : roster.length === 0 ? (
            <p className="text-gray-400 text-sm">No students in this group.</p>
          ) : (
            <div className="grid gap-3 print:gap-2"
              style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
              {roster.map(s => {
                const fmt = (d?: string) => d ? new Date(d + 'T00:00:00').toLocaleDateString() : '';
                // "None" answers are skipped — the red box is for real alerts only
                const med = (v?: string) => medicalValue(v);
                const medical = [
                  med(s.allergies) && `Allergies: ${med(s.allergies)}`,
                  med(s.food_allergies) && `Food allergies: ${med(s.food_allergies)}`,
                  med(s.conditions) && `Conditions: ${med(s.conditions)}`,
                  med(s.medications) && `Meds: ${med(s.medications)}`,
                  med(s.special_needs) && `Special needs: ${med(s.special_needs)}`,
                  (s.doctor_name || s.doctor_phone) && `Doctor: ${[s.doctor_name, s.doctor_phone].filter(Boolean).join(' · ')}`,
                  s.insurance_info && `Insurance: ${s.insurance_info}`,
                  med(s.medical_notes) && `Note: ${med(s.medical_notes)}`,
                ].filter(Boolean) as string[];
                const hasFlag = medical.length > 0;

                const details = ([
                  ['DOB', fmt(s.date_of_birth) + (age(s.date_of_birth) ? ` (${age(s.date_of_birth)})` : '')],
                  ['Gender', s.gender || ''],
                  ['School', s.school || ''],
                  ['Shirt', s.shirt_size || ''],
                  ['Family name', s.family_last_name && s.family_last_name !== s.last_name ? s.family_last_name : ''],
                  ['Lives with', CUSTODY_LABELS[s.custody || ''] || ''],
                  ['RE last yr', RE_LAST_YEAR_LABELS[s.re_last_year || ''] || ''],
                  ['Enrolled', fmt(s.enrolled_date)],
                ] as [string, string][]).filter(([, v]) => v.trim());

                const parish = ([
                  ['Sacraments', s.sacraments_received || ''],
                  ['In prep', s.sacrament_prep || ''],
                  ['Photo release', s.photo_release ? 'Yes' : 'No'],
                  ['Safe Env.', s.safe_env_training ? 'Approved' : ''],
                  ['Parents members', s.parents_are_members ? 'Yes' : ''],
                ] as [string, string][]).filter(([, v]) => v.trim());

                return (
                  <div key={s.id}
                    className={`border-2 border-primary-300 rounded-lg overflow-hidden break-inside-avoid leading-snug print-color ${
                      compact ? 'text-[9px]' : 'text-[10px]'}`}>
                    {/* Header: colored name band */}
                    <div className={`flex items-baseline justify-between gap-2 bg-primary-100 border-b border-primary-300 print-color ${
                      compact ? 'px-2 py-1' : 'px-3 py-1.5'}`}>
                      <span className={`font-bold text-primary-900 ${compact ? 'text-[11px]' : 'text-sm'}`}>{s.first_name} {s.last_name}</span>
                      <span className="text-primary-700 whitespace-nowrap font-medium text-[11px]">
                        {s.grade ? (s.grade === 'K' ? 'Kind.' : `Gr ${s.grade}`) : ''}
                        {s.group_name ? ` · ${s.group_name}` : ''}
                      </span>
                    </div>

                    <div className={compact ? 'p-2 space-y-1.5' : 'p-3 space-y-2'}>
                      {/* Limited-release safety flag */}
                      {s.limited_release === 1 && (
                        <div className="bg-amber-50 border border-amber-300 rounded px-2 py-1 font-semibold text-amber-800 flex items-center gap-1 print-color">
                          <AlertTriangle size={10} /> Limited release — designated pickup only
                        </div>
                      )}

                      {/* Medical — headline safety info, in red */}
                      {hasFlag ? (
                        <div className="bg-red-50 border border-red-300 rounded px-2 py-1 print-color">
                          <div className="flex items-center gap-1 font-bold text-red-700 uppercase tracking-wide text-[9px] mb-0.5">
                            <AlertTriangle size={10} /> Medical / Allergies
                          </div>
                          {medical.map((m, i) => <div key={i} className="text-red-900">{m}</div>)}
                        </div>
                      ) : (
                        <div className="text-gray-400 italic">No medical notes on file</div>
                      )}

                      {/* Student details */}
                      {details.length > 0 && (
                        <div>
                          <SectionLabel>Details</SectionLabel>
                          <div className="grid grid-cols-2 gap-x-3 gap-y-0.5">
                            {details.map(([k, v]) => (
                              <div key={k}><span className="text-gray-400">{k}:</span> <span className="text-gray-800">{v}</span></div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Parish info */}
                      {parish.length > 0 && (
                        <div>
                          <SectionLabel>Parish</SectionLabel>
                          {parish.map(([k, v]) => (
                            <div key={k}>
                              <span className="text-gray-400">{k}:</span>{' '}
                              <span className={k === 'In prep' ? 'text-violet-700 font-medium' : 'text-gray-800'}>{v}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {/* Contacts — every parent / guardian / emergency contact */}
                      {s.contacts.length > 0 && (
                        <div>
                          <SectionLabel>Contacts</SectionLabel>
                          <div className="space-y-1">
                            {s.contacts.map((c, i) => (
                              <div key={i} className="text-gray-800">
                                <span className="font-medium">{c.first_name} {c.last_name}</span>
                                <span className="text-gray-400 capitalize"> · {c.relationship}</span>
                                {c.is_primary === 1 && <span className="text-primary-600 font-medium"> · primary</span>}
                                {c.can_pickup === 1
                                  ? <span className="text-green-700"> · pickup ✓</span>
                                  : <span className="text-red-600"> · no pickup</span>}
                                {c.phone && <div className="text-gray-600">{c.phone}</div>}
                                {c.email && <div className="text-gray-500">{c.email}</div>}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Free-text notes */}
                      {s.notes && (
                        <div>
                          <SectionLabel>Notes</SectionLabel>
                          <div className="text-gray-700 italic">{s.notes}</div>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* ── Table roster / sign-in sheet ─────────────────────── */
        <div className="max-w-3xl mx-auto px-8 py-8">
          {loading ? (
            <p className="text-gray-400 text-sm">Loading…</p>
          ) : (
            type === 'signin' ? (
              /* Attendance Sheet — class, date, names with grade, Present / Absent */
              <>
                <div className="mb-6 border-b-[3px] border-gold-400 pb-3 flex items-end justify-between gap-4">
                  <div>
                    <h1 className="text-2xl font-bold text-primary-700">Attendance Sheet</h1>
                    <p className="text-sm text-gray-600 mt-1">
                      {groupName} · Date: {today}
                    </p>
                  </div>
                  <p className="text-sm text-gray-700 whitespace-nowrap">
                    <strong className="text-lg text-primary-700">{visible.length}</strong> students in class
                  </p>
                </div>

                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b-2 border-gray-800 text-left">
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4 w-20">Grade</th>
                      <th className="py-2 w-24 text-center">Present</th>
                      <th className="py-2 w-24 text-center">Absent</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map(s => (
                      <tr key={s.id} className="border-b border-gray-300">
                        <td className="py-2.5 pr-4 font-medium">{s.last_name}, {s.first_name}</td>
                        <td className="py-2.5 pr-4">{s.grade === 'K' ? 'K' : s.grade || '—'}</td>
                        <td className="py-2.5 border-l border-gray-300">
                          <span className="block w-4 h-4 mx-auto border-2 border-gray-500 rounded-sm" />
                        </td>
                        <td className="py-2.5 border-l border-gray-300">
                          <span className="block w-4 h-4 mx-auto border-2 border-gray-500 rounded-sm" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            ) : (
              <>
                <div className="mb-6 border-b-[3px] border-gold-400 pb-3">
                  <h1 className="text-2xl font-bold text-primary-700">Student Roster</h1>
                  <p className="text-sm text-gray-600 mt-1">
                    {groupName} · {visible.length} students · Printed {today}
                  </p>
                </div>

                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="border-b-2 border-gray-800 text-left">
                      <th className="py-2 pr-3 w-8">#</th>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4 w-16">Grade</th>
                      <th className="py-2">Emergency Contact</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((s, i) => (
                      <tr key={s.id} className="border-b border-gray-300">
                        <td className="py-2.5 pr-3 text-gray-400">{i + 1}</td>
                        <td className="py-2.5 pr-4 font-medium">{s.last_name}, {s.first_name}</td>
                        <td className="py-2.5 pr-4">{s.grade === 'K' ? 'K' : s.grade || '—'}</td>
                        <td className="py-2.5 text-gray-700">{contacts[s.id] || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </>
            )
          )}
        </div>
      )}
    </div>
  );
}

export default function PrintPage() {
  return (
    <Suspense fallback={null}>
      <PrintSheet />
    </Suspense>
  );
}
