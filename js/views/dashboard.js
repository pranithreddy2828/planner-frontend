import { api, esc, formatDateDMY, formatINR } from '../api.js';

let activeCharts = [];
function destroyCharts() {
  for (const c of activeCharts) {
    try { c.destroy(); } catch {}
  }
  activeCharts = [];
}

function compactINR(v) {
  const abs = Math.abs(Number(v || 0));
  const sign = v < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${Math.round(abs / 1000)}k`;
  return `${sign}₹${abs}`;
}

export async function renderDashboard(root, { navigate, user }) {
  destroyCharts();
  root.innerHTML = `<div class="empty-state">Loading dashboard…</div>`;
  const data = await api('/api/dashboard');
  const { kpis, charts, reminders, is_owner: isOwner } = data;

  const kpiCards = [
    { label: 'Enquiries', value: kpis.enquiries },
    { label: 'Quotations Sent', value: kpis.quotations_sent },
    { label: 'Conversion Rate', value: `${kpis.conversion_rate}%` },
    { label: 'Projects Won', value: kpis.projects_won },
    { label: 'Total Value', value: formatINR(kpis.total_value) },
    { label: 'Amount Received', value: formatINR(kpis.amount_received) },
    { label: 'Outstanding', value: formatINR(kpis.outstanding) },
  ];
  if (isOwner && 'profit' in kpis) {
    kpiCards.push({
      label: 'Profit (Owner only)',
      value: formatINR(kpis.profit),
      sub: 'Received minus expenses',
      cls: `kpi-profit ${kpis.profit < 0 ? 'kpi-negative' : ''}`,
    });
  }

  root.innerHTML = `
    <div class="stack-lg">
      <div class="page-head" style="margin-bottom:0">
        <div>
          <h2>Dashboard</h2>
          <p>Live snapshot across all projects, cashflow, and payment reminders.${isOwner ? '' : ' Profit metrics are hidden for your role.'}</p>
        </div>
        <div class="row">
          <button class="btn" data-download="/api/export/excel" data-filename="landscaping-export.xlsx">Export Excel</button>
          <button class="btn btn-primary" id="dash-go-proj">View Projects</button>
        </div>
      </div>

      <div class="grid-4">
        ${kpiCards.map((k) => `
          <div class="kpi-card ${k.cls || ''}">
            <div class="kpi-label">${esc(k.label)}</div>
            <div class="kpi-value">${esc(k.value)}</div>
            ${k.sub ? `<div class="kpi-sub">${esc(k.sub)}</div>` : ''}
          </div>
        `).join('')}
      </div>

      ${reminders.length ? `
        <div class="card">
          <div class="card-title"><span>Payment Reminders (before & after due dates)</span><span class="badge badge-danger">${reminders.length}</span></div>
          <div class="stack-sm">
            ${reminders.map((r) => `
              <div class="alert ${r.type === 'overdue' ? 'alert-danger' : 'alert-warn'} row-between small" style="cursor:pointer" data-rproj="${r.project_id}">
                <div><strong>${esc(r.code)} — ${esc(r.customer)}</strong>: ${esc(r.message)}</div>
                <span class="mono nowrap">Due ${formatDateDMY(r.due_date)}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="grid-2">
        <div class="card chart-card">
          <div class="card-title" style="margin:0"><span>Projects per Month</span><span class="xs muted">Enquiries vs Won</span></div>
          <div class="chart-box"><canvas id="ch-projects"></canvas></div>
          <p class="chart-insight">${esc(charts.projects_per_month.explanation)}</p>
        </div>

        <div class="card chart-card">
          <div class="card-title" style="margin:0"><span>Sales Funnel</span><span class="xs muted">Stage counts</span></div>
          <div class="chart-box"><canvas id="ch-funnel"></canvas></div>
          <p class="chart-insight">${esc(charts.sales_funnel.explanation)}</p>
        </div>

        <div class="card chart-card">
          <div class="card-title" style="margin:0"><span>Value per Month</span><span class="xs muted">Accepted contract value</span></div>
          <div class="chart-box"><canvas id="ch-value"></canvas></div>
          <p class="chart-insight">${esc(charts.value_per_month.explanation)}</p>
        </div>

        <div class="card chart-card">
          <div class="card-title" style="margin:0"><span>Monthly Cashflow</span><span class="xs muted">Money in vs Money out</span></div>
          <div class="chart-box"><canvas id="ch-cash"></canvas></div>
          <p class="chart-insight">${esc(charts.cashflow.explanation)}</p>
        </div>

        ${isOwner && charts.profit_per_project ? `
          <div class="card chart-card">
            <div class="card-title" style="margin:0"><span>Profit per Project</span><span class="badge badge-sage">Owner only</span></div>
            <div class="chart-box"><canvas id="ch-profit"></canvas></div>
            <p class="chart-insight">${esc(charts.profit_per_project.explanation)}</p>
          </div>
        ` : ''}

        <div class="card chart-card">
          <div class="card-title" style="margin:0"><span>Overdue Payments</span><span class="xs muted">Past milestone due date</span></div>
          <div class="chart-box"><canvas id="ch-overdue"></canvas></div>
          <p class="chart-insight">${esc(charts.overdue_payments.explanation)}</p>
        </div>
      </div>
    </div>
  `;

  root.querySelector('#dash-go-proj').onclick = () => navigate('projects');
  root.querySelectorAll('[data-rproj]').forEach((el) => {
    el.onclick = () => navigate(`projects/${el.dataset.rproj}`);
  });

  if (typeof window.Chart !== 'function') return;
  const Chart = window.Chart;
  const commonOpts = { responsive: true, maintainAspectRatio: false, plugins: { legend: { labels: { boxWidth: 12, font: { size: 12 } } } } };

  // 1. Projects per month
  activeCharts.push(new Chart(root.querySelector('#ch-projects'), {
    type: 'bar',
    data: {
      labels: charts.projects_per_month.labels,
      datasets: [
        { label: 'Enquiries', data: charts.projects_per_month.enquiries, backgroundColor: '#9ab7a7', borderRadius: 6 },
        { label: 'Projects Won', data: charts.projects_per_month.won, backgroundColor: '#1f4e3d', borderRadius: 6 },
      ],
    },
    options: { ...commonOpts, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
  }));

  // 2. Sales funnel (horizontal bars)
  activeCharts.push(new Chart(root.querySelector('#ch-funnel'), {
    type: 'bar',
    data: {
      labels: charts.sales_funnel.labels,
      datasets: [{
        label: 'Projects',
        data: charts.sales_funnel.values,
        backgroundColor: ['#1f4e3d', '#2e6550', '#417c64', '#5c937a', '#88ad9b', '#b87333'],
        borderRadius: 6,
      }],
    },
    options: { ...commonOpts, indexAxis: 'y', plugins: { legend: { display: false } }, scales: { x: { beginAtZero: true, ticks: { precision: 0 } } } },
  }));

  // 3. Value per month
  activeCharts.push(new Chart(root.querySelector('#ch-value'), {
    type: 'bar',
    data: {
      labels: charts.value_per_month.labels,
      datasets: [{ label: 'Contract Value', data: charts.value_per_month.values, backgroundColor: '#b87333', borderRadius: 6 }],
    },
    options: { ...commonOpts, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { callback: compactINR } } } },
  }));

  // 4. Monthly cashflow
  activeCharts.push(new Chart(root.querySelector('#ch-cash'), {
    type: 'bar',
    data: {
      labels: charts.cashflow.labels,
      datasets: [
        { label: 'Money In', data: charts.cashflow.money_in, backgroundColor: '#067647', borderRadius: 6 },
        { label: 'Money Out', data: charts.cashflow.money_out, backgroundColor: '#d97706', borderRadius: 6 },
      ],
    },
    options: { ...commonOpts, scales: { y: { beginAtZero: true, ticks: { callback: compactINR } } } },
  }));

  // 5. Profit per project (Owner only)
  if (isOwner && charts.profit_per_project) {
    const pData = charts.profit_per_project;
    activeCharts.push(new Chart(root.querySelector('#ch-profit'), {
      type: 'bar',
      data: {
        labels: pData.labels.length ? pData.labels : ['No data'],
        datasets: [{
          label: 'Profit (₹)',
          data: pData.values.length ? pData.values : [0],
          backgroundColor: pData.values.map((v) => (v < 0 ? '#b42318' : '#1f4e3d')),
          borderRadius: 6,
        }],
      },
      options: {
        ...commonOpts,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => {
                const idx = items[0].dataIndex;
                return pData.titles[idx] ? `${pData.labels[idx]} — ${pData.titles[idx]}` : pData.labels[idx];
              },
              label: (item) => `Profit: ${formatINR(item.raw)}`,
            },
          },
        },
        scales: { y: { ticks: { callback: compactINR } } },
      },
    }));
  }

  // 6. Overdue payments
  const oData = charts.overdue_payments;
  activeCharts.push(new Chart(root.querySelector('#ch-overdue'), {
    type: 'bar',
    data: {
      labels: oData.labels.length ? oData.labels : ['No overdue'],
      datasets: [{
        label: 'Overdue (₹)',
        data: oData.values.length ? oData.values : [0],
        backgroundColor: oData.values.length ? '#b42318' : '#d1d5db',
        borderRadius: 6,
      }],
    },
    options: {
      ...commonOpts,
      indexAxis: 'y',
      plugins: { legend: { display: false } },
      scales: { x: { beginAtZero: true, ticks: { callback: compactINR } } },
    },
  }));
}
