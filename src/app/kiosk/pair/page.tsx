'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Monitor, KeyRound, CheckCircle, AlertTriangle } from 'lucide-react';
import { APP_NAME } from '@/config';

/**
 * One-time setup for a classroom tablet. After this it stays signed in and
 * only ever reaches the kiosk — not student profiles, reports or settings.
 */
export default function KioskPairPage() {
  const router = useRouter();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      const res = await fetch('/api/kiosk/pair', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: code.trim() }),
      });
      const data = await res.json();
      if (!res.ok) { setError(data.error || 'Could not pair this tablet'); return; }
      setDone(data.name);
      setTimeout(() => router.push('/kiosk'), 1200);
    } catch {
      setError('No connection — check the network and try again.');
    } finally { setBusy(false); }
  }

  return (
    <div className="min-h-screen bg-primary-700 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-el4 p-8">
        {done ? (
          <div className="text-center py-6">
            <CheckCircle size={56} className="text-green-500 mx-auto mb-4" />
            <h1 className="text-2xl font-bold text-gray-900">This tablet is paired</h1>
            <p className="text-gray-500 mt-2">Signed in as <strong>{done}</strong>. Opening the kiosk…</p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 rounded-full bg-primary-100 flex items-center justify-center">
                <Monitor size={24} className="text-primary-600" />
              </div>
              <div>
                <h1 className="text-xl font-bold text-gray-900">Set up this tablet</h1>
                <p className="text-sm text-gray-500">{APP_NAME} check-in kiosk</p>
              </div>
            </div>

            <p className="text-sm text-gray-600 mb-5">
              Enter the pairing code from <strong>Admin → Kiosk Tablets</strong>. You only do this
              once: the tablet then stays signed in, and can only take attendance.
            </p>

            <form onSubmit={submit} className="space-y-4">
              <div>
                <label htmlFor="code" className="block text-sm font-medium text-gray-700 mb-1">Pairing code</label>
                <input
                  id="code" value={code} onChange={e => setCode(e.target.value)} autoFocus required
                  placeholder="3.xxxxxxxxxxxxxxxxxxxx"
                  className="field-outlined font-mono" autoComplete="off" spellCheck={false}
                />
              </div>
              {error && (
                <p className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                  <AlertTriangle size={15} className="flex-shrink-0" /> {error}
                </p>
              )}
              <button type="submit" disabled={busy || !code.trim()} className="btn-filled w-full justify-center">
                {busy
                  ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  : <KeyRound size={16} />}
                Pair this tablet
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
