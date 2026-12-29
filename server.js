// Zero-dependency static server for frontend/ with /api proxy to backend/
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const https = require('node:https');

const PORT = Number(process.env.PORT || 3000);
const BACKEND_URL = new URL(process.env.BACKEND_URL || 'http://127.0.0.1:4000');
const ROOT = __dirname;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
};

function proxyApi(req, res) {
  const client = BACKEND_URL.protocol === 'https:' ? https : http;
  const upstream = client.request(
    {
      protocol: BACKEND_URL.protocol,
      hostname: BACKEND_URL.hostname,
      port: BACKEND_URL.port || (BACKEND_URL.protocol === 'https:' ? 443 : 80),
      method: req.method,
      path: req.url,
      headers: { ...req.headers, host: BACKEND_URL.host },
    },
    (upRes) => {
      res.writeHead(upRes.statusCode || 502, upRes.headers);
      upRes.pipe(res);
    }
  );
  upstream.on('error', () => {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: `Backend unavailable at ${BACKEND_URL.origin}` }));
    }
  });
  req.pipe(upstream);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath.startsWith('/api/')) return proxyApi(req, res);

  // Serve Chart.js directly from frontend/node_modules for offline graphs
  if (urlPath === '/vendor/chart.umd.min.js') {
    const chartPath = path.join(ROOT, 'node_modules', 'chart.js', 'dist', 'chart.umd.min.js');
    if (fs.existsSync(chartPath)) {
      res.writeHead(200, { 'Content-Type': MIME['.js'] });
      return fs.createReadStream(chartPath).pipe(res);
    }
    res.writeHead(404);
    return res.end('Chart.js not found — run npm install in frontend/');
  }

  // Prevent path traversal outside frontend/
  const rel = path.normalize(urlPath === '/' ? 'index.html' : urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
  let filePath = path.join(ROOT, rel);
  if (!filePath.startsWith(ROOT)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(ROOT, 'index.html');
  }
  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, () => {
  console.log(`Frontend running at http://localhost:${PORT} (proxying /api -> ${BACKEND_URL.origin})`);
});
