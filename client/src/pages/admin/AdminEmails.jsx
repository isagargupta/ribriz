import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useFetch, Spinner, Empty, ErrorBox, Modal, ago, fmtDateTime, useToast } from '../../components/ui.jsx';

const TONE = { sent: 'green', logged: 'blue', queued: 'amber', failed: 'red', skipped: '' };
const KIND = {
  welcome: 'Welcome', password_reset: 'Password reset', application_created: 'Application opened', staff_new_application: 'Staff · new application',
  message_to_client: 'Message → client', message_to_staff: 'Message → staff', staff_doc_uploaded: 'Staff · docs uploaded', doc_rejected: 'Document rejected',
  doc_approved: 'Document approved', status_changed: 'Status change', invoice_issued: 'Invoice issued', payment_receipt: 'Payment receipt',
  staff_payment: 'Staff · payment', lead_autoreply: 'Lead auto-reply', staff_new_lead: 'Staff · new lead',
};

export default function AdminEmails() {
  const [status, setStatus] = useState('');
  const { data, error, reload } = useFetch(`/admin/emails${status ? `?status=${status}` : ''}`);
  const [open, setOpen] = useState(null);
  const toast = useToast();
  async function view(id) {
    try { setOpen((await api.get(`/admin/emails/${id}`)).email); } catch (e) { toast(e.message, true); }
  }
  async function retry(id) {
    try { await api.post(`/admin/emails/${id}/retry`); toast('Retrying…'); setTimeout(reload, 1500); } catch (e) { toast(e.message, true); }
  }
  return (
    <>
      <div className="page-head">
        <div><h1>Emails</h1><p className="muted mb0">Every notification the platform sends. {data?.mode === 'log' ? 'Log-only mode: emails are recorded here but not delivered.' : 'Delivered via SMTP.'}</p></div>
        <button className="btn ghost sm" onClick={reload}>Refresh</button>
      </div>
      <div className="row wrap mb2">{['', 'sent', 'logged', 'failed', 'skipped'].map((s) => <span key={s} className={`chip ${status === s ? 'on' : ''}`} onClick={() => setStatus(s)}>{s || 'All'}</span>)}</div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : !data.emails.length ? <div className="card"><Empty icon="mail" title="No emails yet" /></div> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>When</th><th>To</th><th>Type</th><th>Subject</th><th>Status</th><th /></tr></thead>
            <tbody>{data.emails.map((e) => (
              <tr key={e.id} className="click" onClick={() => view(e.id)}>
                <td className="small muted nowrap">{ago(e.created_at)}</td>
                <td className="small">{e.to_email}</td>
                <td className="small nowrap">{KIND[e.kind] || e.kind}</td>
                <td className="small">{e.subject}{e.application_id && <> · <Link onClick={(ev) => ev.stopPropagation()} to={`/admin/applications/${e.application_id}`}>case</Link></>}</td>
                <td><span className={`badge ${TONE[e.status]}`}>{e.status}</span>{e.error && <div className="xs" style={{ color: 'var(--red)' }}>{e.error}</div>}</td>
                <td>{e.status === 'failed' && <button className="btn ghost sm" onClick={(ev) => { ev.stopPropagation(); retry(e.id); }}>Retry</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {open && (
        <Modal title={open.subject} onClose={() => setOpen(null)}>
          <p className="small muted">To <b>{open.to_email}</b> · {fmtDateTime(open.created_at)} · <span className={`badge ${TONE[open.status]}`}>{open.status}</span></p>
          <iframe title="Email preview" sandbox="" srcDoc={open.html} style={{ width: '100%', height: 460, border: '1px solid var(--line)', borderRadius: 10, background: '#faf7f2' }} />
        </Modal>
      )}
    </>
  );
}
