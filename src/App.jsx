import { useCallback, useEffect, useState } from 'react';
import { api, setAuthToken } from './lib/api.js';
import ToastStack from './components/Toast.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import ProjectsPage from './pages/ProjectsPage.jsx';
import ProjectDetailPage from './pages/ProjectDetailPage.jsx';
import CustomersPage from './pages/CustomersPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

const DEFAULT_CONSTANTS = {
  expense_categories: ['plants', 'materials', 'labour', 'transport', 'other'],
  payment_modes: ['UPI', 'Bank Transfer', 'Cash', 'Cheque', 'Card'],
};

const DEMO_ACCOUNTS = [
  { user: 'owner', pass: 'owner123', label: 'Owner', sub: 'Sees profit' },
  { user: 'coordinator', pass: 'coord123', label: 'Coordinator', sub: 'No profit' },
  { user: 'designer', pass: 'design123', label: 'Designer', sub: 'No profit' },
  { user: 'supervisor', pass: 'super123', label: 'Supervisor', sub: 'No profit' },
];

function LeafIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z" />
      <path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12" />
    </svg>
  );
}

function parseHash() {
  const raw = window.location.hash.replace(/^#?\/?/, '') || 'dashboard';
  const [section, id] = raw.split('/');
  return { section, id: id ? Number(id) : null };
}

export default function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState(null);
  const [constants, setConstants] = useState(DEFAULT_CONSTANTS);
  const [route, setRoute] = useState(parseHash);
  const [toasts, setToasts] = useState([]);

  // Login form state
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const toast = useCallback((message, kind = 'ok') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, kind }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3400);
  }, []);

  const navigate = useCallback((path) => {
    window.location.hash = `#/${String(path).replace(/^#?\/?/, '')}`;
  }, []);

  useEffect(() => {
    const onHash = () => setRoute(parseHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    api('/api/auth/me')
      .then((me) => {
        setUser(me.user);
        if (me.constants) setConstants(me.constants);
      })
      .catch(() => setUser(null))
      .finally(() => setBooting(false));
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoginError('');
    setSubmitting(true);
    try {
      const res = await api('/api/auth/login', {
        method: 'POST',
        body: { username: username.trim(), password },
      });
      if (res.token) setAuthToken(res.token);
      const me = await api('/api/auth/me');
      if (me.constants) setConstants(me.constants);
      setUser(res.user);
      toast(`Signed in as ${res.user.role}`);
    } catch (err) {
      setLoginError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch {}
    setAuthToken('');
    setUser(null);
  };

  const handleAuthFail = useCallback(() => {
    setAuthToken('');
    setUser(null);
  }, []);

  if (booting) {
    return (
      <div className="login-screen">
        <div className="empty-state">Loading VerdantFlow…</div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <div className="login-screen">
          <div className="login-card">
            <div className="brand-lockup">
              <div className="brand-mark" aria-hidden="true"><LeafIcon /></div>
              <div>
                <h1>VerdantFlow</h1>
                <p className="muted">90-Day Landscaping Project Tracker</p>
              </div>
            </div>

            <form onSubmit={handleLogin} className="stack-md">
              <label className="field">
                <span>Username</span>
                <input
                  type="text"
                  autoComplete="username"
                  placeholder="e.g. owner"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                />
              </label>
              <label className="field">
                <span>Password</span>
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </label>
              {loginError && <div className="alert alert-danger">{loginError}</div>}
              <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                {submitting ? 'Signing in…' : 'Sign in'}
              </button>
            </form>

            <div className="demo-accounts">
              <p className="demo-title">Demo accounts (tap to fill)</p>
              <div className="demo-grid">
                {DEMO_ACCOUNTS.map((a) => (
                  <button
                    key={a.user}
                    type="button"
                    className="demo-chip"
                    onClick={() => { setUsername(a.user); setPassword(a.pass); }}
                  >
                    <strong>{a.label}</strong>
                    <span>{a.sub}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <ToastStack toasts={toasts} />
      </>
    );
  }

  const navSection = route.section === 'projects' ? 'projects' : route.section;
  const pageProps = { user, constants, navigate, toast, onAuthFail: handleAuthFail };

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-mark sm" aria-hidden="true"><LeafIcon /></div>
          <div>
            <div className="brand-name">VerdantFlow</div>
            <div className="brand-sub">90-Day Workflow</div>
          </div>
        </div>

        <nav className="side-nav">
          <a href="#/customers" className={navSection === 'customers' ? 'active' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M22 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>
            <span>Customers</span>
          </a>
          <a href="#/projects" className={navSection === 'projects' ? 'active' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
            <span>Projects</span>
          </a>
          <a href="#/dashboard" className={navSection === 'dashboard' ? 'active' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="M7 16v-5M12 16V8M17 16v-3" /></svg>
            <span>Dashboard</span>
          </a>
          <a href="#/settings" className={navSection === 'settings' ? 'active' : ''}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3M4.93 19.07l2.12-2.12M16.95 7.05l2.12-2.12" /></svg>
            <span>Settings</span>
          </a>
        </nav>

        <div className="sidebar-footer">
          <div className="user-card">
            <div className="avatar">{(user.name || 'U')[0].toUpperCase()}</div>
            <div className="user-meta">
              <div className="user-name">{user.name}</div>
              <div className="user-role">{user.role}</div>
            </div>
          </div>
          <button type="button" className="btn btn-ghost btn-sm btn-block" onClick={handleLogout}>Sign out</button>
        </div>
      </aside>

      <div className="main-wrap">
        <header className="mobile-topbar">
          <div className="mobile-brand">
            <div className="brand-mark sm" aria-hidden="true"><LeafIcon /></div>
            <span>VerdantFlow</span>
          </div>
          <div className="mobile-user">
            <span className="badge badge-sage">{user.role}</span>
            <button type="button" className="btn btn-ghost btn-sm" onClick={handleLogout}>Out</button>
          </div>
        </header>

        <main className="view-root" tabIndex={-1}>
          {route.section === 'customers' ? (
            <CustomersPage {...pageProps} />
          ) : route.section === 'projects' && route.id ? (
            <ProjectDetailPage key={route.id} projectId={route.id} {...pageProps} />
          ) : route.section === 'projects' ? (
            <ProjectsPage {...pageProps} />
          ) : route.section === 'settings' ? (
            <SettingsPage {...pageProps} />
          ) : (
            <DashboardPage {...pageProps} />
          )}
        </main>
      </div>

      <nav className="bottom-nav">
        <a href="#/dashboard" className={navSection === 'dashboard' ? 'active' : ''}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="M7 16v-5M12 16V8M17 16v-3" /></svg>
          <span>Dashboard</span>
        </a>
        <a href="#/projects" className={navSection === 'projects' ? 'active' : ''}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect width="18" height="18" x="3" y="4" rx="2" /><path d="M16 2v4M8 2v4M3 10h18" /></svg>
          <span>Projects</span>
        </a>
        <a href="#/customers" className={navSection === 'customers' ? 'active' : ''}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /></svg>
          <span>Customers</span>
        </a>
        <a href="#/settings" className={navSection === 'settings' ? 'active' : ''}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.93 4.93l2.12 2.12M16.95 16.95l2.12 2.12M2 12h3M19 12h3" /></svg>
          <span>Settings</span>
        </a>
      </nav>

      <ToastStack toasts={toasts} />
    </div>
  );
}
