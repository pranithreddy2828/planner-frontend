import { useCallback, useEffect, useState } from 'react';
import { api, downloadFile, formatDateDMY, formatINR, todayISO } from '../lib/api.js';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { CustomerFormModal } from './CustomersPage.jsx';

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'active', label: 'Active' },
  { key: 'on_hold', label: 'On Hold' },
  { key: 'completed', label: 'Completed' },
  { key: 'lost', label: 'Lost' },
];

export default function ProjectsPage({ user, navigate, toast, onAuthFail }) {
  const isOwner = user.role === 'owner';
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newOpen, setNewOpen] = useState(false);
  const [customers, setCustomers] = useState([]);
  const [addCustOpen, setAddCustOpen] = useState(false);

  // New project form
  const [customerId, setCustomerId] = useState('');
  const [title, setTitle] = useState('');
  const [projectAddress, setProjectAddress] = useState('');
  const [day0Date, setDay0Date] = useState(todayISO());
  const [supervisor, setSupervisor] = useState('');
  const [notes, setNotes] = useState('');
  const [formErr, setFormErr] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (status !== 'all') params.set('status', status);
      if (search.trim()) params.set('q', search.trim());
      const data = await api(`/api/projects?${params.toString()}`);
      setProjects(data.projects);
    } catch (err) {
      if (err.status === 401) onAuthFail?.();
      else toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [status, search, onAuthFail, toast]);

  useEffect(() => {
    const t = setTimeout(load, 160);
    return () => clearTimeout(t);
  }, [load]);

  const openNewProject = async () => {
    try {
      const res = await api('/api/customers');
      setCustomers(res.customers);
      if (res.customers.length) {
        setCustomerId(String(res.customers[0].id));
        setProjectAddress(res.customers[0].project_address || '');
      }
      setTitle('');
      setDay0Date(todayISO());
      setSupervisor('');
      setNotes('');
      setFormErr('');
      setNewOpen(true);
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormErr('');
    try {
      const res = await api('/api/projects', {
        method: 'POST',
        body: {
          customer_id: Number(customerId),
          title,
          project_address: projectAddress,
          day0_date: day0Date,
          assigned_supervisor: supervisor,
          notes,
        },
      });
      toast('Project created');
      setNewOpen(false);
      navigate(`projects/${res.project.id}`);
    } catch (err) {
      setFormErr(err.message);
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Projects</h2>
          <p>Track every landscaping project from first call to final payment within 90 days.</p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => downloadFile('/api/export/excel', 'landscaping-export.xlsx', (m) => toast(m, 'error'))}>
            Export Excel
          </button>
          <button className="btn btn-primary" onClick={openNewProject}>+ New Project</button>
        </div>
      </div>

      <div className="toolbar">
        <div className="pills">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              className={`pill ${status === f.key ? 'active' : ''}`}
              onClick={() => setStatus(f.key)}
            >
              {f.label}
            </button>
          ))}
        </div>
        <input
          className="search-input"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search project code, title, customer…"
        />
      </div>

      {loading ? (
        <div className="empty-state">Loading projects…</div>
      ) : !projects.length ? (
        <div className="empty-state">No projects match this filter.</div>
      ) : (
        <div className="grid-2">
          {projects.map((p) => {
            const donePct = Math.round((p.checklist_done / Math.max(1, p.checklist_total)) * 100);
            const deadlineBadge = p.status === 'completed'
              ? <span className="badge badge-ok">Closed</span>
              : p.status === 'lost'
                ? <span className="badge badge-neutral">Lost</span>
                : p.days_to_deadline < 0
                  ? <span className="badge badge-danger">{Math.abs(p.days_to_deadline)}d past 90d</span>
                  : <span className={`badge ${p.days_to_deadline <= 14 ? 'badge-warn' : 'badge-sage'}`}>{p.days_to_deadline}d left</span>;

            return (
              <article
                key={p.id}
                className={`project-card ${p.overdue_stage_count > 0 ? 'has-overdue' : ''}`}
                onClick={() => navigate(`projects/${p.id}`)}
              >
                <div className="row-between">
                  <span className="xs mono muted">{p.code}</span>
                  <div className="row">
                    {p.overdue_stage_count > 0 && <span className="badge badge-danger">{p.overdue_stage_count} overdue</span>}
                    <StatusBadge status={p.status} />
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{p.title}</div>
                  <div className="small muted">{p.customer?.name || '—'} • {p.customer?.phone || ''}</div>
                </div>
                <div className="project-meta">
                  <span><strong>Day 0:</strong> {formatDateDMY(p.day0_date)}</span>
                  <span><strong>90d Deadline:</strong> {formatDateDMY(p.deadline_date)} {deadlineBadge}</span>
                </div>
                <div className="small">
                  <strong>Current stage:</strong> {p.current_stage}
                  {p.status === 'lost' && p.lost_reason && <div className="xs" style={{ color: 'var(--danger)', marginTop: 3 }}>Reason: {p.lost_reason}</div>}
                  {p.status === 'on_hold' && p.hold_reason && <div className="xs" style={{ color: 'var(--warn)', marginTop: 3 }}>Hold: {p.hold_reason}</div>}
                </div>
                <div>
                  <div className="row-between xs muted" style={{ marginBottom: 4 }}>
                    <span>Onboarding checklist</span>
                    <span className="mono">{p.checklist_done}/{p.checklist_total}</span>
                  </div>
                  <div className="progress-bar"><span style={{ width: `${donePct}%` }} /></div>
                </div>
                <div className="row-between small" style={{ paddingTop: 6, borderTop: '1px solid var(--line)' }}>
                  <div>
                    <div className="xs muted">Contract Value</div>
                    <strong className="mono">{formatINR(p.contract_value)}</strong>
                  </div>
                  <div className="right">
                    <div className="xs muted">Outstanding</div>
                    <strong className="mono" style={{ color: p.payment_summary.overdue_amount > 0 ? 'var(--danger)' : 'inherit' }}>
                      {formatINR(p.payment_summary.outstanding)}
                    </strong>
                  </div>
                  {isOwner && (
                    <div className="right">
                      <div className="xs muted">Profit</div>
                      <strong className="mono" style={{ color: p.profit < 0 ? 'var(--danger)' : 'var(--ok)' }}>
                        {formatINR(p.profit)}
                      </strong>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {newOpen && (
        <Modal title="New Project" onClose={() => setNewOpen(false)}>
          <form onSubmit={handleCreate} className="stack-md">
            <label className="field">
              <span>Customer *</span>
              <div className="row" style={{ flexWrap: 'nowrap' }}>
                <select
                  required
                  value={customerId}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    const c = customers.find((x) => String(x.id) === e.target.value);
                    if (c) setProjectAddress(c.project_address || '');
                  }}
                  style={{ flex: 1 }}
                >
                  {customers.length ? customers.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.phone})</option>
                  )) : <option value="">No customers yet</option>}
                </select>
                <button type="button" className="btn btn-sm" onClick={() => setAddCustOpen(true)}>+ New</button>
              </div>
            </label>
            <label className="field">
              <span>Project title *</span>
              <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Terrace Lawn & Pergola" />
            </label>
            <label className="field">
              <span>Project address</span>
              <textarea value={projectAddress} onChange={(e) => setProjectAddress(e.target.value)} />
            </label>
            <div className="grid-2">
              <label className="field">
                <span>Day 0 (First call date) *</span>
                <input type="date" required value={day0Date} onChange={(e) => setDay0Date(e.target.value)} />
              </label>
              <label className="field">
                <span>Supervisor</span>
                <input type="text" value={supervisor} onChange={(e) => setSupervisor(e.target.value)} placeholder="Optional" />
              </label>
            </div>
            <label className="field">
              <span>Notes</span>
              <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional client requirements" />
            </label>
            {formErr && <div className="alert alert-danger">{formErr}</div>}
            <div className="modal-foot">
              <button type="button" className="btn" onClick={() => setNewOpen(false)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={!customers.length}>Create Project</button>
            </div>
          </form>
        </Modal>
      )}

      {addCustOpen && (
        <CustomerFormModal
          existing={null}
          toast={toast}
          onClose={() => setAddCustOpen(false)}
          onSaved={async (c) => {
            const res = await api('/api/customers');
            setCustomers(res.customers);
            setCustomerId(String(c.id));
            setProjectAddress(c.project_address || '');
          }}
        />
      )}
    </div>
  );
}
