/* ============================================================
   CARD LANGUAGE — the question bank in the interface language.

   js/i18n.js translates the *chrome*: buttons, panels, table talk.
   This translates the *cards*, which is a different problem:

     - the chrome is ~600 strings written once, and lives in the bundle;
     - the bank is 1429 cards of clinical prose, and a full translation
       is roughly the same weight again as questions.js itself.

   So a translation is a separate file, fetched the first time somebody
   actually switches into that language, and keyed by card id:

       window.VETO_QUESTIONS_FR = {
         'cardio-0001': { q: '…', a: '…', x: '…', k: '…', c: […] },
         …
       }

     q = question   a = answer   x = explanation   k = accept   c = choices

   Every field is optional and every card is optional. A card with no
   entry — or a field with no entry — falls back to the English source,
   which is the safe direction: js/judge.js detects the language of each
   card on its own, so a half-translated bank still scores every card
   correctly, each in whatever language it happens to be written in.

   A localised card keeps a `_src` pointer to the untranslated original.
   Anything that writes back to the bank (the ✎ fix editor) must follow
   it, or a French rendering would be saved over the English source.
   ============================================================ */

const Cards = (() => {
  'use strict';

  const FILES = {
    fr: { src: 'js/questions.fr.js', global: 'VETO_QUESTIONS_FR' },
    es: { src: 'js/questions.es.js', global: 'VETO_QUESTIONS_ES' },
  };

  /* The demo bank's own translation. It is a separate pack because it is
     a separate entitlement: js/questions.sample.js is public — that is the
     point of a demo — so its translation is public too, fetched as a file
     even on the hosted site where the real packs are behind a session. The
     two are merged, and ids cannot collide (sample-NNNN vs cardio-NNNN). */
  const DEMO_FILES = {
    fr: { src: 'js/questions.sample.fr.js', global: 'VETO_QUESTIONS_SAMPLE_FR' },
    es: { src: 'js/questions.sample.es.js', global: 'VETO_QUESTIONS_SAMPLE_ES' },
  };

  const packs = {};        // lang -> { id: {q,a,x,k,c,src} }, the merged view
  const demoPacks = {};    // lang -> the public sample pack, fetched once
  const hasFull = {};      // lang -> did the entitled pack arrive too?
  const tried = {};        // lang -> Promise, so one miss is not retried forever

  /* ---- the source fingerprint -------------------------------------
     A translation carries `src`: a fingerprint of the English it was
     made from. If the English has changed since — edited in Notion, or
     fixed here with ✎ — the translation is stale and the card falls
     back to English rather than showing confidently wrong French.

     FNV-1a over the UTF-8 bytes, deliberately not a crypto hash: this
     is change detection, not tamper protection, and it has to produce
     the identical value in tools/build-translations.py, which is much
     easier to guarantee for eight lines of arithmetic than for a
     JSON-canonicalisation-plus-SHA256.
     ---------------------------------------------------------------- */
  const enc = new TextEncoder();
  function fnv1a(str) {
    const bytes = enc.encode(str);
    let h = 0x811c9dc5;
    for (let i = 0; i < bytes.length; i++) {
      h ^= bytes[i];
      h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
  }

  const f = (v) => (v == null ? '' : String(v).trim());

  /** Every field a translator has to look at, in a fixed order. */
  function fingerprint(q) {
    return fnv1a([
      f(q.question), f(q.answer), f(q.explanation), f(q.accept),
      (q.choices || []).map(f).join('\x01'),
    ].join('\x00'));
  }

  /* Keyed on the *source card object*, not its id. A card fixed with ✎ is
     rebuilt by Bank as a new object, so the old rendering falls out of the
     map on its own — an id key would keep serving the pre-correction merge. */
  const cache = new WeakMap();  // srcCard -> { [lang]: localised card }

  let lang = 'en';

  /* A pack is the bank again, in another language, so it is behind the
     same door: GET /api/bank?lang=fr wants a session. The file under js/
     is only reachable where there is no server to ask — the file system
     and the local helper — and the hosted site refuses to serve it. */

  function fromApi(id) {
    return fetch(`api/bank?lang=${encodeURIComponent(id)}`, { credentials: 'same-origin' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => (data && data.pack) || null)
      .catch(() => null);
  }

  function fromFile(entry) {
    return new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = entry.src;
      s.onload = () => resolve(window[entry.global] || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
  }

  function fromLocalFile(id) { return fromFile(FILES[id]); }

  /** Fetch a pack once. Resolves false if there is no pack for that
      language — not built yet, or not ours to have — and the caller
      carries on in English, which is what a partly-translated bank
      should do and what a signed-out one should do too. */
  function ensure(id) {
    if (id === 'en' || !FILES[id]) return Promise.resolve(false);
    if (packs[id] && hasFull[id]) return Promise.resolve(true);
    if (tried[id]) return tried[id];

    const hosted = typeof Auth !== 'undefined' && Auth.hosted;
    tried[id] = Promise.all([
      hosted ? fromApi(id) : fromLocalFile(id),
      demoPacks[id] ? Promise.resolve(demoPacks[id]) : fromFile(DEMO_FILES[id]),
    ]).then(([full, demo]) => {
      if (demo) demoPacks[id] = demo;
      hasFull[id] = !!full;
      /* Either half on its own is a usable pack: a signed-out visitor gets
         the demo cards translated and nothing else, which is exactly the
         bank they are playing. The entitled pack wins any overlap, though
         the two banks share no ids. */
      const pack = (full || demo) ? { ...(demo || {}), ...(full || {}) } : null;
      packs[id] = pack;
      /* Only the entitled half being here counts as done. A miss used to
         be final — one attempt per language, so a missing file was not
         asked for again — but the commonest miss is "asked before signing
         in", and that one has to be retried or a practice never gets its
         French back. The cost of being wrong is one request per switch. */
      if (!full) delete tried[id];
      return !!pack;
    });
    return tried[id];
  }

  /** Switch the cards into `id`, loading the pack if this is the first
      time. Resolves once the pack is in memory, so the caller can
      re-render knowing view() will answer in the new language. */
  function setLang(id) {
    lang = FILES[id] ? id : 'en';
    return ensure(lang);
  }

  function current() { return lang; }

  /** The card as it should appear right now. Idempotent: passing an
      already-localised card re-localises its source, so switching
      language mid-question works on the card the table is looking at. */
  function view(q) {
    if (!q) return q;
    const src = q._src || q;
    if (lang === 'en' || !packs[lang]) return src;

    const fp = fingerprint(src);
    let byLang = cache.get(src);
    const hit = byLang && byLang[lang];
    // Object identity alone is not enough to trust a cached rendering: the ✎
    // editor rewrites a card *in place* (bank.js applyCorrection), so the same
    // object can hold different English than when this view was built.
    if (hit && hit.fp === fp) return hit.view;
    if (!byLang) { byLang = {}; cache.set(src, byLang); }

    const tr = packs[lang][src.id];
    let out;
    if (!tr) {
      out = src;                       // untranslated: the English card, unchanged
    } else if (tr.src && tr.src !== fp) {
      // The English has moved since this was translated. Falling back to
      // English is the safe direction — better a card in the wrong language
      // than a confident translation of a question that no longer says this.
      out = src;
    } else {
      out = { ...src, _src: src };
      if (tr.q) out.question = tr.q;
      if (tr.a) out.answer = tr.a;
      if (tr.x != null) out.explanation = tr.x;
      if (tr.k != null) out.accept = tr.k;
      // Choices only travel as a complete set — a half-translated list
      // would renumber the correct answer.
      if (Array.isArray(tr.c) && src.choices && tr.c.length === src.choices.length) out.choices = tr.c;
    }
    byLang[lang] = { fp, view: out };
    return out;
  }

  /** The untranslated card behind a view — what corrections edit. */
  function source(q) { return (q && q._src) || q; }

  /** How much of `list` this language actually covers, for the setup
      screen to say so honestly rather than implying a full bank. */
  function coverage(list, id) {
    const p = packs[id || lang];
    if (!p) return { done: 0, stale: 0, total: list.length };
    let done = 0, stale = 0;
    for (const q of list) {
      const tr = p[q.id];
      if (!tr) continue;
      if (tr.src && tr.src !== fingerprint(q)) stale++;
      else done++;
    }
    return { done, stale, total: list.length };
  }

  return { setLang, current, view, source, coverage, fingerprint, ensure };
})();
