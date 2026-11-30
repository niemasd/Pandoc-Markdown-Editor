import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 5173);
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.json': 'application/json', '.md': 'text/markdown; charset=utf-8', '.wasm': 'application/wasm', '.mjs': 'text/javascript; charset=utf-8' };
http.createServer(async (req, res) => {
  try {
    const requested = decodeURIComponent(new URL(req.url, `http://${req.headers.host}`).pathname);
    const target = path.resolve(root, `.${requested === '/' ? '/index.html' : requested}`);
    if (!target.startsWith(root)) throw new Error('Invalid path');
    const info = await stat(target);
    const file = info.isDirectory() ? path.join(target, 'index.html') : target;
    const ext = path.extname(file);
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Not found');
  }
}).listen(port, '0.0.0.0', () => console.log(`Pandoc Markdown Editor: http://localhost:${port}`));
