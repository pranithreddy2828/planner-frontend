import { api, esc, formatDateDMY, formatINR, openModal, statusBadge, toast, todayISO } from '../api.js';

export async function renderProjectDetail(root, { projectId, navigate, user, constants }) {
  const isOwner = user.role === 'owner';
  let activeTab = 'timeline';
  let state = null;

  async function refresh() {
    state = await api(`/api/projects/${projectId}`);
    draw();
  }

  function draw() {
    const { project: p, quotations, payments, expenses, files } = state;
    const deadlineText = p.status === 'completed'
      ? 'Closed'
      : p.status === 'lost'
        ? 'Lost'
        : p.days_to_deadline < 0
          ? `${Math.abs(p.days_to_deadline)}d past 90d limit`
          : `${p.days_to_deadline}d remaining`;
    const deadlineCls = p.days_to_deadline < 0 && p.status === 'active' ? 'badge-danger' : p.days_to_deadline <= 14 && p.status === 'active' ? 'badge-warn' : 'badge-sage';

    root.innerHTML = `
      <div class="stack-md">
        <div class="row-between">
          <button class="btn btn-ghost btn-sm" id="pd-back">← All Projects</button>
          <div class="row">
            <button class="btn btn-sm" id="pd-edit-status">Status / Details</button>
            <button class="btn btn-sm" data-download="/api/export/excel" data-filename="landscaping-export.xlsx">Export Excel</button>
          </div>
        </div>

        <div class="card">
          <div class="row-between">
            <div>
              <div class="xs mono muted">${esc(p.code)}</div>
              <h2 style="margin:2px 0 4px;font-size:22px">${esc(p.title)}</h2>
              <div class="small muted">${esc(p.customer?.name || '')} • <span class="mono">${esc(p.customer?.phone || '')}</span> • ${esc(p.project_address)}</div>
            </div>
            <div class="row">
              ${statusBadge(p.status)}
              <span class="badge ${deadlineCls}">${deadlineText}</span>
            </div>
          </div>

          ${p.status === 'lost' && p.lost_reason ? `<div class="alert alert-danger small" style="margin-top:12px"><strong>Lost reason:</strong> ${esc(p.lost_reason)}</div>` : ''}
          ${p.status === 'on_hold' && p.hold_reason ? `<div class="alert alert-warn small" style="margin-top:12px"><strong>On hold:</strong> ${esc(p.hold_reason)}</div>` : ''}

          <div class="grid-4" style="margin-top:14px">
            <div><div class="xs muted">Day 0 (First call)</div><strong class="mono">${formatDateDMY(p.day0_date)}</strong></div>
            <div><div class="xs muted">90-Day Deadline</div><strong class="mono">${formatDateDMY(p.deadline_date)}</strong></div>
            <div><div class="xs muted">Contract Value</div><strong class="mono">${formatINR(p.contract_value)}</strong></div>
            <div><div class="xs muted">Outstanding</div><strong class="mono" style="color:${p.payment_summary.overdue_amount > 0 ? 'var(--danger)' : 'inherit'}">${formatINR(p.payment_summary.outstanding)}</strong></div>
          </div>

          ${isOwner ? `
            <div class="row small" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--line);gap:18px">
              <span><strong>Received:</strong> <span class="mono">${formatINR(p.payment_summary.total_received)}</span></span>
              <span><strong>Expenses:</strong> <span class="mono">${formatINR(p.total_expenses)}</span></span>
              <span><strong>Profit (Owner only):</strong> <strong class="mono" style="color:${p.profit < 0 ? 'var(--danger)' : 'var(--ok)'}">${formatINR(p.profit)}</strong></span>
            </div>
          ` : ''}
        </div>

        <div class="tabs" id="pd-tabs">
          <button class="tab-btn ${activeTab === 'timeline' ? 'active' : ''}" data-tab="timeline">Timeline ${p.overdue_stage_count ? `<span class="badge badge-danger" style="margin-left:4px">${p.overdue_stage_count}</span>` : ''}</button>
          <button class="tab-btn ${activeTab === 'checklist' ? 'active' : ''}" data-tab="checklist">Checklist (${p.checklist_done}/${p.checklist_total})</button>
          <button class="tab-btn ${activeTab === 'quotations' ? 'active' : ''}" data-tab="quotations">Quotations (${quotations.length})</button>
          <button class="tab-btn ${activeTab === 'payments' ? 'active' : ''}" data-tab="payments">Payments (${payments.length})</button>
          <button class="tab-btn ${activeTab === 'expenses' ? 'active' : ''}" data-tab="expenses">Expenses (${expenses.length})</button>
        </div>

        <div id="pd-tab-content"></div>
      </div>
    `;

    root.querySelector('#pd-back').onclick = () => navigate('projects');
    root.querySelector('#pd-edit-status').onclick = () => openProjectStatusModal(p, refresh);
    root.querySelectorAll('#pd-tabs .tab-btn').forEach((btn) => {
      btn.onclick = () => {
        activeTab = btn.dataset.tab;
        draw();
      };
    });

    const content = root.querySelector('#pd-tab-content');
    if (activeTab === 'timeline') renderTimelineTab(content, p, refresh);
    else if (activeTab === 'checklist') renderChecklistTab(content, p, files, refresh);
    else if (activeTab === 'quotations') renderQuotationsTab(content, p, quotations, refresh);
    else if (activeTab === 'payments') renderPaymentsTab(content, p, payments, constants, refresh);
    else if (activeTab === 'expenses') renderExpensesTab(content, p, expenses, constants, isOwner, refresh);
  }

  await refresh();
}

