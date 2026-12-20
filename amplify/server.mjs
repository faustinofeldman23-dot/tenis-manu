// Servidor para AWS Amplify Hosting (compute). Sirve las mismas funciones de /api
// que en Vercel, con un pequeño adaptador para res.status().json()/send().
import http from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const cache = new Map();

async function load(name) {
  if (!/^[a-z0-9-]+$/i.test(name)) return null;
  if (cache.has(name)) return cache.get(name);
  const file = path.join(dir, 'api', name + '.js');
  const fn = existsSync(file) ? (await import(pathToFileURL(file).href)).default : null;
  cache.set(name, fn);
  return fn;
}

function wrap(res) {
  res.status = code => { res.statusCode = code; return res; };
  res.json = obj => {
    if (!res.getHeader('Content-Type')) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify(obj));
    return res;
  };
  res.send = body => {
    if (body == null) return res.end();
    if (typeof body === 'object' && !Buffer.isBuffer(body)) return res.json(body);
    if (typeof body === 'string' && !res.getHeader('Content-Type')) res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.end(body);
    return res;
  };
  return res;
}

http.createServer(async (req, res) => {
  wrap(res);
  const m = new URL(req.url, 'http://x').pathname.match(/^\/api\/([^/]+)\/?$/);
  try {
    const fn = m && await load(m[1]);
    if (!fn) return res.status(404).json({ error: 'not found' });
    await fn(req, res);
  } catch (e) {
    if (!res.headersSent) { res.setHeader('Cache-Control', 'no-store'); res.status(500).json({ error: String(e) }); }
    else res.end();
  }
}).listen(process.env.PORT || 3000);
