// Serves the production build the way Netlify does, with the netlify.toml headers applied,
// so the CSP can be checked in a real browser before deploying.
//
//   npm run build && node tools/serve-dist.mjs [port]
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { headersForPath, parseNetlifyHeaders } from './security-headers.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist', 'foodbot-ui', 'browser');
const rules = parseNetlifyHeaders(readFileSync(path.join(root, 'netlify.toml'), 'utf8'));
const port = Number(process.argv[2] || 4300);

const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain',
  '.xml': 'application/xml'
};

function resolveFile(requestPath) {
  const target = path.normalize(path.join(dist, decodeURIComponent(requestPath)));
  if (!target.startsWith(dist)) return null;
  if (existsSync(target) && statSync(target).isFile()) return target;
  const index = path.join(target, 'index.html');
  if (existsSync(index)) return index;
  return null;
}

createServer((req, res) => {
  const requestPath = new URL(req.url, 'http://localhost').pathname;
  // SPA fallback, as in netlify.toml (/.well-known/* is never rewritten).
  const file = resolveFile(requestPath) ?? (requestPath.startsWith('/.well-known/') ? null : path.join(dist, 'index.html'));
  const headers = headersForPath(rules, requestPath);
  // HSTS means nothing over http://localhost; leave it out so the browser does not remember it.
  delete headers['Strict-Transport-Security'];

  if (!file) {
    res.writeHead(404, headers).end('Not found');
    return;
  }

  res.writeHead(200, { ...headers, 'Content-Type': types[path.extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
}).listen(port, () => console.log(`Serving ${dist} with netlify.toml headers on http://localhost:${port}`));
