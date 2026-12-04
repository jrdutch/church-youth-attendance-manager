'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import Modal from '@/components/Modal';
import { toast } from '@/components/Toast';
import { ListChecks, Plus, ChevronRight, RefreshCw } from 'lucide-react';

interface Checklist {
  id: number; name: string; description?: string; group_name?: string;
  done_count: number; total_count: number;
}
interface Group { id: number; name: string }
interface SyncResult {
  ok: boolean; error?: string; files_seen: number; newest_file?: string;
  newly_ticked: { form: string; student: string; date: string }[];
  already_ticked: number; unmatched: string[];
}

export default function ChecklistsPage() {
  const [lists, setLists] = useState<Checklist[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', description: '', group_id: '' });
  const [saving, setSaving] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncResult | null>(null);

  const load = useCallback(() => {
    setLoading(true);
    fetch('/api/checklists').then(r => r.json())
      .then(d => setLists(Array.isArray(d) ? d : []))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
    fetch('/api/groups').then(r => r.json()).then(g => setGroups(Array.isArray(g) ? g : []));
  }, [load]);

  async function syncForms() {
    setSyncing(true);
    setSyncResult(null);
    try {
      const res = await fetch('/api/checklists/sync-forms', { method: 'POST' });
      const data: SyncResult = await res.json();
      setSyncResult(data);
      if (data.ok) {
        if (data.newly_ticked.length) toast.success(`Ticked ${data.newly_ticked.length} newly returned form(s)`);
        else toast.success('Already up to date');
        load();
      } else {
        toast.error('Could not read the Drive folder');
      }
    } catch {
      toast.error('Sync failed — please try again');
    } finally {
      setSyncing(false);
    }
  }

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch('/api/checklists', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      toast.success('Checklist created');
      setShowAdd(false);
      setForm({ name: '', description: '', group_id: '' });
      load();
    } catch { toast.error('Could not create checklist'); }
    finally { setSaving(false); }
  }

  return (
    <AppShell>
      <div className="space-y-5 max-w-3xl">
        <PageHeader
          icon={<ListChecks size={22} className="text-gold-400" />}
          title="Checklists"
          subtitle="Track anything across a roster — forms returned, fees paid, books issued"
          actions={<>
            <button onClick={syncForms} disabled={syncing} className="btn-on-navy-outline">
              <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} />
              {syncing ? 'Syncing…' : 'Sync forms from Drive'}
            </button>
            <button onClick={() => setShowAdd(true)} className="btn-on-navy"><Plus size={16} /> New Checklist</button>
          </>}
        />

        {syncResult && (
          <div className={`rounded-xl px-4 py-3 text-sm border ${
            syncResult.ok ? 'bg-primary-50 border-primary-200 text-primary-900' : 'bg-amber-50 border-amber-300 text-amber-900'}`}>
            {syncResult.ok ? (
              <>
                <p className="font-semibold">
                  {syncResult.newly_ticked.length > 0
                    ? `Ticked ${syncResult.newly_ticked.length} newly returned form${syncResult.newly_ticked.length === 1 ? '' : 's'}`
                    : 'Everything already up to date'}
                </p>
                <p className="text-xs mt-1 opacity-80">
                  Read {syncResult.files_seen} form files
                  {syncResult.newest_file ? ` · newest dated ${syncResult.newest_file}` : ''}
                  {syncResult.already_ticked ? ` · ${syncResult.already_ticked} already ticked` : ''}
                </p>
                {syncResult.newly_ticked.length > 0 && (
                  <p className="text-xs mt-1.5">
                    {syncResult.newly_ticked.map(t => `${t.student} (Form ${t.form})`).join(' · ')}
                  </p>
                )}
                {syncResult.unmatched.length > 0 && (
                  <p className="text-xs mt-1.5 text-amber-800">
                    No student match for: {syncResult.unmatched.join(', ')}
                  </p>
                )}
              </>
            ) : (
              <p>{syncResult.error}</p>
            )}
          </div>
        )}

        {loading ? (
          <div className="flex justify-center py-12"><div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" /></div>
        ) : lists.length === 0 ? (
          <div className="card py-14 text-center text-gray-400">
            <ListChecks size={36} className="mx-auto mb-3 opacity-30" />
            <p className="text-sm font-medium text-gray-500">No checklists yet</p>
            <p className="text-xs mt-1">Create one for Form A returned, retreat payments, or t-shirt sizes</p>
          </div>
        ) : (
          <div className="space-y-2">
            {lists.map(c => {
              const pct = c.total_count ? Math.round((c.done_count / c.total_count) * 100) : 0;
              return (
                <Link key={c.id} href={`/checklists/${c.id}`} className="card p-4 flex items-center gap-4 hover:shadow-el2 transition-shadow">
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900">{c.name}</p>
                    <p className="text-xs text-gray-400 mt-0.5">
                      {c.group_name || 'All students'}
                      {c.description ? ` · ${c.description}` : ''}
                    </p>
                    <div className="mt-2 w-full bg-gray-100 rounded-full h-2">
                      <div className="h-2 rounded-full bg-primary-500 transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-lg font-bold text-primary-700 leading-none">{c.done_count}<span className="text-sm font-normal text-gray-400">/{c.total_count}</span></p>
                    <p className="text-[10px] text-gray-400 mt-1">{pct}% done</p>
                  </div>
                  <ChevronRight size={18} className="text-gray-300 flex-shrink-0" />
                </Link>
              );
            })}
          </div>
        )}
      </div>

      {showAdd && (
        <Modal title="New Checklist" onClose={() => setShowAdd(false)}>
          <form onSubmit={create} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Name<span className="text-red-500">*</span></label>
              <input value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} required autoFocus
                placeholder="e.g. Form A returned" className="field-outlined" />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Applies to</label>
              <select value={form.group_id} onChange={e => setForm(p => ({ ...p, group_id: e.target.value }))} className="field-outlined bg-white">
                <option value="">All students</option>
                {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">Description</label>
              <input value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} className="field-outlined" />
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="btn-outlined flex-1">Cancel</button>
              <button type="submit" disabled={saving} className="btn-filled flex-1">{saving ? 'Creating…' : 'Create'}</button>
            </div>
          </form>
        </Modal>
      )}
    </AppShell>
  );
}
