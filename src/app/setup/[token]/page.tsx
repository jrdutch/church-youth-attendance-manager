'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { KeyRound, CheckCircle, AlertTriangle, Eye, EyeOff } from 'lucide-react';

export default function SetupPage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();

  const [who, setWho] = useState<{ name: string; email: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    fetch(`/api/auth/setup?token=${encodeURIComponent(token)}`)
      .then(async res => {
        const data = await res.json();
        if (!res.ok) setLoadError(data.error);
        else setWho(data);
      })
      .catch(() => setLoadError('Could not reach the server. Please try again.'))
      .finally(() => setLoading(false));
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirm) {
      setError('The two passwords do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setDone(true);
      setTimeout(() => router.push('/'), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-primary-700 text-white rounded-t-2xl px-6 py-6 border-b-4 border-brand-gold">
          <h1 className="text-xl font-semibold">Welcome to Faith Formation Hub</h1>
          <p className="text-sm opacity-80 mt-1">Our Lady Queen of Peace</p>
        </div>

        <div className="bg-white rounded-b-2xl shadow-el2 px-6 py-6">
          {loading ? (
            <div className="flex justify-center py-8">
              <div className="w-8 h-8 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" />
            </div>
          ) : loadError ? (
            <div className="text-center py-4">
              <AlertTriangle size={36} className="text-amber-500 mx-auto mb-3" />
              <p className="font-semibold text-gray-900">{loadError}</p>
              <p className="text-sm text-gray-500 mt-2">
                Ask the parish office to send you a new welcome email and you can try again.
              </p>
            </div>
          ) : done ? (
            <div className="text-center py-4">
              <CheckCircle size={36} className="text-green-500 mx-auto mb-3" />
              <p className="font-semibold text-gray-900">Your password is set</p>
              <p className="text-sm text-gray-500 mt-2">Taking you to the sign-in page…</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div>
                <p className="text-gray-900 font-medium">Hi {who?.name.split(' ')[0]},</p>
                <p className="text-sm text-gray-500 mt-1">
                  Choose a password for <strong>{who?.email}</strong>. You&apos;ll use it every time you sign in.
                </p>
              </div>

              <div>
                <label htmlFor="pw" className="block text-sm font-medium text-gray-700 mb-1">New password</label>
                <div className="relative">
                  <input
                    id="pw" type={show ? 'text' : 'password'} value={password} autoFocus
                    onChange={e => setPassword(e.target.value)} required autoComplete="new-password"
                    className="input w-full pr-10"
                  />
                  <button
                    type="button" onClick={() => setShow(s => !s)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    aria-label={show ? 'Hide password' : 'Show password'}
                  >
                    {show ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </div>

              <div>
                <label htmlFor="pw2" className="block text-sm font-medium text-gray-700 mb-1">Type it again</label>
                <input
                  id="pw2" type={show ? 'text' : 'password'} value={confirm}
                  onChange={e => setConfirm(e.target.value)} required autoComplete="new-password"
                  className="input w-full"
                />
              </div>

              {error && (
                <p className="text-sm text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
              )}

              <button type="submit" disabled={saving} className="btn-filled w-full justify-center">
                {saving
                  ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  : <KeyRound size={16} />}
                Set My Password
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
