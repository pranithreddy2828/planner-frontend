import { api, esc, formatDateDMY, formatINR, openModal, statusBadge, toast, todayISO } from '../api.js';

export async function renderCustomers(root, { navigate }) {
  root.innerHTML = `
    <div class="page-head">
      <div>
        <h2>Customers</h2>
        <p>One customer can hold multiple landscaping projects. Phone numbers are checked for duplicates.</p>
      </div>
      <button class="btn btn-primary" id="btn-new-customer">+ New Customer</button>
    </div>
    <div class="toolbar">
      <input class="search-input" id="cust-search" type="text" placeholder="Search name, phone, email, or address…" />
    </div>
    <div id="cust-list" class="stack-md"><div class="empty-state">Loading customers…</div></div>
  `;

  const listEl = root.querySelector('#cust-list');
  const searchEl = root.querySelector('#cust-search');
  let customers = [];

  async function load() {
    const q = searchEl.value.trim();
    const data = await api(`/api/customers${q ? `?q=${encodeURIComponent(q)}` : ''}`);
    customers = data.customers;
    if (!customers.length) {
      listEl.innerHTML = `<div class="empty-state">No customers found. Add your first customer to start a project.</div>`;
      return;
    }
    listEl.innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Customer</th>
              <th>Phone</th>
              <th>Addresses</th>
              <th>Projects</th>
              <th class="right">Actions</th>
            </tr>
          </thead>
          <tbody>
            ${customers.map((c) => `
              <tr>
                <td>
                  <strong>${esc(c.name)}</strong>
                  ${c.email ? `<div class="xs muted">${esc(c.email)}</div>` : ''}
                </td>
                <td class="nowrap mono">
                  ${esc(c.phone)}
                  ${c.alt_phone ? `<div class="xs muted">Alt: ${esc(c.alt_phone)}</div>` : ''}
                </td>
                <td class="small">
                  <div><span class="muted">House:</span> ${esc(c.house_address)}</div>
                  <div><span class="muted">Site:</span> ${c.same_as_house ? '<em>Same as house</em>' : esc(c.project_address)}</div>
                </td>
                <td><span class="badge badge-sage">${c.project_count} project${c.project_count === 1 ? '' : 's'}</span></td>
                <td class="right nowrap">
                  <button class="btn btn-sm" data-view="${c.id}">View</button>
                  <button class="btn btn-sm" data-edit="${c.id}">Edit</button>
                  <button class="btn btn-primary btn-sm" data-newproj="${c.id}">+ Project</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    `;

    listEl.querySelectorAll('[data-view]').forEach((btn) => {
      btn.onclick = () => showCustomerDetail(Number(btn.dataset.view), navigate);
    });
    listEl.querySelectorAll('[data-edit]').forEach((btn) => {
      btn.onclick = () => {
        const cust = customers.find((x) => x.id === Number(btn.dataset.edit));
        openCustomerModal(cust, load, navigate);
      };
    });
    listEl.querySelectorAll('[data-newproj]').forEach((btn) => {
      btn.onclick = () => {
        const cust = customers.find((x) => x.id === Number(btn.dataset.newproj));
        openNewProjectForCustomer(cust, navigate);
      };
    });
  }

  let debounce;
  searchEl.oninput = () => {
    clearTimeout(debounce);
    debounce = setTimeout(load, 180);
  };
  root.querySelector('#btn-new-customer').onclick = () => openCustomerModal(null, load, navigate);
  await load();
}

export function openCustomerModal(existing, onSaved, navigate) {
  const isEdit = Boolean(existing);
  const sameChecked = existing ? Boolean(existing.same_as_house) : true;
  openModal({
    title: isEdit ? `Edit Customer — ${existing.name}` : 'New Customer',
    bodyHtml: `
      <form id="cust-form" class="stack-md">
        <label class="field">
          <span>Customer name *</span>
          <input name="name" type="text" required value="${esc(existing?.name || '')}" placeholder="e.g. Rajesh & Meera Nair" />
        </label>
        <div class="grid-2">
          <label class="field">
            <span>Phone number *</span>
            <input name="phone" id="cf-phone" type="tel" required value="${esc(existing?.phone || '')}" placeholder="e.g. 98450 12345" />
          </label>
          <label class="field">
            <span>Alternative number</span>
            <input name="alt_phone" type="tel" value="${esc(existing?.alt_phone || '')}" placeholder="Optional" />
          </label>
        </div>
        <div id="phone-dup-warn" class="alert alert-warn hidden"></div>
        <label class="field">
          <span>Email address</span>
          <input name="email" type="email" value="${esc(existing?.email || '')}" placeholder="client@example.com" />
        </label>
        <label class="field">
          <span>House address *</span>
          <textarea name="house_address" id="cf-house" required placeholder="House / flat, street, area, city">${esc(existing?.house_address || '')}</textarea>
        </label>
        <label class="checkbox-row">
          <input type="checkbox" name="same_as_house" id="cf-same" ${sameChecked ? 'checked' : ''} />
          <span>Project address is same as house address</span>
        </label>
        <label class="field ${sameChecked ? 'hidden' : ''}" id="cf-proj-wrap">
          <span>Project address *</span>
          <textarea name="project_address" id="cf-proj" placeholder="Site location address">${esc(existing?.project_address || '')}</textarea>
        </label>
        <div id="cf-err" class="alert alert-danger hidden"></div>
        <div class="modal-foot">
          <button type="button" class="btn" id="cf-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">${isEdit ? 'Save changes' : 'Create customer'}</button>
        </div>
      </form>
    `,
    onMount(body, close) {
      const sameEl = body.querySelector('#cf-same');
      const projWrap = body.querySelector('#cf-proj-wrap');
      const projEl = body.querySelector('#cf-proj');
      const houseEl = body.querySelector('#cf-house');
      const phoneEl = body.querySelector('#cf-phone');
      const dupEl = body.querySelector('#phone-dup-warn');
      const errEl = body.querySelector('#cf-err');

      sameEl.onchange = () => {
        projWrap.classList.toggle('hidden', sameEl.checked);
        if (!sameEl.checked && !projEl.value.trim()) projEl.value = houseEl.value;
      };

      let timer;
      async function checkPhone() {
        const val = phoneEl.value.trim();
        if (val.replace(/\D/g, '').length < 7) {
          dupEl.classList.add('hidden');
          return;
        }
        try {
          const res = await api(`/api/customers/check-phone?phone=${encodeURIComponent(val)}${isEdit ? `&excludeId=${existing.id}` : ''}`);
          if (res.exists) {
            dupEl.innerHTML = `<strong>Phone number already exists:</strong> ${res.matches.map((m) =>
              `${esc(m.name)} (${esc(m.phone)})`
            ).join(', ')}. One customer can have many projects — consider adding a project to the existing record.`;
            dupEl.classList.remove('hidden');
          } else {
            dupEl.classList.add('hidden');
          }
        } catch {}
      }
      phoneEl.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(checkPhone, 240);
      };
      phoneEl.onblur = checkPhone;
      body.querySelector('#cf-cancel').onclick = close;

      body.querySelector('#cust-form').onsubmit = async (e) => {
        e.preventDefault();
        errEl.classList.add('hidden');
        const fd = new FormData(e.target);
        const payload = {
          name: fd.get('name'),
          phone: fd.get('phone'),
          alt_phone: fd.get('alt_phone'),
          email: fd.get('email'),
          house_address: fd.get('house_address'),
          same_as_house: sameEl.checked,
          project_address: sameEl.checked ? fd.get('house_address') : fd.get('project_address'),
        };
        try {
          const res = isEdit
            ? await api(`/api/customers/${existing.id}`, { method: 'PUT', body: payload })
            : await api('/api/customers', { method: 'POST', body: payload });
          if (res.duplicate_warning?.length) {
            toast(`Saved (note: phone matches ${res.duplicate_warning[0].name})`, 'ok');
          } else {
            toast(isEdit ? 'Customer updated' : 'Customer created');
          }
          close();
          if (onSaved) onSaved(res.customer);
        } catch (err) {
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      };
    },
  });
}

async function showCustomerDetail(customerId, navigate) {
  const data = await api(`/api/customers/${customerId}`);
  const c = data.customer;
  const projects = data.projects;
  openModal({
    title: c.name,
    wide: true,
    bodyHtml: `
      <div class="stack-md">
        <div class="grid-2 small">
          <div><div class="muted xs">Phone</div><strong class="mono">${esc(c.phone)}</strong>${c.alt_phone ? `<div class="muted">Alt: ${esc(c.alt_phone)}</div>` : ''}</div>
          <div><div class="muted xs">Email</div><strong>${esc(c.email || '—')}</strong></div>
          <div><div class="muted xs">House Address</div><div>${esc(c.house_address)}</div></div>
          <div><div class="muted xs">Project Address</div><div>${c.same_as_house ? '<em>Same as house address</em>' : esc(c.project_address)}</div></div>
        </div>
        <div class="row-between">
          <strong>Projects (${projects.length})</strong>
          <button class="btn btn-primary btn-sm" id="cd-add-proj">+ Add Project</button>
        </div>
        ${projects.length ? `
          <div class="table-wrap">
            <table>
              <thead><tr><th>Code</th><th>Project</th><th>Day 0</th><th>90-Day Deadline</th><th>Status</th><th class="right">Value</th></tr></thead>
              <tbody>
                ${projects.map((p) => `
                  <tr style="cursor:pointer" data-proj="${p.id}">
                    <td class="mono">${esc(p.code)}</td>
                    <td><strong>${esc(p.title)}</strong><div class="xs muted">${esc(p.current_stage)}</div></td>
                    <td class="nowrap">${formatDateDMY(p.day0_date)}</td>
                    <td class="nowrap">${formatDateDMY(p.deadline_date)}</td>
                    <td>${statusBadge(p.status)}</td>
                    <td class="right mono">${formatINR(p.contract_value)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div class="empty-state">No projects yet for this customer.</div>`}
      </div>
    `,
    onMount(body, close) {
      body.querySelector('#cd-add-proj').onclick = () => {
        close();
        openNewProjectForCustomer(c, navigate);
      };
      body.querySelectorAll('[data-proj]').forEach((row) => {
        row.onclick = () => {
          close();
          navigate(`projects/${row.dataset.proj}`);
        };
      });
    },
  });
}

function openNewProjectForCustomer(customer, navigate) {
  openModal({
    title: `New Project — ${customer.name}`,
    bodyHtml: `
      <form id="np-form" class="stack-md">
        <label class="field">
          <span>Project title *</span>
          <input name="title" type="text" required placeholder="e.g. Courtyard Garden & Drip System" />
        </label>
        <label class="field">
          <span>Project site address</span>
          <textarea name="project_address">${esc(customer.project_address)}</textarea>
        </label>
        <div class="grid-2">
          <label class="field">
            <span>Day 0 (First call date) *</span>
            <input name="day0_date" type="date" required value="${todayISO()}" />
          </label>
          <label class="field">
            <span>Assigned supervisor</span>
            <input name="assigned_supervisor" type="text" placeholder="Optional" />
          </label>
        </div>
        <label class="field">
          <span>Notes</span>
          <textarea name="notes" placeholder="Site notes, client preferences…"></textarea>
        </label>
        <div class="alert alert-info small">The 90-day deadline, 9 timeline stages, 8-item onboarding checklist, and default 50% / 40% / 10% payment schedule are generated automatically.</div>
        <div id="np-err" class="alert alert-danger hidden"></div>
        <div class="modal-foot">
          <button type="button" class="btn" id="np-cancel">Cancel</button>
          <button type="submit" class="btn btn-primary">Create project</button>
        </div>
      </form>
    `,
    onMount(body, close) {
      body.querySelector('#np-cancel').onclick = close;
      body.querySelector('#np-form').onsubmit = async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        try {
          const res = await api('/api/projects', {
            method: 'POST',
            body: {
              customer_id: customer.id,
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
          const errEl = body.querySelector('#np-err');
          errEl.textContent = err.message;
          errEl.classList.remove('hidden');
        }
      };
    },
  });
}
