# planner-frontend (VerdantFlow React + Vite UI)

Phone-friendly **React 19 + Vite** frontend for the VerdantFlow 90-day landscaping workflow app.

## Structure

```text
frontend/
├── index.html
├── vite.config.js
├── vercel.json
├── package.json
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── styles.css
    ├── lib/api.js
    ├── components/
    │   ├── Modal.jsx
    │   ├── StatusBadge.jsx
    │   └── Toast.jsx
    └── pages/
        ├── CustomersPage.jsx
        ├── DashboardPage.jsx
        ├── ProjectDetailPage.jsx
        ├── ProjectsPage.jsx
        └── SettingsPage.jsx
```

## Local dev
```bash
npm install
npm run dev      # http://localhost:5173 (proxies /api -> http://127.0.0.1:4000)
```

## Deploy on Vercel
- Framework Preset: **Vite**
- Build Command: `npm run build`
- Output Directory: `dist`
- Env Var (optional — defaults to your live Render URL): `VITE_API_URL=https://planner-backend-7gtn.onrender.com`
