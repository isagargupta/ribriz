// Business-event notifications. Each function is fire-and-forget.
import { db } from './db.js';
import { sendEmail, APP_URL } from './email.js';
import { statusLabel } from './util.js';

const first = (name) => String(name || '').split(' ')[0] || 'there';
const clientUrl = (appId) => `${APP_URL}/dashboard/applications/${appId}`;
const adminUrl = (appId) => `${APP_URL}/workspace/cases/${appId}`;

function appInfo(appId) {
  return db.prepare(`SELECT a.id, a.ref, a.user_id, a.assigned_to, p.name program, u.name client_name, u.email client_email,
      m.email manager_email, m.id manager_id
    FROM applications a JOIN programs p ON p.id = a.program_id JOIN users u ON u.id = a.user_id
    LEFT JOIN users m ON m.id = a.assigned_to WHERE a.id = ?`).get(appId);
}

/** Staff recipients for a case: the assigned manager, else the team inbox, else every admin. */
function staffFor(a) {
  if (a?.manager_email) return [{ email: a.manager_email, id: a.manager_id }];
  return teamInbox();
}
function teamInbox() {
  if (process.env.ADMIN_NOTIFY_EMAIL) return process.env.ADMIN_NOTIFY_EMAIL.split(',').map((e) => ({ email: e.trim(), id: null }));
  return db.prepare("SELECT id, email FROM users WHERE role = 'admin'").all();
}
const toStaff = (a, msg) => staffFor(a).forEach((s) => sendEmail({ ...msg, to: s.email, userId: s.id, appId: a?.id ?? null }));
const toClient = (a, msg) => sendEmail({ ...msg, to: a.client_email, userId: a.user_id, appId: a.id });

