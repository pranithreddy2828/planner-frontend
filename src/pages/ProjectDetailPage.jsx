import { useCallback, useEffect, useState } from 'react';
import { api, downloadFile, formatDateDMY, formatINR, todayISO } from '../lib/api.js';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export default function ProjectDetailPage({ projectId, user, constants, navigate, toast, onAuthFail }) {
  const isOwner = user.role === 'owner';
  const [state, setState] = useState(null);
  const [tab, setTab] = useState('timeline');
  const [statusModalOpen, setStatusModalOpen] = useState(false);
  const [missingItems, setMissingItems] = useState(null);
  const [error, setError] = useState('');

  const refresh = useCallback(async () => {
    try {
      const data = await api(`/api/projects/${projectId}`);
      setState(data);
    } catch (err) {
      if (err.status === 401) onAuthFail?.();
      else setError(err.message);
    }
  }, [projectId, onAuthFail]);

  useEffect(() => { refresh(); }, [refresh]);

  if (error) return <div className="alert alert-danger">Error: {error}</div>;
  if (!state) return <div className="empty-state">Loading project…</div>;

  const { project: p, quotations, payments, expenses, files } = state;
  const deadlineText = p.status === 'completed'
    ? 'Closed'
    : p.status === 'lost'
      ? 'Lost'
      : p.days_to_deadline < 0
        ? `${Math.abs(p.days_to_deadline)}d past 90d limit`
        : `${p.days_to_deadline}d remaining`;
  const deadlineCls = p.days_to_deadline < 0 && p.status === 'active'
    ? 'badge-danger'
    : p.days_to_deadline <= 14 && p.status === 'active'
      ? 'badge-warn'
      : 'badge-sage';

  return (
    <div className="stack-md">
      <div className="row-between">
        <button className="btn btn-ghost btn-sm" onClick={() => navigate('projects')}>← All Projects</button>
        <div className="row">
          <button className="btn btn-sm" onClick={() => setStatusModalOpen(true)}>Status / Details</button>
          <button className="btn btn-sm" onClick={() => downloadFile('/api/export/excel', 'landscaping-export.xlsx', (m) => toast(m, 'error'))}>
            Export Excel
          </button>
        </div>
      </div>

      <div className="card">
        <div className="row-between">
          <div>
            <div className="xs mono muted">{p.code}</div>
            <h2 style={{ margin: '2px 0 4px', fontSize: 22 }}>{p.title}</h2>
            <div className="small muted">{p.customer?.name || ''} • <span className="mono">{p.customer?.phone || ''}</span> • {p.project_address}</div>
          </div>
          <div className="row">
            <StatusBadge status={p.status} />
            <span className={`badge ${deadlineCls}`}>{deadlineText}</span>
          </div>
        </div>

        {p.status === 'lost' && p.lost_reason && (
          <div className="alert alert-danger small" style={{ marginTop: 12 }}><strong>Lost reason:</strong> {p.lost_reason}</div>
        )}
        {p.status === 'on_hold' && p.hold_reason && (
          <div className="alert alert-warn small" style={{ marginTop: 12 }}><strong>On hold:</strong> {p.hold_reason}</div>
        )}

        <div className="grid-4" style={{ marginTop: 14 }}>
          <div><div className="xs muted">Day 0 (First call)</div><strong className="mono">{formatDateDMY(p.day0_date)}</strong></div>
          <div><div className="xs muted">90-Day Deadline</div><strong className="mono">{formatDateDMY(p.deadline_date)}</strong></div>
          <div><div className="xs muted">Contract Value</div><strong className="mono">{formatINR(p.contract_value)}</strong></div>
          <div>
            <div className="xs muted">Outstanding</div>
            <strong className="mono" style={{ color: p.payment_summary.overdue_amount > 0 ? 'var(--danger)' : 'inherit' }}>
              {formatINR(p.payment_summary.outstanding)}
            </strong>
          </div>
        </div>

        {isOwner && (
          <div className="row small" style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--line)', gap: 18 }}>
            <span><strong>Received:</strong> <span className="mono">{formatINR(p.payment_summary.total_received)}</span></span>
            <span><strong>Expenses:</strong> <span className="mono">{formatINR(p.total_expenses)}</span></span>
            <span><strong>Profit (Owner only):</strong> <strong className="mono" style={{ color: p.profit < 0 ? 'var(--danger)' : 'var(--ok)' }}>{formatINR(p.profit)}</strong></span>
          </div>
        )}
      </div>

      <div className="tabs">
        <button className={`tab-btn ${tab === 'timeline' ? 'active' : ''}`} onClick={() => setTab('timeline')}>
          Timeline {p.overdue_stage_count > 0 && <span className="badge badge-danger" style={{ marginLeft: 4 }}>{p.overdue_stage_count}</span>}
        </button>
        <button className={`tab-btn ${tab === 'checklist' ? 'active' : ''}`} onClick={() => setTab('checklist')}>
          Checklist ({p.checklist_done}/{p.checklist_total})
        </button>
        <button className={`tab-btn ${tab === 'quotations' ? 'active' : ''}`} onClick={() => setTab('quotations')}>
          Quotations ({quotations.length})
        </button>
        <button className={`tab-btn ${tab === 'payments' ? 'active' : ''}`} onClick={() => setTab('payments')}>
          Payments ({payments.length})
        </button>
        <button className={`tab-btn ${tab === 'expenses' ? 'active' : ''}`} onClick={() => setTab('expenses')}>
          Expenses ({expenses.length})
        </button>
      </div>

      {tab === 'timeline' && <TimelineTab project={p} refresh={refresh} toast={toast} onMissing={setMissingItems} />}
      {tab === 'checklist' && <ChecklistTab project={p} files={files} refresh={refresh} toast={toast} />}
      {tab === 'quotations' && <QuotationsTab project={p} quotations={quotations} refresh={refresh} toast={toast} />}
      {tab === 'payments' && <PaymentsTab project={p} payments={payments} constants={constants} refresh={refresh} toast={toast} />}
      {tab === 'expenses' && <ExpensesTab project={p} expenses={expenses} constants={constants} isOwner={isOwner} refresh={refresh} toast={toast} />}

      {statusModalOpen && (
        <ProjectStatusModal project={p} onClose={() => setStatusModalOpen(false)} refresh={refresh} toast={toast} />
      )}

      {missingItems && (
        <Modal title="Onboarding Checklist Incomplete" onClose={() => setMissingItems(null)}>
          <div className="stack-md">
            <div className="alert alert-danger">Execution cannot start until all 8 onboarding checklist items are ticked.</div>
            <ul style={{ margin: 0, paddingLeft: 18, fontSize: 14 }}>
              {missingItems.map((m) => <li key={m}>{m}</li>)}
            </ul>
          </div>
        </Modal>
      )}
    </div>
  );
}

