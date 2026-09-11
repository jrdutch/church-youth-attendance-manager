'use client';

import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import Modal from '@/components/Modal';
import { toast, confirmDialog } from '@/components/Toast';
import { UserCheck, Plus, Edit, Trash2, ShieldCheck, ShieldAlert } from 'lucide-react';

interface Leader {
  id: number; name: string; role: string; group_id?: number;
  is_approved_sub: number; safe_env_current: number;
  phone?: string; email?: string; notes?: string;
  group_name?: string; group_color?: string;
}
interface Group { id: number; name: string }

const ROLES = [
  { value: 'catechist', label: 'Catechist' },
  { value: 'core_team', label: 'Core Team' },
  { value: 'aide', label: 'Aide' },
];
const ROLE_LABELS: Record<string, string> = {
  catechist: 'Catechist', core_team: 'Core Team', aide: 'Aide',
};

const emptyForm = {
  name: '', role: 'catechist', group_id: '',
  is_approved_sub: false, safe_env_current: false,
  phone: '', email: '', notes: '',
};

export default function AdminLeadersPage() {
  const [leaders, setLeaders] = useState<Leader[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Leader | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => {
    setLoading(true);
    fetch('/api/leaders').then(r => r.json())
      .then(d => setLeaders(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    fetch('/api/groups').then(r => r.json()).then(g => setGroups(Array.isArray(g) ? g : []));
  }, [load]);

  function openAdd() { setEditing(null); setForm(emptyForm); setShowForm(true); }
  function openEdit(l: Leader) {
    setEditing(l);
    setForm({
      name: l.name, role: l.role, group_id: l.group_id ? String(l.group_id) : '',
      is_approved_sub: l.is_approved_sub === 1, safe_env_current: l.safe_env_current === 1,
      phone: l.phone || '', email: l.email || '', notes: l.notes || '',
    });
    setShowForm(true);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editing ? `/api/leaders/${editing.id}` : '/api/leaders';
      const res = await fetch(url, {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      toast.success(editing ? 'Saved' : `${form.name} added`);
      setShowForm(false);
      load();
    } catch { toast.error('Could not save'); }
    finally { setSaving(false); }
  }

  async function remove(l: Leader) {
    const ok = await confirmDialog({
      title: `Remove ${l.name}?`,
      message: 'They will no longer appear at the kiosk. Past check-in records are kept.',
      confirmLabel: 'Remove', destructive: true,
    });
    if (!ok) return;
    const res = await fetch(`/api/leaders/${l.id}`, { method: 'DELETE' });
    if (res.ok) { toast.success(`${l.name} removed`); load(); }
    else toast.error('Could not remove');
  }

  const subs = leaders.filter(l => l.is_approved_sub === 1);
  const notCleared = leaders.filter(l => l.safe_env_current !== 1);

  return (
    <AppShell>
      <div className="space-y-5 max-w-4xl">
        <PageHeader
          icon={<UserCheck size={22} className="text-gold-400" />}
          title="Catechists &amp; Core Team"
          subtitle={`${leaders.length} on file · ${subs.length} approved to substitute`}
          actions={<button onClick={openAdd} className="btn-on-navy"><Plus size={16} /> Add Leader</button>}
        />

        {notCleared.length > 0 && (
          <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 flex items-start gap-2.5">
            <ShieldAlert size={16} className="text-amber-600 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900 leading-relaxed">
              <span className="font-semibold">
                {notCleared.length} {notCleared.length === 1 ? 'person is' : 'people are'} not marked
                Safe Environment current
              </span>{' '}
              — {notCleared.map(l => l.name).join(', ')}. Per diocesan policy, VIRTUS training and a
              background check must be current before working with students.
            </p>
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" /></div>
        ) : leaders.length === 0 ? (
          <div className="card py-14 text-center text-gray-400">
            <UserCheck size={36} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium text-gray-500">No catechists on file yet</p>
            <p className="text-xs mt-1">Add them here so they can check themselves in at the kiosk</p>
          </div>
        ) : (
          <div className="card overflow-hidden">
            <div className="divide-y divide-outline-variant/30">
              {leaders.map(l => (
                <div key={l.id} className="flex items-center gap-3 px-5 py-3.5">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-gray-900">{l.name}</p>
                      <span className="text-[10px] font-semibold bg-primary-100 text-primary-800 px-2 py-0.5 rounded-full">
                        {ROLE_LABELS[l.role] || l.role}
                      </span>
                      {l.is_approved_sub === 1 && (
                        <span className="text-[10px] font-semibold bg-gold-300/60 text-primary-900 px-2 py-0.5 rounded-full">
                          Approved sub
                        </span>
                      )}
                      {l.safe_env_current === 1 ? (
                        <span className="text-[10px] font-semibold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                          <ShieldCheck size={10} /> Safe Env.
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                          Not cleared
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {l.group_name || 'No class assigned'}
                      {l.phone ? ` · ${l.phone}` : ''}
                    </p>
                  </div>
                  <button onClick={() => openEdit(l)} className="btn-icon text-gray-500 w-9 h-9"><Edit size={15} /></button>
                  <button onClick={() => remove(l)} className="btn-icon text-red-400 hover:bg-red-50 w-9 h-9"><Trash2 size={15} /></button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {showForm && (
        <Modal title={editing ? 'Edit Leader' : 'Add Leader'} onClose={() => setShowForm(false)} size="lg">
          <form onSubmit={save} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Full Name<span className="text-red-500">*</span></label>
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))}
                required autoFocus className="field-outlined" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Role</label>
                <select value={form.role} onChange={e => setForm(p => ({ ...p, role: e.target.value }))}
                  className="field-outlined bg-white">
                  {ROLES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Class</label>
                <select value={form.group_id} onChange={e => setForm(p => ({ ...p, group_id: e.target.value }))}
                  className="field-outlined bg-white">
                  <option value="">No regular class</option>
                  {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                <input value={form.phone} onChange={e => setForm(p => ({ ...p, phone: e.target.value }))} className="field-outlined" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Email</label>
                <input type="email" value={form.email} onChange={e => setForm(p => ({ ...p, email: e.target.value }))} className="field-outlined" />
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl bg-surface-container p-4">
              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input type="checkbox" checked={form.safe_env_current} className="rounded mt-0.5"
                  onChange={e => setForm(p => ({ ...p, safe_env_current: e.target.checked }))} />
                <span>
                  <span className="font-medium text-gray-800">Safe Environment current</span>
                  <span className="block text-xs text-gray-500">VIRTUS training and background check are up to date</span>
                </span>
              </label>
              <label className="flex items-start gap-2.5 text-sm cursor-pointer">
                <input type="checkbox" checked={form.is_approved_sub} className="rounded mt-0.5"
                  onChange={e => setForm(p => ({ ...p, is_approved_sub: e.target.checked }))} />
                <span>
                  <span className="font-medium text-gray-800">Approved to substitute</span>
                  <span className="block text-xs text-gray-500">
                    Appears on the kiosk substitute list. Only add cleared volunteers.
                  </span>
                </span>
              </label>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
              <textarea value={form.notes} onChange={e => setForm(p => ({ ...p, notes: e.target.value }))}
                rows={2} className="field-outlined resize-none" />
            </div>

            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setShowForm(false)} className="btn-outlined flex-1">Cancel</button>
              <button type="submit" disabled={saving} className="btn-filled flex-1">
                {saving ? 'Saving…' : editing ? 'Save Changes' : 'Add Leader'}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </AppShell>
  );
}