export const notify = {
  welcome(user) {
    sendEmail({
      to: user.email, userId: user.id, kind: 'welcome', subject: 'Welcome to Ribriz',
      heading: `Welcome, ${first(user.name)}!`,
      lines: ['Your account is ready. From your dashboard you can start an application, upload documents securely and message your case manager.', 'Not sure which visa fits? The free eligibility check takes about three minutes.'],
      cta: { label: 'Go to my dashboard', url: `${APP_URL}/dashboard` },
    });
  },

  passwordReset(user, url) {
    sendEmail({
      to: user.email, userId: user.id, kind: 'password_reset', essential: true, subject: 'Reset your Ribriz password',
      heading: 'Reset your password',
      lines: [`Hi ${first(user.name)}, we received a request to reset your password. The link below is valid for 1 hour and can be used once.`, 'If you didn’t ask for this, you can ignore this email — your password won’t change.'],
      cta: { label: 'Choose a new password', url },
      footer: 'This is a security email sent to the account holder.',
    });
  },

  newApplication(appId) {
    const a = appInfo(appId);
    if (!a) return;
    toClient(a, {
      kind: 'application_created', subject: `Your ${a.program} application (${a.ref})`,
      heading: 'Your application is open',
      lines: [`Hi ${first(a.client_name)}, thanks for choosing Ribriz. Your ${a.program} application is open with reference ${a.ref}.`, 'Next step: start uploading the documents on your personalised checklist. Your case manager will review your eligibility and be in touch shortly.'],
      cta: { label: 'Open my checklist', url: clientUrl(a.id) },
    });
    toStaff(a, {
      kind: 'staff_new_application', subject: `New application: ${a.client_name} — ${a.program}`,
      heading: 'New application', lines: [`${a.client_name} (${a.client_email}) opened ${a.ref} for ${a.program}.`],
      cta: { label: 'Open case', url: adminUrl(a.id) },
    });
  },

  message(appId, sender, body) {
    const a = appInfo(appId);
    if (!a) return;
    if (sender.role === 'admin' || sender.role === 'staff') {
      toClient(a, {
        kind: 'message_to_client', throttleMinutes: 10, subject: `New message about your application (${a.ref})`,
        heading: `${first(sender.name)} sent you a message`, lines: [`Your case manager wrote about your ${a.program} application:`],
        quote: body.slice(0, 1500), cta: { label: 'Reply in your portal', url: `${clientUrl(a.id)}?tab=messages` },
      });
    } else {
      toStaff(a, {
        kind: 'message_to_staff', throttleMinutes: 10, subject: `Message from ${a.client_name} (${a.ref})`,
        heading: `${a.client_name} sent a message`, lines: [`About ${a.program}:`],
        quote: body.slice(0, 1500), cta: { label: 'Reply', url: `${adminUrl(a.id)}?tab=messages` },
      });
    }
  },

  documentUploaded(appId, doc) {
    const a = appInfo(appId);
    if (!a) return;
    toStaff(a, {
      kind: 'staff_doc_uploaded', throttleMinutes: 30, subject: `Documents to review — ${a.client_name} (${a.ref})`,
      heading: 'New documents to review', lines: [`${a.client_name} uploaded “${doc.label}” for ${a.program}. More uploads in the next 30 minutes won’t trigger another email.`],
      cta: { label: 'Review documents', url: adminUrl(a.id) },
    });
  },

  documentReviewed(appId, doc, status, note) {
    const a = appInfo(appId);
    if (!a) return;
    if (status === 'rejected') {
      toClient(a, {
        kind: 'doc_rejected', subject: `Action needed: ${doc.label}`,
        heading: 'A document needs changes', lines: [`Hi ${first(a.client_name)}, your case manager reviewed “${doc.label}” and needs an updated version:`],
        quote: note || '', cta: { label: 'Upload a new version', url: clientUrl(a.id) },
      });
    } else if (status === 'approved') {
      toClient(a, {
        kind: 'doc_approved', throttleMinutes: 60, subject: `Documents approved (${a.ref})`,
        heading: 'Good news — documents approved', lines: [`“${doc.label}” has been approved. Check your checklist to see what’s still outstanding.`],
        cta: { label: 'View my checklist', url: clientUrl(a.id) },
      });
    }
  },

  statusChanged(appId, status, note) {
    const a = appInfo(appId);
    if (!a) return;
    const extra = {
      filed: 'Your application has been submitted to the authorities. We’ll share any appointment details or requests as soon as we receive them.',
      approved: 'Congratulations! Your case manager will send next steps for collecting your visa or residence card.',
      rejected: 'We’re sorry. Your case manager will contact you about appeal or reapplication options.',
    }[status];
    toClient(a, {
      kind: 'status_changed', subject: `Update on your application: ${statusLabel(status)}`,
      heading: `Your application is now: ${statusLabel(status)}`,
      lines: [`Hi ${first(a.client_name)}, your ${a.program} application (${a.ref}) has moved to “${statusLabel(status)}”.`, ...(extra ? [extra] : [])],
      quote: note || undefined, cta: { label: 'View application', url: clientUrl(a.id) },
    });
  },


  newLead(lead) {
    sendEmail({
      to: lead.email, kind: 'lead_autoreply', essential: true, subject: 'We received your message — Ribriz',
      heading: `Thanks, ${first(lead.name)}`,
      lines: ['Your message is with our team and a visa specialist will reply within one business day.', 'In the meantime, you can compare programs or take the free eligibility check.'],
      quote: lead.message, cta: { label: 'Take the eligibility check', url: `${APP_URL}/assessment` },
      footer: 'You received this because you contacted Ribriz.',
    });
    teamInbox().forEach((s) => sendEmail({
      to: s.email, userId: s.id, kind: 'staff_new_lead',
      subject: `${lead.source === 'consultation' ? 'Paid review request' : 'New enquiry'}: ${lead.name}`,
      heading: lead.source === 'consultation' ? 'New paid review request' : 'New enquiry',
      lines: [`${lead.name} <${lead.email}>${lead.nationality ? ` · ${lead.nationality}` : ''}${lead.interest ? ` · interested in ${lead.interest}` : ''}`],
      quote: lead.message, cta: { label: 'Open leads', url: `${APP_URL}/workspace/leads?view=unclaimed` },
    }));
  },

  staffInvite(user, url, by) {
    sendEmail({
      to: user.email, userId: user.id, kind: 'staff_invite', essential: true, subject: `${first(by.name)} invited you to the Ribriz workspace`,
      heading: `Welcome to the team, ${first(user.name)}`,
      lines: [`${by.name} created a Ribriz workspace account for you. Choose a password to sign in — the link is valid for 7 days and can be used once.`, 'In the workspace you’ll find your cases, tasks and leads.'],
      cta: { label: 'Set my password', url },
      footer: 'If you weren’t expecting this, you can ignore this email.',
    });
  },

  caseAssigned(appId, to, by) {
    const a = appInfo(appId);
    if (!a) return;
    sendEmail({
      to: to.email, userId: to.id, appId: a.id, kind: 'staff_case_assigned', subject: `Case assigned to you: ${a.client_name} (${a.ref})`,
      heading: 'A case was assigned to you', lines: [`${by.name} assigned ${a.client_name}’s ${a.program} application (${a.ref}) to you.`],
      cta: { label: 'Open case', url: adminUrl(a.id) },
    });
  },

  taskAssigned(task, to, by) {
    sendEmail({
      to: to.email, userId: to.id, appId: task.application_id, kind: 'staff_task_assigned', throttleMinutes: 5, subject: `New task from ${first(by.name)}: ${task.title}`,
      heading: 'You have a new task',
      lines: [`${by.name} assigned you a task${task.client_name ? ` on ${task.client_name}’s case (${task.app_ref})` : ''}${task.due_date ? `, due ${task.due_date}` : ''}.`],
      quote: task.title + (task.notes ? `\n\n${task.notes}` : ''),
      cta: { label: 'Open my tasks', url: `${APP_URL}/workspace/tasks` },
    });
  },
};
