// Prepares static frontend assets for Vercel deployment:
// 1. Copies Chart.js from node_modules -> vendor/chart.umd.min.js
// 2. Generates config.js pointing to BACKEND_URL (set in Vercel env vars)
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const chartSrc = path.join(root, 'node_modules', 'chart.js', 'dist', 'chart.umd.min.js');
const vendorDir = path.join(root, 'vendor');
if (!fs.existsSync(chartSrc)) {
  throw new Error('Missing node_modules/chart.js/dist/chart.umd.min.js — run npm install first.');
}
fs.mkdirSync(vendorDir, { recursive: true });
fs.copyFileSync(chartSrc, path.join(vendorDir, 'chart.umd.min.js'));
console.log('Copied Chart.js -> vendor/chart.umd.min.js');

const rawBase = process.env.BACKEND_URL || process.env.VITE_API_URL || process.env.API_BASE_URL || '';
const apiBase = rawBase.trim().replace(/\/+$/, '');
const configJs = `window.__APP_CONFIG__ = ${JSON.stringify({ API_BASE: apiBase }, null, 2)};\n`;
fs.writeFileSync(path.join(root, 'config.js'), configJs, 'utf8');
console.log(`Wrote config.js (API_BASE=${apiBase || '(same-origin proxy)'})`);
