import nodemailer from 'nodemailer';
import {
  getWeeklySummaryData, getSetting, setSetting,
  getGroupSummaryData, getSummaryRecipients,
  type GroupSummaryData, type SummaryRecipient,
} from './db';
import { APP_NAME, APP_PUBLIC_URL } from '@/config';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
// The scheduled tick runs once a day, so a strict 7-day gate would sit a
// fraction of a second short and push the send to the following day, walking
// the summary forward through the week. Opening the gate half a day early
// keeps it landing on the same weekday.
const SUMMARY_GATE_MS = WEEK_MS - 12 * 60 * 60 * 1000;

export function isEmailConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SUMMARY_EMAIL_TO);
}

export function getSummaryStatus() {
  return {
    configured: isEmailConfigured(),
    to: process.env.SUMMARY_EMAIL_TO || null,
    last_sent: getSetting('weekly_summary_last_sent'),
  };
}

function buildHtml(): { html: string; text: string } {
  const data = getWeeklySummaryData();
  const totalCheckins = data.attendance.reduce((a, b) => a + b.count, 0);

  const rows = (items: string[]) =>
    items.length === 0 ? '<p style="color:#9ca3af;margin:4px 0">None</p>'
    : `<ul style="margin:4px 0;padding-left:18px">${items.map(i => `<li style="margin:2px 0">${i}</li>`).join('')}</ul>`;

  const html = `
  <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">
    <div style="background:#042f40;color:white;padding:20px 24px;border-radius:12px 12px 0 0">
      <h1 style="margin:0;font-size:20px">Weekly Summary</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#fbdd78">${APP_NAME}</p>
      <p style="margin:4px 0 0;opacity:.8;font-size:13px">${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}</p>
    </div>
    <div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:20px 24px">

      <h2 style="font-size:15px;margin:0 0 6px">📋 Attendance this week</h2>
      ${data.attendance.length === 0
        ? '<p style="color:#9ca3af;margin:4px 0">No sessions this week</p>'
        : `<p style="margin:4px 0"><strong>${totalCheckins}</strong> total check-ins across ${data.attendance.length} day${data.attendance.length !== 1 ? 's' : ''}:</p>` +
          rows(data.attendance.map(a => `${new Date(a.date + 'T00:00:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} — ${a.count} students`))}

      <h2 style="font-size:15px;margin:18px 0 6px">🎉 New students</h2>
      ${rows(data.newStudents.map(s => `${s.first_name} ${s.last_name}`))}

      <h2 style="font-size:15px;margin:18px 0 6px">👋 New guests</h2>
      ${rows(data.newGuests.map(g => `${g.first_name} ${g.last_name} (${g.visit_count} visit${g.visit_count !== 1 ? 's' : ''})`))}

      <h2 style="font-size:15px;margin:18px 0 6px">🎂 Birthdays in the next 7 days</h2>
      ${rows(data.birthdays.map(b => `${b.first_name} ${b.last_name} — ${new Date(b.date_of_birth + 'T00:00:00').toLocaleDateString([], { month: 'long', day: 'numeric' })}`))}

      <h2 style="font-size:15px;margin:18px 0 6px">✝ Sacramental prep — attendance concerns</h2>
      ${rows(data.prepAlerts.map(p => `<strong>${p.first_name} ${p.last_name}</strong> (${p.sacrament_prep}) — attended ${p.attended} of ${p.sessions} classes, missed ${p.missed_pct}%${p.contact_phone ? ` · ${p.contact_name || 'family'}: ${p.contact_phone}` : ''}`))}

      <h2 style="font-size:15px;margin:18px 0 6px">💛 Worth a check-in call (absent 3+ weeks)</h2>
      ${rows(data.absent.slice(0, 10).map(a => `${a.first_name} ${a.last_name} — last here ${new Date(a.last_seen + 'T00:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' })}${a.contact_phone ? ` · ${a.contact_name || 'family'}: ${a.contact_phone}` : ''}`))}

      <p style="margin:22px 0 0;font-size:12px;color:#9ca3af">
        Sent automatically by ${APP_NAME}${APP_PUBLIC_URL ? ` · <a href="${APP_PUBLIC_URL}" style="color:#337da8">Open the app</a>` : ''}
      </p>
    </div>
  </div>`;

  const text = `${APP_NAME} — Weekly Summary\n\n` +
    `Check-ins this week: ${totalCheckins}\n` +
    `New students: ${data.newStudents.map(s => `${s.first_name} ${s.last_name}`).join(', ') || 'none'}\n` +
    `New guests: ${data.newGuests.map(g => `${g.first_name} ${g.last_name}`).join(', ') || 'none'}\n` +
    `Birthdays next 7 days: ${data.birthdays.map(b => `${b.first_name} ${b.last_name}`).join(', ') || 'none'}\n` +
    `Prep attendance concerns: ${data.prepAlerts.map(p => `${p.first_name} ${p.last_name} (${p.sacrament_prep}, missed ${p.missed_pct}%)`).join(', ') || 'none'}\n` +
    `Absent 3+ weeks: ${data.absent.map(a => `${a.first_name} ${a.last_name}`).join(', ') || 'none'}\n`;

  return { html, text };
}

function makeTransport() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
}

// ── Catechist / core team weekly recap ──────────────────────────────
// Deliberately narrower than the DRE summary above: a person's own groups
// only, and no sacramental-prep flags — those stay with the DRE and clergy.

const ROLE_SUMMARIES = {
  catechist: { label: 'Catechist', weekday: 3, setting: 'catechist_summary_last_sent' },   // Wednesday
  core_team: { label: 'Core Team', weekday: 1, setting: 'core_team_summary_last_sent' },   // Monday
} as const;

export type SummaryRole = keyof typeof ROLE_SUMMARIES;

function buildGroupEmail(recipient: SummaryRecipient, data: GroupSummaryData): { html: string; text: string } {
  const total = data.attendance.reduce((a, b) => a + b.count, 0);
  const firstName = recipient.name.split(' ')[0] || recipient.name;
  const dayLabel = (d: string) =>
    new Date(d + 'T00:00:00').toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });

  const rows = (items: string[]) =>
    items.length === 0
      ? '<p style="color:#9ca3af;margin:4px 0">None this week</p>'
      : `<ul style="margin:4px 0;padding-left:18px">${items.map(i => `<li style="margin:3px 0">${i}</li>`).join('')}</ul>`;

  const html = `
  <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">
    <div style="background:#042f40;color:white;padding:20px 24px;border-radius:12px 12px 0 0">
      <h1 style="margin:0;font-size:20px">Your Week</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#fbdd78">${data.groupNames.join(' · ') || 'No groups assigned'}</p>
      <p style="margin:4px 0 0;opacity:.8;font-size:13px">${new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' })}</p>
    </div>
    <div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:20px 24px">
      <p style="margin:0 0 16px">Good morning ${firstName},</p>

      <h2 style="font-size:15px;margin:0 0 6px">📋 Attendance this week</h2>
      ${data.attendance.length === 0
        ? '<p style="color:#9ca3af;margin:4px 0">No sessions this week</p>'
        : `<p style="margin:4px 0"><strong>${total}</strong> check-in${total !== 1 ? 's' : ''} across ${data.attendance.length} session${data.attendance.length !== 1 ? 's' : ''}:</p>`
          + rows(data.attendance.map(a => `${dayLabel(a.date)} — ${a.count} student${a.count !== 1 ? 's' : ''}`))}

      <h2 style="font-size:15px;margin:18px 0 6px">💛 Haven't seen in 3+ weeks</h2>
      ${data.absent.length === 0
        ? '<p style="color:#9ca3af;margin:4px 0">Nobody — everyone has been in recently.</p>'
        : `<p style="margin:4px 0;font-size:13px;color:#6b7280">A note or a call from you goes a long way here.</p>`
          + rows(data.absent.map(a =>
              `<strong>${a.first_name} ${a.last_name}</strong> — last here ${dayLabel(a.last_seen)}`
              + (a.contact_phone ? ` · ${a.contact_name || 'family'}: ${a.contact_phone}` : '')))}

      <h2 style="font-size:15px;margin:18px 0 6px">🎉 New students</h2>
      ${rows(data.newStudents.map(s => `${s.first_name} ${s.last_name}${s.group_name ? ` — ${s.group_name}` : ''}`))}

      <h2 style="font-size:15px;margin:18px 0 6px">🎂 Birthdays in the next 7 days</h2>
      ${rows(data.birthdays.map(b =>
        `${b.first_name} ${b.last_name} — ${new Date(b.date_of_birth + 'T00:00:00').toLocaleDateString([], { month: 'long', day: 'numeric' })}`))}

      <p style="margin:22px 0 0;font-size:12px;color:#9ca3af">
        Sent automatically by ${APP_NAME}${APP_PUBLIC_URL ? ` · <a href="${APP_PUBLIC_URL}" style="color:#337da8">Open the app</a>` : ''}<br>
        Please keep student and family details confidential.
      </p>
    </div>
  </div>`;

  const text = `Your Week — ${data.groupNames.join(', ') || 'No groups assigned'}\n\n`
    + `Good morning ${firstName},\n\n`
    + `Attendance this week: ${total} check-ins across ${data.attendance.length} sessions\n`
    + `Haven't seen in 3+ weeks: ${data.absent.map(a => `${a.first_name} ${a.last_name}`).join(', ') || 'none'}\n`
    + `New students: ${data.newStudents.map(s => `${s.first_name} ${s.last_name}`).join(', ') || 'none'}\n`
    + `Birthdays next 7 days: ${data.birthdays.map(b => `${b.first_name} ${b.last_name}`).join(', ') || 'none'}\n\n`
    + `Please keep student and family details confidential.\n`;

  return { html, text };
}

/** Send the recap to every eligible person in `role`. Returns how many went out. */
export async function sendRoleSummaries(role: SummaryRole): Promise<{ sent: number; skipped: number; errors: string[] }> {
  if (!isEmailConfigured()) throw new Error('Email is not configured');
  const cfg = ROLE_SUMMARIES[role];
  const recipients = getSummaryRecipients(role);
  const transporter = makeTransport();
  const errors: string[] = [];
  let sent = 0, skipped = 0;

  for (const r of recipients) {
    const data = getGroupSummaryData(r.groupIds, r.includeContacts);
    // Nothing happened in their groups at all — don't send an empty email.
    if (!data.attendance.length && !data.absent.length && !data.newStudents.length && !data.birthdays.length) {
      skipped++;
      continue;
    }
    const { html, text } = buildGroupEmail(r, data);
    try {
      await transporter.sendMail({
        from: process.env.SMTP_FROM || process.env.SMTP_USER,
        to: r.email,
        subject: `${cfg.label} Weekly Recap — ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}`,
        html, text,
      });
      sent++;
    } catch (err) {
      errors.push(`${r.email}: ${err instanceof Error ? err.message : 'send failed'}`);
    }
  }

  setSetting(cfg.setting, new Date().toISOString());
  return { sent, skipped, errors };
}

/**
 * Send a role's recap if today is its weekday and it hasn't already gone out.
 * Pinned to the weekday rather than a rolling interval, so catechists always
 * get Wednesday and core team always get Monday.
 */
export async function maybeSendRoleSummary(role: SummaryRole): Promise<void> {
  try {
    if (!isEmailConfigured()) return;
    const cfg = ROLE_SUMMARIES[role];
    if (new Date().getDay() !== cfg.weekday) return;
    const last = getSetting(cfg.setting);
    // 6 days, so a same-week rerun is blocked but next week's always passes.
    if (last && Date.now() - new Date(last).getTime() < 6 * 24 * 60 * 60 * 1000) return;
    const res = await sendRoleSummaries(role);
    console.log(`${cfg.label} recap: ${res.sent} sent, ${res.skipped} skipped`, res.errors);
  } catch (err) {
    console.error(`${role} recap failed:`, err);
  }
}

export async function sendWeeklySummary(): Promise<void> {
  if (!isEmailConfigured()) throw new Error('Email is not configured');

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  const { html, text } = buildHtml();
  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: process.env.SUMMARY_EMAIL_TO,
    subject: `${APP_NAME} Weekly Summary — ${new Date().toLocaleDateString([], { month: 'short', day: 'numeric' })}`,
    html,
    text,
  });

  setSetting('weekly_summary_last_sent', new Date().toISOString());
}

/**
 * Send the weekly summary if email is configured and roughly a week has passed.
 * Driven by the daily `church.cron` tick (POST /api/cron/run), so it goes out
 * on schedule whether or not anyone signs in. Also still called on sign-in as
 * a belt-and-braces fallback — the gate above makes repeat calls harmless.
 */
export async function maybeSendWeeklySummary(): Promise<void> {
  try {
    if (!isEmailConfigured()) return;
    const last = getSetting('weekly_summary_last_sent');
    if (last && Date.now() - new Date(last).getTime() < SUMMARY_GATE_MS) return;
    await sendWeeklySummary();
    console.log('Weekly summary email sent.');
  } catch (err) {
    console.error('Weekly summary failed:', err);
  }
}
