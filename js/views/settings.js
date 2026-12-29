import { api, esc, formatDateDMY, toast } from '../api.js';

export async function renderSettings(root, { user }) {
  const isOwner = user.role === 'owner';
  const canEditStages = user.role === 'owner' || user.role === 'coordinator';

  const [{ stages }, backupsData, usersData] = await Promise.all([
    api('/api/settings/stages'),
    isOwner ? api('/api/backups') : Promise.resolve(null),
    isOwner ? api('/api/users') : Promise.resolve(null),
  ]);

  root.innerHTML = `
    <div class="stack-lg">
      <div class="page-head" style="margin-bottom:0">
        <div>
          <h2>Settings</h2>
          <p>Edit 90-day timeline target days, export Excel workbooks, manage backups, and add team members.</p>
        </div>
        <button class="btn btn-primary" data-download="/api/export/excel" data-filename="landscaping-export.xlsx">Export to Excel (.xlsx)</button>
      </div>

      <div class="card">
        <div class="card-title"><span>Project Timeline Target Days (0–90)</span></div>
        <form id="stage-settings-form" class="stack-md">
          <div class="table-wrap">
            <table>
              <thead><tr><th>#</th><th>Stage</th><th style="width:140px">Target Day</th></tr></thead>
              <tbody>
                ${stages.map((s) => `
                  <tr>
                    <td class="mono">${s.sort_order}</td>
                    <td><strong>${esc(s.label)}</strong></td>
                    <td>
                      <input type="number" min="0" max="90" data-stage-day="${esc(s.stage_key)}" value="${s.default_target_day}" ${canEditStages ? '' : 'disabled'} />
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          ${canEditStages ? `
            <div class="row-between">
              <label class="checkbox-row small">
                <input type="checkbox" id="apply-open-projects" checked />
                <span>Update target dates for uncompleted stages on active & on-hold projects</span>
              </label>
              <button type="submit" class="btn btn-primary btn-sm">Save Target Days</button>
            </div>
          ` : `<div class="xs muted">Only owner or coordinator can edit target days.</div>`}
        </form>
      </div>

      ${isOwner && backupsData ? `
        <div class="card">
          <div class="card-title">
            <span>Daily Database Backups</span>
            <button class="btn btn-sm btn-primary" id="btn-run-backup">Backup Now</button>
          </div>
          <p class="small muted" style="margin:0 0 12px">
            Automatic daily backup runs every day and keeps the latest 30 snapshots.
            Last backup: <strong>${backupsData.meta.last_backup_date ? formatDateDMY(backupsData.meta.last_backup_date) : 'Pending'}</strong>
          </p>
          <div id="backup-list">
            ${backupsData.backups.length ? `
              <div class="table-wrap">
                <table>
                  <thead><tr><th>File</th><th>Size</th><th class="right">Download</th></tr></thead>
                  <tbody>
                    ${backupsData.backups.map((b) => `
                      <tr>
                        <td class="mono small">${esc(b.file)}</td>
                        <td class="small">${Math.max(1, Math.round(b.size / 1024))} KB</td>
                        <td class="right"><button class="btn btn-sm" data-download="/api/backups/${encodeURIComponent(b.file)}/download" data-filename="${esc(b.file)}">Download</button></td>
                      </tr>
                    `).join('')}
                  </tbody>
                </table>
              </div>
            ` : `<div class="empty-state">No backups created yet.</div>`}
          </div>
        </div>
      ` : ''}

      ${isOwner && usersData ? `
        <div class="card">
          <div class="card-title"><span>Team Accounts</span></div>
          <div class="table-wrap" style="margin-bottom:16px">
            <table>
              <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Profit Access</th></tr></thead>
              <tbody>
                ${usersData.users.map((u) => `
                  <tr>
                    <td><strong>${esc(u.name)}</strong></td>
                    <td class="mono">${esc(u.username)}</td>
                    <td><span class="badge badge-sage">${esc(u.role)}</span></td>
                    <td>${u.role === 'owner' ? '<span class="badge badge-ok">Visible</span>' : '<span class="badge badge-neutral">Hidden</span>'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>

          <form id="add-user-form" class="grid-4">
            <label class="field"><span>Full name *</span><input name="name" type="text" required placeholder="e.g. Suresh K" /></label>
            <label class="field"><span>Username *</span><input name="username" type="text" required placeholder="suresh" /></label>
            <label class="field"><span>Password *</span><input name="password" type="password" required placeholder="min 6 chars" /></label>
            <label class="field"><span>Role *</span>
              <select name="role">
                <option value="coordinator">Coordinator</option>
                <option value="designer">Designer</option>
                <option value="supervisor">Supervisor</option>
                <option value="owner">Owner</option>
              </select>
            </label>
            <div style="grid-column:1/-1;display:flex;justify-content:flex-end">
              <button type="submit" class="btn btn-primary btn-sm">+ Add User</button>
            </div>
          </form>
        </div>
      ` : ''}
    </div>
  `;

  if (canEditStages) {
    root.querySelector('#stage-settings-form').onsubmit = async (e) => {
      e.preventDefault();
      const updated = [...root.querySelectorAll('[data-stage-day]')].map((inp) => ({
        stage_key: inp.dataset.stageDay,
        default_target_day: Number(inp.value || 0),
      }));
      try {
        await api('/api/settings/stages', {
          method: 'PUT',
          body: { stages: updated, apply_to_open_projects: root.querySelector('#apply-open-projects').checked },
        });
        toast('Target days updated');
        renderSettings(root, { user });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }

  if (isOwner) {
    root.querySelector('#btn-run-backup').onclick = async () => {
      try {
        const res = await api('/api/backups/run', { method: 'POST' });
        toast(`Backup created: ${res.result.file}`);
        renderSettings(root, { user });
      } catch (err) {
        toast(err.message, 'error');
      }
    };

    root.querySelector('#add-user-form').onsubmit = async (e) => {
      e.preventDefault();
      const fd = new FormData(e.target);
      try {
        await api('/api/users', {
          method: 'POST',
          body: { name: fd.get('name'), username: fd.get('username'), password: fd.get('password'), role: fd.get('role') },
        });
        toast('User added');
        renderSettings(root, { user });
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  }
}
