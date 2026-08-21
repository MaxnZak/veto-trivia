/* ============================================================
   THE VET ROUNDS SERVER

   One Railway service serving two things: the game as static files, and
   the API underneath it. Together, on purpose — same origin means the
   session cookie needs no CORS allowances and there is no cross-site
   request to forge, which removes a whole class of mistake rather than
   configuring around it.

   Start:  node server/src/index.js       (needs DATABASE_URL)
   ============================================================ */

import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { healthy, pool } from './db.js';
import { bad, ok, send, serveStatic } from './http.js';
import { COOKIE, readCookie, resolveSession } from './sessions.js';
import { login, logout, me, reset, signup } from './routes/auth.js';
import { bank } from './routes/bank.js';
import { pull, push } from './routes/sync.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(HERE, '..', '..');   // the repository root
const PORT = Number(process.env.PORT || 4173);

/** Routes needing a signed-in profile. A user with no profile is a broken
    sign-up, not a guest: it gets 403 rather than being quietly let past. */
const GUARDED = {
  'POST /api/sync': push,
  'GET /api/sync': pull,
  /* The bank is guarded for a different reason than the records are:
     the records are somebody's private property, the bank is ours. Same
     door either way. */
  'GET /api/bank': bank,
};

const OPEN = {
  'POST /api/auth/signup': signup,
  'POST /api/auth/login': login,
  'POST /api/auth/logout': logout,
  /* Owner recovery, gated by RESET_SECRET and inert until it is set.
     Open because a locked-out owner has, by definition, no session. */
  'POST /api/auth/reset': reset,
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const route = `${req.method} ${url.pathname}`;

  try {
    if (route === 'GET /api/health') {
      const up = await healthy().catch(() => false);
      return send(res, up ? 200 : 503, { ok: up });
    }

    if (OPEN[route]) return await OPEN[route](req, res);

    if (route === 'GET /api/auth/me' || GUARDED[route]) {
      const session = await resolveSession(readCookie(req, COOKIE));
      if (route === 'GET /api/auth/me') return await me(req, res, session);
      if (!session) return bad(res, 'sign in first', 401);
      if (!session.profile_id) return bad(res, 'this account has no practice', 403);
      return await GUARDED[route](req, res, session);
    }

    if (url.pathname.startsWith('/api/')) return bad(res, 'no such endpoint', 404);

    if (req.method === 'GET' || req.method === 'HEAD') {
      if (await serveStatic(req, res, APP_ROOT)) return;
      return bad(res, 'not found', 404);
    }
    return bad(res, 'method not allowed', 405);
  } catch (err) {
    // Log the detail, return none of it: an error message is a fine place
    // to leak a table name or a connection string.
    console.error(`[server] ${route} failed:`, err);
    if (!res.headersSent) return bad(res, 'something went wrong', 500);
    res.end();
  }
});

/* A failure to bind arrives as an 'error' event, and an unhandled one
   takes the process down with a stack trace that buries the cause. Say
   what happened in one line and exit deliberately. */
server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`port ${PORT} is already in use — stop what is on it, or set PORT`);
  } else if (err.code === 'EACCES') {
    console.error(`not allowed to bind port ${PORT}`);
  } else {
    console.error('[server] listen failed:', err.message);
  }
  process.exit(1);
});

server.listen(PORT, () => {
  console.log(`The Vet Rounds listening on :${PORT}`);
  healthy()
    .then(() => console.log('database reachable'))
    .catch((e) => console.error('database NOT reachable:', e.message));
});

/* Railway restarts a container by signalling it. Finish what is in flight
   and let go of the pool, so a deploy mid-save does not strand a write. */
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    console.log(`${sig} — shutting down`);
    server.close(() => pool.end().then(() => process.exit(0)));
    setTimeout(() => process.exit(1), 10_000).unref();
  });
}
