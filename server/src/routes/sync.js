/* ============================================================
   SYNC — the practice's CPD store, up and down.

   The game stays offline-first: localStorage is the working copy and this
   is where it reconciles. The rule is the one js/cpd.js already uses in
   merge() — newest updatedAt per session wins — so two laptops around one
   practice converge instead of overwriting each other.

   Scores are write-once. A record that already exists comes back with
   only its reflection updated; records_guard() in the migration rejects
   anything else, so a client that tries to restate a score gets an error
   rather than a rewritten history.
   ============================================================ */

import { asProfile } from '../db.js';
import { bad, ok, readJson } from '../http.js';
import { personKey } from './auth.js';

const ms = (v) => (v == null ? null : new Date(Number(v)));
const epoch = (v) => (v == null ? null : new Date(v).getTime());
const int = (v) => (Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : 0);

/** The store shape js/cpd.js reads: sessions keyed by id, records nested. */
function toStore(sessionRows, recordRows) {
  const sessions = {};
  for (const s of sessionRows) {
    sessions[s.id] = {
      id: s.id,
      startedAt: epoch(s.started_at),
      endedAt: epoch(s.ended_at),
      durationMs: s.duration_ms == null ? null : Number(s.duration_ms),
      minutes: s.minutes,
      hours: s.hours == null ? null : Number(s.hours),
      issuedAt: epoch(s.issued_at),
      updatedAt: epoch(s.updated_at),
      challenge: s.challenge,
      questions: s.questions,
      players: s.players,
      winner: s.winner,
      records: [],
    };
  }
  for (const r of recordRows) {
    const parent = sessions[r.session_id];
    if (!parent) continue;
    parent.records.push({
      recordId: r.record_id,
      seat: r.seat,
      name: r.name,
      key: r.person_key,
      faced: r.faced,
      correct: r.correct,
      points: r.points,
      byDiscipline: r.by_discipline,
      reflection: r.reflection,
      confirmedAt: epoch(r.confirmed_at),
    });
  }
  for (const s of Object.values(sessions)) s.records.sort((a, b) => a.seat - b.seat);
  return { sessions };
}

async function readStore(q) {
  const s = await q('select * from sessions order by started_at desc');
  const r = await q('select * from records');
  return toStore(s.rows, r.rows);
}

export async function pull(req, res, session) {
  const store = await asProfile(session.profile_id, readStore);
  return ok(res, store);
}

export async function push(req, res, session) {
  let body;
  try { body = await readJson(req); } catch (e) { return bad(res, e.message); }

  const incoming = body && body.sessions;
  if (!incoming || typeof incoming !== 'object') return bad(res, 'expected { sessions: {...} }');
  if (Object.keys(incoming).length > 2000) return bad(res, 'too many sessions in one push');

  try {
    const store = await asProfile(session.profile_id, async (q) => {
      for (const [id, s] of Object.entries(incoming)) {
        if (!s || typeof s !== 'object' || s.id !== id) continue;
        if (typeof id !== 'string' || id.length > 64) continue;

        // practice_id is taken from the signed-in profile, never from the
        // body: a client does not get to say whose practice a record
        // belongs to. The RLS check would catch it anyway; this means it
        // never gets that far.
        await q(
          `insert into sessions (id, practice_id, started_at, ended_at, duration_ms,
                                 minutes, hours, challenge, questions, players, winner,
                                 issued_at, updated_at)
           values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
           on conflict (id) do update set
             ended_at = excluded.ended_at, duration_ms = excluded.duration_ms,
             minutes = excluded.minutes, hours = excluded.hours,
             challenge = excluded.challenge, questions = excluded.questions,
             players = excluded.players, winner = excluded.winner,
             issued_at = excluded.issued_at, updated_at = excluded.updated_at
           where excluded.updated_at > sessions.updated_at`,
          [
            id, session.practice_id, ms(s.startedAt) || new Date(), ms(s.endedAt),
            s.durationMs == null ? null : int(s.durationMs), s.minutes == null ? null : int(s.minutes),
            s.hours == null ? null : Number(s.hours),
            s.challenge ? JSON.stringify(s.challenge) : null,
            s.questions == null ? null : int(s.questions),
            s.players == null ? null : int(s.players),
            s.winner == null ? null : String(s.winner).slice(0, 200),
            ms(s.issuedAt), ms(s.updatedAt) || new Date(),
          ],
        );

        for (const r of Array.isArray(s.records) ? s.records : []) {
          if (!r || typeof r.recordId !== 'string') continue;
          const key = r.key || personKey(r.name);
          // Attach the record to an account when the normalised name
          // matches one in this practice; leave it null for a guest.
          await q(
            `insert into records (record_id, session_id, practice_id, profile_id, seat,
                                  name, person_key, faced, correct, points, by_discipline,
                                  reflection, confirmed_at, updated_at)
             values ($1, $2, $3,
                     (select id from profiles where practice_id = $3 and person_key = $6),
                     $4, $5, $6, $7, $8, $9, $10, $11, $12, now())
             on conflict (record_id) do update set reflection = excluded.reflection
             where records.reflection is distinct from excluded.reflection`,
            [
              r.recordId, id, session.practice_id, int(r.seat),
              String(r.name || '').slice(0, 200), key,
              int(r.faced), int(r.correct), int(r.points),
              JSON.stringify(r.byDiscipline || {}),
              r.reflection == null ? null : String(r.reflection).slice(0, 20_000),
              ms(r.confirmedAt),
            ],
          );
        }
      }
      return readStore(q);
    });
    return ok(res, store);
  } catch (err) {
    // The immutability trigger speaks in plain language; pass it through
    // rather than flattening every failure into "500".
    if (/immutable/.test(err.message)) return bad(res, err.message, 409);
    console.error('[sync] push failed:', err.message);
    return bad(res, 'could not save', 500);
  }
}
