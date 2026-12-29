const TOKEN_KEY = 'lwa_auth_token';

function getApiBase() {
  // On local Vite dev server, use relative /api proxy (no CORS needed)
  if (import.meta.env.DEV && !import.meta.env.VITE_USE_REMOTE_IN_DEV) {
    return '';
  }
  const explicit = import.meta.env.VITE_API_URL || '';
  const fallback = typeof __DEFAULT_API_URL__ !== 'undefined' ? __DEFAULT_API_URL__ : '';
  return (explicit || fallback || '').trim().replace(/\/+$/, '');
}

export function apiUrl(path) {
  return `${getApiBase()}${path}`;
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

export async function api(path, { method = 'GET', body, isForm = false } = {}) {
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
  const res = await fetch(apiUrl(path), opts);
  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) data = await res.json();
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function downloadFile(path, fallbackName = 'download', onError) {
  try {
    const headers = {};
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(apiUrl(path), { headers, credentials: 'include' });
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
    if (onError) onError(err.message || 'Download failed');
  }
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
