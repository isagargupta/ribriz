import nodemailer from 'nodemailer';
import { db } from './db.js';

export const APP_URL = (process.env.APP_URL || 'http://localhost:5173').replace(/\/$/, '');
const FROM = process.env.MAIL_FROM || 'Ribriz <no-reply@ribriz.test>';

let transport = null;
if (process.env.SMTP_HOST) {
  transport = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true' || Number(process.env.SMTP_PORT) === 465,
    auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
  });
}
export const emailMode = () => (transport ? 'smtp' : 'log');

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * Render a branded email. All inputs are plain text and get escaped.
 * @param {{heading:string, lines:string[], quote?:string, cta?:{label:string,url:string}, footer?:string}} m
 */
export function render(m) {
  const lines = m.lines || [];
  const html = `<!doctype html><html><body style="margin:0;background:#faf7f2;font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;color:#14243a">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#faf7f2;padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e6dfd4;border-radius:14px">
<tr><td style="padding:22px 28px;border-bottom:1px solid #efe9df"><img src="${APP_URL}/logo.png" alt="Ribriz" height="36" style="display:block;height:36px;width:auto;border:0" /></td></tr>
<tr><td style="padding:28px">
<h1 style="font:600 22px Georgia,serif;margin:0 0 16px">${esc(m.heading)}</h1>
${lines.map((l) => `<p style="margin:0 0 14px;font-size:15px;line-height:1.55">${esc(l)}</p>`).join('')}
${m.quote ? `<div style="margin:4px 0 18px;padding:14px 16px;background:#f3ece1;border-radius:10px;font-size:14px;line-height:1.5;white-space:pre-wrap">${esc(m.quote)}</div>` : ''}
${m.cta ? `<p style="margin:22px 0 6px"><a href="${esc(m.cta.url)}" style="display:inline-block;background:#c4552f;color:#fff;text-decoration:none;font-weight:600;padding:12px 20px;border-radius:10px">${esc(m.cta.label)}</a></p>` : ''}
</td></tr>
<tr><td style="padding:18px 28px;border-top:1px solid #efe9df;font-size:12px;color:#6b7788">${esc(m.footer || 'You are receiving this because you have an account with Ribriz. Manage email preferences in your profile.')}</td></tr>
</table></td></tr></table></body></html>`;
  const text = [m.heading, '', ...lines, m.quote ? `\n> ${m.quote.replace(/\n/g, '\n> ')}\n` : '', m.cta ? `${m.cta.label}: ${m.cta.url}` : '', '', '— Ribriz'].join('\n');
  return { html, text };
}

/**
 * Queue an email. Never throws and never blocks the request: delivery happens asynchronously.
 * opts.essential = true bypasses the user's notification opt-out (password resets, receipts).
 * opts.throttleMinutes skips the send if the same kind went to the same address for the same application recently.
 */
export function sendEmail({ to, userId = null, appId = null, kind, subject, essential = false, throttleMinutes = 0, ...content }) {
  try {
    if (!to) return null;
    if (throttleMinutes > 0) {
      const recent = db.prepare(`SELECT 1 FROM emails WHERE to_email = ? AND kind = ? AND COALESCE(application_id,0) = COALESCE(?,0)
        AND status IN ('sent','logged','queued') AND created_at >= datetime('now', ?)`).get(to, kind, appId, `-${throttleMinutes} minutes`);
      if (recent) return null;
    }
    let status = 'queued';
    if (!essential && userId) {
      const u = db.prepare('SELECT email_notifications FROM users WHERE id = ?').get(userId);
      if (u && !u.email_notifications) status = 'skipped';
    }
    const { html, text } = render(content);
    const id = Number(db.prepare('INSERT INTO emails (to_email, user_id, application_id, kind, subject, html, text, status) VALUES (?,?,?,?,?,?,?,?)')
      .run(to, userId, appId, kind, subject, html, text, status).lastInsertRowid);
    if (status === 'queued') setImmediate(() => deliver(id));
    return id;
  } catch (e) {
    console.error('[email] queue failed', e);
    return null;
  }
}

async function deliver(id) {
  const m = db.prepare('SELECT * FROM emails WHERE id = ?').get(id);
  if (!m) return;
  if (!transport) {
    db.prepare("UPDATE emails SET status = 'logged', sent_at = datetime('now') WHERE id = ?").run(id);
    if (process.env.NODE_ENV !== 'test') console.log(`[email:log] → ${m.to_email} | ${m.subject}`);
    return;
  }
  try {
    await transport.sendMail({ from: FROM, to: m.to_email, subject: m.subject, html: m.html, text: m.text });
    db.prepare("UPDATE emails SET status = 'sent', sent_at = datetime('now'), error = NULL WHERE id = ?").run(id);
  } catch (e) {
    console.error('[email] send failed', m.to_email, e.message);
    db.prepare("UPDATE emails SET status = 'failed', error = ? WHERE id = ?").run(String(e.message).slice(0, 500), id);
  }
}

/** Retry a failed email (admin action). */
export function retryEmail(id) {
  db.prepare("UPDATE emails SET status = 'queued', error = NULL WHERE id = ? AND status = 'failed'").run(id);
  setImmediate(() => deliver(id));
}
