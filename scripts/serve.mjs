// Local preview that behaves like GitHub Pages: node scripts/serve.mjs, then open the printed address
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { readFileSync } from 'node:fs';

const site = JSON.parse(readFileSync('site.json', 'utf8'));
const base = process.env.BASE_PATH || new URL(site.mode === 'live' ? site.liveUrl : site.previewUrl).pathname;
const dist = process.env.OUT_DIR || 'dist';
const port = Number(process.env.PORT || 4178);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (path === '/' && base !== '/') return res.writeHead(302, { location: base }).end();
  let file = path.startsWith(base) ? normalize('/' + path.slice(base.length)) : '/404.html';
  if (file.endsWith('/')) file += 'index.html';
  try {
    const body = await readFile(join(dist, file));
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': types['.html'] }).end(await readFile(join(dist, '404.html')));
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}${base}`));
