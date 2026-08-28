// Minimal static server for local development. Sends no-store so the browser re-fetches ES
// modules and the .wasm on every reload; module caching otherwise hides source edits and looks
// like a code bug. Development only, not part of the measurement path.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const root = process.cwd();
const port = Number(process.argv[2] ?? 8123);
const TYPES = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.json': 'application/json', '.wasm': 'application/wasm', '.css': 'text/css',
  '.png': 'image/png', '.svg': 'image/svg+xml', '.map': 'application/json',
};

http.createServer((req, res) => {
  const pathname = decodeURIComponent(url.parse(req.url).pathname);
  let file = path.join(root, pathname === '/' ? 'index.html' : pathname);
  if (!path.resolve(file).startsWith(root)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  fs.readFile(file, (err, body) => {
    if (err) {
      res.writeHead(404, { 'content-type': 'text/plain' }).end('not found: ' + pathname);
      return;
    }
    res.writeHead(200, {
      'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      'cache-control': 'no-store, must-revalidate',
    }).end(body);
  });
}).listen(port, () => console.log('serving ' + root + ' on http://localhost:' + port));
