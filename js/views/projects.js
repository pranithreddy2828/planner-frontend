import { api, esc, formatDateDMY, formatINR, openModal, statusBadge, toast, todayISO } from '../api.js';
import { openCustomerModal } from './customers.js';

export async function renderProjects(root, { navigate, user }) {
  const isOwner = user.role === 'owner';
  let activeStatus = 'all';

  root.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Projects</h2>
        <p>Track every landscaping project from first call to final payment within 90 days.</p>
      </div>
      <div class="row">
        <button class="btn" data-download="/api/export/excel" data-filename="landscaping-export.xlsx">Export Excel</button>
        <button class="btn btn-primary" id="btn-new-project">+ New Project</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="pills" id="status-pills">
        <button class="pill active" data-status="all">All</button>
        <button class="pill" data-status="active">Active</button>
        <button class="pill" data-status="on_hold">On Hold</button>
        <button class="pill" data-status="completed">Completed</button>
        <button class="pill" data-status="lost">Lost</button>
      </div>
      <input class="search-input" id="proj-search" type="text" placeholder="Search project code, title, customer…" />
    </div>

    <div id="proj-list" class="grid-2"><div class="empty-state">Loading projects…</div></div>
  `;

  const listEl = root.querySelector('#proj-list');
  const searchEl = root.querySelector('#proj-search');

  async function load() {
    const q = searchEl.value.trim();
    const params = new URLSearchParams();
    if (activeStatus !== 'all') params.set('status', activeStatus);
    if (q) params.set('q', q);
    const data = await api(`/api/projects?${params.toString()}`);
    const projects = data.projects;

    if (!projects.length) {
      listEl.innerHTML = `<div class="empty-state">No projects match this filter.</div>`;
      return;
    }

    listEl.innerHTML = projects.map((p) => {
      const donePct = Math.round((p.checklist_done / Math.max(1, p.checklist_total)) * 100);
      const deadlineBadge = p.status === 'completed'
        ? `<span class="badge badge-ok">Closed</span>`
        : p.status === 'lost'
          ? `<span class="badge badge-neutral">Lost</span>`
          : p.days_to_deadline < 0
            ? `<span class="badge badge-danger">${Math.abs(p.days_to_deadline)}d past 90d</span>`
            : `<span class="badge ${p.days_to_deadline <= 14 ? 'badge-warn' : 'badge-sage'}">${p.days_to_deadline}d left</span>`;

      return `
        <article class="project-card ${p.overdue_stage_count > 0 ? 'has-overdue' : ''}" data-open="${p.id}">
          <div class="row-between">
            <span class="xs mono muted">${esc(p.code)}</span>
            <div class="row">
              ${p.overdue_stage_count > 0 ? `<span class="badge badge-danger">${p.overdue_stage_count} overdue</span>` : ''}
              ${statusBadge(p.status)}
            </div>
          </div>
          <div>
            <div style="font-size:16px;font-weight:700">${esc(p.title)}</div>
            <div class="small muted">${esc(p.customer?.name || '—')} • ${esc(p.customer?.phone || '')}</div>
          </div>
          <div class="project-meta">
            <span><strong>Day 0:</strong> ${formatDateDMY(p.day0_date)}</span>
            <span><strong>90d Deadline:</strong> ${formatDateDMY(p.deadline_date)} ${deadlineBadge}</span>
          </div>
          <div class="small">
            <strong>Current stage:</strong> ${esc(p.current_stage)}
            ${p.status === 'lost' && p.lost_reason ? `<div class="xs" style="color:var(--danger);margin-top:3px">Reason: ${esc(p.lost_reason)}</div>` : ''}
            ${p.status === 'on_hold' && p.hold_reason ? `<div class="xs" style="color:var(--warn);margin-top:3px">Hold: ${esc(p.hold_reason)}</div>` : ''}
          </div>
          <div>
            <div class="row-between xs muted" style="margin-bottom:4px">
              <span>Onboarding checklist</span>
              <span class="mono">${p.checklist_done}/${p.checklist_total}</span>
            </div>
            <div class="progress-bar"><span style="width:${donePct}%"></span></div>
          </div>
          <div class="row-between small" style="padding-top:6px;border-top:1px solid var(--line)">
            <div>
              <div class="xs muted">Contract Value</div>
              <strong class="mono">${formatINR(p.contract_value)}</strong>
            </div>
            <div class="right">
              <div class="xs muted">Outstanding</div>
              <strong class="mono" style="color:${p.payment_summary.overdue_amount > 0 ? 'var(--danger)' : 'inherit'}">${formatINR(p.payment_summary.outstanding)}</strong>
            </div>
            ${isOwner ? `
              <div class="right">
                <div class="xs muted">Profit</div>
                <strong class="mono" style="color:${p.profit < 0 ? 'var(--danger)' : 'var(--ok)'}">${formatINR(p.profit)}</strong>
              </div>
            ` : ''}
          </div>
        </article>
      `;
    }).join('');

    listEl.querySelectorAll('[data-open]').forEach((card) => {
      card.onclick = () => navigate(`projects/${card.dataset.open}`);
    });
  }

  root.querySelectorAll('#status-pills .pill').forEach((btn) => {
    btn.onclick = () => {
      root.querySelectorAll('#status-pills .pill').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      activeStatus = btn.dataset.status;
      load();
    };
  });

  let timer;
  searchEl.oninput = () => {
    clearTimeout(timer);
    timer = setTimeout(load, 180);
  };

  root.querySelector('#btn-new-project').onclick = async () => {
    const custData = await api('/api/customers');
    const customers = custData.customers;
    openModal({
      title: 'New Project',
      bodyHtml: `
        <form id="new-proj-form" class="stack-md">
          <label class="field">
            <span>Customer *</span>
            <div class="row" style="flex-wrap:nowrap">
              <select name="customer_id" id="np-cust-sel" required style="flex:1">
                ${customers.length ? customers.map((c) => `<option value="${c.id}" data-addr="${esc(c.project_address)}">${esc(c.name)} (${esc(c.phone)})</option>`).join('') : '<option value="">No customers yet</option>'}
              </select>
              <button type="button" class="btn btn-sm" id="np-add-cust">+ New</button>
            </div>
          </label>
          <label class="field">
            <span>Project title *</span>
            <input name="title" type="text" required placeholder="e.g. Terrace Lawn & Pergola" />
          </label>
          <label class="field">
            <span>Project address</span>
            <textarea name="project_address" id="np-addr">${esc(customers[0]?.project_address || '')}</textarea>
          </label>
          <div class="grid-2">
            <label class="field">
              <span>Day 0 (First call date) *</span>
              <input name="day0_date" type="date" required value="${todayISO()}" />
            </label>
            <label class="field">
              <span>Supervisor</span>
              <input name="assigned_supervisor" type="text" placeholder="Optional" />
            </label>
          </div>
          <label class="field">
            <span>Notes</span>
            <textarea name="notes" placeholder="Optional client requirements"></textarea>
          </label>
          <div id="np-error" class="alert alert-danger hidden"></div>
          <div class="modal-foot">
            <button type="button" class="btn" id="np-close">Cancel</button>
            <button type="submit" class="btn btn-primary" ${customers.length ? '' : 'disabled'}>Create Project</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        const sel = body.querySelector('#np-cust-sel');
        const addr = body.querySelector('#np-addr');
        sel.onchange = () => {
          const opt = sel.selectedOptions[0];
          if (opt) addr.value = opt.dataset.addr || '';
        };
        body.querySelector('#np-add-cust').onclick = () => {
          close();
          openCustomerModal(null, () => root.querySelector('#btn-new-project').click(), navigate);
        };
        body.querySelector('#np-close').onclick = close;
        body.querySelector('#new-proj-form').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          try {
            const res = await api('/api/projects', {
              method: 'POST',
              body: {
                customer_id: Number(fd.get('customer_id')),
                title: fd.get('title'),
                project_address: fd.get('project_address'),
                day0_date: fd.get('day0_date'),
                assigned_supervisor: fd.get('assigned_supervisor'),
                notes: fd.get('notes'),
              },
            });
            toast('Project created');
            close();
            navigate(`projects/${res.project.id}`);
          } catch (err) {
            const errEl = body.querySelector('#np-error');
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
          }
        };
      },
    });
  };

  await load();
}
