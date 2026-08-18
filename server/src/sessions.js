/* ============================================================
   LOGIN SESSIONS

   A random token in an httpOnly cookie; its sha256 in the database. A
   database dump is then a list of hashes, not a working set of cookies.

   No JWTs. A signed token that cannot be revoked is the wrong shape for
   records somebody may need to cut access to on the day a vet leaves.
   ============================================================ */

import { createHash, randomBytes } from 'node:crypto';
import { unscoped } from './db.js';

export const COOKIE = 'vt_session';
const TTL_DAYS = 30;

const hash = (token) => createHash('sha256').update(token).digest('hex');

export async function createSession(userId, userAgent) {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + TTL_DAYS * 86_400_000);
  await unscoped((q) => q(
    `insert into auth_sessions (token_hash, user_id, expires_at, user_agent)
     values ($1, $2, $3, $4)`,
    [hash(token), userId, expiresAt, String(userAgent || '').slice(0, 400)],
  ));
  return { token, expiresAt };
}

/** The profile behind a cookie, or null. Expired rows are deleted as they
    are met, which keeps the table tidy without a scheduled job. */
export async function resolveSession(token) {
  if (!token || typeof token !== 'string' || token.length > 200) return null;
  const rows = await unscoped(async (q) => {
    const { rows } = await q(
      `select s.token_hash, s.expires_at, u.id as user_id, u.email,
              p.id as profile_id, p.practice_id, p.display_name, p.role,
              pr.name as practice_name
         from auth_sessions s
         join users u on u.id = s.user_id
         left join profiles p on p.user_id = u.id
         left join practices pr on pr.id = p.practice_id
        where s.token_hash = $1`,
      [hash(token)],
    );
    return rows;
  });
  const row = rows[0];
  if (!row) return null;
  if (new Date(row.expires_at) < new Date()) {
    await destroySession(token);
    return null;
  }
  return row;
}

export async function destroySession(token) {
  if (!token) return;
  await unscoped((q) => q('delete from auth_sessions where token_hash = $1', [hash(token)]));
}

export async function destroyAllForUser(userId) {
  await unscoped((q) => q('delete from auth_sessions where user_id = $1', [userId]));
}

/** Railway terminates TLS in front of the app, so the cookie is always
    Secure in production. SameSite=Lax is enough because the API and the
    game are served from one origin — there is no cross-site form to
    forge, which is the reason for serving them together. */
export function cookieHeader(token, expiresAt) {
  const bits = [
    `${COOKIE}=${token}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Expires=${expiresAt.toUTCString()}`,
  ];
  if (process.env.NODE_ENV === 'production') bits.push('Secure');
  return bits.join('; ');
}

export function clearCookieHeader() {
  const bits = [`${COOKIE}=`, 'Path=/', 'HttpOnly', 'SameSite=Lax', 'Max-Age=0'];
  if (process.env.NODE_ENV === 'production') bits.push('Secure');
  return bits.join('; ');
}

export function readCookie(req, name) {
  const raw = req.headers.cookie;
  if (!raw) return null;
  for (const part of raw.split(';')) {
    const eq = part.indexOf('=');
    if (eq < 0) continue;
    if (part.slice(0, eq).trim() === name) return part.slice(eq + 1).trim();
  }
  return null;
}
