import { useCallback, useEffect, useState } from 'react';
import { api, downloadFile, formatDateDMY } from '../lib/api.js';

export default function SettingsPage({ user, toast, onAuthFail }) {
  const isOwner = user.role === 'owner';
  const canEditStages = user.role === 'owner' || user.role === 'coordinator';

  const [stages, setStages] = useState([]);
  const [applyOpen, setApplyOpen] = useState(true);
  const [backupsData, setBackupsData] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);

  const [newUser, setNewUser] = useState({ name: '', username: '', password: '', role: 'coordinator' });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, bRes, uRes] = await Promise.all([
        api('/api/settings/stages'),
        isOwner ? api('/api/backups') : Promise.resolve(null),
        isOwner ? api('/api/users') : Promise.resolve(null),
      ]);
      setStages(sRes.stages);
      setBackupsData(bRes);
      setUsers(uRes?.users || []);
    } catch (err) {
      if (err.status === 401) onAuthFail?.();
      else toast(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [isOwner, onAuthFail, toast]);

  useEffect(() => { load(); }, [load]);

  const handleSaveStages = async (e) => {
    e.preventDefault();
    try {
      await api('/api/settings/stages', {
        method: 'PUT',
        body: {
          stages: stages.map((s) => ({ stage_key: s.stage_key, default_target_day: Number(s.default_target_day || 0) })),
          apply_to_open_projects: applyOpen,
        },
      });
      toast('Target days updated');
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const handleRunBackup = async () => {
    try {
      const res = await api('/api/backups/run', { method: 'POST' });
      toast(`Backup created: ${res.result.file}`);
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  const handleAddUser = async (e) => {
    e.preventDefault();
    try {
      await api('/api/users', { method: 'POST', body: newUser });
      toast('User added');
      setNewUser({ name: '', username: '', password: '', role: 'coordinator' });
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  if (loading) return <div className="empty-state">Loading settings…</div>;

  return (
    <div className="stack-lg">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>Settings</h2>
          <p>Edit 90-day timeline target days, export Excel workbooks, manage backups, and add team members.</p>
        </div>
        <button className="btn btn-primary" onClick={() => downloadFile('/api/export/excel', 'landscaping-export.xlsx', (m) => toast(m, 'error'))}>
          Export to Excel (.xlsx)
        </button>
      </div>

      <div className="card">
        <div className="card-title"><span>Project Timeline Target Days (0–90)</span></div>
        <form onSubmit={handleSaveStages} className="stack-md">
          <div className="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Stage</th><th style={{ width: 140 }}>Target Day</th></tr></thead>
              <tbody>
                {stages.map((s) => (
                  <tr key={s.stage_key}>
                    <td className="mono">{s.sort_order}</td>
                    <td><strong>{s.label}</strong></td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max="90"
                        disabled={!canEditStages}
                        value={s.default_target_day}
                        onChange={(e) => {
                          const val = e.target.value;
                          setStages((prev) => prev.map((x) => x.stage_key === s.stage_key ? { ...x, default_target_day: val } : x));
                        }}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {canEditStages ? (
            <div className="row-between">
              <label className="checkbox-row small">
                <input type="checkbox" checked={applyOpen} onChange={(e) => setApplyOpen(e.target.checked)} />
                <span>Update target dates for uncompleted stages on active & on-hold projects</span>
              </label>
              <button type="submit" className="btn btn-primary btn-sm">Save Target Days</button>
            </div>
          ) : (
            <div className="xs muted">Only owner or coordinator can edit target days.</div>
          )}
        </form>
      </div>

      {isOwner && backupsData && (
        <div className="card">
          <div className="card-title">
            <span>Daily Database Backups</span>
            <button className="btn btn-sm btn-primary" onClick={handleRunBackup}>Backup Now</button>
          </div>
          <p className="small muted" style={{ margin: '0 0 12px' }}>
            Automatic daily backup runs every day in MongoDB and keeps the latest 30 snapshots.
            Last backup: <strong>{backupsData.meta?.last_backup_date ? formatDateDMY(backupsData.meta.last_backup_date) : 'Pending'}</strong>
          </p>
          {backupsData.backups.length ? (
            <div className="table-wrap">
              <table>
                <thead><tr><th>File</th><th>Size</th><th className="right">Download</th></tr></thead>
                <tbody>
                  {backupsData.backups.map((b) => (
                    <tr key={b.file}>
                      <td className="mono small">{b.file}</td>
                      <td className="small">{Math.max(1, Math.round(b.size / 1024))} KB</td>
                      <td className="right">
                        <button
                          className="btn btn-sm"
                          onClick={() => downloadFile(`/api/backups/${encodeURIComponent(b.file)}/download`, b.file, (m) => toast(m, 'error'))}
                        >
                          Download
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="empty-state">No backups created yet.</div>
          )}
        </div>
      )}

      {isOwner && (
        <div className="card">
          <div className="card-title"><span>Team Accounts</span></div>
          <div className="table-wrap" style={{ marginBottom: 16 }}>
            <table>
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Profit Access</th></tr></thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td className="mono">{u.username}</td>
                    <td><span className="badge badge-sage">{u.role}</span></td>
                    <td>{u.role === 'owner' ? <span className="badge badge-ok">Visible</span> : <span className="badge badge-neutral">Hidden</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form onSubmit={handleAddUser} className="grid-4">
            <label className="field"><span>Full name *</span><input type="text" required value={newUser.name} onChange={(e) => setNewUser({ ...newUser, name: e.target.value })} placeholder="e.g. Suresh K" /></label>
            <label className="field"><span>Username *</span><input type="text" required value={newUser.username} onChange={(e) => setNewUser({ ...newUser, username: e.target.value })} placeholder="suresh" /></label>
            <label className="field"><span>Password *</span><input type="password" required value={newUser.password} onChange={(e) => setNewUser({ ...newUser, password: e.target.value })} placeholder="min 6 chars" /></label>
            <label className="field"><span>Role *</span>
              <select value={newUser.role} onChange={(e) => setNewUser({ ...newUser, role: e.target.value })}>
                <option value="coordinator">Coordinator</option>
                <option value="designer">Designer</option>
                <option value="supervisor">Supervisor</option>
                <option value="owner">Owner</option>
              </select>
            </label>
            <div style={{ gridColumn: '1/-1', display: 'flex', justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary btn-sm">+ Add User</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
