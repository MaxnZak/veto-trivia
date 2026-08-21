/* ============================================================
   HTTP PLUMBING — body reading, JSON replies, static files, throttling.

   No framework. The surface is a dozen routes and a static directory, and
   a dependency tree is a supply chain: `pg` is the only runtime import in
   this server, which is a property worth keeping for something that holds
   other people's professional records.
   ============================================================ */

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';

const MAX_BODY = 8 * 1024 * 1024;   // a year of records with reflections

export function send(res, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(payload),
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(payload);
}

export const ok = (res, body, headers) => send(res, 200, body, headers);
export const bad = (res, message, status = 400) => send(res, status, { error: message });

/** Read and parse a JSON body, refusing anything oversized or malformed.
    Rejects rather than throwing mid-stream so callers can answer cleanly. */
export function readJson(req) {
  return new Promise((resolve, reject) => {
    if (!/^application\/json/.test(req.headers['content-type'] || '')) {
      return reject(new Error('expected application/json'));
    }
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch {
        reject(new Error('body is not valid JSON'));
      }
    });
    req.on('error', reject);
  });
}

/* ---- throttling ---------------------------------------------
   In memory, so it resets on deploy and does not span replicas. That is
   honest for one small service and it is not a substitute for a real
   limiter: it exists to make password guessing slow, not impossible. */
const hits = new Map();

export function throttle(key, limit, windowMs) {
  const now = Date.now();
  const entry = hits.get(key);
  if (!entry || now > entry.resetAt) {
    hits.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

// Unbounded maps are a memory leak with a timer attached.
setInterval(() => {
  const now = Date.now();
  for (const [k, v] of hits) if (now > v.resetAt) hits.delete(k);
}, 60_000).unref();

export function clientIp(req) {
  // Railway sits in front of the app, so the socket address is its proxy.
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length) return fwd.split(',')[0].trim();
  return req.socket.remoteAddress || 'unknown';
}

/* ---- static files ------------------------------------------- */

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

/* What the browser is allowed to ask for. An allowlist rather than a
   denylist: the repository also contains the translation sources, the
   tools, the migrations and a .git directory, and none of that should be
   one mistyped path away from being served. */
const PUBLIC_DIRS = ['js', 'css', 'data/images'];
const PUBLIC_FILES = new Set(['index.html', 'reset.html', 'data/image-urls.txt']);

/* Files that are inside an allowed directory and still must not be
   served. A denylist inside an allowlist reads like a contradiction, so
   it is worth saying why each one is here:

     - the CPD records are a development leftover; the real ones live in
       the database and are somebody else's property either way;
     - the bank and its translations are the product. They reach the
       browser through GET /api/bank, which requires a session, and
       leaving them under js/ would have made that gate decorative.

   js/questions.sample.js is deliberately absent from this list, and so
   are its translations (js/questions.sample.fr.js, .es.js): the 56
   placeholder questions are what the signed-out demo deals, in whatever
   language the demo is being read in, and they are worth nothing to
   anyone. */
const NEVER = new Set([
  'data/cpd-sessions.json',
  'data/questions.json',
  'data/corrections.json',
  'js/questions.js',
  'js/questions.fr.js',
  'js/questions.es.js',
]);

export async function serveStatic(req, res, root) {
  const url = new URL(req.url, 'http://localhost');
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (rel === '') rel = 'index.html';

  // Resolve first, then check: "data/images/../../.env" is only obviously
  // wrong once it has been normalised.
  const full = path.resolve(root, rel);
  const normalised = path.relative(root, full);
  if (normalised.startsWith('..') || path.isAbsolute(normalised)) return false;

  const posix = normalised.split(path.sep).join('/');

  /* Lowercased, because the denylist is compared against a string while
     the file is opened by the filesystem, and on macOS those two disagree:
     "js/QUESTIONS.js" misses an exact-match check and then opens
     js/questions.js quite happily, which handed over the entire bank.
     Linux hides the bug rather than fixing it — the file simply is not
     found there — so it must not be left to the deployment target. */
  if (NEVER.has(posix.toLowerCase())) return false;
  const allowed = PUBLIC_FILES.has(posix)
    || PUBLIC_DIRS.some((d) => posix.startsWith(`${d}/`));
  if (!allowed) return false;

  let info;
  try {
    info = await stat(full);
  } catch {
    return false;
  }
  if (!info.isFile()) return false;

  const type = TYPES[path.extname(full).toLowerCase()] || 'application/octet-stream';
  const modified = new Date(Math.floor(info.mtimeMs / 1000) * 1000);

  /* `no-cache` does not mean "do not cache" — it means "cache it, but ask
     me before using it". With Last-Modified that costs one 304 and no
     body, and it is the only way a deploy reaches somebody who already
     has the page open.

     The alternative, and what this did first, was max-age on everything
     but index.html. That serves the new index.html beside an hour-old
     js/auth.js, which is a combination nobody tested and the kind of
     mismatch that breaks a page only for people who visited yesterday. */
  const since = req.headers['if-modified-since'];
  if (since && !Number.isNaN(Date.parse(since)) && Date.parse(since) >= modified.getTime()) {
    res.writeHead(304, { 'Cache-Control': 'no-cache', 'Last-Modified': modified.toUTCString() });
    res.end();
    return true;
  }

  res.writeHead(200, {
    'Content-Type': type,
    'Content-Length': info.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
    'Last-Modified': modified.toUTCString(),
  });
  if (req.method === 'HEAD') { res.end(); return true; }
  createReadStream(full).pipe(res);
  return true;
}
