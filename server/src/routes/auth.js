/* ============================================================
   AUTH ROUTES — sign up, sign in, sign out, who am I.

   Signing up creates three rows in one transaction: the user, their
   practice, and their profile as its owner. Either all of it happens or
   none of it does; a user with no practice cannot see anything and cannot
   fix itself.
   ============================================================ */

import { timingSafeEqual, createHash } from 'node:crypto';

import { unscoped } from '../db.js';
import { hashPassword, verifyPassword } from '../passwords.js';
import {
  COOKIE, clearCookieHeader, cookieHeader, createSession, destroyAllForUser,
  destroySession, readCookie,
} from '../sessions.js';
import { bad, clientIp, ok, readJson, throttle } from '../http.js';

/** Must agree with personKey() in js/cpd.js, or a vet's account and their
    earlier typed-in records will not join up. */
export function personKey(name) {
  return String(name || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/\s+/g, ' ').trim();
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const publicUser = (row) => ({
  email: row.email,
  profileId: row.profile_id,
  practiceId: row.practice_id,
  // The practice's own name, not the person's: the profile menu says
  // which practice you are signed in to, and a practice id is no answer
  // to that question.
  practiceName: row.practice_name || null,
  displayName: row.display_name,
  role: row.role,
});

export async function signup(req, res) {
  if (!throttle(`signup:${clientIp(req)}`, 5, 3600_000)) {
    return bad(res, 'too many sign-ups from this address, try later', 429);
  }
  let body;
  try { body = await readJson(req); } catch (e) { return bad(res, e.message); }

  const email = String(body.email || '').trim();
  const password = String(body.password || '');
  const practiceName = String(body.practiceName || '').trim();
  const displayName = String(body.displayName || '').trim();
  const country = String(body.country || 'GB').trim().slice(0, 2).toUpperCase();

  if (!EMAIL.test(email)) return bad(res, 'a valid email address is needed');
  if (password.length < 12) return bad(res, 'password must be at least 12 characters');
  if (!practiceName) return bad(res, 'a practice name is needed');
  if (!displayName) return bad(res, 'your name is needed — it goes on your CPD records');

  let hash;
  try { hash = await hashPassword(password); } catch (e) { return bad(res, e.message); }

  let row;
  try {
    row = await unscoped(async (q) => {
      const user = await q(
        'insert into users (email, password_hash) values ($1, $2) returning id, email',
        [email, hash],
      );
      const practice = await q(
        'insert into practices (name, country) values ($1, $2) returning id',
        [practiceName, country],
      );
      const profile = await q(
        `insert into profiles (user_id, practice_id, display_name, person_key, role)
         values ($1, $2, $3, $4, 'owner')
         returning id, practice_id, display_name, role`,
        [user.rows[0].id, practice.rows[0].id, displayName, personKey(displayName)],
      );
      return {
        id: user.rows[0].id,
        email: user.rows[0].email,
        profile_id: profile.rows[0].id,
        practice_id: profile.rows[0].practice_id,
        practice_name: practiceName,
        display_name: profile.rows[0].display_name,
        role: profile.rows[0].role,
      };
    });
  } catch (err) {
    if (err.code === '23505') return bad(res, 'that email address already has an account', 409);
    console.error('[auth] signup failed:', err.message);
    return bad(res, 'could not create the account', 500);
  }

  const { token, expiresAt } = await createSession(row.id, req.headers['user-agent']);
  return ok(res, { user: publicUser(row) }, { 'Set-Cookie': cookieHeader(token, expiresAt) });
}

export async function login(req, res) {
  const ip = clientIp(req);
  if (!throttle(`login:${ip}`, 10, 900_000)) {
    return bad(res, 'too many attempts, try again shortly', 429);
  }
  let body;
  try { body = await readJson(req); } catch (e) { return bad(res, e.message); }

  const email = String(body.email || '').trim();
  const password = String(body.password || '');

  const rows = await unscoped(async (q) => {
    const { rows } = await q(
      `select u.id, u.email, u.password_hash,
              p.id as profile_id, p.practice_id, p.display_name, p.role,
              pr.name as practice_name
         from users u
         left join profiles p on p.user_id = u.id
         left join practices pr on pr.id = p.practice_id
        where lower(u.email) = lower($1)`,
      [email],
    );
    return rows;
  });

  const row = rows[0];
  // Verify against a decoy hash when the user does not exist, so that a
  // missing account and a wrong password take the same time to answer.
  const stored = row ? row.password_hash : DECOY;
  const good = await verifyPassword(password, stored);
  if (!row || !good) return bad(res, 'email or password is wrong', 401);

  await unscoped((q) => q('update users set last_login_at = now() where id = $1', [row.id]));
  const { token, expiresAt } = await createSession(row.id, req.headers['user-agent']);
  return ok(res, { user: publicUser(row) }, { 'Set-Cookie': cookieHeader(token, expiresAt) });
}

// A real scrypt hash of a random string, so the timing of a login for an
// address that has no account matches one that does.
const DECOY = 'scrypt$32768$8$1$AAAAAAAAAAAAAAAAAAAAAA==$'
  + 'ZGVjb3ktaGFzaC1uZXZlci1tYXRjaGVzLWFueXRoaW5nLWJ1dC1jb3N0cy10aGUtc2FtZS10aW1lLg==';

export async function logout(req, res) {
  await destroySession(readCookie(req, COOKIE));
  return ok(res, { ok: true }, { 'Set-Cookie': clearCookieHeader() });
}

export async function me(req, res, session) {
  if (!session) return ok(res, { user: null });
  return ok(res, { user: publicUser(session) });
}

/* ============================================================
   PASSWORD RESET — the owner's way back in.

   Not an emailed reset link: there is no mail provider wired into this
   service, and a reset page that asks only for an email address and a new
   password would let anyone who knows the address take over the account.
   Instead it is gated by a shared secret only the owner holds, kept in the
   RESET_SECRET environment variable on the server.

   The whole endpoint is inert unless RESET_SECRET is set. With it unset —
   the default — a request is answered exactly like a route that does not
   exist, so turning the hatch off is a single variable away and leaves no
   tell that it was ever here.
   ============================================================ */

/** Constant-time secret check that also does not leak length: both sides
    are hashed to a fixed 32 bytes before the comparison. */
function secretMatches(given, expected) {
  if (typeof given !== 'string' || typeof expected !== 'string' || !expected) return false;
  const a = createHash('sha256').update(given).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}

export async function reset(req, res) {
  const configured = process.env.RESET_SECRET || '';
  // Disabled by default: with no secret set there is nothing to gate the
  // reset, so the endpoint is not one. Same answer as an unknown route.
  if (!configured) return bad(res, 'no such endpoint', 404);

  // Tighter than login: this changes a password rather than checks one, so
  // a wrong secret should cost more per guess than a wrong password does.
  if (!throttle(`reset:${clientIp(req)}`, 5, 3600_000)) {
    return bad(res, 'too many reset attempts, try again later', 429);
  }

  let body;
  try { body = await readJson(req); } catch (e) { return bad(res, e.message); }

  const email = String(body.email || '').trim();
  const secret = String(body.secret || '');
  const password = String(body.password || '');

  // Check the secret first and answer a bad one exactly like a disabled
  // endpoint, so a guesser cannot even tell the feature is switched on.
  if (!secretMatches(secret, configured)) return bad(res, 'no such endpoint', 404);

  if (!EMAIL.test(email)) return bad(res, 'a valid email address is needed');

  let hash;
  try { hash = await hashPassword(password); } catch (e) { return bad(res, e.message); }

  let row;
  try {
    row = await unscoped(async (q) => {
      const { rows } = await q(
        'update users set password_hash = $1 where lower(email) = lower($2) returning id, email',
        [hash, email],
      );
      return rows[0];
    });
  } catch (err) {
    console.error('[auth] reset failed:', err.message);
    return bad(res, 'could not reset the password', 500);
  }

  if (!row) return bad(res, 'no account has that email address', 404);

  // A password change should not leave old cookies working. Drop every
  // session for this user so any other device is signed out.
  await destroyAllForUser(row.id).catch(() => {});

  return ok(res, { ok: true, email: row.email });
}
