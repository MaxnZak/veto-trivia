/* Is row level security actually in force?

   The policies in 001_init.sql are the only thing keeping one practice's
   CPD records away from another's, and a policy that is not being applied
   looks exactly like one that is until somebody checks. This checks.

   node server/scripts/rls-check.js        (needs DATABASE_URL) */

import { asProfile, pool } from '../src/db.js';

const q = (text, params) => pool.query(text, params);

const role = await q(`
  select current_user,
         r.rolsuper,
         r.rolbypassrls
    from pg_roles r
   where r.rolname = current_user`);
console.log('connected as :', role.rows[0]);

const tables = await q(`
  select relname, relrowsecurity as enabled, relforcerowsecurity as forced
    from pg_class
   where relname in ('practices','profiles','sessions','records')
     and relkind = 'r'
   order by relname`);
console.table(tables.rows);

const policies = await q(
  `select tablename, policyname, cmd from pg_policies
    where schemaname = 'public' order by tablename, policyname`);
console.log(`${policies.rows.length} policies present`);

// The real question: with a profile set, does a select come back scoped?
const profiles = await q('select id, practice_id, display_name from profiles order by created_at');
console.log('\nprofiles in the database:', profiles.rows.length);

// Deliberately through asProfile() — the real request path, including the
// drop to veto_app. Reimplementing it here would test the wrong thing.
for (const p of profiles.rows) {
  try {
    const seen = await asProfile(p.id, async (q) => {
      const who = await q('select current_user, current_practice_id() as practice');
      const rows = await q('select id from sessions order by id');
      return { who: who.rows[0], ids: rows.rows.map((r) => r.id) };
    });
    console.log(
      `  ${p.display_name.padEnd(14)} as=${seen.who.current_user}`
      + `  practice=${seen.who.practice === p.practice_id ? 'resolved' : 'WRONG'}`
      + `  sessions visible: ${seen.ids.join(', ') || '(none)'}`,
    );
  } catch (err) {
    console.log(`  ${p.display_name}: ERROR ${err.message}`);
  }
}

// And can a score be rewritten? It must not be.
const rec = (await q('select record_id, points from records order by record_id limit 1')).rows[0];
if (rec) {
  try {
    await q('update records set points = points + 100 where record_id = $1', [rec.record_id]);
    console.log(`\n!! records_guard did NOT stop a score rewrite on ${rec.record_id}`);
  } catch (err) {
    console.log(`\nrecords_guard held: ${err.message}`);
  }
  try {
    await q('update records set reflection = $2 where record_id = $1', [rec.record_id, 'a note']);
    console.log('reflection is editable, as intended');
  } catch (err) {
    console.log(`!! reflection should be editable but: ${err.message}`);
  }
}

await pool.end();
