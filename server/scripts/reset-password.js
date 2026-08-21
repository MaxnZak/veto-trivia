/* Reset one user's password.

   A one-off operational script, not part of the running app. scrypt hashes
   are one-way, so a forgotten password cannot be recovered — only replaced.
   This reuses hashPassword() so the stored hash is byte-for-byte what a real
   sign-up would produce, and touches the users table through unscoped() for
   the same reason signup does: users predates any practice scope.

   The new password is read from STDIN, never argv — argv is visible in the
   process list and lands in shell history. Nothing here logs the plaintext.

     echo -n 'the-new-password' | node server/scripts/reset-password.js you@example.com
     node server/scripts/reset-password.js you@example.com   # then type, Ctrl-D

   Needs DATABASE_URL (point it at the same database the app uses). */

import { hashPassword } from '../src/passwords.js';
import { unscoped, pool } from '../src/db.js';

const email = String(process.argv[2] || '').trim().toLowerCase();
if (!email) {
  console.error('usage: node server/scripts/reset-password.js <email>   (new password on stdin)');
  process.exit(2);
}

async function readStdin() {
  const chunks = [];
  for await (const chunk of process.stdin) chunks.push(chunk);
  // Trim a single trailing newline (from echo / pressing return) but nothing
  // else — a password may legitimately contain spaces.
  return Buffer.concat(chunks).toString('utf8').replace(/\r?\n$/, '');
}

const password = await readStdin();

let hash;
try {
  hash = await hashPassword(password); // enforces the 12..1024 length rule
} catch (e) {
  console.error(`refused: ${e.message}`);
  await pool.end();
  process.exit(1);
}

try {
  const updated = await unscoped((q) =>
    q('update users set password_hash = $1 where lower(email) = $2 returning id, email',
      [hash, email]));
  if (updated.rows.length === 0) {
    console.error(`no user with email ${email} — nothing changed`);
    process.exit(1);
  }
  console.log(`password reset for ${updated.rows[0].email}`);
} finally {
  await pool.end();
}
