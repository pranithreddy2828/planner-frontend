# planner-frontend (VerdantFlow UI)

Phone-friendly SPA frontend for the VerdantFlow 90-day landscaping workflow app.

## Deploy on Vercel
1. Push this folder to `https://github.com/pranithreddy2828/planner-frontend.git`.
2. Import the repo in **Vercel**.
3. Set Environment Variable in Vercel:
   - `BACKEND_URL` — your deployed Render API URL (e.g. `https://planner-backend.onrender.com`, no trailing slash)
4. Vercel runs `npm run build` (copies Chart.js into `vendor/` and writes `config.js`) and serves the static app using `vercel.json`.

## Local run
```bash
npm install
npm run build
npm start              # http://localhost:3000 (proxies /api -> http://127.0.0.1:4000)
```
