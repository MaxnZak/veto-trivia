/* ============================================================
   PASSWORDS

   scrypt from node:crypto, not bcrypt or argon2. Both of those are
   better-known, and both are native modules that have to compile on the
   deploy host; scrypt is memory-hard, in the standard library, has no
   install step, and is what OWASP suggests when Argon2id is not on hand.

   Never store, log, or return a plaintext password. The only thing that
   leaves this file is the encoded hash.
   ============================================================ */

import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

// 2^15 is the OWASP floor for scrypt at r=8,p=1. It costs ~130ms here,
// which is the point: it costs an attacker the same, per guess.
const N = 32768;
const R = 8;
const P = 1;
const KEYLEN = 64;
// Node's default maxmem is 32MB and scrypt needs 128*N*r = 33.5MB, so
// the default throws. This is the one non-obvious line in the file.
const MAXMEM = 64 * 1024 * 1024;

const b64 = (buf) => buf.toString('base64');

/** `scrypt$N$r$p$salt$hash` — self-describing, so raising the cost later
    does not strand everybody already registered. */
export async function hashPassword(password) {
  if (typeof password !== 'string' || password.length < 12) {
    throw new Error('password must be at least 12 characters');
  }
  if (password.length > 1024) {
    // Long inputs are a cheap way to make the server do expensive work.
    throw new Error('password is implausibly long');
  }
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, KEYLEN, { N, r: R, p: P, maxmem: MAXMEM });
  return `scrypt$${N}$${R}$${P}$${b64(salt)}$${b64(key)}`;
}

/** Verify against whatever parameters the stored hash was made with. */
export async function verifyPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;

  const [, n, r, p, saltB64, hashB64] = parts;
  const salt = Buffer.from(saltB64, 'base64');
  const expected = Buffer.from(hashB64, 'base64');
  if (!salt.length || !expected.length) return false;

  try {
    const key = await scryptAsync(password, salt, expected.length, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: MAXMEM,
    });
    // Constant time: a fast "wrong" and a slow "wrong" are the same answer.
    return timingSafeEqual(key, expected);
  } catch {
    return false;
  }
}
