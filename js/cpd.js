/* ============================================================
   CPD RECORDS
   Turns a finished game into one record per participant, and keeps
   those records so a practice manager can produce a year's evidence
   in one click.

   Nothing here invents data. Every figure on a record comes from
   something the engine already watched happen: who faced which
   question, at what difficulty, in which discipline, and whether the
   table gave it to them. What this file adds is the frame — the
   stated learning outcomes those questions map onto (js/outcomes.js),
   a reflection draft seeded from that person's own misses, and an id
   and a timestamp that make it a record rather than a printout.

   Two things are deliberately NOT claimed anywhere in this file:
   that the activity is accredited, and that holding a record
   constitutes compliance. See FOOTER at the bottom — overclaiming is
   the fastest way to lose a professional audience.

   Storage mirrors js/corrections.js: this browser first, always, and
   data/cpd-sessions.json through the local server when there is one.
   ============================================================ */

const CPD = (() => {
  'use strict';

  const STORAGE_KEY = 'vetotrivia.cpd.v1';
  const FILE = 'data/cpd-sessions.json';
  const ENDPOINT = 'api/cpd';
  const SYNC = 'api/sync';

  /** The honest footer. It goes on every record and every export, and
      it is the reason a professional audience can trust the rest of
      the page. Translated like any other string.

      The opening line depends on whether that person actually tapped
      their own name. A record that claims self-attestation for someone
      who never confirmed is the one lie that would undo the whole
      document, so an unconfirmed record says so in its own footer. */
  const ATTESTED = 'This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant confirmed their own attendance at the end of play.';
  const UNATTESTED = 'This record was generated automatically by The Vet Rounds from data captured during the session named above. The participant did not confirm their own attendance at the end of play, so the attendance shown rests on whoever ran the session rather than on the participant.';

  const FOOTER = [
    ATTESTED,
    'Hours shown are elapsed session time, not an estimate. This is a record of participation in a structured learning activity: it is not an RCVS-accredited qualification, it is not awarded by any veterinary regulator or awarding body, and it does not by itself constitute compliance with any CPD requirement.',
    'Responsibility for logging CPD — in the RCVS 1CPD platform, or the equivalent in your jurisdiction — and for the accuracy of the reflection it contains remains with the participant.',
  ];

  /* ============================================================
     A PERSON
     The screen is shared and players are typed in by name, so a name
     is the only identity there is. It is matched case- and
     accent-insensitively with the spacing tidied, which makes
     "Anne-Marie" and "anne-marie " the same vet across sessions and
     "A. Patel" and "Anita Patel" two different ones. That limit is
     worth knowing before the dashboard is used for an appraisal.
     ============================================================ */
  function personKey(name) {
    return String(name || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+/g, ' ').trim();
  }

  /* ============================================================
     BUILDING THE RECORDS
     ============================================================ */

  const pad2 = (n) => String(n).padStart(2, '0');

  /** Elapsed play, in hours, to the nearest quarter — the unit every
      CPD log in the UK is kept in. Never rounded up from nothing: a
      session that ran eleven minutes reports 0.25, and one that never
      started reports 0. */
  function hoursOf(ms) {
    if (!ms || ms < 60 * 1000) return 0;
    return Math.max(0.25, Math.round(ms / 900000) / 4);
  }

  function minutesOf(ms) { return Math.max(0, Math.round((ms || 0) / 60000)); }

  /** A miss, said in a few words. The bullet under "where the gaps
      were" has to be specific enough to be worth reading — "IRIS
      staging" earns its place, "a nephrology question" does not — so
      this keeps the substance of the question and drops the
      interrogative scaffolding and any options listed inside it. */
  function topicOf(text) {
    const original = String(text || '').replace(/\s+/g, ' ').trim();
    let s = original;
    if (!s) return '';

    // A true/false card announces itself before the actual claim.
    s = s.replace(/^(true or false|vrai ou faux|verdadero o falso)\s*[?:.,-]*\s*/i, '');

    // "…at risk for thrombus formation: ~5mm? ~10mm? ~15mm?" — the options
    // live inside the question in this bank, and they are not the topic.
    const q = s.indexOf('?');
    if (q > 0 && s.slice(q + 1).includes('?')) s = s.slice(0, q + 1);
    const colon = s.lastIndexOf(':');
    if (colon > 20 && s.length - colon < 60) s = s.slice(0, colon);
    s = s.replace(/[?.\s]+$/, '');

    // Peel off the interrogative scaffolding, longest form first — "what is
    // the name of X" has to lose the whole opener, not just "what is", or
    // the bullet reads "of X" and nobody can tell what it was about.
    s = s.replace(/^(what|which)\s+(is|are|was|were)\s+(the\s+)?(name|term|word|definition)\s+(of|for|given to)\s+/i, '');
    // The article stays: "the drug of choice for status epilepticus" sits in
    // a sentence, "drug of choice for status epilepticus" does not.
    s = s.replace(/^(what|which)\s+(is|are|was|were)\s+/i, '');
    s = s.replace(/^(what|which)\s+(does|do|did|can|could|would|should)\s+/i, '');
    s = s.replace(/^(name|list|give|cite)\s+(me\s+)?(\d+\s+(of\s+the\s+\d+\s+)?)?(the\s+)?/i, '');
    s = s.replace(/^(why|when|where|who)\s+/i, '');
    // "How many stages are there in…" is left whole on purpose: cutting the
    // opener off a quantity question leaves "stages are there in…", which is
    // worse than the question it came from.
    // Whatever was cut, never leave the preposition that pointed at it.
    s = s.replace(/^(of|for|to|by|with|from|about)\s+/i, '');

    s = s.trim();
    // Whittled down to nothing worth reading — "What is a PDA?" leaves
    // "a PDA", and two truncated cards in the bank leave "1" and "the".
    // A bullet has to be a topic, so those fall back to the question.
    if (s.length < 10) return original;

    // Long enough to be specific, short enough to sit in a sentence. The
    // case is left exactly as the bank wrote it: lowercasing the first
    // letter turns drug and pathogen names into typos.
    if (s.length > 96) {
      const cut = s.lastIndexOf(' ', 96);
      s = `${s.slice(0, cut > 40 ? cut : 96)}…`;
    }
    return s;
  }

  /** Tally one person's questions by discipline, by band, and by the
      two together — the last is what decides which outcomes they
      actually engaged. */
  function tally(history) {
    const byDiscipline = {};
    const byBand = {};
    const grid = {};
    for (const h of history) {
      const won = h.outcome === 'correct';
      const d = byDiscipline[h.category] || (byDiscipline[h.category] = { faced: 0, correct: 0, points: 0 });
      d.faced++; if (won) { d.correct++; d.points += h.points || 0; }
      const b = byBand[h.difficulty] || (byBand[h.difficulty] = { faced: 0, correct: 0 });
      b.faced++; if (won) b.correct++;
      const k = `${h.category}/${h.difficulty}`;
      const g = grid[k] || (grid[k] = { category: h.category, difficulty: h.difficulty, faced: 0, correct: 0 });
      g.faced++; if (won) g.correct++;
    }
    return { byDiscipline, byBand, grid };
  }

  /** One participant's record. `seat` is their place at the table,
      which is what gives the record its own id under the session's. */
  function buildRecord(session, player, seat, confirmedAt) {
    const history = player.history || [];
    const t = tally(history);
    const misses = history
      .filter((h) => h.outcome === 'missed')
      .map((h) => ({ ...h, topic: topicOf(h.question) }));

    const rec = {
      recordId: `${session.id}-${pad2(seat + 1)}`,
      seat,
      name: player.name,
      key: personKey(player.name),
      confirmedAt: confirmedAt || null,
      faced: history.length,
      correct: history.filter((h) => h.outcome === 'correct').length,
      points: (player.cards || []).reduce((s, c) => s + (DIFFICULTIES[c.difficulty] ? DIFFICULTIES[c.difficulty].points : 1), 0),
      byDiscipline: t.byDiscipline,
      byBand: t.byBand,
      grid: Object.values(t.grid),
      outcomes: Outcomes.coveredBy(history).map((o) => ({ category: o.category, difficulty: o.difficulty })),
      misses,
      history,
      reflection: '',
      reflectionEditedAt: null,
    };
    rec.reflection = reflectionSeed(session, rec);
    return rec;
  }

  /** Build the whole session from live game state. `confirmations` is
      the map of playerId -> timestamp the attendance screen collected;
      a player who never confirmed still gets a record, marked as
      unconfirmed, because quietly dropping someone who was in the room
      is worse than printing that they did not tap the button. */
  function build(S, confirmations) {
    const s = S.session || {};
    const endedAt = s.endedAt || Date.now();
    const startedAt = s.startedAt || endedAt;
    const durationMs = Math.max(0, endedAt - startedAt);
    const ch = Game.challengeById(s.challengeId || (S.players[0] && S.players[0].challengeId));

    const session = {
      id: s.id,
      startedAt,
      endedAt,
      durationMs,
      minutes: minutesOf(durationMs),
      hours: hoursOf(durationMs),
      issuedAt: Date.now(),
      updatedAt: Date.now(),
      challenge: { id: ch.id, name: ch.name },
      questions: S.players.reduce((n, p) => n + (p.history || []).length, 0),
      players: S.players.length,
      winner: S.winner ? (Game.playerById(S.winner) || {}).name || null : null,
      records: [],
    };
    session.records = S.players.map((p, i) =>
      buildRecord(session, p, i, confirmations ? confirmations[p.id] : null));
    return session;
  }

  /* ============================================================
     THE REFLECTION DRAFT
     The feature people pay for. Generic reflection text is worthless
     and everybody can tell; a draft that already knows this person
     missed two nephrology questions on IRIS staging is specific,
     honest, and quick to finish. Every number in it is theirs.

     The last line is left deliberately unfinished, in square
     brackets. A reflection nobody had to think about is not a
     reflection, and an assessor reading fifteen identical closing
     sentences will say so.
     ============================================================ */

  function nameOf(cat) { return I18N.t(CATEGORIES[cat].label); }
  function bandOf(diff) { return I18N.t(DIFFICULTIES[diff].label).toLowerCase(); }

  /** "cardiology, neurology and emergency" */
  function listOf(items) {
    const a = items.slice();
    if (a.length <= 1) return a.join('');
    const last = a.pop();
    return I18N.t('{list} and {last}', { list: a.join(', '), last });
  }

  /** A topic keeps the bank's own capitals when it stands alone as a
      bullet, but has to come down a notch when it is dropped into the
      middle of a sentence. Only the scaffolding words are lowered —
      lowercasing "ACTH" or "Addison" would turn a term into a typo. */
  const LOWERABLE = /^(which|what|the|a|an|in|at|on|is|are|do|does|did|can|could|would|should|how|when|why|where|who|true|false|name|list|give)\b/i;
  function inline(topic) {
    const s = String(topic || '');
    return LOWERABLE.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s;
  }

  /** The hardest card this person actually got right, so "what went well"
      can name it rather than just grade it. */
  function hardestCorrect(history) {
    let best = null;
    for (const h of history) {
      if (h.outcome !== 'correct') continue;
      if (!best || DIFFICULTY_IDS.indexOf(h.difficulty) > DIFFICULTY_IDS.indexOf(best.difficulty)) best = h;
    }
    return best;
  }

  /** What the shape of somebody's misses says about them, which is the
      part a reflection is actually assessed on. Two axes, because they
      call for different work: misses concentrated in one discipline are
      a hole to read up, misses concentrated at the top two colours are
      judgement that reading alone will not fix. */
  function missProfile(rec) {
    const m = rec.misses;
    const deep = m.filter((x) => x.difficulty === 'orange' || x.difficulty === 'red').length;
    const shallow = m.length - deep;
    const cats = Array.from(new Set(m.map((x) => x.category)));
    const steals = m.filter((x) => x.role === 'steal').length;
    return {
      total: m.length, deep, shallow, cats, steals,
      level: deep > shallow ? 'deep' : (shallow > deep ? 'shallow' : 'mixed'),
      spread: cats.length <= 2 ? 'focused' : (cats.length >= 4 ? 'spread' : 'mixed'),
    };
  }

  /** Dates on a record are read by a British practice and, in France, by
      a Qualiopi auditor — both of whom write the day before the month.
      Plain 'en' would give an American record every time. */
  function locale() {
    return { en: 'en-GB', fr: 'fr-FR', es: 'es-ES' }[I18N.lang] || I18N.lang;
  }

  /** Four weeks from the session — a date, not "soon". A reflection with
      no date in it is a reflection nobody has to keep. */
  function byWhen(session) {
    const d = new Date(session.startedAt + 28 * 86400000);
    return d.toLocaleDateString(locale(), { day: 'numeric', month: 'long', year: 'numeric' });
  }

  /** The card's own answer, cut to something that fits inside a sentence
      without swallowing the reflection. */
  function shortAnswer(text) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= 220) return s;
    const cut = s.lastIndexOf(' ', 220);
    return `${s.slice(0, cut > 120 ? cut : 220)}…`;
  }

  function reflectionSeed(session, rec) {
    const L = [];
    const disciplines = Object.keys(rec.byDiscipline);

    // "with 1 colleagues" is the kind of sentence that tells a reader the
    // whole document was generated and nobody looked at it, so the count
    // carries its own phrase — as the rest of the game already does for
    // rounds and points.
    const peerCount = Math.max(0, session.players - 1);
    const peers = peerCount === 1
      ? I18N.t('{n} colleague', { n: peerCount })
      : I18N.t('{n} colleagues', { n: peerCount });

    // "a 8-minute" — the sentence is built so the length never needs an
    // article in front of it, which is a grammar problem English has and
    // the other two languages do not.
    L.push(I18N.t(
      'I took part in a structured clinical knowledge session ({session}) lasting {mins} minutes, with {peers}, covering {disciplines}. I was asked {faced} questions and answered {correct} of them correctly.',
      {
        mins: session.minutes,
        session: session.challenge.name,
        peers,
        disciplines: listOf(disciplines.map(nameOf)) || I18N.t('no discipline'),
        faced: rec.faced,
        correct: rec.correct,
      }
    ));

    /* --- what went well: the hardest thing they actually got right --- */
    const best = hardestCorrect(rec.history);
    const strong = disciplines
      .filter((c) => rec.byDiscipline[c].faced >= 2 && rec.byDiscipline[c].correct === rec.byDiscipline[c].faced);
    if (best || strong.length) {
      const bits = [];
      if (best) {
        // Naming the card is the difference between "I did well" and a
        // sentence somebody could check.
        bits.push(I18N.t('the hardest question I answered correctly was at {band} level, on {topic}', {
          band: bandOf(best.difficulty), topic: inline(topicOf(best.question)),
        }));
      }
      if (strong.length) {
        bits.push(I18N.t('I answered everything I was asked in {disciplines}', { disciplines: listOf(strong.map(nameOf)) }));
      }
      // The label and its colon travel together: French puts a space
      // before a colon and English does not, and that is not something a
      // template can decide from outside the string.
      L.push(I18N.t('What went well: {text}.', { text: bits.join(I18N.t(', and ')) }));
    }

    /* --- a clean sheet is still worth a plan, just a different one --- */
    if (!rec.misses.length) {
      // The thinnest discipline of the night is where the reach is.
      const thinnest = disciplines.slice()
        .sort((a, b) => rec.byDiscipline[a].faced - rec.byDiscipline[b].faced)[0];
      L.push(I18N.t('Where the gaps were: I did not miss a question all evening. That tells me the level I was asked at sat inside what I already knew, which is comfortable rather than useful.'));
      L.push(thinnest
        ? I18N.t('What I will do about it: the honest weakness here is reach, not recall. I saw least of {cat} tonight, so next session I will call for it deliberately and take it at very hard level, where I have least to lose and most to learn. Before {date} I will also write down the one thing from tonight\'s discussion — not from my own questions — that changed how I would manage a case.', { cat: nameOf(thinnest), date: byWhen(session) })
        : I18N.t('What I will do about it: the honest weakness here is reach, not recall. Next session I will call for the very hard cards rather than banking easy ones, and before {date} I will write down the one thing from tonight\'s discussion that changed how I would manage a case.', { date: byWhen(session) }));
      return L.join('\n\n');
    }

    /* --- where the gaps were: named, not gestured at --- */
    const byCat = {};
    for (const m of rec.misses) (byCat[m.category] || (byCat[m.category] = [])).push(m);
    const worst = Object.keys(byCat).sort((a, b) => byCat[b].length - byCat[a].length);

    const summary = worst.map((c) => I18N.t('{cat} ({correct} of {faced})', {
      cat: nameOf(c), correct: rec.byDiscipline[c].correct, faced: rec.byDiscipline[c].faced,
    }));
    L.push(`${I18N.t('Where the gaps were: {summary}.', { summary: listOf(summary) })} ${I18N.t('The specific things I could not answer were:')}`);

    // Six is the point past which a reflection stops being read. The
    // bullets are one block, single-spaced — a blank line between each
    // turns six of them into a page.
    const shown = rec.misses.slice(0, 6);
    const bullets = shown.map((m) => I18N.t('  • {topic} — {cat}, {band}', {
      topic: m.topic, cat: nameOf(m.category), band: bandOf(m.difficulty),
    }));
    if (rec.misses.length > shown.length) {
      bullets.push(I18N.t('  • …and {n} more, listed in full above.', { n: rec.misses.length - shown.length }));
    }
    L.push(bullets.join('\n'));

    /* --- what the shape of those misses means -----------------------
       This is the paragraph an assessor is actually reading for. A list
       of wrong answers is data; noticing that they all sat in one
       discipline, or all at the top two colours, is the reflection. */
    const prof = missProfile(rec);
    const sentences = [];

    if (prof.spread === 'focused') {
      sentences.push(I18N.t('they sat in {disciplines} rather than being scattered across the evening, so this is a specific hole rather than a general one', {
        disciplines: listOf(prof.cats.map(nameOf)),
      }));
    } else if (prof.spread === 'spread') {
      sentences.push(I18N.t('they were spread across {n} disciplines rather than concentrated in one, so this is less a hole in a subject than the breadth of the evening finding its edges', { n: prof.cats.length }));
    } else {
      sentences.push(I18N.t('they were spread across {n} disciplines, with {cat} accounting for most of them', {
        n: prof.cats.length, cat: nameOf(worst[0]),
      }));
    }

    if (prof.level === 'deep') {
      sentences.push(I18N.t('and they sat mainly at the hard end, which is where I am asked to differentiate and appraise rather than simply recall — reading alone is unlikely to close that'));
    } else if (prof.level === 'shallow') {
      sentences.push(I18N.t('and they sat mainly at the easy and medium end, which is recall and routine application — that is closeable by reading, and it is on me to close it'));
    } else {
      sentences.push(I18N.t('and they sat at a mix of levels, so part of this is recall and part of it is judgement'));
    }

    // The second clause opens with "and", so the two need a comma between
    // them rather than a bare space.
    let tells = I18N.t('What this tells me: {text}.', { text: sentences.join(I18N.t(', ')) });
    // Buzzing in on somebody else's turn and getting it wrong is a
    // different admission from not knowing your own subject, and a
    // reflection that does not draw the distinction is overstating it.
    if (prof.steals >= 2 && prof.steals * 2 >= prof.total) {
      tells += ` ${I18N.t('{n} of them were questions I buzzed in for on somebody else\'s turn, which is a different thing from being caught out on my own.', { n: prof.steals })}`;
    }
    L.push(tells);

    /* --- and what happens because of it ----------------------------
       The topics have to come from every discipline the sentence names,
       or it promises to read around two subjects and then lists gaps
       from one — which is the kind of seam that tells a reader nobody
       wrote this. Three topics is as many as a commitment survives. */
    const focus = worst.slice(0, 2);
    const picked = [];
    for (let round = 0; picked.length < 3 && round < 3; round++) {
      for (const c of focus) {
        const m = byCat[c][round];
        if (m && picked.length < 3) picked.push(m);
      }
    }
    // Only claim the disciplines actually represented in that list.
    const named = focus.filter((c) => picked.some((m) => m.category === c));
    const topics = listOf(picked.map((m) => inline(m.topic)));

    let plan = I18N.t('What I will do about it: I will read around {disciplines} — specifically {topics} — and I will have done it before {date}.', {
      disciplines: listOf(named.map(nameOf)), topics, date: byWhen(session),
    });
    if (prof.level === 'deep') {
      plan += ` ${I18N.t('Because these sat at the hard end, I will take at least one of them to a clinical meeting rather than only reading about it — the point is to hear how someone else reasons through it.')}`;
    } else if (prof.level === 'shallow') {
      plan += ` ${I18N.t('These are things I should simply know, so this is reading rather than discussion, and there is no excuse for the same card catching me twice.')}`;
    }
    L.push(plan);

    // One miss, followed all the way through to a patient. This is the
    // sentence that separates a reflection from a revision list.
    const one = rec.misses[0];
    L.push(one.answer
      ? I18N.t('The one I most want to be sure of is {topic}. The answer was: {answer} I will check that against my own approach the next time I see a case like it in {cat}.', {
        topic: inline(one.topic), answer: shortAnswer(one.answer), cat: nameOf(one.category).toLowerCase(),
      })
      : I18N.t('The one I most want to be sure of is {topic}, and I will check my own approach against it the next time I see a case like it in {cat}.', {
        topic: inline(one.topic), cat: nameOf(one.category).toLowerCase(),
      }));

    // Finally, a commitment about the game itself — the cheapest way to
    // prove next month whether any of this stuck.
    const missedBand = DIFFICULTY_IDS.slice().reverse()
      .find((d) => byCat[worst[0]].some((m) => m.difficulty === d));
    L.push(I18N.t('Next time I will call for {cat} deliberately instead of steering around it, and take it at {band} level, so I can see whether any of this has actually stuck.', {
      cat: nameOf(worst[0]), band: bandOf(missedBand || 'orange'),
    }));

    return L.join('\n\n');
  }

  /* ============================================================
     THE STORE
     ============================================================ */

  let store = { sessions: {} };
  let onDisk = null;              // null = never tried, true/false = last write

  function readLocal() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (parsed && parsed.sessions && typeof parsed.sessions === 'object') return parsed;
    } catch (e) { /* private browsing, corrupted value */ }
    return { sessions: {} };
  }

  function writeLocal() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(store)); } catch (e) {}
  }

  /* ---- whose records are these? -------------------------------------
     The store carries the practice it was last synced with. Without
     that stamp a laptop at a conference is a leak with a keyboard: one
     practice signs in, pulls their records down, signs out, and the
     next practice to sign in on the same machine has syncNow() push
     the first one's records straight into their account. The server's
     row level security cannot help — the write arrives with the second
     practice's own cookie, correctly authenticated, carrying data that
     was never theirs.

     An unstamped store is records made before anybody signed in. Those
     belong to whoever signs in first, which is the behaviour signup has
     always had: your records follow you into the practice you make. */

  /** Bind this browser's records to a practice, discarding them first if
      they belong to a different one. Answers whether it discarded any,
      because that is worth telling somebody about. */
  function adopt(id) {
    if (!id) return false;
    const dropped = Boolean(store.practiceId && store.practiceId !== id);
    if (dropped) store = { sessions: {} };
    store.practiceId = id;
    writeLocal();
    return dropped;
  }

  /** Let go of a practice's records on sign-out. Only ever called once
      they are known to be on the server — see Auth.signOut. */
  function release() {
    store = { sessions: {} };
    writeLocal();
  }

  const practiceId = () => store.practiceId || null;

  /** Newest edit per session wins, whichever side it came from — the
      same rule as corrections, for the same reason: two browsers around
      one practice must not silently overwrite each other. */
  function merge(a, b) {
    const out = { sessions: { ...a.sessions } };
    if (a.practiceId) out.practiceId = a.practiceId;   // a merge must not un-stamp the store
    for (const [id, s] of Object.entries((b && b.sessions) || {})) {
      if (!s || typeof s !== 'object' || !s.id) continue;
      const mine = out.sessions[id];
      if (!mine || (s.updatedAt || 0) >= (mine.updatedAt || 0)) out.sessions[id] = s;
    }
    return out;
  }

  function boot() { store = readLocal(); return store; }

  function loadFile() {
    // Same reasoning as persist(): a hosted deployment keeps records in
    // the database, per practice, and deliberately refuses to serve this
    // file. api/sync is where they come from there.
    const wait = (typeof Auth !== 'undefined' && Auth.whenReady)
      ? Auth.whenReady() : Promise.resolve();
    return wait.then(() => {
      if (typeof Auth !== 'undefined' && Auth.hosted) return syncNow();
      return fetchLocalFile();
    });
  }

  function fetchLocalFile() {
    return fetch(`${FILE}?t=${Date.now()}`, { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((disk) => {
        if (!disk || !disk.sessions) return false;
        const before = JSON.stringify(store);
        store = merge(store, disk);
        if (JSON.stringify(store) === before) return false;
        writeLocal();
        return true;
      })
      .catch(() => false);
  }

  function persist() {
    writeLocal();
    // Signed in, the practice's server is where these belong. Signed out
    // — or playing from the file system — this is the local helper
    // writing data/cpd-sessions.json, exactly as before. Either way the
    // browser already has the record; both of these are copies.
    syncNow();
    // The local helper in tools/serve.py, not the practice server. It does
    // not exist on a hosted deployment, so asking would 404 on every save.
    if (typeof Auth !== 'undefined' && Auth.hosted) return Promise.resolve(false);
    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(store, null, 1),
    })
      .then((res) => { onDisk = res.ok; return res.ok; })
      .catch(() => { onDisk = false; return false; });
  }

  /* ---- the practice's server ---------------------------------------
     One endpoint both ways: the push replies with the practice's whole
     store, merged, which is then merged again into this browser's. The
     rule on both sides is the one merge() already used for two laptops
     around one table — newest updatedAt per session wins.

     Never throws and never blocks play. A game in a practice room with
     no signal has to record its session regardless; syncing is what
     happens afterwards, when there is a network again. */
  function push() {
    if (typeof Auth === 'undefined' || !Auth.user) return null;
    // Never send one practice's records to another's account. adopt()
    // should have cleared them at sign-in; this is the second lock.
    if (store.practiceId && store.practiceId !== Auth.user.practiceId) return null;
    return fetch(SYNC, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessions: store.sessions }),
    });
  }

  function syncNow() {
    const sent = push();
    if (!sent) return Promise.resolve(false);
    return sent
      .then((res) => (res.ok ? res.json() : null))
      .then((theirs) => {
        if (!theirs || !theirs.sessions) return false;
        const before = JSON.stringify(store);
        store = merge(store, theirs);
        if (JSON.stringify(store) === before) return false;
        writeLocal();
        return true;
      })
      .catch(() => false);
  }

  /** Push, and answer whether the server took it.
      syncNow() answers a different question — "did anything in this
      browser change" — and a successful push usually changes nothing,
      so it cannot be told apart from a server that never answered.
      Sign-out has to know the difference before it deletes this
      browser's only copy of a record. */
  function flush() {
    const sent = push();
    if (!sent) return Promise.resolve(false);
    return sent.then((res) => res.ok).catch(() => false);
  }

  /** Keep a built session. Resolves to whether it reached the disk. */
  function save(session) {
    if (!session || !session.id) return Promise.resolve(false);
    session.updatedAt = Date.now();
    store.sessions[session.id] = session;
    return persist();
  }

  /** Edit one person's reflection, in place, and stamp when. The record
      id, the timestamps and every figure above it stay exactly as they
      were issued — only the participant's own words are editable, and
      the record says the day they were last touched. */
  function setReflection(sessionId, recordId, text) {
    const s = store.sessions[sessionId];
    if (!s) return Promise.resolve(false);
    const rec = s.records.find((r) => r.recordId === recordId);
    if (!rec) return Promise.resolve(false);
    const now = String(text == null ? '' : text);
    if (now === rec.reflection) return Promise.resolve(true);
    rec.reflection = now;
    rec.reflectionEditedAt = Date.now();
    return save(s);
  }

  function sessions() {
    return Object.values(store.sessions).sort((a, b) => (b.startedAt || 0) - (a.startedAt || 0));
  }

  function session(id) { return store.sessions[id] || null; }

  function forget(id) {
    if (!store.sessions[id]) return Promise.resolve(false);
    delete store.sessions[id];
    return persist();
  }

  // The stamp survives: emptying this browser's records does not make
  // them stop belonging to the practice that is signed in.
  function clearAll() { store = { sessions: {}, practiceId: store.practiceId }; return persist(); }

  function savedToDisk() { return onDisk; }

  /* ============================================================
     THE DASHBOARD'S NUMBERS
     ============================================================ */

  /** Everyone who has ever attended, with their hours. `year` limits it
      to a calendar year — the unit a CPD return is made in. Hours are
      summed from the sessions, not re-derived, so a person's total is
      always the sum of the records behind it. */
  function people(year) {
    const map = new Map();
    for (const s of sessions()) {
      if (year != null && new Date(s.startedAt).getFullYear() !== year) continue;
      for (const rec of s.records || []) {
        const p = map.get(rec.key) || {
          key: rec.key, name: rec.name, sessions: 0, hours: 0, faced: 0, correct: 0,
          confirmed: 0, last: 0, outcomes: new Set(),
        };
        p.name = rec.name;                       // the most recent spelling wins
        p.sessions++;
        p.hours += s.hours || 0;
        p.faced += rec.faced || 0;
        p.correct += rec.correct || 0;
        if (rec.confirmedAt) p.confirmed++;
        p.last = Math.max(p.last, s.startedAt || 0);
        for (const o of rec.outcomes || []) p.outcomes.add(`${o.category}/${o.difficulty}`);
        map.set(rec.key, p);
      }
    }
    return Array.from(map.values())
      .map((p) => ({ ...p, hours: Math.round(p.hours * 100) / 100, outcomes: p.outcomes.size }))
      .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
  }

  /** Every year that has a session in it, newest first — what the year
      filter on the dashboard is built from. */
  function years() {
    const set = new Set(sessions().map((s) => new Date(s.startedAt).getFullYear()));
    return Array.from(set).sort((a, b) => b - a);
  }

  function forPerson(key) {
    const out = [];
    for (const s of sessions()) {
      for (const rec of s.records || []) {
        if (rec.key === key) out.push({ session: s, record: rec });
      }
    }
    return out;
  }

  /* ============================================================
     EXPORT
     One row per participant per session: the shape a practice manager
     can drop into a spreadsheet, filter by name, and hand over.
     ============================================================ */

  const csvCell = (v) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };

  const isoDay = (ts) => new Date(ts).toISOString().slice(0, 10);
  const isoTime = (ts) => new Date(ts).toTimeString().slice(0, 5);

  function csv(year) {
    const head = [
      'Record ID', 'Session ID', 'Date', 'Start', 'End', 'Hours',
      'Participant', 'Attendance confirmed', 'Confirmed at',
      'Activity', 'Questions faced', 'Answered correctly',
      'Disciplines covered', 'Learning outcomes engaged',
      'Reflection recorded', 'Record issued',
    ];
    const rows = [head];
    for (const s of sessions()) {
      if (year != null && new Date(s.startedAt).getFullYear() !== year) continue;
      for (const rec of s.records || []) {
        rows.push([
          rec.recordId, s.id, isoDay(s.startedAt), isoTime(s.startedAt), isoTime(s.endedAt), s.hours,
          rec.name, rec.confirmedAt ? 'yes' : 'no', rec.confirmedAt ? new Date(rec.confirmedAt).toISOString() : '',
          `The Vet Rounds — ${s.challenge.name}`, rec.faced, rec.correct,
          Object.keys(rec.byDiscipline).map((c) => CATEGORIES[c].label).join('; '),
          (rec.outcomes || []).length,
          rec.reflection && !/^\s*$/.test(rec.reflection) ? 'yes' : 'no',
          new Date(s.issuedAt).toISOString(),
        ]);
      }
    }
    return rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
  }

  /** The whole store, reflections and all — the actual evidence pack,
      for an archive or for handing to whoever asks for the underlying
      data behind the spreadsheet. */
  function toJSON() { return JSON.stringify(store, null, 1) + '\n'; }

  /** `confirmed` false swaps the opening line for the one that admits
      the participant never attested to it. Called with nothing — from
      the dashboard, where there is no single participant — it gives the
      general form. */
  function footer(confirmed) {
    const first = confirmed === false ? UNATTESTED : FOOTER[0];
    return [first, FOOTER[1], FOOTER[2]].map((p) => I18N.t(p));
  }

  return {
    build, save, setReflection, sessions, session, forget, clearAll,
    boot, loadFile, savedToDisk, syncNow, flush, adopt, release, practiceId,
    people, years, forPerson, personKey,
    csv, toJSON, footer, topicOf, hoursOf, reflectionSeed, locale, FOOTER,
  };
})();