function TimelineTab({ project: p, refresh, toast, onMissing }) {
  const [dates, setDates] = useState(() => Object.fromEntries(p.stages.map((s) => [s.stage_key, s.actual_date || ''])));

  useEffect(() => {
    setDates(Object.fromEntries(p.stages.map((s) => [s.stage_key, s.actual_date || ''])));
  }, [p.stages]);

  const saveStage = async (stageKey) => {
    try {
      await api(`/api/projects/${p.id}/stages/${stageKey}`, {
        method: 'PUT',
        body: { actual_date: dates[stageKey] || '' },
      });
      toast('Stage date saved');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
      if (err.data?.missing_items?.length) onMissing(err.data.missing_items);
    }
  };

  return (
    <div className="stack-md">
      {!p.checklist_complete ? (
        <div className="alert alert-warn small">
          <strong>Execution gate locked:</strong> Complete all {p.checklist_total} onboarding checklist items ({p.checklist_done}/{p.checklist_total} done) before entering an actual date for <em>Execution start</em>.
        </div>
      ) : (
        <div className="alert alert-ok small">All {p.checklist_total} onboarding checklist items are ticked. Execution can start.</div>
      )}
      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Stage</th><th>Target Day</th><th>Target Date</th><th>Actual Date</th><th>Status</th><th className="right">Save</th></tr>
          </thead>
          <tbody>
            {p.stages.map((s) => (
              <tr key={s.stage_key} className={s.overdue ? 'row-overdue' : ''}>
                <td><strong>{s.label}</strong></td>
                <td className="mono">Day {s.target_day}</td>
                <td className="nowrap mono">{formatDateDMY(s.target_date)}</td>
                <td>
                  <input
                    type="date"
                    value={dates[s.stage_key] || ''}
                    onChange={(e) => setDates((prev) => ({ ...prev, [s.stage_key]: e.target.value }))}
                    style={{ minWidth: 142, padding: '6px 8px', minHeight: 36 }}
                  />
                </td>
                <td>
                  <span className={`badge ${s.overdue ? 'badge-danger' : s.state === 'completed' ? 'badge-ok' : s.state === 'due_today' ? 'badge-warn' : 'badge-neutral'}`}>
                    {s.status_label}
                  </span>
                </td>
                <td className="right nowrap">
                  <button className="btn btn-sm btn-primary" onClick={() => saveStage(s.stage_key)}>Save</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="xs muted">Overdue stages are highlighted in red (pending past target date or completed after target date). Edit default target days in <strong>Settings</strong>.</div>
    </div>
  );
}

function ChecklistTab({ project: p, files, refresh, toast }) {
  const [fileType, setFileType] = useState('photo');
  const [fileObj, setFileObj] = useState(null);
  const [uploading, setUploading] = useState(false);

  const toggle = async (itemKey, checked) => {
    try {
      await api(`/api/projects/${p.id}/checklist/${itemKey}`, { method: 'PUT', body: { checked } });
      toast(checked ? 'Checklist item ticked' : 'Checklist item unticked');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const handleUpload = async (e) => {
    e.preventDefault();
    if (!fileObj) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file_type', fileType);
      fd.append('file', fileObj);
      await api(`/api/projects/${p.id}/files`, { method: 'POST', body: fd, isForm: true });
      setFileObj(null);
      e.target.reset();
      toast('File uploaded');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      setUploading(false);
    }
  };

  const deleteFile = async (id) => {
    try {
      await api(`/api/files/${id}`, { method: 'DELETE' });
      toast('File deleted');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="stack-lg">
      <div className="card">
        <div className="card-title">
          <span>Client Onboarding Checklist</span>
          <span className={`badge ${p.checklist_complete ? 'badge-ok' : 'badge-warn'}`}>{p.checklist_done}/{p.checklist_total} ticked</span>
        </div>
        <p className="small muted" style={{ margin: '0 0 12px' }}>All 8 items must be ticked before execution can start.</p>
        <div className="stack-sm">
          {p.checklist.map((item) => (
            <label key={item.item_key} className={`check-item ${item.checked ? 'done' : ''}`}>
              <input type="checkbox" checked={Boolean(item.checked)} onChange={(e) => toggle(item.item_key, e.target.checked)} />
              <div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{item.label}</div>
                {Boolean(item.checked) && item.checked_by && (
                  <div className="xs muted">Ticked by {item.checked_by} on {formatDateDMY(item.checked_at?.slice(0, 10))}</div>
                )}
              </div>
            </label>
          ))}
        </div>
      </div>

      <div className="card">
        <div className="card-title"><span>Site Measurements & Photos</span></div>
        <form onSubmit={handleUpload} className="row" style={{ marginBottom: 14 }}>
          <select value={fileType} onChange={(e) => setFileType(e.target.value)} style={{ width: 'auto', minWidth: 150 }}>
            <option value="photo">Site Photo</option>
            <option value="measurement">Measurement Doc</option>
            <option value="other">Other</option>
          </select>
          <input type="file" required onChange={(e) => setFileObj(e.target.files?.[0] || null)} style={{ flex: 1, minWidth: 180 }} />
          <button type="submit" className="btn btn-primary btn-sm" disabled={uploading}>
            {uploading ? 'Uploading…' : 'Upload'}
          </button>
        </form>
        {files.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>File</th><th>Type</th><th>Uploaded By</th><th>Date</th><th className="right">Action</th></tr></thead>
              <tbody>
                {files.map((f) => (
                  <tr key={f.id}>
                    <td><strong>{f.original_name}</strong> <span className="xs muted">({Math.max(1, Math.round(f.size / 1024))} KB)</span></td>
                    <td><span className="badge badge-neutral">{f.file_type}</span></td>
                    <td className="small">{f.uploaded_by}</td>
                    <td className="nowrap small">{formatDateDMY(f.uploaded_at?.slice(0, 10))}</td>
                    <td className="right nowrap">
                      <button className="btn btn-sm" onClick={() => downloadFile(`/api/files/${f.id}/download`, f.original_name, (m) => toast(m, 'error'))}>Download</button>{' '}
                      <button className="btn btn-sm btn-danger-outline" onClick={() => deleteFile(f.id)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">No site photos or measurements uploaded yet.</div>
        )}
      </div>
    </div>
  );
}

function QuotationsTab({ project: p, quotations, refresh, toast }) {
  const [modalSource, setModalSource] = useState(undefined); // undefined=closed, null=new, obj=revise

  const setStatus = async (id, status) => {
    try {
      await api(`/api/quotations/${id}/status`, { method: 'POST', body: { status } });
      toast(status === 'accepted' ? 'Quotation accepted — contract value updated' : `Quotation marked ${status}`);
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="stack-md">
      <div className="row-between">
        <div>
          <strong>Quotations & Versions</strong>
          <div className="xs muted">Accepting a quotation automatically sets the project contract value.</div>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setModalSource(null)}>+ New Quotation Version</button>
      </div>

      {quotations.length ? quotations.map((q) => (
        <div key={q.id} className="card">
          <div className="row-between" style={{ marginBottom: 10 }}>
            <div>
              <div className="row">
                <strong style={{ fontSize: 16 }}>v{q.version} — {q.title}</strong>
                <StatusBadge status={q.status} />
              </div>
              <div className="xs muted" style={{ marginTop: 3 }}>
                Created {formatDateDMY(q.created_at?.slice(0, 10))}
                {q.sent_date ? ` • Sent ${formatDateDMY(q.sent_date)}` : ''}
                {q.accepted_date ? ` • Accepted ${formatDateDMY(q.accepted_date)}` : ''}
                {` • Valid until ${formatDateDMY(q.valid_until)}`}
              </div>
            </div>
            <div className="row">
              <button className="btn btn-sm" onClick={() => downloadFile(`/api/quotations/${q.id}/pdf`, `${p.code}-quotation-v${q.version}.pdf`, (m) => toast(m, 'error'))}>
                PDF Copy
              </button>
              <button className="btn btn-sm" onClick={() => setModalSource(q)}>
                Revise → v{(quotations[0]?.version || 1) + 1}
              </button>
              {q.status === 'draft' && <button className="btn btn-sm" onClick={() => setStatus(q.id, 'sent')}>Mark Sent</button>}
              {q.status !== 'accepted' && <button className="btn btn-primary btn-sm" onClick={() => setStatus(q.id, 'accepted')}>Accept Quote</button>}
              {q.status === 'sent' && <button className="btn btn-sm btn-danger-outline" onClick={() => setStatus(q.id, 'rejected')}>Reject</button>}
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Description</th><th>Unit</th><th className="right">Qty</th><th className="right">Rate</th><th className="right">Amount</th></tr></thead>
              <tbody>
                {q.items.map((it, idx) => (
                  <tr key={idx}>
                    <td>{it.description}</td>
                    <td>{it.unit}</td>
                    <td className="right mono">{it.qty}</td>
                    <td className="right mono">{formatINR(it.rate)}</td>
                    <td className="right mono">{formatINR(it.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row-between small" style={{ marginTop: 10 }}>
            <span className="muted">{q.notes || ''}</span>
            <div className="right mono">
              Subtotal: {formatINR(q.subtotal)} • GST ({q.gst_percent}%): {formatINR(q.total - q.subtotal)} •{' '}
              <strong style={{ fontSize: 15, color: 'var(--brand)' }}>Total: {formatINR(q.total)}</strong>
            </div>
          </div>
        </div>
      )) : (
        <div className="empty-state">No quotations yet. Create v1 to quote this project.</div>
      )}

      {modalSource !== undefined && (
        <QuotationModal project={p} source={modalSource} onClose={() => setModalSource(undefined)} refresh={refresh} toast={toast} />
      )}
    </div>
  );
}

function QuotationModal({ project: p, source, onClose, refresh, toast }) {
  const [title, setTitle] = useState(source ? source.title.replace(/\s*v\d+$/i, '') : `${p.title} Proposal`);
  const [gstPercent, setGstPercent] = useState(source?.gst_percent ?? 18);
  const [status, setStatus] = useState('draft');
  const [notes, setNotes] = useState(source?.notes || 'Prices include supply, installation, and 30-day plant care support.');
  const [items, setItems] = useState(() =>
    source?.items?.length
      ? source.items.map((it) => ({ description: it.description, unit: it.unit, qty: it.qty, rate: it.rate }))
      : [{ description: '', unit: 'sqft', qty: 1, rate: 0 }]
  );
  const [err, setErr] = useState('');

  const subtotal = items.reduce((s, it) => s + Number(it.qty || 0) * Number(it.rate || 0), 0);
  const gstAmt = Math.round(subtotal * (Number(gstPercent || 0) / 100));
  const total = Math.round(subtotal + gstAmt);

  const updateItem = (idx, field, value) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, [field]: value } : it)));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api(`/api/projects/${p.id}/quotations`, {
        method: 'POST',
        body: {
          title,
          gst_percent: Number(gstPercent || 0),
          status,
          notes,
          items: items.map((it) => ({
            description: it.description.trim(),
            unit: it.unit.trim() || 'lot',
            qty: Number(it.qty || 0),
            rate: Number(it.rate || 0),
          })),
        },
      });
      toast('Quotation saved');
      onClose();
      refresh();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <Modal title={source ? `Revise Quotation (from v${source.version})` : 'New Quotation'} wide onClose={onClose}>
      <form onSubmit={handleSubmit} className="stack-md">
        <div className="grid-2">
          <label className="field"><span>Quotation title *</span><input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} /></label>
          <div className="grid-2">
            <label className="field"><span>GST %</span><input type="number" min="0" max="100" step="0.5" value={gstPercent} onChange={(e) => setGstPercent(e.target.value)} /></label>
            <label className="field"><span>Status</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)}>
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
              </select>
            </label>
          </div>
        </div>

        <div>
          <div className="row-between" style={{ marginBottom: 8 }}>
            <strong className="small">Line items</strong>
            <button type="button" className="btn btn-sm" onClick={() => setItems((prev) => [...prev, { description: '', unit: 'lot', qty: 1, rate: 0 }])}>
              + Add Row
            </button>
          </div>
          <div className="stack-sm">
            {items.map((it, idx) => (
              <div key={idx} className="quote-item-row">
                <input className="qi-desc" type="text" placeholder="Item description" required value={it.description} onChange={(e) => updateItem(idx, 'description', e.target.value)} />
                <input type="text" placeholder="unit" value={it.unit} onChange={(e) => updateItem(idx, 'unit', e.target.value)} />
                <input type="number" step="0.01" min="0.01" placeholder="Qty" required value={it.qty} onChange={(e) => updateItem(idx, 'qty', e.target.value)} />
                <input type="number" step="0.01" min="0" placeholder="Rate ₹" required value={it.rate} onChange={(e) => updateItem(idx, 'rate', e.target.value)} />
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  title="Remove"
                  onClick={() => items.length > 1 && setItems((prev) => prev.filter((_, i) => i !== idx))}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="card compact" style={{ background: 'var(--surface-alt)' }}>
          <div className="row-between small">
            <span>Subtotal: <strong className="mono">{formatINR(subtotal)}</strong></span>
            <span>GST: <strong className="mono">{formatINR(gstAmt)}</strong></span>
            <span style={{ fontSize: 15 }}>Total: <strong className="mono" style={{ color: 'var(--brand)' }}>{formatINR(total)}</strong></span>
          </div>
        </div>

        <label className="field"><span>Notes & Terms</span><textarea value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
        {err && <div className="alert alert-danger">{err}</div>}
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Quotation</button>
        </div>
      </form>
    </Modal>
  );
}

function PaymentsTab({ project: p, payments, constants, refresh, toast }) {
  const s = p.payment_summary;
  const reminders = s.milestones.filter((m) => m.status === 'overdue' || m.status === 'due_soon');
  const [schedOpen, setSchedOpen] = useState(false);
  const [form, setForm] = useState({
    payment_date: todayISO(),
    amount: '',
    mode: constants.payment_modes[0] || 'UPI',
    milestone_key: s.milestones[0]?.key || 'advance',
    reference: '',
  });

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api(`/api/projects/${p.id}/payments`, { method: 'POST', body: { ...form, amount: Number(form.amount) } });
      setForm((prev) => ({ ...prev, amount: '', reference: '' }));
      toast('Payment receipt recorded');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const delPay = async (id) => {
    try {
      await api(`/api/payments/${id}`, { method: 'DELETE' });
      toast('Receipt deleted');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="stack-lg">
      {reminders.length > 0 && (
        <div className="stack-sm">
          {reminders.map((m) => (
            <div key={m.key} className={`alert ${m.status === 'overdue' ? 'alert-danger' : 'alert-warn'} small`}>
              <strong>{m.status === 'overdue' ? 'Overdue Reminder:' : 'Upcoming Due Reminder:'}</strong>{' '}
              {m.label} ({m.percent}%) — <strong>{formatINR(m.due)}</strong> is {m.reminder.toLowerCase()} (due {formatDateDMY(m.due_date)}).
            </div>
          ))}
        </div>
      )}

      <div className="grid-3">
        <div className="kpi-card"><div className="kpi-label">Contract Value</div><div className="kpi-value">{formatINR(s.contract_value)}</div></div>
        <div className="kpi-card"><div className="kpi-label">Amount Received</div><div className="kpi-value" style={{ color: 'var(--ok)' }}>{formatINR(s.total_received)}</div></div>
        <div className={`kpi-card ${s.overdue_amount > 0 ? 'kpi-negative' : ''}`}>
          <div className="kpi-label">Outstanding Balance</div>
          <div className="kpi-value">{formatINR(s.outstanding)}</div>
          {s.overdue_amount > 0 && <div className="kpi-sub" style={{ color: 'var(--danger)' }}>Overdue: {formatINR(s.overdue_amount)}</div>}
        </div>
      </div>

      <div className="card">
        <div className="card-title">
          <span>Payment Schedule (editable per project)</span>
          <button className="btn btn-sm" onClick={() => setSchedOpen(true)}>Edit % / Due Dates</button>
        </div>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Milestone</th><th>%</th><th>Due Date</th><th className="right">Expected</th><th className="right">Paid</th><th className="right">Due</th><th>Reminder</th></tr></thead>
            <tbody>
              {s.milestones.map((m) => (
                <tr key={m.key} className={m.status === 'overdue' ? 'row-overdue' : ''}>
                  <td><strong>{m.label}</strong></td>
                  <td className="mono">{m.percent}%</td>
                  <td className="nowrap mono">{formatDateDMY(m.due_date)}</td>
                  <td className="right mono">{formatINR(m.expected)}</td>
                  <td className="right mono">{formatINR(m.paid)}</td>
                  <td className="right mono"><strong>{formatINR(m.due)}</strong></td>
                  <td><span className={`badge ${m.status === 'paid' ? 'badge-ok' : m.status === 'overdue' ? 'badge-danger' : m.status === 'due_soon' ? 'badge-warn' : 'badge-neutral'}`}>{m.reminder}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="card-title"><span>Record Receipt</span></div>
        <form onSubmit={handleAdd} className="grid-3">
          <label className="field"><span>Date *</span><input type="date" required value={form.payment_date} onChange={(e) => setForm({ ...form, payment_date: e.target.value })} /></label>
          <label className="field"><span>Amount (₹) *</span><input type="number" step="0.01" min="1" required placeholder="e.g. 50000" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
          <label className="field"><span>Mode *</span>
            <select value={form.mode} onChange={(e) => setForm({ ...form, mode: e.target.value })}>
              {constants.payment_modes.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </label>
          <label className="field"><span>Milestone</span>
            <select value={form.milestone_key} onChange={(e) => setForm({ ...form, milestone_key: e.target.value })}>
              {s.milestones.map((m) => <option key={m.key} value={m.key}>{m.label} ({m.percent}%)</option>)}
              <option value="other">Other</option>
            </select>
          </label>
          <label className="field"><span>Reference / UTR</span><input type="text" placeholder="UTR / Cheque / UPI ref" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></label>
          <div className="field" style={{ justifyContent: 'flex-end' }}><button type="submit" className="btn btn-primary">Record Receipt</button></div>
        </form>
      </div>

      <div className="card">
        <div className="card-title"><span>Receipts Ledger ({payments.length})</span></div>
        {payments.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Milestone</th><th>Mode</th><th>Reference</th><th className="right">Amount</th><th className="right">Action</th></tr></thead>
              <tbody>
                {payments.map((pay) => (
                  <tr key={pay.id}>
                    <td className="nowrap mono">{formatDateDMY(pay.payment_date)}</td>
                    <td>{pay.milestone_key}</td>
                    <td>{pay.mode}</td>
                    <td className="small mono">{pay.reference || '—'}</td>
                    <td className="right mono"><strong>{formatINR(pay.amount)}</strong></td>
                    <td className="right"><button className="btn btn-sm btn-danger-outline" onClick={() => delPay(pay.id)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">No receipts recorded yet.</div>
        )}
      </div>

      {schedOpen && (
        <ScheduleModal project={p} onClose={() => setSchedOpen(false)} refresh={refresh} toast={toast} />
      )}
    </div>
  );
}

function ScheduleModal({ project: p, onClose, refresh, toast }) {
  const [rows, setRows] = useState(() => p.payment_schedule.map((m) => ({ ...m })));
  const [err, setErr] = useState('');
  const sum = Math.round(rows.reduce((a, r) => a + Number(r.percent || 0), 0) * 100) / 100;

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api(`/api/projects/${p.id}/payment-schedule`, {
        method: 'PUT',
        body: { schedule: rows.map((r) => ({ ...r, percent: Number(r.percent) })) },
      });
      toast('Payment schedule updated');
      onClose();
      refresh();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <Modal title="Edit Payment Schedule" onClose={onClose}>
      <form onSubmit={save} className="stack-md">
        <div className="xs muted">Percentages must total exactly 100%.</div>
        {rows.map((m, idx) => (
          <div key={m.key} className="grid-3">
            <label className="field"><span>Label</span><input type="text" required value={m.label} onChange={(e) => setRows((prev) => prev.map((x, i) => i === idx ? { ...x, label: e.target.value } : x))} /></label>
            <label className="field"><span>Percent %</span><input type="number" step="0.5" min="0" max="100" required value={m.percent} onChange={(e) => setRows((prev) => prev.map((x, i) => i === idx ? { ...x, percent: e.target.value } : x))} /></label>
            <label className="field"><span>Due date</span><input type="date" required value={m.due_date || ''} onChange={(e) => setRows((prev) => prev.map((x, i) => i === idx ? { ...x, due_date: e.target.value } : x))} /></label>
          </div>
        ))}
        <div className="small">Total: <strong className="mono">{sum}%</strong></div>
        {err && <div className="alert alert-danger">{err}</div>}
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Schedule</button>
        </div>
      </form>
    </Modal>
  );
}

function ExpensesTab({ project: p, expenses, constants, isOwner, refresh, toast }) {
  const byCat = Object.fromEntries(constants.expense_categories.map((c) => [c, 0]));
  for (const e of expenses) byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount || 0);

  const [form, setForm] = useState({
    expense_date: todayISO(),
    category: constants.expense_categories[0] || 'plants',
    amount: '',
    description: '',
    vendor: '',
  });

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api(`/api/projects/${p.id}/expenses`, { method: 'POST', body: { ...form, amount: Number(form.amount) } });
      setForm((prev) => ({ ...prev, amount: '', description: '', vendor: '' }));
      toast('Expense logged');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const delExp = async (id) => {
    try {
      await api(`/api/expenses/${id}`, { method: 'DELETE' });
      toast('Expense deleted');
      refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="stack-lg">
      {isOwner && (
        <div className="grid-3">
          <div className="kpi-card"><div className="kpi-label">Payments Received</div><div className="kpi-value">{formatINR(p.payment_summary.total_received)}</div></div>
          <div className="kpi-card"><div className="kpi-label">Total Expenses</div><div className="kpi-value">{formatINR(p.total_expenses)}</div></div>
          <div className={`kpi-card kpi-profit ${p.profit < 0 ? 'kpi-negative' : ''}`}><div className="kpi-label">Project Profit (Owner)</div><div className="kpi-value">{formatINR(p.profit)}</div></div>
        </div>
      )}

      <div className="card">
        <div className="card-title"><span>Log Expense</span></div>
        <form onSubmit={handleAdd} className="grid-3">
          <label className="field"><span>Date *</span><input type="date" required value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} /></label>
          <label className="field"><span>Category *</span>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {constants.expense_categories.map((c) => <option key={c} value={c}>{c[0].toUpperCase() + c.slice(1)}</option>)}
            </select>
          </label>
          <label className="field"><span>Amount (₹) *</span><input type="number" step="0.01" min="1" required placeholder="e.g. 12000" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></label>
          <label className="field"><span>Description *</span><input type="text" required placeholder="e.g. 40 turf rolls" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <label className="field"><span>Vendor</span><input type="text" placeholder="Optional" value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} /></label>
          <div className="field" style={{ justifyContent: 'flex-end' }}><button type="submit" className="btn btn-primary">Add Expense</button></div>
        </form>
      </div>

      <div className="card">
        <div className="card-title"><span>Expense Breakdown</span><span className="mono">{formatINR(p.total_expenses)}</span></div>
        <div className="row" style={{ gap: 8, marginBottom: 14 }}>
          {constants.expense_categories.map((c) => (
            <span key={c} className="badge badge-neutral">{c}: <strong className="mono">{formatINR(byCat[c] || 0)}</strong></span>
          ))}
        </div>
        {expenses.length ? (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th className="right">Amount</th><th className="right">Action</th></tr></thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id}>
                    <td className="nowrap mono">{formatDateDMY(e.expense_date)}</td>
                    <td><span className="badge badge-sage">{e.category}</span></td>
                    <td>{e.description}</td>
                    <td className="small muted">{e.vendor || '—'}</td>
                    <td className="right mono"><strong>{formatINR(e.amount)}</strong></td>
                    <td className="right"><button className="btn btn-sm btn-danger-outline" onClick={() => delExp(e.id)}>Delete</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="empty-state">No expenses logged yet.</div>
        )}
      </div>
    </div>
  );
}

function ProjectStatusModal({ project: p, onClose, refresh, toast }) {
  const [form, setForm] = useState({
    title: p.title,
    day0_date: p.day0_date,
    assigned_supervisor: p.assigned_supervisor || '',
    status: p.status,
    hold_reason: p.hold_reason || '',
    lost_reason: p.lost_reason || '',
    notes: p.notes || '',
  });
  const [err, setErr] = useState('');

  const save = async (e) => {
    e.preventDefault();
    setErr('');
    try {
      await api(`/api/projects/${p.id}`, { method: 'PUT', body: form });
      toast('Project updated');
      onClose();
      refresh();
    } catch (e2) {
      setErr(e2.message);
    }
  };

  return (
    <Modal title={`Update ${p.code}`} onClose={onClose}>
      <form onSubmit={save} className="stack-md">
        <label className="field"><span>Project title</span><input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <div className="grid-2">
          <label className="field"><span>Day 0 date</span><input type="date" required value={form.day0_date} onChange={(e) => setForm({ ...form, day0_date: e.target.value })} /></label>
          <label className="field"><span>Supervisor</span><input type="text" value={form.assigned_supervisor} onChange={(e) => setForm({ ...form, assigned_supervisor: e.target.value })} /></label>
        </div>
        <label className="field"><span>Status</span>
          <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
            <option value="active">Active</option>
            <option value="on_hold">On Hold</option>
            <option value="completed">Completed</option>
            <option value="lost">Lost (reason required)</option>
          </select>
        </label>
        {form.status === 'on_hold' && (
          <label className="field"><span>Hold reason</span><textarea value={form.hold_reason} onChange={(e) => setForm({ ...form, hold_reason: e.target.value })} /></label>
        )}
        {form.status === 'lost' && (
          <label className="field"><span>Lost reason *</span><textarea value={form.lost_reason} onChange={(e) => setForm({ ...form, lost_reason: e.target.value })} placeholder="Why was this project lost?" /></label>
        )}
        <label className="field"><span>Notes</span><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
        {err && <div className="alert alert-danger">{err}</div>}
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Save Changes</button>
        </div>
      </form>
    </Modal>
  );
}
