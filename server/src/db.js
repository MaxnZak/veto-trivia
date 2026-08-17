/* ============================================================
   DATABASE

   One pool, and one way to run a query as a signed-in person:
   `asProfile()` opens a transaction, sets `app.profile_id`, and lets the
   row level security policies in migrations/001_init.sql do the rest.

   Nothing outside this file should call pool.query() for tenant data. A
   query run without the setting sees nothing at all — which is the
   intended failure, and much better than seeing everything.
   ============================================================ */

import pg from 'pg';

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error('DATABASE_URL is not set — see server/.env.example');
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  // Railway's Postgres presents a certificate its own proxy signs. Verify
  // properly when a CA is supplied, and otherwise fall back rather than
  // refusing to boot — but say so, so it is a decision and not a surprise.
  ssl: process.env.PGSSLMODE === 'disable'
    ? false
    : { rejectUnauthorized: process.env.PGSSLROOTCERT ? true : false },
  max: Number(process.env.PGPOOL_MAX || 10),
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

pool.on('error', (err) => {
  console.error('[db] idle client error:', err.message);
});

/**
 * Run `fn` inside a transaction scoped to one profile. Every statement
 * inside sees only that profile's practice.
 *
 *   const rows = await asProfile(profileId, (q) => q('select * from records'));
 */
export async function asProfile(profileId, fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    // set_local with a parameter, not string interpolation: profileId
    // comes from a cookie lookup, and this is still the boundary where a
    // bad value must not become SQL.
    await client.query("select set_config('app.profile_id', $1, true)", [profileId]);
    // Drop to the unprivileged role for the rest of the transaction.
    // Railway connects as `postgres`, a superuser, and a superuser
    // bypasses row level security however forcefully it is enabled — so
    // without this line every policy in the migrations is decorative and
    // one practice can read another's records. Reverts on commit.
    await client.query('set local role veto_app');
    const q = (text, params) => client.query(text, params);
    const out = await fn(q);
    await client.query('commit');
    return out;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * For the handful of statements that legitimately run before anyone is
 * signed in: looking up a login, creating the first practice. These stay
 * on the privileged connection deliberately — a practice and its first
 * profile have to be created before any policy could recognise them, and
 * there is no signed-in identity to scope the work to.
 *
 * That makes this the one place where a mistake is not caught by row
 * level security. Nothing here may take a practice or profile id from a
 * request body. Keep the list short and keep it here.
 */
export async function unscoped(fn) {
  const client = await pool.connect();
  try {
    await client.query('begin');
    const out = await fn((text, params) => client.query(text, params));
    await client.query('commit');
    return out;
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

export async function healthy() {
  const { rows } = await pool.query('select 1 as ok');
  return rows[0]?.ok === 1;
}