function renderTimelineTab(el, p, refresh) {
  el.innerHTML = `
    <div class="stack-md">
      ${!p.checklist_complete ? `<div class="alert alert-warn small"><strong>Execution gate locked:</strong> Complete all ${p.checklist_total} onboarding checklist items (${p.checklist_done}/${p.checklist_total} done) before entering an actual date for <em>Execution start</em>.</div>` : `<div class="alert alert-ok small">All ${p.checklist_total} onboarding checklist items are ticked. Execution can start.</div>`}
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Stage</th>
              <th>Target Day</th>
              <th>Target Date</th>
              <th>Actual Date</th>
              <th>Status</th>
              <th class="right">Save</th>
            </tr>
          </thead>
          <tbody>
            ${p.stages.map((s) => `
              <tr class="${s.overdue ? 'row-overdue' : ''}" data-stage-row="${esc(s.stage_key)}">
                <td><strong>${esc(s.label)}</strong></td>
                <td class="mono">Day ${s.target_day}</td>
                <td class="nowrap mono">${formatDateDMY(s.target_date)}</td>
                <td>
                  <input type="date" class="st-date" value="${esc(s.actual_date || '')}" style="min-width:142px;padding:6px 8px;min-height:36px" />
                </td>
                <td>
                  ${s.overdue
                    ? `<span class="badge badge-danger">${esc(s.status_label)}</span>`
                    : s.state === 'completed'
                      ? `<span class="badge badge-ok">Completed</span>`
                      : s.state === 'due_today'
                        ? `<span class="badge badge-warn">Due today</span>`
                        : `<span class="badge badge-neutral">${esc(s.status_label)}</span>`}
                </td>
                <td class="right nowrap">
                  <button class="btn btn-sm btn-primary st-save">Save</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="xs muted">Overdue stages are highlighted in red (either pending past target date or completed after target date). Edit default target days in <strong>Settings</strong>.</div>
    </div>
  `;

  el.querySelectorAll('[data-stage-row]').forEach((row) => {
    const key = row.dataset.stageRow;
    const input = row.querySelector('.st-date');
    row.querySelector('.st-save').onclick = async () => {
      try {
        await api(`/api/projects/${p.id}/stages/${key}`, {
          method: 'PUT',
          body: { actual_date: input.value },
        });
        toast('Stage date saved');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
        if (err.data?.missing_items?.length) {
          openModal({
            title: 'Onboarding Checklist Incomplete',
            bodyHtml: `
              <div class="stack-md">
                <div class="alert alert-danger">Execution cannot start until all 8 onboarding checklist items are ticked.</div>
                <ul style="margin:0;padding-left:18px;font-size:14px">
                  ${err.data.missing_items.map((m) => `<li>${esc(m)}</li>`).join('')}
                </ul>
              </div>
            `,
          });
        }
      }
    };
  });
}

function renderChecklistTab(el, p, files, refresh) {
  el.innerHTML = `
    <div class="stack-lg">
      <div class="card">
        <div class="card-title">
          <span>Client Onboarding Checklist</span>
          <span class="badge ${p.checklist_complete ? 'badge-ok' : 'badge-warn'}">${p.checklist_done}/${p.checklist_total} ticked</span>
        </div>
        <p class="small muted" style="margin:0 0 12px">All 8 items must be ticked before execution can start.</p>
        <div class="stack-sm">
          ${p.checklist.map((item) => `
            <label class="check-item ${item.checked ? 'done' : ''}">
              <input type="checkbox" data-chk="${esc(item.item_key)}" ${item.checked ? 'checked' : ''} />
              <div>
                <div style="font-weight:600;font-size:14px">${esc(item.label)}</div>
                ${item.checked && item.checked_by ? `<div class="xs muted">Ticked by ${esc(item.checked_by)} on ${formatDateDMY(item.checked_at?.slice(0, 10))}</div>` : ''}
              </div>
            </label>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>Site Measurements & Photos</span></div>
        <form id="file-upload-form" class="row" style="margin-bottom:14px">
          <select name="file_type" style="width:auto;min-width:150px">
            <option value="photo">Site Photo</option>
            <option value="measurement">Measurement Doc</option>
            <option value="other">Other</option>
          </select>
          <input type="file" name="file" required style="flex:1;min-width:180px" />
          <button type="submit" class="btn btn-primary btn-sm">Upload</button>
        </form>
        ${files.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>File</th><th>Type</th><th>Uploaded By</th><th>Date</th><th class="right">Action</th></tr></thead>
              <tbody>
                ${files.map((f) => `
                  <tr>
                    <td><strong>${esc(f.original_name)}</strong> <span class="xs muted">(${Math.max(1, Math.round(f.size / 1024))} KB)</span></td>
                    <td><span class="badge badge-neutral">${esc(f.file_type)}</span></td>
                    <td class="small">${esc(f.uploaded_by)}</td>
                    <td class="nowrap small">${formatDateDMY(f.uploaded_at?.slice(0, 10))}</td>
                    <td class="right nowrap">
                      <button class="btn btn-sm" data-download="/api/files/${f.id}/download" data-filename="${esc(f.original_name)}">Download</button>
                      <button class="btn btn-sm btn-danger-outline" data-delfile="${f.id}">Delete</button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No site photos or measurements uploaded yet.</div>`}
      </div>
    </div>
  `;

  el.querySelectorAll('[data-chk]').forEach((box) => {
    box.onchange = async () => {
      try {
        await api(`/api/projects/${p.id}/checklist/${box.dataset.chk}`, {
          method: 'PUT',
          body: { checked: box.checked },
        });
        toast(box.checked ? 'Checklist item ticked' : 'Checklist item unticked');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
        box.checked = !box.checked;
      }
    };
  });

  el.querySelector('#file-upload-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/projects/${p.id}/files`, { method: 'POST', body: fd, isForm: true });
      toast('File uploaded');
      await refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  el.querySelectorAll('[data-delfile]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/files/${btn.dataset.delfile}`, { method: 'DELETE' });
        toast('File deleted');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function renderQuotationsTab(el, p, quotations, refresh) {
  el.innerHTML = `
    <div class="stack-md">
      <div class="row-between">
        <div>
          <strong>Quotations & Versions</strong>
          <div class="xs muted">Accepting a quotation automatically sets the project contract value.</div>
        </div>
        <button class="btn btn-primary btn-sm" id="btn-new-quote">+ New Quotation Version</button>
      </div>

      ${quotations.length ? quotations.map((q) => `
        <div class="card">
          <div class="row-between" style="margin-bottom:10px">
            <div>
              <div class="row">
                <strong style="font-size:16px">v${q.version} — ${esc(q.title)}</strong>
                ${statusBadge(q.status)}
              </div>
              <div class="xs muted" style="margin-top:3px">
                Created ${formatDateDMY(q.created_at?.slice(0, 10))}
                ${q.sent_date ? ` • Sent ${formatDateDMY(q.sent_date)}` : ''}
                ${q.accepted_date ? ` • Accepted ${formatDateDMY(q.accepted_date)}` : ''}
                • Valid until ${formatDateDMY(q.valid_until)}
              </div>
            </div>
            <div class="row">
              <button class="btn btn-sm" data-download="/api/quotations/${q.id}/pdf" data-filename="${esc(p.code)}-quotation-v${q.version}.pdf">PDF Copy</button>
              <button class="btn btn-sm" data-revise="${q.id}">Revise → v${(quotations[0]?.version || 1) + 1}</button>
              ${q.status === 'draft' ? `<button class="btn btn-sm" data-qstatus="${q.id}:sent">Mark Sent</button>` : ''}
              ${q.status !== 'accepted' ? `<button class="btn btn-primary btn-sm" data-qstatus="${q.id}:accepted">Accept Quote</button>` : ''}
              ${q.status === 'sent' ? `<button class="btn btn-sm btn-danger-outline" data-qstatus="${q.id}:rejected">Reject</button>` : ''}
            </div>
          </div>
          <div class="table-wrap">
            <table>
              <thead><tr><th>Description</th><th>Unit</th><th class="right">Qty</th><th class="right">Rate</th><th class="right">Amount</th></tr></thead>
              <tbody>
                ${q.items.map((it) => `
                  <tr>
                    <td>${esc(it.description)}</td>
                    <td>${esc(it.unit)}</td>
                    <td class="right mono">${it.qty}</td>
                    <td class="right mono">${formatINR(it.rate)}</td>
                    <td class="right mono">${formatINR(it.amount)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
          <div class="row-between small" style="margin-top:10px">
            <span class="muted">${esc(q.notes || '')}</span>
            <div class="right mono">
              Subtotal: ${formatINR(q.subtotal)} • GST (${q.gst_percent}%): ${formatINR(q.total - q.subtotal)} •
              <strong style="font-size:15px;color:var(--brand)">Total: ${formatINR(q.total)}</strong>
            </div>
          </div>
        </div>
      `).join('') : `<div class="empty-state">No quotations yet. Create v1 to quote this project.</div>`}
    </div>
  `;

  el.querySelector('#btn-new-quote').onclick = () => openQuotationModal(p, null, refresh);
  el.querySelectorAll('[data-revise]').forEach((btn) => {
    const src = quotations.find((q) => q.id === Number(btn.dataset.revise));
    btn.onclick = () => openQuotationModal(p, src, refresh);
  });
  el.querySelectorAll('[data-qstatus]').forEach((btn) => {
    btn.onclick = async () => {
      const [id, status] = btn.dataset.qstatus.split(':');
      try {
        await api(`/api/quotations/${id}/status`, { method: 'POST', body: { status } });
        toast(status === 'accepted' ? 'Quotation accepted — contract value updated' : `Quotation marked ${status}`);
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function openQuotationModal(p, sourceQuote, refresh) {
  const initialItems = sourceQuote?.items?.length
    ? sourceQuote.items.map((it) => ({ description: it.description, unit: it.unit, qty: it.qty, rate: it.rate }))
    : [{ description: '', unit: 'sqft', qty: 1, rate: 0 }];

  openModal({
    title: sourceQuote ? `Revise Quotation (from v${sourceQuote.version})` : 'New Quotation',
    wide: true,
    bodyHtml: `
      <form id="q-form" class="stack-md">
        <div class="grid-2">
          <label class="field">
            <span>Quotation title *</span>
            <input name="title" type="text" required value="${esc(sourceQuote ? `${sourceQuote.title.replace(/\s*v\d+$/i, '')}` : `${p.title} Proposal`)}" />
          </label>
          <div class="grid-2">
            <label class="field">
              <span>GST %</span>
              <input name="gst_percent" id="q-gst" type="number" min="0" max="100" step="0.5" value="${sourceQuote?.gst_percent ?? 18}" />
            </label>
            <label class="field">
              <span>Status</span>
              <select name="status">
                <option value="draft">Draft</option>
                <option value="sent">Sent</option>
              </select>
            </label>
          </div>
        </div>

        <div>
          <div class="row-between" style="margin-bottom:8px">
            <strong class="small">Line items</strong>
            <button type="button" class="btn btn-sm" id="q-add-item">+ Add Row</button>
          </div>
          <div id="q-items" class="stack-sm"></div>
        </div>

        <div class="card compact" style="background:var(--surface-alt)">
          <div class="row-between small">
            <span>Subtotal: <strong class="mono" id="q-sub">₹0</strong></span>
            <span>GST: <strong class="mono" id="q-gst-amt">₹0</strong></span>
            <span style="font-size:15px">Total: <strong class="mono" id="q-tot" style="color:var(--brand)">₹0</strong></span>
          </div>
        </div>

        <label class="field">
          <span>Notes & Terms</span>
          <textarea name="notes">${esc(sourceQuote?.notes || 'Prices include supply, installation, and 30-day plant care support.')}</textarea>
        </label>
        <div id="q-err" class="alert alert-danger hidden"></div>
        <div class="modal-foot">
          <button type="button" class="btn" id="q-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Quotation</button>
        </div>
      </form>
    `,
    onMount(body, close) {
      const itemsWrap = body.querySelector('#q-items');
      const gstEl = body.querySelector('#q-gst');

      function calcTotals() {
        let sub = 0;
        itemsWrap.querySelectorAll('.quote-item-row').forEach((row) => {
          const qty = Number(row.querySelector('.qi-qty').value || 0);
          const rate = Number(row.querySelector('.qi-rate').value || 0);
          sub += qty * rate;
        });
        const gst = Number(gstEl.value || 0);
        const gstAmt = Math.round(sub * (gst / 100));
        body.querySelector('#q-sub').textContent = formatINR(sub);
        body.querySelector('#q-gst-amt').textContent = formatINR(gstAmt);
        body.querySelector('#q-tot').textContent = formatINR(Math.round(sub + gstAmt));
      }

      function addRow(item = { description: '', unit: 'lot', qty: 1, rate: 0 }) {
        const div = document.createElement('div');
        div.className = 'quote-item-row';
        div.innerHTML = `
          <input class="qi-desc" type="text" placeholder="Item description" value="${esc(item.description)}" required />
          <input class="qi-unit" type="text" placeholder="unit" value="${esc(item.unit || 'lot')}" />
          <input class="qi-qty" type="number" step="0.01" min="0.01" placeholder="Qty" value="${item.qty}" required />
          <input class="qi-rate" type="number" step="0.01" min="0" placeholder="Rate ₹" value="${item.rate}" required />
          <button type="button" class="btn btn-sm btn-ghost qi-del" title="Remove">✕</button>
        `;
        div.querySelectorAll('input').forEach((i) => (i.oninput = calcTotals));
        div.querySelector('.qi-del').onclick = () => {
          if (itemsWrap.children.length > 1) div.remove();
          calcTotals();
        };
        itemsWrap.appendChild(div);
        calcTotals();
      }

      initialItems.forEach(addRow);
      gstEl.oninput = calcTotals;
      body.querySelector('#q-add-item').onclick = () => addRow();
      body.querySelector('#q-cancel').onclick = close;

      body.querySelector('#q-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const items = [...itemsWrap.querySelectorAll('.quote-item-row')].map((row) => ({
          description: row.querySelector('.qi-desc').value.trim(),
          unit: row.querySelector('.qi-unit').value.trim() || 'lot',
          qty: Number(row.querySelector('.qi-qty').value || 0),
          rate: Number(row.querySelector('.qi-rate').value || 0),
        }));
        try {
          await api(`/api/projects/${p.id}/quotations`, {
            method: 'POST',
            body: {
              title: fd.get('title'),
              gst_percent: Number(fd.get('gst_percent') || 0),
              status: fd.get('status'),
              notes: fd.get('notes'),
              items,
            },
          });
          toast('Quotation saved');
          close();
          await refresh();
        } catch (err) {
          const errEl = body.querySelector('#q-err');
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      };
    },
  });
}

function renderPaymentsTab(el, p, payments, constants, refresh) {
  const s = p.payment_summary;
  const reminders = s.milestones.filter((m) => m.status === 'overdue' || m.status === 'due_soon');

  el.innerHTML = `
    <div class="stack-lg">
      ${reminders.length ? `
        <div class="stack-sm">
          ${reminders.map((m) => `
            <div class="alert ${m.status === 'overdue' ? 'alert-danger' : 'alert-warn'} small">
              <strong>${m.status === 'overdue' ? 'Overdue Reminder:' : 'Upcoming Due Reminder:'}</strong>
              ${esc(m.label)} (${m.percent}%) — <strong>${formatINR(m.due)}</strong> is ${esc(m.reminder.toLowerCase())} (due ${formatDateDMY(m.due_date)}).
            </div>
          `).join('')}
        </div>
      ` : ''}

      <div class="grid-3">
        <div class="kpi-card"><div class="kpi-label">Contract Value</div><div class="kpi-value">${formatINR(s.contract_value)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Amount Received</div><div class="kpi-value" style="color:var(--ok)">${formatINR(s.total_received)}</div></div>
        <div class="kpi-card ${s.overdue_amount > 0 ? 'kpi-negative' : ''}"><div class="kpi-label">Outstanding Balance</div><div class="kpi-value">${formatINR(s.outstanding)}</div>${s.overdue_amount > 0 ? `<div class="kpi-sub" style="color:var(--danger)">Overdue: ${formatINR(s.overdue_amount)}</div>` : ''}</div>
      </div>

      <div class="card">
        <div class="card-title">
          <span>Payment Schedule (editable per project)</span>
          <button class="btn btn-sm" id="btn-edit-sched">Edit % / Due Dates</button>
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>Milestone</th><th>%</th><th>Due Date</th><th class="right">Expected</th><th class="right">Paid</th><th class="right">Due</th><th>Reminder</th></tr></thead>
            <tbody>
              ${s.milestones.map((m) => `
                <tr class="${m.status === 'overdue' ? 'row-overdue' : ''}">
                  <td><strong>${esc(m.label)}</strong></td>
                  <td class="mono">${m.percent}%</td>
                  <td class="nowrap mono">${formatDateDMY(m.due_date)}</td>
                  <td class="right mono">${formatINR(m.expected)}</td>
                  <td class="right mono">${formatINR(m.paid)}</td>
                  <td class="right mono"><strong>${formatINR(m.due)}</strong></td>
                  <td>
                    <span class="badge ${m.status === 'paid' ? 'badge-ok' : m.status === 'overdue' ? 'badge-danger' : m.status === 'due_soon' ? 'badge-warn' : 'badge-neutral'}">${esc(m.reminder)}</span>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      </div>

      <div class="card">
        <div class="card-title"><span>Record Receipt</span></div>
        <form id="pay-form" class="grid-3">
          <label class="field"><span>Date *</span><input name="payment_date" type="date" required value="${todayISO()}" /></label>
          <label class="field"><span>Amount (₹) *</span><input name="amount" type="number" step="0.01" min="1" required placeholder="e.g. 50000" /></label>
          <label class="field"><span>Mode *</span><select name="mode">${constants.payment_modes.map((m) => `<option value="${esc(m)}">${esc(m)}</option>`).join('')}</select></label>
          <label class="field"><span>Milestone</span>
            <select name="milestone_key">
              ${s.milestones.map((m) => `<option value="${esc(m.key)}">${esc(m.label)} (${m.percent}%)</option>`).join('')}
              <option value="other">Other</option>
            </select>
          </label>
          <label class="field"><span>Reference / UTR</span><input name="reference" type="text" placeholder="UTR / Cheque / UPI ref" /></label>
          <div class="field" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">Record Receipt</button></div>
        </form>
      </div>

      <div class="card">
        <div class="card-title"><span>Receipts Ledger (${payments.length})</span></div>
        ${payments.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Milestone</th><th>Mode</th><th>Reference</th><th class="right">Amount</th><th class="right">Action</th></tr></thead>
              <tbody>
                ${payments.map((pay) => `
                  <tr>
                    <td class="nowrap mono">${formatDateDMY(pay.payment_date)}</td>
                    <td>${esc(pay.milestone_key)}</td>
                    <td>${esc(pay.mode)}</td>
                    <td class="small mono">${esc(pay.reference || '—')}</td>
                    <td class="right mono"><strong>${formatINR(pay.amount)}</strong></td>
                    <td class="right"><button class="btn btn-sm btn-danger-outline" data-delpay="${pay.id}">Delete</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No receipts recorded yet.</div>`}
      </div>
    </div>
  `;

  el.querySelector('#btn-edit-sched').onclick = () => {
    openModal({
      title: 'Edit Payment Schedule',
      bodyHtml: `
        <form id="sched-form" class="stack-md">
          <div class="xs muted">Percentages must total exactly 100%.</div>
          ${p.payment_schedule.map((m, idx) => `
            <div class="grid-3">
              <label class="field"><span>Label</span><input name="label_${idx}" type="text" value="${esc(m.label)}" required /></label>
              <label class="field"><span>Percent %</span><input name="pct_${idx}" class="sch-pct" type="number" step="0.5" min="0" max="100" value="${m.percent}" required /></label>
              <label class="field"><span>Due date</span><input name="due_${idx}" type="date" value="${esc(m.due_date || '')}" required /></label>
            </div>
          `).join('')}
          <div class="small">Total: <strong id="sch-sum" class="mono">100%</strong></div>
          <div id="sch-err" class="alert alert-danger hidden"></div>
          <div class="modal-foot">
            <button type="button" class="btn" id="sch-cancel">Cancel</button>
            <button type="submit" class="btn btn-primary">Save Schedule</button>
          </div>
        </form>
      `,
      onMount(body, close) {
        const updateSum = () => {
          const sum = [...body.querySelectorAll('.sch-pct')].reduce((a, i) => a + Number(i.value || 0), 0);
          body.querySelector('#sch-sum').textContent = `${Math.round(sum * 100) / 100}%`;
        };
        body.querySelectorAll('.sch-pct').forEach((i) => (i.oninput = updateSum));
        updateSum();
        body.querySelector('#sch-cancel').onclick = close;
        body.querySelector('#sched-form').onsubmit = async (e) => {
          e.preventDefault();
          const fd = new FormData(e.target);
          const schedule = p.payment_schedule.map((m, idx) => ({
            key: m.key,
            label: fd.get(`label_${idx}`),
            percent: Number(fd.get(`pct_${idx}`)),
            due_date: fd.get(`due_${idx}`),
          }));
          try {
            await api(`/api/projects/${p.id}/payment-schedule`, { method: 'PUT', body: { schedule } });
            toast('Payment schedule updated');
            close();
            await refresh();
          } catch (err) {
            const errEl = body.querySelector('#sch-err');
            errEl.textContent = err.message;
            errEl.classList.remove('hidden');
          }
        };
      },
    });
  };

  el.querySelector('#pay-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/projects/${p.id}/payments`, {
        method: 'POST',
        body: {
          payment_date: fd.get('payment_date'),
          amount: Number(fd.get('amount')),
          mode: fd.get('mode'),
          milestone_key: fd.get('milestone_key'),
          reference: fd.get('reference'),
        },
      });
      toast('Payment receipt recorded');
      await refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  el.querySelectorAll('[data-delpay]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/payments/${btn.dataset.delpay}`, { method: 'DELETE' });
        toast('Receipt deleted');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function renderExpensesTab(el, p, expenses, constants, isOwner, refresh) {
  const byCat = {};
  for (const cat of constants.expense_categories) byCat[cat] = 0;
  for (const e of expenses) byCat[e.category] = (byCat[e.category] || 0) + Number(e.amount || 0);

  el.innerHTML = `
    <div class="stack-lg">
      ${isOwner ? `
        <div class="grid-3">
          <div class="kpi-card"><div class="kpi-label">Payments Received</div><div class="kpi-value">${formatINR(p.payment_summary.total_received)}</div></div>
          <div class="kpi-card"><div class="kpi-label">Total Expenses</div><div class="kpi-value">${formatINR(p.total_expenses)}</div></div>
          <div class="kpi-card kpi-profit ${p.profit < 0 ? 'kpi-negative' : ''}"><div class="kpi-label">Project Profit (Owner)</div><div class="kpi-value">${formatINR(p.profit)}</div></div>
        </div>
      ` : ''}

      <div class="card">
        <div class="card-title"><span>Log Expense</span></div>
        <form id="exp-form" class="grid-3">
          <label class="field"><span>Date *</span><input name="expense_date" type="date" required value="${todayISO()}" /></label>
          <label class="field"><span>Category *</span>
            <select name="category">${constants.expense_categories.map((c) => `<option value="${esc(c)}">${c[0].toUpperCase() + c.slice(1)}</option>`).join('')}</select>
          </label>
          <label class="field"><span>Amount (₹) *</span><input name="amount" type="number" step="0.01" min="1" required placeholder="e.g. 12000" /></label>
          <label class="field"><span>Description *</span><input name="description" type="text" required placeholder="e.g. 40 turf rolls" /></label>
          <label class="field"><span>Vendor</span><input name="vendor" type="text" placeholder="Optional" /></label>
          <div class="field" style="justify-content:flex-end"><button type="submit" class="btn btn-primary">Add Expense</button></div>
        </form>
      </div>

      <div class="card">
        <div class="card-title"><span>Expense Breakdown</span><span class="mono">${formatINR(p.total_expenses)}</span></div>
        <div class="row" style="gap:8px;margin-bottom:14px">
          ${constants.expense_categories.map((c) => `<span class="badge badge-neutral">${c}: <strong class="mono">${formatINR(byCat[c] || 0)}</strong></span>`).join('')}
        </div>
        ${expenses.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Category</th><th>Description</th><th>Vendor</th><th class="right">Amount</th><th class="right">Action</th></tr></thead>
              <tbody>
                ${expenses.map((e) => `
                  <tr>
                    <td class="nowrap mono">${formatDateDMY(e.expense_date)}</td>
                    <td><span class="badge badge-sage">${esc(e.category)}</span></td>
                    <td>${esc(e.description)}</td>
                    <td class="small muted">${esc(e.vendor || '—')}</td>
                    <td class="right mono"><strong>${formatINR(e.amount)}</strong></td>
                    <td class="right"><button class="btn btn-sm btn-danger-outline" data-delexp="${e.id}">Delete</button></td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No expenses logged yet.</div>`}
      </div>
    </div>
  `;

  el.querySelector('#exp-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    try {
      await api(`/api/projects/${p.id}/expenses`, {
        method: 'POST',
        body: {
          expense_date: fd.get('expense_date'),
          category: fd.get('category'),
          amount: Number(fd.get('amount')),
          description: fd.get('description'),
          vendor: fd.get('vendor'),
        },
      });
      toast('Expense logged');
      await refresh();
    } catch (err) {
      toast(err.message, 'error');
    }
  };

  el.querySelectorAll('[data-delexp]').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await api(`/api/expenses/${btn.dataset.delexp}`, { method: 'DELETE' });
        toast('Expense deleted');
        await refresh();
      } catch (err) {
        toast(err.message, 'error');
      }
    };
  });
}

function openProjectStatusModal(p, refresh) {
  openModal({
    title: `Update ${p.code}`,
    bodyHtml: `
      <form id="ps-form" class="stack-md">
        <label class="field"><span>Project title</span><input name="title" type="text" value="${esc(p.title)}" required /></label>
        <div class="grid-2">
          <label class="field"><span>Day 0 date</span><input name="day0_date" type="date" value="${esc(p.day0_date)}" required /></label>
          <label class="field"><span>Supervisor</span><input name="assigned_supervisor" type="text" value="${esc(p.assigned_supervisor || '')}" /></label>
        </div>
        <label class="field"><span>Status</span>
          <select name="status" id="ps-status">
            <option value="active" ${p.status === 'active' ? 'selected' : ''}>Active</option>
            <option value="on_hold" ${p.status === 'on_hold' ? 'selected' : ''}>On Hold</option>
            <option value="completed" ${p.status === 'completed' ? 'selected' : ''}>Completed</option>
            <option value="lost" ${p.status === 'lost' ? 'selected' : ''}>Lost (reason required)</option>
          </select>
        </label>
        <label class="field ${p.status === 'on_hold' ? '' : 'hidden'}" id="ps-hold-wrap">
          <span>Hold reason</span>
          <textarea name="hold_reason">${esc(p.hold_reason || '')}</textarea>
        </label>
        <label class="field ${p.status === 'lost' ? '' : 'hidden'}" id="ps-lost-wrap">
          <span>Lost reason *</span>
          <textarea name="lost_reason" id="ps-lost-reason" placeholder="Why was this project lost?">${esc(p.lost_reason || '')}</textarea>
        </label>
        <label class="field"><span>Notes</span><textarea name="notes">${esc(p.notes || '')}</textarea></label>
        <div id="ps-err" class="alert alert-danger hidden"></div>
        <div class="modal-foot">
          <button type="button" class="btn" id="ps-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Save Changes</button>
        </div>
      </form>
    `,
    onMount(body, close) {
      const sel = body.querySelector('#ps-status');
      const holdWrap = body.querySelector('#ps-hold-wrap');
      const lostWrap = body.querySelector('#ps-lost-wrap');
      sel.onchange = () => {
        holdWrap.classList.toggle('hidden', sel.value !== 'on_hold');
        lostWrap.classList.toggle('hidden', sel.value !== 'lost');
      };
      body.querySelector('#ps-cancel').onclick = close;
      body.querySelector('#ps-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          await api(`/api/projects/${p.id}`, {
            method: 'PUT',
            body: {
              title: fd.get('title'),
              day0_date: fd.get('day0_date'),
              assigned_supervisor: fd.get('assigned_supervisor'),
              status: fd.get('status'),
              hold_reason: fd.get('hold_reason'),
              lost_reason: fd.get('lost_reason'),
              notes: fd.get('notes'),
            },
          });
          toast('Project updated');
          close();
          await refresh();
        } catch (err) {
          const errEl = body.querySelector('#ps-err');
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      };
    },
  });
}
