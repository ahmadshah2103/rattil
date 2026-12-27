// A small static server for the built app. Needs nothing but Node.
// Files are looked for in dist/ first, then in public/, where the model and the data are.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { pipeline } from 'node:stream';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = fileURLToPath(new URL('.', import.meta.url)), roots = [join(here, 'dist'), join(here, 'public')];
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.onnx': 'application/octet-stream', '.bin': 'application/octet-stream' };
if (!existsSync(join(roots[0], 'index.html'))) { console.error('dist/ is missing. Run: npm install && npm run build'); process.exit(1); }

const server = createServer((req, res) => {
  let path;
  try { path = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
  const file = roots.map((root) => { const f = normalize(join(root, path.endsWith('/') ? `${path}index.html` : path)); return f.startsWith(root + sep) ? f : ''; }).find((f) => f && existsSync(f) && statSync(f).isFile());
  if (!file) { res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found'); return; }
  const s = statSync(file), tag = `"${s.size.toString(36)}-${Math.floor(s.mtimeMs).toString(36)}"`;
  const head = {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream', 'Content-Length': s.size, ETag: tag, 'Cache-Control': 'no-cache',
    // These two let the browser give the listening model several CPU threads.
    'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp',
  };
  if (req.headers['if-none-match'] === tag) { delete head['Content-Length']; res.writeHead(304, head).end(); return; }
  res.writeHead(200, head);
  // Whoever breaks off a download closes the file with it.
  if (req.method === 'HEAD') res.end(); else pipeline(createReadStream(file), res, () => {});
});
let port = Number(process.env.PORT || process.argv[2] || 4173);
server.on('error', (e) => { if (e.code === 'EADDRINUSE' && !process.env.PORT && !process.argv[2]) server.listen(++port, '127.0.0.1'); else { console.error(e.message); process.exit(1); } });
server.on('listening', () => console.log(`\n  Rattil is running at  http://localhost:${port}\n  Press Ctrl+C to stop.\n`));
server.listen(port, process.env.HOST || '127.0.0.1');
