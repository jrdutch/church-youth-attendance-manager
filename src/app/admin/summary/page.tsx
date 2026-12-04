'use client';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PageHeader from '@/components/PageHeader';
import { toast } from '@/components/Toast';
import { Mail, Send, CheckCircle, AlertTriangle, CalendarCheck, Cake, UserPlus, HeartHandshake, Users } from 'lucide-react';

interface Status {
  configured: boolean;
  to: string | null;
  last_sent: string | null;
}
interface Team { day: string; recipients: string[]; }
interface Teams { catechist: Team; core_team: Team; }
interface Preview {
  attendance: { date: string; count: number }[];
  newStudents: { first_name: string; last_name: string }[];
  newGuests: { first_name: string; last_name: string; visit_count: number }[];
  birthdays: { first_name: string; last_name: string; date_of_birth: string }[];
  absent: { first_name: string; last_name: string; last_seen: string }[];
}

export default function SummaryPage() {
  const [status, setStatus] = useState<Status | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [teams, setTeams] = useState<Teams | null>(null);
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [sendingRole, setSendingRole] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/summary');
      const data = await res.json();
      setStatus(data.status);
      setPreview(data.preview);
      setTeams(data.teams);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function sendNow() {
    setSending(true);
    try {
      const res = await fetch('/api/admin/summary', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success('Summary email sent!');
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Send failed');
    } finally {
      setSending(false);
    }
  }

  async function sendTeam(role: 'catechist' | 'core_team') {
    setSendingRole(role);
    try {
      const res = await fetch('/api/admin/summary', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      toast.success(
        data.sent === 0
          ? 'Nobody had anything to report this week — no emails sent.'
          : `Sent to ${data.sent} ${data.sent === 1 ? 'person' : 'people'}${data.skipped ? `, ${data.skipped} skipped (nothing to report)` : ''}.`
      );
      if (data.errors?.length) toast.error(data.errors[0]);
      await load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Send failed');
    } finally {
      setSendingRole(null);
    }
  }

  const totalCheckins = preview?.attendance.reduce((a, b) => a + b.count, 0) ?? 0;

  return (
    <AppShell>
      <div className="max-w-2xl space-y-5">
        <PageHeader
          icon={<Mail size={22} className="text-gold-400" />}
          title="Weekly Email Summary"
          subtitle="A digest of attendance, new faces, birthdays, and follow-ups — sent automatically once a week"
        />

        {loading ? (
          <div className="flex justify-center py-12">
            <div className="w-10 h-10 rounded-full border-4 border-primary-100 border-t-primary-500 animate-spin" />
          </div>
        ) : (
          <>
            {/* Status */}
            {status?.configured ? (
              <div className="card p-5 bg-green-50 border border-green-200 flex items-center gap-4">
                <CheckCircle size={24} className="text-green-600 flex-shrink-0" />
                <div className="flex-1">
                  <p className="font-semibold text-gray-900">Email is set up</p>
                  <p className="text-sm text-gray-600">
                    Sends to <strong>{status.to}</strong>
                    {status.last_sent
                      ? ` · last sent ${new Date(status.last_sent).toLocaleDateString([], { month: 'short', day: 'numeric' })}`
                      : ' · nothing sent yet'}
                  </p>
                  <p className="text-xs text-gray-400 mt-0.5">
                    Sends automatically once a week at 7:10 AM — no sign-in needed
                  </p>
                </div>
                <button onClick={sendNow} disabled={sending} className="btn-filled flex-shrink-0 text-sm">
                  {sending
                    ? <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    : <Send size={15} />}
                  Send Now
                </button>
              </div>
            ) : (
              <div className="card p-5 bg-amber-50 border border-amber-200">
                <div className="flex items-start gap-3">
                  <AlertTriangle size={20} className="text-amber-600 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-gray-700 space-y-2">
                    <p className="font-semibold text-gray-900">Email isn&apos;t set up yet</p>
                    <p>To turn this on, add these lines to the <code className="bg-amber-100 px-1 rounded">.env.local</code> file
                       in the church-attendance folder, then restart the app:</p>
                    <pre className="bg-white border border-amber-200 rounded-lg p-3 text-xs overflow-x-auto">{`SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=you@yourchurch.org
SMTP_PASS=your-app-password
SUMMARY_EMAIL_TO=you@yourchurch.org`}</pre>
                    <p className="text-xs text-gray-500">
                      For Gmail / Google Workspace, create an &ldquo;App Password&rdquo; at{' '}
                      <span className="font-mono">myaccount.google.com → Security → App passwords</span>{' '}
                      (requires 2-step verification). Use that as SMTP_PASS — not your regular password.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Team recaps — scoped to each person's own groups */}
            {status?.configured && teams && (
              <div className="card p-5">
                <div className="flex items-start gap-3 mb-1">
                  <Users size={20} className="text-primary-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-gray-900">Team recaps</p>
                    <p className="text-sm text-gray-500">
                      A shorter weekly email for catechists and core team — attendance, students absent
                      3+ weeks, new students and birthdays, limited to their own groups. Sacramental prep
                      concerns are not included.
                    </p>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2 mt-4">
                  {([
                    ['catechist', 'Catechists', teams.catechist],
                    ['core_team', 'Core Team', teams.core_team],
                  ] as const).map(([role, label, team]) => (
                    <div key={role} className="rounded-xl border border-gray-200 p-4 flex flex-col gap-3">
                      <div>
                        <p className="font-medium text-gray-900">{label}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{team.day} mornings, 7:10 AM</p>
                      </div>
                      <div className="flex-1">
                        {team.recipients.length === 0 ? (
                          <p className="text-sm text-amber-700 bg-amber-50 rounded-lg px-3 py-2">
                            No one yet — needs an active account with the {label.toLowerCase()} role
                            and at least one group assigned.
                          </p>
                        ) : (
                          <p className="text-sm text-gray-600">
                            <strong>{team.recipients.length}</strong> recipient{team.recipients.length !== 1 ? 's' : ''}:{' '}
                            {team.recipients.join(', ')}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => sendTeam(role)}
                        disabled={sendingRole !== null || team.recipients.length === 0}
                        className="btn-outlined text-sm w-full justify-center disabled:opacity-40"
                      >
                        {sendingRole === role
                          ? <div className="w-4 h-4 border-2 border-primary-500 border-t-transparent rounded-full animate-spin" />
                          : <Send size={15} />}
                        Send Now
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview of what would be sent */}
            {preview && (
              <div className="card overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                  <h2 className="font-semibold text-gray-900 text-sm">This Week&apos;s Digest Preview</h2>
                </div>
                <div className="divide-y divide-gray-50 text-sm">
                  <div className="px-5 py-3.5 flex items-center gap-3">
                    <CalendarCheck size={16} className="text-primary-500 flex-shrink-0" />
                    <span className="flex-1 text-gray-700">Attendance</span>
                    <span className="font-semibold text-gray-900">
                      {totalCheckins} check-in{totalCheckins !== 1 ? 's' : ''} · {preview.attendance.length} session{preview.attendance.length !== 1 ? 's' : ''}
                    </span>
                  </div>
                  <div className="px-5 py-3.5 flex items-center gap-3">
                    <UserPlus size={16} className="text-teal-500 flex-shrink-0" />
                    <span className="flex-1 text-gray-700">New students &amp; guests</span>
                    <span className="font-semibold text-gray-900">
                      {preview.newStudents.length + preview.newGuests.length}
                    </span>
                  </div>
                  <div className="px-5 py-3.5 flex items-center gap-3">
                    <Cake size={16} className="text-pink-500 flex-shrink-0" />
                    <span className="flex-1 text-gray-700">Birthdays in the next 7 days</span>
                    <span className="font-semibold text-gray-900">{preview.birthdays.length}</span>
                  </div>
                  <div className="px-5 py-3.5 flex items-center gap-3">
                    <HeartHandshake size={16} className="text-rose-500 flex-shrink-0" />
                    <span className="flex-1 text-gray-700">Absent 3+ weeks (follow-up list)</span>
                    <span className="font-semibold text-gray-900">{preview.absent.length}</span>
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
