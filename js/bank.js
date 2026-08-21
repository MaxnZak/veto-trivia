/* ============================================================
   QUESTION BANK
   Normalises questions from any reasonable source (JS / JSON / CSV),
   stores an imported bank in localStorage, and deals cards without
   repeats inside a game.
   ============================================================ */

const Bank = (() => {
  const STORAGE_KEY = 'vetotrivia.bank.v1';

  /* --- Loose matching so your own column values just work ---------- */
  const CATEGORY_ALIASES = {
    cardio: ['cardio', 'cardiology', 'cardiologie', 'cardiac', 'heart', 'coeur', 'cœur'],
    neuro: ['neuro', 'neurology', 'neurologie', 'nerveux', 'brain'],
    infect: ['infect', 'infectious', 'infectious disease', 'infectiology', 'infectiologie', 'id', 'maladies infectieuses'],
    git: ['git', 'gi', 'gastro', 'gastrointestinal', 'gastro-intestinal', 'gastro intestinal', 'digestive', 'digestif', 'gastroenterology'],
    nephro: ['nephro', 'nephrology', 'nephrologie', 'néphrologie', 'renal', 'kidney', 'urinary', 'urology'],
    endo: ['endo', 'endocrino', 'endocrine', 'endocrinology', 'endocrinologie', 'hormonal'],
    emergency: ['emergency', 'emergencies', 'er', 'ecc', 'urgence', 'urgences', 'critical care', 'crit care', 'soins intensifs'],
  };

  const DIFFICULTY_ALIASES = {
    green: ['green', 'easy', 'facile', 'simple', '1', 'e', 'vert'],
    yellow: ['yellow', 'medium', 'moyen', 'moderate', '2', 'm', 'jaune'],
    orange: ['orange', 'hard', 'difficile', 'difficult', '3', 'h', 'd'],
    red: ['red', 'very hard', 'veryhard', 'very-hard', 'tres difficile', 'très difficile', 'expert', 'extreme', '4', 'vh', 'rouge'],
  };

  function buildLookup(aliasMap) {
    const out = {};
    for (const [key, aliases] of Object.entries(aliasMap)) {
      for (const a of aliases) out[a] = key;
    }
    return out;
  }
  const CAT_LOOKUP = buildLookup(CATEGORY_ALIASES);
  const DIFF_LOOKUP = buildLookup(DIFFICULTY_ALIASES);

  const norm = (v) => String(v ?? '').trim().toLowerCase();

  function resolveCategory(v) { return CAT_LOOKUP[norm(v)] || null; }
  function resolveDifficulty(v) { return DIFF_LOOKUP[norm(v)] || null; }

  /* --- Normalise one raw record into a game question --------------- */
  function normaliseOne(raw, index) {
    const get = (...keys) => {
      for (const k of keys) {
        for (const actual of Object.keys(raw)) {
          if (norm(actual) === norm(k) && raw[actual] !== '' && raw[actual] != null) return raw[actual];
        }
      }
      return undefined;
    };

    const category = resolveCategory(get('category', 'categorie', 'catégorie', 'cat', 'discipline', 'topic', 'subject'));
    const difficulty = resolveDifficulty(get('difficulty', 'difficulte', 'difficulté', 'diff', 'level', 'niveau', 'color', 'colour'));
    const question = get('question', 'q', 'prompt', 'text', 'intitule', 'intitulé', 'enonce', 'énoncé');
    const answer = get('answer', 'a', 'reponse', 'réponse', 'solution', 'correct_answer');

    if (!category || !difficulty || !question) return null;

    // Multiple-choice support: either a `choices` array, or choice_a..choice_d columns
    let choices = get('choices', 'options', 'propositions');
    if (typeof choices === 'string') {
      choices = choices.split(/\s*\|\s*|\s*;\s*/).filter(Boolean);
    }
    if (!Array.isArray(choices) || choices.length < 2) {
      const lettered = ['a', 'b', 'c', 'd', 'e'].map((L) =>
        get(`choice_${L}`, `choice${L}`, `option_${L}`, `option${L}`, L.toUpperCase())
      ).filter((x) => x != null && String(x).trim() !== '');
      choices = lettered.length >= 2 ? lettered.map(String) : null;
    }

    let correct = null;
    if (choices) {
      const rawCorrect = get('correct', 'correct_index', 'correct_answer', 'bonne_reponse', 'answer_index');
      if (rawCorrect != null) {
        const s = norm(rawCorrect);
        if (/^[a-e]$/.test(s)) correct = s.charCodeAt(0) - 97;
        else if (/^\d+$/.test(s)) correct = Math.max(0, parseInt(s, 10) - (parseInt(s, 10) > 0 && parseInt(s, 10) <= choices.length ? 1 : 0));
        else {
          const idx = choices.findIndex((c) => norm(c) === s);
          if (idx >= 0) correct = idx;
        }
      }
      if (correct == null || correct < 0 || correct >= choices.length) {
        const idx = answer ? choices.findIndex((c) => norm(c) === norm(answer)) : -1;
        correct = idx >= 0 ? idx : null;
      }
      if (correct == null) choices = null; // can't grade it — fall back to open answer
    }

    const image = get('image', 'img', 'picture', 'illustration');

    /* What counts as having said it, when the table plays out loud. The
       card's answer is prose; this is the short form a player actually
       says, and if it is there it is what gets scored instead. Several
       acceptable answers go on one line separated by / — any one of them
       is the answer. Optional everywhere: without it the answer itself
       is scored, which is what the whole bank does today. */
    const accept = get('accept', 'accepted', 'accepted_answers', 'key', 'answer_key',
      'cle', 'clé', 'reponse_courte', 'acepta');

    return {
      id: raw.id || `${category}-${difficulty}-${index}`,
      category,
      difficulty,
      image: image ? String(image).trim() : null,
      accept: accept ? String(accept).trim() : null,
      question: String(question).trim(),
      answer: answer ? String(answer).trim() : (choices ? String(choices[correct]) : '(no answer recorded)'),
      explanation: get('explanation', 'explication', 'note', 'notes', 'rationale')
        ? String(get('explanation', 'explication', 'note', 'notes', 'rationale')).trim() : null,
      choices: choices || null,
      correct: choices ? correct : null,
    };
  }

  function normalise(list) {
    const out = [];
    const rejected = [];
    list.forEach((raw, i) => {
      const q = normaliseOne(raw, i);
      if (q) out.push(q);
      else rejected.push({ row: i + 1, raw });
    });
    return { questions: out, rejected };
  }

  /* --- CSV parsing (handles quoted fields and embedded newlines) --- */
  function parseCSV(text) {
    const rows = [];
    let row = [], field = '', inQuotes = false;
    text = text.replace(/^﻿/, '').replace(/\r\n?/g, '\n');

    // sniff the delimiter from the header line
    const head = text.split('\n')[0] || '';
    const delim = (head.match(/;/g) || []).length > (head.match(/,/g) || []).length ? ';'
      : (head.match(/\t/g) || []).length > (head.match(/,/g) || []).length ? '\t' : ',';

    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (inQuotes) {
        if (c === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += c;
      } else if (c === '"') inQuotes = true;
      else if (c === delim) { row.push(field); field = ''; }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
      else field += c;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    if (!rows.length) return [];

    const headers = rows.shift().map((h) => h.trim());
    return rows
      .filter((r) => r.some((c) => String(c).trim() !== ''))
      .map((r) => {
        const obj = {};
        headers.forEach((h, i) => { obj[h] = r[i] != null ? String(r[i]).trim() : ''; });
        return obj;
      });
  }

  /* --- Public API --------------------------------------------------- */
  let questions = [];
  let sourceName = 'sample';
  let byId = new Map();       // live questions, for the editor and the overlay
  let originals = new Map();  // pristine copies, so a fix can be diffed and reverted
  let stale = [];             // corrections whose source question has since changed

  /** The fields "✎ Fix this card" may overwrite. */
  const CORRECTABLE = ['question', 'answer', 'explanation', 'category', 'difficulty', 'accept'];

  function setQuestions(list, name) {
    questions = list;
    sourceName = name || 'custom';
    byId = new Map(list.map((q) => [q.id, q]));
    originals = new Map(list.map((q) => [q.id, { ...q }]));
    retiredById = new Map();
    applyStoredCorrections();
    reindex();
  }

  /** The spoken-answer scorer weighs a word by how rare it is in the bank,
      so it needs re-reading whenever the bank changes. */
  function reindex() {
    if (typeof Judge !== 'undefined') Judge.indexBank(questions);
  }

  /** Overlay data/corrections.json onto the bank as it loads. A correction
      remembers the question it was made against; if the source has changed
      underneath it we leave the question alone and report it instead. */
  function applyStoredCorrections() {
    stale = [];
    const store = (typeof Corrections !== 'undefined') ? Corrections.all() : {};
    const ids = Object.keys(store);
    if (!ids.length) return;

    const retired = new Set();
    for (const id of ids) {
      const c = store[id];
      const q = byId.get(id);
      const was = c && c.was;
      if (!q || (was != null && originals.get(id).question !== was)) { stale.push(id); continue; }
      if (c.retired) { retired.add(id); continue; }
      for (const f of CORRECTABLE) if (f in c) q[f] = c[f];
    }
    if (retired.size) {
      questions = questions.filter((q) => !retired.has(q.id));
      for (const id of retired) byId.delete(id);
    }
  }

  /** Apply one edit to the live bank, mid-game. The question object is shared
      with the deck and with the turn on screen, so it is changed in place. */
  function applyCorrection(id, edit) {
    const q = byId.get(id);
    if (!q) return null;
    if (edit.retired) { retire(q); return null; }

    const wasCat = q.category, wasDiff = q.difficulty;
    for (const f of CORRECTABLE) if (f in edit) q[f] = edit[f];
    if (q.category !== wasCat || q.difficulty !== wasDiff) relocate(q, wasCat, wasDiff);
    return q;
  }

  function original(id) { return originals.get(id) || null; }
  function byIdGet(id) { return byId.get(id) || null; }
  function staleCorrections() { return stale; }

  /** The bank baked into the page: the real Notion export if it's there,
      otherwise the small sample set so the game always runs. */
  function builtIn() {
    if (Array.isArray(window.VETO_QUESTIONS) && window.VETO_QUESTIONS.length) {
      return { list: window.VETO_QUESTIONS, name: 'notion' };
    }
    return { list: window.SAMPLE_QUESTIONS || [], name: 'sample' };
  }

  function loadBuiltIn() {
    const b = builtIn();
    setQuestions(normalise(b.list).questions, b.name);
    return { imported: false, count: questions.length, name: sourceName };
  }

  /** The sample bank, whatever else is available — what a demo deals.
      Deliberately not load()'s job: load() prefers the real bank and then
      an imported file, and a demo must get neither. */
  function loadSample() {
    setQuestions(normalise(window.SAMPLE_QUESTIONS || []).questions, 'sample');
    return { imported: false, count: questions.length, name: sourceName };
  }

  /* ---- getting the real bank -------------------------------------
     It is not in the page any more. On the hosted site it comes from
     GET /api/bank, which wants a session; opened from the file system
     or the local helper there is no session to have and no server to
     ask, so the file is injected the way the <script> tag used to.

     Both paths end in loadList(), and neither is a fallback for the
     other: js/ui.js picks one based on whether there is a server. */

  /** Load an already-fetched list. Corrections are applied on the way in,
      so whatever put them in Corrections must do it before calling this. */
  function loadList(list, name) {
    setQuestions(normalise(list || []).questions, name || 'notion');
    return { imported: false, count: questions.length, name: sourceName };
  }

  /** The hosted path. Rejects on anything but a bank, so the caller can
      tell "not signed in" from "signed in and empty". */
  function loadFromApi() {
    return fetch('api/bank', { credentials: 'same-origin' })
      .then((res) => {
        if (!res.ok) throw new Error(String(res.status));
        return res.json();
      })
      .then((data) => {
        if (!data || !Array.isArray(data.questions) || !data.questions.length) {
          throw new Error('no questions in the reply');
        }
        // Fixes made elsewhere arrive with the bank and have to be in
        // place before the questions are indexed, or the first render
        // shows the text they correct.
        if (data.corrections && typeof Corrections !== 'undefined') {
          Corrections.adopt(data.corrections);
        }
        return loadList(data.questions, 'notion');
      });
  }

  /** The file-system path: inject js/questions.js and read the global it
      sets, exactly as index.html used to. On the hosted site the server
      refuses to serve that file, which is the point — this is only ever
      reached when there is no server in front of the page. */
  function loadFromLocalFile() {
    if (Array.isArray(window.VETO_QUESTIONS) && window.VETO_QUESTIONS.length) {
      return Promise.resolve(loadList(window.VETO_QUESTIONS, 'notion'));
    }
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'js/questions.js';
      s.onload = () => {
        if (Array.isArray(window.VETO_QUESTIONS) && window.VETO_QUESTIONS.length) {
          resolve(loadList(window.VETO_QUESTIONS, 'notion'));
        } else {
          reject(new Error('js/questions.js set no bank'));
        }
      };
      s.onerror = () => reject(new Error('js/questions.js not available'));
      document.head.appendChild(s);
    });
  }

  function load() {
    // An explicitly imported file wins over the built-in bank.
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && Array.isArray(parsed.questions) && parsed.questions.length) {
          setQuestions(parsed.questions, parsed.name || 'imported');
          return { imported: true, count: questions.length, name: sourceName };
        }
      }
    } catch (e) { /* corrupt storage — fall through to the built-in bank */ }
    return loadBuiltIn();
  }

  function importFromText(text, filename) {
    let raw;
    const trimmed = text.trim();
    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      raw = Array.isArray(parsed) ? parsed : (parsed.questions || parsed.data || []);
    } else {
      raw = parseCSV(text);
    }
    const { questions: qs, rejected } = normalise(raw);
    if (!qs.length) {
      throw new Error(I18N.t('No usable questions found. Each row needs a category, a difficulty and a question.'));
    }
    // Remember the file as it was imported, not as corrections have since
    // rewritten it — the overlay is applied again on every load.
    const pristine = qs.map((q) => ({ ...q }));
    setQuestions(qs, filename || 'imported');
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ name: sourceName, questions: pristine }));
    } catch (e) {
      // Bank too big for localStorage (>~5MB). Still usable this session.
      return { count: qs.length, rejected: rejected.length, persisted: false };
    }
    return { count: qs.length, rejected: rejected.length, persisted: true };
  }

  function reset() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) {}
    return load();
  }

  function all() { return questions; }
  function source() { return sourceName; }

  /** Counts per category × difficulty, for the coverage grid. */
  function stats() {
    const grid = {};
    for (const c of CATEGORY_IDS) {
      grid[c] = { total: 0 };
      for (const d of DIFFICULTY_IDS) grid[c][d] = 0;
    }
    for (const q of questions) {
      if (!grid[q.category]) continue;
      grid[q.category][q.difficulty]++;
      grid[q.category].total++;
    }
    return grid;
  }

  /* --- Dealing ------------------------------------------------------ */
  // decks[category][difficulty] = shuffled array of questions still unseen
  let decks = {};

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildDecks() {
    decks = {};
    for (const c of CATEGORY_IDS) {
      decks[c] = {};
      for (const d of DIFFICULTY_IDS) {
        decks[c][d] = shuffle(questions.filter((q) => q.category === c && q.difficulty === d));
      }
    }
  }

  function has(category, difficulty) {
    return questions.some((q) => q.category === category && q.difficulty === difficulty);
  }

  /** Draw a question, reshuffling that pile if it has run out. */
  function draw(category, difficulty) {
    if (!decks[category]) buildDecks();
    let pile = decks[category][difficulty];
    if (!pile || !pile.length) {
      const refill = questions.filter((q) => q.category === category && q.difficulty === difficulty);
      if (!refill.length) return null;
      decks[category][difficulty] = shuffle(refill);
      pile = decks[category][difficulty];
    }
    return pile.pop();
  }

  function remaining(category, difficulty) {
    return decks[category] && decks[category][difficulty] ? decks[category][difficulty].length : 0;
  }

  function pull(q, category, difficulty) {
    const pile = decks[category] && decks[category][difficulty];
    if (!pile) return false;
    const i = pile.indexOf(q);
    if (i < 0) return false;
    pile.splice(i, 1);
    return true;
  }

  /** A re-tagged question moves pile, dropping in at a random depth. A card
      already dealt this game stays dealt — it is in nobody's pile, and putting
      it in the new one would deal it twice. */
  function relocate(q, fromCat, fromDiff) {
    if (!pull(q, fromCat, fromDiff)) return;
    const pile = decks[q.category] && decks[q.category][q.difficulty];
    if (pile) pile.splice(Math.floor(Math.random() * (pile.length + 1)), 0, q);
  }

  /** Retired: a duplicate, or a question too broken to keep. Out of the deal
      until the correction is reverted — the object itself is kept so a card
      already on screen carries on showing, and an undo can put it back. */
  let retiredById = new Map();

  function retire(q) {
    questions = questions.filter((x) => x !== q);
    byId.delete(q.id);
    retiredById.set(q.id, q);
    pull(q, q.category, q.difficulty);
  }

  function restore(id) {
    if (byId.has(id)) return byId.get(id);
    const q = retiredById.get(id) || (originals.has(id) ? { ...originals.get(id) } : null);
    if (!q) return null;
    retiredById.delete(id);
    questions.push(q);
    byId.set(id, q);
    const pile = decks[q.category] && decks[q.category][q.difficulty];
    if (pile) pile.splice(Math.floor(Math.random() * (pile.length + 1)), 0, q);
    return q;
  }

  return {
    load, loadSample, loadList, loadFromApi, loadFromLocalFile,
    importFromText, reset, all, source, stats, parseCSV, normalise,
    buildDecks, draw, has, remaining,
    applyCorrection, restore, original, byId: byIdGet, staleCorrections,
  };
})();
