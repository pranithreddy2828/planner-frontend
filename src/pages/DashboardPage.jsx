import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { api, downloadFile, formatDateDMY, formatINR } from '../lib/api.js';

function compactINR(v) {
  const abs = Math.abs(Number(v || 0));
  const sign = v < 0 ? '-' : '';
  if (abs >= 100000) return `${sign}₹${(abs / 100000).toFixed(1)}L`;
  if (abs >= 1000) return `${sign}₹${Math.round(abs / 1000)}k`;
  return `${sign}₹${abs}`;
}

function ChartCard({ title, meta, badge, config, explanation }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (!canvasRef.current || !config) return;
    const chart = new Chart(canvasRef.current, config);
    return () => chart.destroy();
  }, [config]);

  return (
    <div className="card chart-card">
      <div className="card-title" style={{ margin: 0 }}>
        <span>{title}</span>
        {badge ? <span className="badge badge-sage">{badge}</span> : <span className="xs muted">{meta}</span>}
      </div>
      <div className="chart-box"><canvas ref={canvasRef} /></div>
      <p className="chart-insight">{explanation}</p>
    </div>
  );
}

export default function DashboardPage({ navigate, toast, onAuthFail }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/dashboard')
      .then(setData)
      .catch((err) => {
        if (err.status === 401) onAuthFail?.();
        else setError(err.message);
      });
  }, [onAuthFail]);

  if (error) return <div className="alert alert-danger">Error: {error}</div>;
  if (!data) return <div className="empty-state">Loading dashboard…</div>;

  const { kpis, charts, reminders, is_owner: isOwner } = data;
  const commonOpts = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: { legend: { labels: { boxWidth: 12, font: { size: 12 } } } },
  };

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

  return (
    <div className="stack-lg">
      <div className="page-head" style={{ marginBottom: 0 }}>
        <div>
          <h2>Dashboard</h2>
          <p>
            Live snapshot across all projects, cashflow, and payment reminders.
            {isOwner ? '' : ' Profit metrics are hidden for your role.'}
          </p>
        </div>
        <div className="row">
          <button className="btn" onClick={() => downloadFile('/api/export/excel', 'landscaping-export.xlsx', (m) => toast(m, 'error'))}>
            Export Excel
          </button>
          <button className="btn btn-primary" onClick={() => navigate('projects')}>View Projects</button>
        </div>
      </div>

      <div className="grid-4">
        {kpiCards.map((k) => (
          <div key={k.label} className={`kpi-card ${k.cls || ''}`}>
            <div className="kpi-label">{k.label}</div>
            <div className="kpi-value">{k.value}</div>
            {k.sub && <div className="kpi-sub">{k.sub}</div>}
          </div>
        ))}
      </div>

      {reminders.length > 0 && (
        <div className="card">
          <div className="card-title">
            <span>Payment Reminders (before & after due dates)</span>
            <span className="badge badge-danger">{reminders.length}</span>
          </div>
          <div className="stack-sm">
            {reminders.map((r, idx) => (
              <div
                key={`${r.project_id}-${r.milestone}-${idx}`}
                className={`alert ${r.type === 'overdue' ? 'alert-danger' : 'alert-warn'} row-between small`}
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`projects/${r.project_id}`)}
              >
                <div><strong>{r.code} — {r.customer}</strong>: {r.message}</div>
                <span className="mono nowrap">Due {formatDateDMY(r.due_date)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid-2">
        <ChartCard
          title="Projects per Month"
          meta="Enquiries vs Won"
          explanation={charts.projects_per_month.explanation}
          config={{
            type: 'bar',
            data: {
              labels: charts.projects_per_month.labels,
              datasets: [
                { label: 'Enquiries', data: charts.projects_per_month.enquiries, backgroundColor: '#9ab7a7', borderRadius: 6 },
                { label: 'Projects Won', data: charts.projects_per_month.won, backgroundColor: '#1f4e3d', borderRadius: 6 },
              ],
            },
            options: { ...commonOpts, scales: { y: { beginAtZero: true, ticks: { precision: 0 } } } },
          }}
        />

        <ChartCard
          title="Sales Funnel"
          meta="Stage counts"
          explanation={charts.sales_funnel.explanation}
          config={{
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
          }}
        />

        <ChartCard
          title="Value per Month"
          meta="Accepted contract value"
          explanation={charts.value_per_month.explanation}
          config={{
            type: 'bar',
            data: {
              labels: charts.value_per_month.labels,
              datasets: [{ label: 'Contract Value', data: charts.value_per_month.values, backgroundColor: '#b87333', borderRadius: 6 }],
            },
            options: { ...commonOpts, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { callback: compactINR } } } },
          }}
        />

        <ChartCard
          title="Monthly Cashflow"
          meta="Money in vs Money out"
          explanation={charts.cashflow.explanation}
          config={{
            type: 'bar',
            data: {
              labels: charts.cashflow.labels,
              datasets: [
                { label: 'Money In', data: charts.cashflow.money_in, backgroundColor: '#067647', borderRadius: 6 },
                { label: 'Money Out', data: charts.cashflow.money_out, backgroundColor: '#d97706', borderRadius: 6 },
              ],
            },
            options: { ...commonOpts, scales: { y: { beginAtZero: true, ticks: { callback: compactINR } } } },
          }}
        />

        {isOwner && charts.profit_per_project && (
          <ChartCard
            title="Profit per Project"
            badge="Owner only"
            explanation={charts.profit_per_project.explanation}
            config={{
              type: 'bar',
              data: {
                labels: charts.profit_per_project.labels.length ? charts.profit_per_project.labels : ['No data'],
                datasets: [{
                  label: 'Profit (₹)',
                  data: charts.profit_per_project.values.length ? charts.profit_per_project.values : [0],
                  backgroundColor: charts.profit_per_project.values.map((v) => (v < 0 ? '#b42318' : '#1f4e3d')),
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
                        const i = items[0].dataIndex;
                        const p = charts.profit_per_project;
                        return p.titles[i] ? `${p.labels[i]} — ${p.titles[i]}` : p.labels[i];
                      },
                      label: (item) => `Profit: ${formatINR(item.raw)}`,
                    },
                  },
                },
                scales: { y: { ticks: { callback: compactINR } } },
              },
            }}
          />
        )}

        <ChartCard
          title="Overdue Payments"
          meta="Past milestone due date"
          explanation={charts.overdue_payments.explanation}
          config={{
            type: 'bar',
            data: {
              labels: charts.overdue_payments.labels.length ? charts.overdue_payments.labels : ['No overdue'],
              datasets: [{
                label: 'Overdue (₹)',
                data: charts.overdue_payments.values.length ? charts.overdue_payments.values : [0],
                backgroundColor: charts.overdue_payments.values.length ? '#b42318' : '#d1d5db',
                borderRadius: 6,
              }],
            },
            options: {
              ...commonOpts,
              indexAxis: 'y',
              plugins: { legend: { display: false } },
              scales: { x: { beginAtZero: true, ticks: { callback: compactINR } } },
            },
          }}
        />
      </div>
    </div>
  );
}
