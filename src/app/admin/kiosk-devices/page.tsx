'use client';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import Modal from '@/components/Modal';
import { toast, confirmDialog } from '@/components/Toast';
import { Monitor, Plus, Copy, Check, Ban, ShieldCheck } from 'lucide-react';

interface Device {
  id: number;
  name: string;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
  created_by_name: string | null;
}

const when = (s: string | null) =>
  s ? new Date(s.replace(' ', 'T') + 'Z').toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : null;

export default function KioskDevicesPage() {
  const [devices, setDevices] = useState<Device[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [newCode, setNewCode] = useState<{ name: string; code: string } | null>(null);
  const [copied, setCopied] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/kiosk-devices');
      setDevices(res.ok ? await res.json() : []);
    } finally { setLoading(false); }
  }
  useEffect(() => { load(); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await fetch('/api/admin/kiosk-devices', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setNewCode({ name, code: data.code });
      setAdding(false); setName(''); setCopied(false);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create the device');
    } finally { setBusy(false); }
  }

  async function revoke(d: Device) {
    const ok = await confirmDialog({
      title: `Sign out "${d.name}"?`,
      message: 'That tablet stops working immediately and will need a new pairing code. '
        + 'Use this if it is lost, stolen, or no longer in the classroom.',
      confirmLabel: 'Sign it out',
      destructive: true,
    });
    if (!ok) return;
    const res = await fetch('/api/admin/kiosk-devices', {
      method: 'DELETE', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: d.id }),
    });
    if (res.ok) { toast.success(`${d.name} signed out`); await load(); }
    else toast.error('Could not sign that tablet out');
  }

  const active = devices.filter(d => !d.revoked_at);
  const revoked = devices.filter(d => d.revoked_at);

  return (
    <AppShell>
      <div className="space-y-5 max-w-3xl">
        <PageHeader
          icon={<Monitor size={22} className="text-gold-400" />}
          title="Kiosk Tablets"
          subtitle="Tablets that stay signed in for check-in, and nothing else"
          actions={
            <button onClick={() => setAdding(true)} className="btn-on-navy-outline text-sm">
              <Plus size={15} /> Add tablet
            </button>
          }
        />

        <div className="card p-4 flex items-start gap-3 text-sm text-gray-600">
          <ShieldCheck size={18} className="text-primary-500 flex-shrink-0 mt-0.5" />
          <p>
            A paired tablet never needs signing in again, so check-in is ready before anyone
            arrives. It can only reach the check-in screen — not student profiles, medical
            information, reports or settings. If a tablet goes missing, sign it out here and it
            stops working at once.
          </p>
        </div>

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-10 h-10 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" />
          </div>
        ) : devices.length === 0 ? (
          <div className="card py-16 text-center">
            <Monitor size={36} className="mx-auto mb-3 text-gray-300" />
            <p className="text-sm font-medium text-gray-600">No tablets paired yet</p>
            <p className="text-xs text-gray-400 mt-1">Add one, then enter its code on the tablet</p>
          </div>
        ) : (
          <div className="card overflow-hidden divide-y divide-gray-100">
            {[...active, ...revoked].map(d => (
              <div key={d.id} className="flex items-center gap-3 px-5 py-3.5">
                <Monitor size={18} className={d.revoked_at ? 'text-gray-300' : 'text-primary-500'} />
                <div className="flex-1 min-w-0">
                  <p className={`font-medium ${d.revoked_at ? 'text-gray-400 line-through' : 'text-gray-900'}`}>
                    {d.name}
                  </p>
                  <p className="text-xs text-gray-400">
                    {d.revoked_at
                      ? `Signed out ${when(d.revoked_at)}`
                      : d.last_used_at ? `Last used ${when(d.last_used_at)}` : 'Not yet paired'}
                    {d.created_by_name && !d.revoked_at && ` · added by ${d.created_by_name}`}
                  </p>
                </div>
                {!d.revoked_at && (
                  <button onClick={() => revoke(d)}
                    className="btn-outlined border-red-200 text-red-600 hover:bg-red-50 text-xs px-3 py-1.5">
                    <Ban size={13} /> Sign out
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {adding && (
        <Modal title="Add a kiosk tablet" onClose={() => setAdding(false)}>
          <form onSubmit={create} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">Where is this tablet?</label>
              <input value={name} onChange={e => setName(e.target.value)} required autoFocus
                placeholder="e.g. Parish hall entrance" className="field-outlined" />
              <p className="text-xs text-gray-400 mt-1">A name you&apos;ll recognise if you ever need to sign it out</p>
            </div>
            <div className="flex gap-3 pt-2">
              <button type="button" onClick={() => setAdding(false)} className="btn-outlined flex-1">Cancel</button>
              <button type="submit" disabled={busy || !name.trim()} className="btn-filled flex-1 justify-center">
                Create pairing code
              </button>
            </div>
          </form>
        </Modal>
      )}

      {newCode && (
        <Modal title="Pairing code" onClose={() => setNewCode(null)}>
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              On the tablet, open <strong>/kiosk/pair</strong> and enter this code. It is shown
              <strong> only now</strong> — if you lose it, delete the tablet and add it again.
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 bg-surface-container rounded-xl px-3 py-3 text-sm font-mono break-all">
                {newCode.code}
              </code>
              <button
                onClick={() => { navigator.clipboard?.writeText(newCode.code); setCopied(true); }}
                className="btn-outlined flex-shrink-0" aria-label="Copy code">
                {copied ? <Check size={15} className="text-green-600" /> : <Copy size={15} />}
              </button>
            </div>
            <p className="text-xs text-gray-500">
              Anyone with this code can pair a tablet, so treat it like a password and don&apos;t email it.
            </p>
            <button onClick={() => setNewCode(null)} className="btn-filled w-full justify-center">Done</button>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
