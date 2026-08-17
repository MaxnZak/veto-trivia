/* Apply migrations/*.sql in order, once each.

   Each file runs in a transaction and is recorded in `schema_migrations`,
   so re-running is a no-op and a failure leaves nothing half-applied.

   node server/scripts/migrate.js        (needs DATABASE_URL) */

import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { pool } from '../src/db.js';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'migrations');

const client = await pool.connect();
try {
  await client.query(`
    create table if not exists schema_migrations (
      name       text primary key,
      applied_at timestamptz not null default now()
    )`);

  const done = new Set(
    (await client.query('select name from schema_migrations')).rows.map((r) => r.name),
  );
  const files = (await readdir(DIR)).filter((f) => f.endsWith('.sql')).sort();

  let ran = 0;
  for (const name of files) {
    if (done.has(name)) {
      console.log(`  = ${name}`);
      continue;
    }
    const sql = await readFile(path.join(DIR, name), 'utf8');
    try {
      await client.query('begin');
      await client.query(sql);
      await client.query('insert into schema_migrations (name) values ($1)', [name]);
      await client.query('commit');
      console.log(`  + ${name}`);
      ran += 1;
    } catch (err) {
      await client.query('rollback');
      console.error(`  ! ${name} failed, nothing applied from it:\n    ${err.message}`);
      process.exitCode = 1;
      break;
    }
  }
  console.log(ran ? `\n${ran} migration(s) applied.` : '\nAlready up to date.');
} finally {
  client.release();
  await pool.end();
}
