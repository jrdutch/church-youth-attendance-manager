import nodemailer from 'nodemailer';
import { createSetupToken } from './db';
import { APP_NAME, APP_PUBLIC_URL } from '@/config';

/**
 * Welcome email for a newly created account. Carries a one-time link to choose
 * a password rather than a password itself, so nothing reusable travels by
 * email and an admin never has to invent or pass along credentials.
 */

export function isEmailConfigured(): boolean {
  return !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

/** Where new users are pointed to learn the app. Override with GUIDE_URL. */
export function guideUrl(): string | null {
  if (process.env.GUIDE_URL) return process.env.GUIDE_URL;
  return APP_PUBLIC_URL ? `${APP_PUBLIC_URL.replace(/\/$/, '')}/guide.html` : null;
}

const ROLE_BLURB: Record<string, string> = {
  catechist: 'As a catechist you can take attendance for your classes, look up your students, and see where they are on the path of discipleship.',
  core_team: 'As part of the core team you can take attendance for Youth Group, look up students, and see where they are on the path of discipleship.',
  admin: 'As an administrator you have full access, including registrations, reports, and settings.',
};

export async function sendWelcomeEmail(user: { id: number; name: string; email: string; role: string }): Promise<void> {
  if (!isEmailConfigured()) throw new Error('Email is not configured');
  if (!APP_PUBLIC_URL) throw new Error('NEXT_PUBLIC_APP_URL is not set — the email would have no sign-in link');

  const { token, expiresAt } = createSetupToken(user.id);
  const base = APP_PUBLIC_URL.replace(/\/$/, '');
  const setupLink = `${base}/setup/${token}`;
  const guide = guideUrl();
  const firstName = user.name.split(' ')[0] || user.name;
  const expires = new Date(expiresAt).toLocaleDateString([], { month: 'long', day: 'numeric' });
  const blurb = ROLE_BLURB[user.role] || '';

  const html = `
  <div style="font-family:system-ui,sans-serif;max-width:560px;margin:0 auto;color:#1f2937">
    <div style="background:#042f40;color:white;padding:24px;border-radius:12px 12px 0 0">
      <h1 style="margin:0;font-size:22px">Welcome to ${APP_NAME}</h1>
      <p style="margin:6px 0 0;font-size:13px;color:#fbdd78">Our Lady Queen of Peace &middot; Faith Formation</p>
    </div>
    <div style="border:1px solid #e5e7eb;border-top:none;border-radius:0 0 12px 12px;padding:24px">
      <p style="margin:0 0 14px">Hi ${firstName},</p>
      <p style="margin:0 0 14px">
        An account has been created for you in ${APP_NAME}, the app we use to take attendance
        and keep track of our students. ${blurb}
      </p>

      <p style="margin:0 0 8px"><strong>First, choose your password:</strong></p>
      <p style="margin:0 0 8px">
        <a href="${setupLink}"
           style="display:inline-block;background:#337da8;color:white;text-decoration:none;
                  padding:12px 22px;border-radius:999px;font-weight:600;font-size:15px">
          Set My Password
        </a>
      </p>
      <p style="margin:0 0 20px;font-size:12px;color:#6b7280">
        This link works once and expires on ${expires}. If it stops working, ask
        the parish office to send you a new one.
      </p>

      <p style="margin:0 0 14px">
        After that you can sign in any time at
        <a href="${base}" style="color:#337da8">${base.replace(/^https?:\/\//, '')}</a>
        with your email address, <strong>${user.email}</strong>.
      </p>

      ${guide ? `
      <div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:10px;padding:16px;margin:20px 0">
        <p style="margin:0 0 6px;font-weight:600">New to the app?</p>
        <p style="margin:0 0 10px;font-size:14px;color:#4b5563">
          The guide walks through signing in, taking attendance, and what to do if you're subbing,
          with a section for Youth Group nights. It takes about five minutes to read.
        </p>
        <a href="${guide}" style="color:#337da8;font-weight:600;text-decoration:none">Read the guide &rarr;</a>
      </div>` : ''}

      <p style="margin:20px 0 0;font-size:13px;color:#4b5563">
        Anything at all, just reply to this email or find me before class.
      </p>
      <p style="margin:14px 0 0;font-size:13px;color:#4b5563">Josh Dutchover<br>Director of Religious Education</p>

      <p style="margin:22px 0 0;font-size:12px;color:#9ca3af;border-top:1px solid #e5e7eb;padding-top:14px">
        Student and family information in ${APP_NAME} is confidential — please don't share it outside our ministry.
      </p>
    </div>
  </div>`;

  const text = `Hi ${firstName},

An account has been created for you in ${APP_NAME}, the app we use to take attendance
and keep track of our students.

First, choose your password:
${setupLink}

This link works once and expires on ${expires}.

After that you can sign in any time at ${base} with your email address, ${user.email}.
${guide ? `\nNew to the app? The guide walks through signing in, taking attendance, what to do\nif you're subbing, and a section on Youth Group nights:\n${guide}\n` : ''}
Anything at all, just reply to this email or find me before class.

Josh Dutchover
Director of Religious Education

Student and family information is confidential — please don't share it outside our ministry.
`;

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });

  await transporter.sendMail({
    from: process.env.SMTP_FROM || process.env.SMTP_USER,
    to: user.email,
    subject: `Welcome to ${APP_NAME} — set your password`,
    html,
    text,
  });
}
