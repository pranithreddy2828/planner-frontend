// Shared API client, Bearer token auth for cross-origin Vercel <-> Render, formatting, modals & toasts

const TOKEN_KEY = 'lwa_auth_token';

export function apiUrl(path) {
  const base = (window.__APP_CONFIG__?.API_BASE || '').replace(/\/+$/, '');
  return `${base}${path}`;
}

export function setAuthToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export async function api(url, { method = 'GET', body, isForm = false } = {}) {
  const opts = { method, credentials: 'include', headers: {} };
  const token = getAuthToken();
  if (token) opts.headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) {
    if (isForm) {
      opts.body = body;
    } else {
      opts.headers['Content-Type'] = 'application/json';
      opts.body = JSON.stringify(body);
    }
  }
  const res = await fetch(apiUrl(url), opts);
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    data = await res.json();
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function downloadFile(url, fallbackName = 'download') {
  try {
    const headers = {};
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl(url), { headers, credentials: 'include' });
    if (!res.ok) {
      let msg = `Download failed (${res.status})`;
      try { const j = await res.json(); if (j?.error) msg = j.error; } catch {}
      throw new Error(msg);
    }
    const cd = res.headers.get('content-disposition') || '';
    const match = /filename\*?=(?:UTF-8''|")?([^";]+)/i.exec(cd);
    const filename = match ? decodeURIComponent(match[1].replace(/"/g, '')) : fallbackName;
    const blob = await res.blob();
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
  } catch (err) {
    toast(err.message || 'Download failed', 'error');
  }
}

export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatINR(val) {
  const num = Number(val || 0);
  const neg = num < 0;
  const abs = Math.abs(num);
  return `${neg ? '-' : ''}₹${abs.toLocaleString('en-IN', {
    minimumFractionDigits: Number.isInteger(abs) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateDMY(iso) {
  if (!iso || typeof iso !== 'string') return '—';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!m) return '—';
  return `${m[3]}-${m[2]}-${m[1]}`;
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function statusBadge(status) {
  const map = {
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
  const [cls, label] = map[status] || ['badge-neutral', status || '—'];
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

export function toast(message, kind = 'ok') {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast ${kind}`;
  el.textContent = message;
  root.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

export function openModal({ title, bodyHtml, wide = false, onMount }) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `
    <div class="modal ${wide ? 'wide' : ''}">
      <div class="modal-head">
        <h3>${esc(title)}</h3>
        <button type="button" class="btn btn-ghost btn-sm" id="modal-close-btn" aria-label="Close">✕</button>
      </div>
      <div id="modal-body">${bodyHtml}</div>
    </div>
  `;
  root.classList.remove('hidden');
  const close = () => {
    root.classList.add('hidden');
    root.innerHTML = '';
  };
  root.querySelector('#modal-close-btn').onclick = close;
  root.onclick = (e) => {
    if (e.target === root) close();
  };
  if (onMount) onMount(root.querySelector('#modal-body'), close);
  return close;
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  root.classList.add('hidden');
  root.innerHTML = '';
}
