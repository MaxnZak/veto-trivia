/* Remove accounts created by testing, and the practices left empty behind
   them.

   Deliberately narrow: it will only ever touch addresses in the reserved
   `.test` TLD (RFC 2606), which cannot be registered and so cannot belong
   to a real vet. A cleanup script for a database holding CPD evidence has
   to be one you can read in ten seconds and be sure of.

   node server/scripts/purge-test-data.js */

import { pool } from '../src/db.js';

const { rows: doomed } = await pool.query(
  "select id, email from users where lower(email) like '%@example.test'"
  + " or lower(email) like '%.test'",
);

if (!doomed.length) {
  console.log('purge: nothing to remove');
} else {
  console.log(`purge: removing ${doomed.length} test account(s): `
    + doomed.map((u) => u.email).join(', '));

  // profiles cascade from users; sessions and records hang off practices,
  // so the practices go last and take their evidence with them.
  const { rows: practices } = await pool.query(
    `select distinct practice_id from profiles where user_id = any($1::uuid[])`,
    [doomed.map((u) => u.id)],
  );
  await pool.query('delete from users where id = any($1::uuid[])', [doomed.map((u) => u.id)]);

  for (const p of practices) {
    const { rows: left } = await pool.query(
      'select 1 from profiles where practice_id = $1 limit 1', [p.practice_id],
    );
    if (left.length) {
      console.log(`  practice ${p.practice_id} still has members — left alone`);
      continue;
    }
    await pool.query('delete from practices where id = $1', [p.practice_id]);
    console.log(`  practice ${p.practice_id} removed`);
  }
}

const counts = await pool.query(
  'select (select count(*) from users) u, (select count(*) from practices) p,'
  + ' (select count(*) from sessions) s, (select count(*) from records) r',
);
console.log('purge: remaining', counts.rows[0]);
await pool.end();
