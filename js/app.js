import { api, downloadFile, setAuthToken, toast } from './api.js';
import { renderCustomers } from './views/customers.js';
import { renderProjects } from './views/projects.js';
import { renderProjectDetail } from './views/projectDetail.js';
import { renderDashboard } from './views/dashboard.js';
import { renderSettings } from './views/settings.js';

let currentUser = null;
let appConstants = { expense_categories: ['plants', 'materials', 'labour', 'transport', 'other'], payment_modes: ['UPI', 'Bank Transfer', 'Cash', 'Cheque', 'Card'] };

const loginScreen = document.getElementById('login-screen');
const appShell = document.getElementById('app-shell');
const viewRoot = document.getElementById('view-root');

function navigate(hashPath) {
  window.location.hash = `#/${hashPath.replace(/^#?\/?/, '')}`;
}

function updateNavActive(route) {
  const base = route.startsWith('projects') ? 'projects' : route;
  document.querySelectorAll('[data-route]').forEach((el) => {
    el.classList.toggle('active', el.dataset.route === base);
  });
}

async function renderRoute() {
  if (!currentUser) return;
  const raw = window.location.hash.replace(/^#?\/?/, '') || 'dashboard';
  const [section, id] = raw.split('/');
  updateNavActive(section);

  try {
    if (section === 'customers') {
      await renderCustomers(viewRoot, { navigate, user: currentUser });
    } else if (section === 'projects' && id) {
      await renderProjectDetail(viewRoot, { projectId: Number(id), navigate, user: currentUser, constants: appConstants });
    } else if (section === 'projects') {
      await renderProjects(viewRoot, { navigate, user: currentUser });
    } else if (section === 'settings') {
      await renderSettings(viewRoot, { user: currentUser });
    } else {
      await renderDashboard(viewRoot, { navigate, user: currentUser });
    }
  } catch (err) {
    if (err.status === 401) {
      currentUser = null;
      showLogin();
      return;
    }
    viewRoot.innerHTML = `<div class="alert alert-danger">Error: ${err.message}</div>`;
  }
}

function showLogin() {
  appShell.classList.add('hidden');
  loginScreen.classList.remove('hidden');
}

function showApp(user) {
  currentUser = user;
  loginScreen.classList.add('hidden');
  appShell.classList.remove('hidden');
  document.getElementById('user-name').textContent = user.name;
  document.getElementById('user-role').textContent = user.role;
  document.getElementById('user-avatar').textContent = (user.name || 'U')[0].toUpperCase();
  document.getElementById('mobile-role-pill').textContent = user.role;
  renderRoute();
}

// Login form & demo quick-fill
document.getElementById('login-form').onsubmit = async (e) => {
  e.preventDefault();
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');
  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: {
        username: document.getElementById('login-username').value.trim(),
        password: document.getElementById('login-password').value,
      },
    });
    if (res.token) setAuthToken(res.token);
    const me = await api('/api/auth/me');
    if (me.constants) appConstants = me.constants;
    toast(`Signed in as ${res.user.role}`);
    showApp(res.user);
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  }
};

document.querySelectorAll('.demo-chip').forEach((chip) => {
  chip.onclick = () => {
    document.getElementById('login-username').value = chip.dataset.user;
    document.getElementById('login-password').value = chip.dataset.pass;
  };
});

async function handleLogout() {
  try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
  setAuthToken('');
  currentUser = null;
  showLogin();
}
// Intercept any [data-download] click so Bearer token auth works across Vercel <-> Render
document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-download]');
  if (!el) return;
  e.preventDefault();
  downloadFile(el.dataset.download, el.dataset.filename || 'download');
});
document.getElementById('logout-btn').onclick = handleLogout;
document.getElementById('mobile-logout-btn').onclick = handleLogout;
window.addEventListener('hashchange', renderRoute);

// Boot
(async function init() {
  try {
    if (res.token) setAuthToken(res.token);
    const me = await api('/api/auth/me');
    if (me.constants) appConstants = me.constants;
    showApp(me.user);
  } catch {
    showLogin();
  }
})();
