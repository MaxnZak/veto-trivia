/* ============================================================
   CORRECTIONS
   Fixes made with "✎ Fix this card" while playing.

   They are kept as a small overlay on top of the generated Notion
   bank rather than written into js/questions.js — that file is
   regenerated from Notion, and a hand-edit there would be lost the
   next time you re-export. tools/notion-to-questions.py folds this
   overlay back in, so a fix made mid-game survives a refresh.

   data/corrections.json, keyed by question id:

     "cardio-0003": {
       "was": "the question text this fix was made against",
       "answer": "the corrected answer",        // only the fields you changed
       "ts": 1755100000000
     }

   `was` is what makes it safe: question ids are positional, so adding
   a question in Notion shifts every id below it. On a refresh a
   correction is matched by remembered text first, id second.

   Every save goes two places — this browser (instant, always works)
   and data/corrections.json through the local server (permanent).
   On load the two are merged, newest edit per question winning, so
   nothing silently overwrites anything.
   ============================================================ */

const Corrections = (() => {
  const STORAGE_KEY = 'vetotrivia.corrections.v1';
  const FILE = 'data/corrections.json';
  const ENDPOINT = 'api/corrections';

  /** The only fields "Fix this card" is allowed to change. */
  const FIELDS = ['question', 'answer', 'explanation', 'category', 'difficulty', 'accept'];

  let store = {};
  let onDisk = null;      // null = never tried, true/false = last write outcome

  const clean = (v) => (v == null || String(v).trim() === '' ? null : String(v).trim());

  function readLocal() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) { return {}; }
  }

  function writeLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) {}
  }

  /** Newest edit per question wins, whichever side it came from. */
  function merge(a, b) {
    const out = { ...a };
    for (const [id, rec] of Object.entries(b || {})) {
      if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
      const mine = out[id];
      if (!mine || (rec.ts || 0) >= (mine.ts || 0)) out[id] = rec;
    }
    return out;
  }

  /** Run before the first render, so the bank is never briefly wrong. */
  function boot() {
    store = readLocal();
    return store;
  }

  /** Merge in a set of corrections from anywhere — the file below, or the
      copy that now travels with GET /api/bank. Returns true if this
      browser learned something it did not already know. */
  function adopt(disk) {
    if (!disk || typeof disk !== 'object' || Array.isArray(disk)) return false;
    const before = JSON.stringify(store);
    store = merge(store, disk);
    if (JSON.stringify(store) === before) return false;
    writeLocal();
    return true;
  }

  /** Then pick up data/corrections.json, which can hold fixes this browser
      has never seen — another browser, or the file edited by hand.
      Resolves true if that actually changed anything.

      Only the local helper still answers this: on the hosted site the
      file is not served, because a correction carries the question text
      it corrects. There the same records arrive with the bank instead. */
  function loadFile() {
    return fetch(`${FILE}?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then(adopt)
      .catch(() => false);   // opened straight off the file system, or no server
  }

  function persist() {
    writeLocal();
    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(store, null, 1),
    })
      .then((res) => { onDisk = res.ok; return res.ok; })
      .catch(() => { onDisk = false; return false; });
  }

  /** Record the difference between the pristine question and the edited one.
      Resolves to whether it reached the disk. */
  function record(id, edited, original) {
    const rec = { was: original ? original.question : null };
    let changed = false;

    for (const f of FIELDS) {
      const now = clean(edited[f]);
      const before = clean(original ? original[f] : null);
      if (now !== before) { rec[f] = now; changed = true; }
    }
    if (edited.retired) { rec.retired = true; changed = true; }
    rec.ts = Date.now();

    if (changed) store[id] = rec;
    else delete store[id];        // edited back to exactly what it was
    return persist();
  }

  function revert(id) { delete store[id]; return persist(); }
  function clearAll() { store = {}; return persist(); }

  function all() { return store; }
  function get(id) { return store[id] || null; }
  function count() { return Object.keys(store).length; }
  function fields() { return FIELDS; }

  /** null until a save has been attempted; then whether the file was written. */
  function savedToDisk() { return onDisk; }

  function toJSON() { return JSON.stringify(store, null, 1) + '\n'; }

  return { boot, adopt, loadFile, record, revert, clearAll, all, get, count, fields, savedToDisk, toJSON };
})();
