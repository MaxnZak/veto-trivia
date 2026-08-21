/* ============================================================
   THE QUESTION BANK

   1,429 questions and their answers are the thing this product sells.
   They used to be a static file anyone could fetch by URL; they are now
   behind a session, so taking a copy costs an account rather than a
   right-click.

   That is the honest limit of it: the bank has to reach the browser for
   the game to be playable, so a signed-in scraper still gets everything.
   What this buys is a name attached to the request and a rate limit
   around it — not secrecy.

     GET /api/bank            -> { questions: [...], corrections: {...} }
     GET /api/bank?lang=fr    -> { pack: { id: {q,a,x,k,c,src}, … } }

   Corrections travel with the questions because they are made of the
   same material: js/corrections.js keeps the corrected question text,
   so serving them separately would have left half the bank public.
   ============================================================ */

import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { bad, ok, throttle, clientIp } from '../http.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(HERE, '..', '..', '..');

/* The translation packs are generated as JavaScript for a <script> tag
   that no longer exists — js/qlang.js fetches them now. Rather than add
   a build step that writes each one twice, the assignment is stripped
   here: the files are machine-written with a fixed shape (one
   `window.X = ` followed by an object literal and a semicolon), so this
   is unwrapping a known envelope, not parsing JavaScript. */
const LANGS = {
  fr: { file: 'js/questions.fr.js', global: 'window.VETO_QUESTIONS_FR' },
  es: { file: 'js/questions.es.js', global: 'window.VETO_QUESTIONS_ES' },
};

function unwrap(text, global) {
  const start = text.indexOf(`${global} =`);
  if (start < 0) throw new Error(`${global} not found`);
  const body = text.slice(start + `${global} =`.length).trim().replace(/;\s*$/, '');
  return JSON.parse(body);
}

/* Read once and keep it. These files change when the container is
   redeployed and at no other time, so re-reading half a megabyte per
   request would buy nothing. A failed read is not cached — a missing
   file at boot should not be a permanent 500. */
const cache = new Map();

async function cached(key, load) {
  if (cache.has(key)) return cache.get(key);
  const value = await load();
  cache.set(key, value);
  return value;
}

const readJsonFile = async (rel, fallback) => {
  try {
    return JSON.parse(await readFile(path.join(APP_ROOT, rel), 'utf8'));
  } catch (err) {
    if (fallback !== undefined) return fallback;
    throw err;
  }
};

export async function bank(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const lang = url.searchParams.get('lang');

  /* Generous, because this is not the password door: a game loads the
     bank once and a language pack at most twice. Anything above this is
     collecting, not playing, and collecting is what the limit is for. */
  if (!throttle(`bank:${clientIp(req)}`, 40, 60_000)) {
    return bad(res, 'too many requests — slow down', 429);
  }

  if (lang != null) {
    const spec = LANGS[lang];
    if (!spec) return bad(res, 'no such language', 404);
    try {
      const pack = await cached(`lang:${lang}`, async () =>
        unwrap(await readFile(path.join(APP_ROOT, spec.file), 'utf8'), spec.global));
      return ok(res, { pack });
    } catch (err) {
      /* A language with no pack built yet is not an error the player
         needs to see — the cards stay in English, which is what
         js/qlang.js does with an empty answer anyway. */
      console.error(`[bank] ${lang} pack unavailable:`, err.message);
      return ok(res, { pack: null });
    }
  }

  const [questions, corrections] = await Promise.all([
    cached('questions', () => readJsonFile('data/questions.json')),
    cached('corrections', () => readJsonFile('data/corrections.json', {})),
  ]);

  return ok(res, { questions, corrections });
}
