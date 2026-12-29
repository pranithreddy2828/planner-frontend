import { useCallback, useEffect, useState } from 'react';
import { api, formatDateDMY, formatINR, todayISO } from '../lib/api.js';
import Modal from '../components/Modal.jsx';
import StatusBadge from '../components/StatusBadge.jsx';

export function CustomerFormModal({ existing, onClose, onSaved, toast }) {
  const isEdit = Boolean(existing);
  const [name, setName] = useState(existing?.name || '');
  const [phone, setPhone] = useState(existing?.phone || '');
  const [altPhone, setAltPhone] = useState(existing?.alt_phone || '');
  const [email, setEmail] = useState(existing?.email || '');
  const [houseAddress, setHouseAddress] = useState(existing?.house_address || '');
  const [sameAsHouse, setSameAsHouse] = useState(existing ? Boolean(existing.same_as_house) : true);
  const [projectAddress, setProjectAddress] = useState(existing?.project_address || '');
  const [duplicates, setDuplicates] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 7) {
      setDuplicates([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const q = `/api/customers/check-phone?phone=${encodeURIComponent(phone.trim())}${isEdit ? `&excludeId=${existing.id}` : ''}`;
        const res = await api(q);
        setDuplicates(res.exists ? res.matches : []);
      } catch {}
    }, 240);
    return () => clearTimeout(timer);
  }, [phone, isEdit, existing?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const body = {
        name,
        phone,
        alt_phone: altPhone,
        email,
        house_address: houseAddress,
        same_as_house: sameAsHouse,
        project_address: sameAsHouse ? houseAddress : projectAddress,
      };
      const res = isEdit
        ? await api(`/api/customers/${existing.id}`, { method: 'PUT', body })
        : await api('/api/customers', { method: 'POST', body });
      toast(
        res.duplicate_warning?.length
          ? `Saved (note: phone matches ${res.duplicate_warning[0].name})`
          : isEdit ? 'Customer updated' : 'Customer created'
      );
      onSaved?.(res.customer);
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={isEdit ? `Edit Customer — ${existing.name}` : 'New Customer'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="stack-md">
        <label className="field">
          <span>Customer name *</span>
          <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Rajesh & Meera Nair" />
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Phone number *</span>
            <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 98450 12345" />
          </label>
          <label className="field">
            <span>Alternative number</span>
            <input type="tel" value={altPhone} onChange={(e) => setAltPhone(e.target.value)} placeholder="Optional" />
          </label>
        </div>
        {duplicates.length > 0 && (
          <div className="alert alert-warn">
            <strong>Phone number already exists:</strong>{' '}
            {duplicates.map((m) => `${m.name} (${m.phone})`).join(', ')}. One customer can have many projects — consider adding a project to the existing record.
          </div>
        )}
        <label className="field">
          <span>Email address</span>
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="client@example.com" />
        </label>
        <label className="field">
          <span>House address *</span>
          <textarea required value={houseAddress} onChange={(e) => setHouseAddress(e.target.value)} placeholder="House / flat, street, area, city" />
        </label>
        <label className="checkbox-row">
          <input
            type="checkbox"
            checked={sameAsHouse}
            onChange={(e) => {
              const checked = e.target.checked;
              setSameAsHouse(checked);
              if (!checked && !projectAddress.trim()) setProjectAddress(houseAddress);
            }}
          />
          <span>Project address is same as house address</span>
        </label>
        {!sameAsHouse && (
          <label className="field">
            <span>Project address *</span>
            <textarea required value={projectAddress} onChange={(e) => setProjectAddress(e.target.value)} placeholder="Site location address" />
          </label>
        )}
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Create customer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function NewProjectForCustomerModal({ customer, onClose, navigate, toast }) {
  const [title, setTitle] = useState('');
  const [projectAddress, setProjectAddress] = useState(customer.project_address || '');
  const [day0Date, setDay0Date] = useState(todayISO());
  const [supervisor, setSupervisor] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    try {
      const res = await api('/api/projects', {
        method: 'POST',
        body: {
          customer_id: customer.id,
          title,
          project_address: projectAddress,
          day0_date: day0Date,
          assigned_supervisor: supervisor,
          notes,
        },
      });
      toast('Project created');
      onClose();
      navigate(`projects/${res.project.id}`);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Modal title={`New Project — ${customer.name}`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="stack-md">
        <label className="field">
          <span>Project title *</span>
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Courtyard Garden & Drip System" />
        </label>
        <label className="field">
          <span>Project site address</span>
          <textarea value={projectAddress} onChange={(e) => setProjectAddress(e.target.value)} />
        </label>
        <div className="grid-2">
          <label className="field">
            <span>Day 0 (First call date) *</span>
            <input type="date" required value={day0Date} onChange={(e) => setDay0Date(e.target.value)} />
          </label>
          <label className="field">
            <span>Assigned supervisor</span>
            <input type="text" value={supervisor} onChange={(e) => setSupervisor(e.target.value)} placeholder="Optional" />
          </label>
        </div>
        <label className="field">
          <span>Notes</span>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Site notes, client preferences…" />
        </label>
        <div className="alert alert-info small">
          The 90-day deadline, 9 timeline stages, 8-item onboarding checklist, and default 50% / 40% / 10% payment schedule are generated automatically.
        </div>
        {error && <div className="alert alert-danger">{error}</div>}
        <div className="modal-foot">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn btn-primary">Create project</button>
        </div>
      </form>
    </Modal>
  );
}

export default function CustomersPage({ navigate, toast, onAuthFail }) {
  const [customers, setCustomers] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [editCustomer, setEditCustomer] = useState(undefined); // undefined=closed, null=new, obj=edit
  const [detailData, setDetailData] = useState(null);
  const [newProjCustomer, setNewProjCustomer] = useState(null);

  const load = useCallback(async (q = '') => {
    setLoading(true);
    try {
      const data = await api(`/api/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`);
      setCustomers(data.customers);
    } catch (err) {
      if (err.status === 401) onAuthFail?.();
      else toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [onAuthFail, toast]);

  useEffect(() => {
    const t = setTimeout(() => load(search.trim()), 180);
    return () => clearTimeout(t);
  }, [search, load]);

  const openDetail = async (id) => {
    try {
      setDetailData(await api(`/api/customers/${id}`));
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h2>Customers</h2>
          <p>One customer can hold multiple landscaping projects. Phone numbers are checked for duplicates.</p>
        </div>
        <button className="btn btn-primary" onClick={() => setEditCustomer(null)}>+ New Customer</button>
      </div>

      <div className="toolbar">
        <input
          className="search-input"
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, phone, email, or address…"
        />
      </div>

      {loading ? (
        <div className="empty-state">Loading customers…</div>
      ) : !customers.length ? (
        <div className="empty-state">No customers found. Add your first customer to start a project.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Customer</th>
                <th>Phone</th>
                <th>Addresses</th>
                <th>Projects</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {customers.map((c) => (
                <tr key={c.id}>
                  <td>
                    <strong>{c.name}</strong>
                    {c.email && <div className="xs muted">{c.email}</div>}
                  </td>
                  <td className="nowrap mono">
                    {c.phone}
                    {c.alt_phone && <div className="xs muted">Alt: {c.alt_phone}</div>}
                  </td>
                  <td className="small">
                    <div><span className="muted">House:</span> {c.house_address}</div>
                    <div><span className="muted">Site:</span> {c.same_as_house ? <em>Same as house</em> : c.project_address}</div>
                  </td>
                  <td><span className="badge badge-sage">{c.project_count} project{c.project_count === 1 ? '' : 's'}</span></td>
                  <td className="right nowrap">
                    <button className="btn btn-sm" onClick={() => openDetail(c.id)}>View</button>{' '}
                    <button className="btn btn-sm" onClick={() => setEditCustomer(c)}>Edit</button>{' '}
                    <button className="btn btn-primary btn-sm" onClick={() => setNewProjCustomer(c)}>+ Project</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editCustomer !== undefined && (
        <CustomerFormModal
          existing={editCustomer}
          toast={toast}
          onClose={() => setEditCustomer(undefined)}
          onSaved={() => load(search.trim())}
        />
      )}

      {detailData && (
        <Modal title={detailData.customer.name} wide onClose={() => setDetailData(null)}>
          <div className="stack-md">
            <div className="grid-2 small">
              <div>
                <div className="muted xs">Phone</div>
                <strong className="mono">{detailData.customer.phone}</strong>
                {detailData.customer.alt_phone && <div className="muted">Alt: {detailData.customer.alt_phone}</div>}
              </div>
              <div>
                <div className="muted xs">Email</div>
                <strong>{detailData.customer.email || '—'}</strong>
              </div>
              <div>
                <div className="muted xs">House Address</div>
                <div>{detailData.customer.house_address}</div>
              </div>
              <div>
                <div className="muted xs">Project Address</div>
                <div>{detailData.customer.same_as_house ? <em>Same as house address</em> : detailData.customer.project_address}</div>
              </div>
            </div>
            <div className="row-between">
              <strong>Projects ({detailData.projects.length})</strong>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  const cust = detailData.customer;
                  setDetailData(null);
                  setNewProjCustomer(cust);
                }}
              >
                + Add Project
              </button>
            </div>
            {detailData.projects.length ? (
              <div className="table-wrap">
                <table>
                  <thead><tr><th>Code</th><th>Project</th><th>Day 0</th><th>90-Day Deadline</th><th>Status</th><th className="right">Value</th></tr></thead>
                  <tbody>
                    {detailData.projects.map((p) => (
                      <tr key={p.id} style={{ cursor: 'pointer' }} onClick={() => { setDetailData(null); navigate(`projects/${p.id}`); }}>
                        <td className="mono">{p.code}</td>
                        <td><strong>{p.title}</strong><div className="xs muted">{p.current_stage}</div></td>
                        <td className="nowrap">{formatDateDMY(p.day0_date)}</td>
                        <td className="nowrap">{formatDateDMY(p.deadline_date)}</td>
                        <td><StatusBadge status={p.status} /></td>
                        <td className="right mono">{formatINR(p.contract_value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="empty-state">No projects yet for this customer.</div>
            )}
          </div>
        </Modal>
      )}

      {newProjCustomer && (
        <NewProjectForCustomerModal
          customer={newProjCustomer}
          navigate={navigate}
          toast={toast}
          onClose={() => setNewProjCustomer(null)}
        />
      )}
    </div>
  );
}
