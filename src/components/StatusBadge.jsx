const MAP = {
  active: ['badge-sage', 'Active'],
  completed: ['badge-ok', 'Completed'],
  on_hold: ['badge-warn', 'On Hold'],
  lost: ['badge-danger', 'Lost'],
  draft: ['badge-neutral', 'Draft'],
  sent: ['badge-warn', 'Sent'],
  accepted: ['badge-ok', 'Accepted'],
  rejected: ['badge-danger', 'Rejected'],
  superseded: ['badge-neutral', 'Superseded'],
};

export default function StatusBadge({ status }) {
  const [cls, label] = MAP[status] || ['badge-neutral', status || '—'];
  return <span className={`badge ${cls}`}>{label}</span>;
}
