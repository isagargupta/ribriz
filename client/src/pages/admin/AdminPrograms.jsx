import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { useFetch, Spinner, ErrorBox, Modal, Field, ROUTE_LABELS, eur, fmtDate, useToast, Flag } from '../../components/ui.jsx';

const TEXT = [['name', 'Name'], ['country', 'Country'], ['country_code', 'Country code (ISO-2)'], ['income_requirement', 'Income / investment requirement'], ['duration', 'Duration'], ['renewal', 'Renewal'], ['path_to_pr', 'Path to PR'], ['processing_time', 'Processing time'], ['gov_fee', 'Government fees'], ['presence', 'Physical presence'], ['tax_note', 'Tax note'], ['caveats', 'Caveats'], ['official_url', 'Official URL']];
const JSONF = [['highlights', 'Highlights (JSON array)'], ['requirements', 'Requirements (JSON array)'], ['documents', 'Document checklist (JSON: [{key,label,hint,required}])'], ['eligibility', 'Eligibility rules (JSON)']];
const BLANK = { name: '', country: '', country_code: '', flag: '', route_type: 'digital_nomad', summary: '', status: 'open', active: true, featured: false, family_allowed: true, sort: 100, min_monthly_income_eur: '', min_investment_eur: '', highlights: [], requirements: [], documents: [], eligibility: { workTypes: [] } };

export default function AdminPrograms() {
  const { data, error, reload } = useFetch('/admin/programs');
  const [edit, setEdit] = useState(null);
  const toast = useToast();
  async function quick(p, body, msg) {
    try { await api.patch(`/admin/programs/${p.id}`, body); reload(); toast(msg); } catch (e) { toast(e.message, true); }
  }
  return (
    <>
      <div className="page-head"><div><h1>Programs</h1><p className="muted mb0">Keep thresholds current — changes publish immediately and drive the eligibility engine.</p></div><button className="btn accent" onClick={() => setEdit({ ...BLANK })}>+ New program</button></div>
      <ErrorBox error={error} />
      {!data ? <Spinner /> : (
        <div className="table-wrap">
          <table className="table">
            <thead><tr><th>Program</th><th>Route</th><th>Threshold</th><th>Status</th><th>Visible</th><th>Featured</th><th>Updated</th><th /></tr></thead>
            <tbody>{data.programs.map((p) => (
              <tr key={p.id}>
                <td><b className="row tight"><Flag code={p.country_code} size={18} />{p.name}</b><div className="xs muted">/{p.slug}</div></td>
                <td className="small nowrap">{ROUTE_LABELS[p.route_type]}</td>
                <td className="small">{p.min_monthly_income_eur ? `${eur(p.min_monthly_income_eur)}/mo` : p.min_investment_eur ? `${eur(p.min_investment_eur)}` : '—'}</td>
                <td>
                  <select className="input" style={{ padding: '4px 8px', width: 100 }} value={p.status} onChange={(e) => quick(p, { status: e.target.value }, 'Status updated')}>
                    <option value="open">open</option><option value="limited">limited</option><option value="closed">closed</option>
                  </select>
                </td>
                <td><input type="checkbox" checked={p.active} onChange={(e) => quick(p, { active: e.target.checked }, e.target.checked ? 'Published' : 'Hidden')} aria-label="Visible" /></td>
                <td><input type="checkbox" checked={p.featured} onChange={(e) => quick(p, { featured: e.target.checked }, 'Updated')} aria-label="Featured" /></td>
                <td className="small muted nowrap">{fmtDate(p.updated_at)}</td>
                <td className="nowrap"><button className="btn ghost sm" onClick={() => setEdit(p)}>Edit</button> <Link className="btn ghost sm" to={`/programs/${p.slug}`} target="_blank">View</Link></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
      {edit && <EditModal program={edit} onClose={() => setEdit(null)} onSaved={() => { setEdit(null); reload(); toast('Program saved'); }} />}
    </>
  );
}

function EditModal({ program, onClose, onSaved }) {
  const [f, setF] = useState(() => {
    const o = { ...program };
    for (const [k] of JSONF) o[k] = JSON.stringify(program[k] ?? (k === 'eligibility' ? {} : []), null, 2);
    o.min_monthly_income_eur = program.min_monthly_income_eur ?? '';
    o.min_investment_eur = program.min_investment_eur ?? '';
    return o;
  });
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  async function save(e) {
    e.preventDefault(); setErr('');
    const body = { ...f };
    try { for (const [k] of JSONF) body[k] = JSON.parse(f[k]); } catch { return setErr('One of the JSON fields is invalid.'); }
    for (const k of ['id', 'slug', 'updated_at']) delete body[k];
    try {
      if (program.id) await api.patch(`/admin/programs/${program.id}`, body);
      else await api.post('/admin/programs', body);
      onSaved();
    } catch (e2) { setErr(e2.message); }
  }
  return (
    <Modal title={program.id ? `Edit ${program.name}` : 'New program'} onClose={onClose}>
      <form className="form" onSubmit={save}>
        <div className="grid g2">
          <Field label="Route type"><select className="input" value={f.route_type} onChange={set('route_type')}>{Object.entries(ROUTE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Status"><select className="input" value={f.status} onChange={set('status')}><option>open</option><option>limited</option><option>closed</option></select></Field>
          <Field label="Min monthly income (€)"><input className="input" type="number" value={f.min_monthly_income_eur} onChange={set('min_monthly_income_eur')} /></Field>
          <Field label="Min investment (€)"><input className="input" type="number" value={f.min_investment_eur} onChange={set('min_investment_eur')} /></Field>
        </div>
        {TEXT.map(([k, l]) => <Field key={k} label={l}><input className="input" value={f[k] || ''} onChange={set(k)} /></Field>)}
        <Field label="Summary"><textarea className="input" required value={f.summary} onChange={set('summary')} /></Field>
        <div className="row wrap">
          <label className="check"><input type="checkbox" checked={!!f.active} onChange={set('active')} /> Visible</label>
          <label className="check"><input type="checkbox" checked={!!f.featured} onChange={set('featured')} /> Featured</label>
          <label className="check"><input type="checkbox" checked={!!f.family_allowed} onChange={set('family_allowed')} /> Family allowed</label>
        </div>
        {JSONF.map(([k, l]) => <Field key={k} label={l}><textarea className="input" style={{ fontFamily: 'ui-monospace, monospace', fontSize: '.8rem' }} rows={5} value={f[k]} onChange={set(k)} /></Field>)}
        <p className="xs muted mb0">Eligibility keys: workTypes[], minMonthlyIncome, minCapital, minSavings, degreeOrYears, dependentFactors{'{first,other}'}, prPath, lowPresence.</p>
        <ErrorBox error={err} />
        <div className="row end"><button type="button" className="btn ghost" onClick={onClose}>Cancel</button><button className="btn">Save</button></div>
      </form>
    </Modal>
  );
}
