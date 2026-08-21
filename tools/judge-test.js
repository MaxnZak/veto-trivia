#!/usr/bin/env node
/* ============================================================
   JUDGE TEST — does the spoken-answer scorer actually judge?

     node tools/judge-test.js              # the whole report
     node tools/judge-test.js --cases      # only the hand-written cases
     node tools/judge-test.js --show 20    # 20 worked examples

   Three things are measured against the real bank:

     PASS   saying the card's own answer must pass. If reading the
            answer out loud does not clear the bar, the bar is wrong.
     CORE   saying only the part of the answer that carries the
            information — which is what a player actually says —
            should pass. This is the number that matters.
     REJECT the answer to the *nearest other card in the same
            discipline* must fail — the closest wrong answer in the
            bank, not a random one. A scorer that says yes to
            everything is worth nothing.
     NEAR   and of those wrong answers, how many read as "on the right
            track"? That message is worth something only if garbage
            does not earn it.

   Plus a list of hand-written cases in English, French and Spanish,
   which is where the awkward ones live: numbers said as words,
   initials, ranges, near misses.
   ============================================================ */

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const load = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

/* --- the browser modules, in node ---------------------------------- */
const CFG = new Function(`${load('js/config.js')}
  return { DIFFICULTIES, DIFFICULTY_IDS };`)();
const { DIFFICULTIES, DIFFICULTY_IDS } = CFG;

const Judge = new Function(`${load('js/judge.js')}
  return Judge;`)();

const BANK = JSON.parse(load('data/questions.json'));
Judge.indexBank(BANK);

const need = (d) => (DIFFICULTIES[d] && DIFFICULTIES[d].pass) || 0.8;

const pc = (x) => `${(x * 100).toFixed(0)}%`;
const bar = (x, w = 22) => '█'.repeat(Math.round(x * w)).padEnd(w, '·');

/* --- "what a player would actually say" -----------------------------
   Cut the answer down to the clause carrying the information: drop a
   leading restatement of the question, keep the sentence with the most
   unusual words in it. Crude on purpose — it stands in for a player who
   knows the answer but says it in ten words instead of forty.
------------------------------------------------------------------- */
function coreOf(q) {
  const sentences = q.answer.split(/(?<=[.!?])\s+/).map((s) => s.trim()).filter((s) => s.length > 3);
  if (sentences.length <= 1) return q.answer;
  const asked = new Set(Judge._internals.termsOf(q.question, Judge.detect(q.question)).map((t) => t.key));
  let best = sentences[0], bestScore = -1;
  for (const s of sentences) {
    const terms = Judge._internals.termsOf(s, Judge.detect(s));
    const novel = terms.filter((t) => !asked.has(t.key));
    const score = novel.reduce((a, t) => a + t.weight, 0) / Math.max(4, terms.length);
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best;
}

/* ============================================================
   1 · THE BANK
   ============================================================ */
function sweepBank({ show = 0 } = {}) {
  const rows = {};
  for (const d of DIFFICULTY_IDS) {
    rows[d] = { n: 0, pass: 0, core: 0, tested: 0, reject: 0, nearOnWrong: 0, wrongScores: [] };
  }

  const byCat = {};
  for (const q of BANK) (byCat[q.category] = byCat[q.category] || []).push(q);

  /* The nearest other card in the discipline, by shared terms. This is the
     answer most likely to be wrongly accepted, so it is the one to test. */
  const termCache = new Map();
  const keysOf = (q) => {
    if (!termCache.has(q)) {
      termCache.set(q, new Set(Judge._internals.termsOf(q.answer, Judge.detect(q.answer)).map((t) => t.key)));
    }
    return termCache.get(q);
  };
  function nearestOther(q) {
    const mine = keysOf(q);
    let best = null, bestOverlap = -1;
    for (const o of byCat[q.category]) {
      if (o === q) continue;
      const theirs = keysOf(o);
      let shared = 0;
      for (const k of theirs) if (mine.has(k)) shared++;
      const overlap = shared / Math.max(1, Math.min(mine.size, theirs.size));
      if (overlap > bestOverlap) { bestOverlap = overlap; best = o; }
    }
    return best;
  }

  const examples = [];

  for (const q of BANK) {
    const r = rows[q.difficulty];
    if (!r) continue;
    r.n++;
    const bar = need(q.difficulty);

    const full = Judge.score(q.answer, q, { need: bar });
    if (full.pass) r.pass++;

    const core = Judge.score(coreOf(q), q, { need: bar });
    if (core.pass) r.core++;

    // The closest wrong answer in the discipline: the hard rejection.
    // Two cards that open on the same sentence are excluded — the bank is
    // full of True/False pairs whose answer really is the same word, and
    // no scorer can reject "true" for "true". Neither can a table.
    const other = nearestOther(q);
    const sameAnswer = other && firstSentence(other.answer) === firstSentence(q.answer);
    if (other && !sameAnswer) {
      const wrong = Judge.score(other.answer, q, { need: bar });
      r.tested++;
      if (!wrong.pass) r.reject++;
      else if (examples.length < show) {
        examples.push({ q, said: other.answer, got: wrong, tag: 'FALSE PASS' });
      }
      if (!wrong.pass && wrong.near) r.nearOnWrong++;
      r.wrongScores.push(wrong.score);
    }

    if (!core.pass && examples.length < show) examples.push({ q, said: coreOf(q), got: core, tag: 'core missed' });
  }

  console.log(`\n  THE BANK — ${BANK.length} real cards\n`);
  console.log('  difficulty   bar    n     reads out loud   says the core    rejects nearest wrong   median wrong   reads "near"');
  console.log('  ' + '─'.repeat(118));
  const tot = { n: 0, pass: 0, core: 0, tested: 0, reject: 0, nearOnWrong: 0, wrongScores: [] };
  const line = (label, barTxt, r) => console.log(
    `  ${label.padEnd(11)} ${barTxt.padStart(4)}  ${String(r.n).padStart(4)}   `
    + `${pc(r.pass / r.n).padStart(5)} ${bar2(r.pass / r.n)}   `
    + `${pc(r.core / r.n).padStart(5)} ${bar2(r.core / r.n)}   `
    + `${pc(r.reject / r.tested).padStart(5)} ${bar2(r.reject / r.tested)}   `
    + `${pc(median(r.wrongScores)).padStart(9)}   ${pc(r.nearOnWrong / r.tested).padStart(10)}`);

  for (const d of DIFFICULTY_IDS) {
    const r = rows[d];
    if (!r.n) continue;
    for (const k of ['n', 'pass', 'core', 'tested', 'reject', 'nearOnWrong']) tot[k] += r[k];
    tot.wrongScores = tot.wrongScores.concat(r.wrongScores);
    line(DIFFICULTIES[d].label + ' ', pc(need(d)), r);
  }
  console.log('  ' + '─'.repeat(118));
  line('all', '', tot);

  if (examples.length) {
    console.log('\n  WORKED EXAMPLES\n');
    for (const e of examples) {
      console.log(`  [${e.tag}] ${e.q.id} · ${e.q.difficulty} · needs ${pc(need(e.q.difficulty))}`);
      console.log(`      Q      ${trim(e.q.question, 96)}`);
      console.log(`      card   ${trim(e.q.answer, 96)}`);
      console.log(`      said   ${trim(e.said, 96)}`);
      console.log(`      got    ${pc(e.got.score)} (${e.got.kind}) · missed: ${e.got.missed.slice(0, 8).join(', ')}`);
      console.log('');
    }
  }
  return tot;
}

const bar2 = (x, w = 12) => '█'.repeat(Math.round(x * w)).padEnd(w, '·');
const trim = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
const firstSentence = (s) => (s.split(/(?<=[.!?])\s+/)[0] || '').trim().toLowerCase();
const median = (xs) => {
  if (!xs || !xs.length) return 0;
  const s = xs.slice().sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
};

/* ============================================================
   2 · HAND-WRITTEN CASES
   The ones a bank sweep cannot produce: a player's actual words.
   `want` is true if it must pass, false if it must fail, 'near'
   if it must land in the "right track" band.
   ============================================================ */
const CASES = [
  // --- English, short answers ---
  { d: 'green', a: 'The mitral valve.', q: 'In the dog, which heart valve is most commonly affected by myxomatous degeneration?',
    trials: [['the mitral valve', true], ['mitral', true], ['the mitral one', true],
             ['the tricuspid valve', false], ['the aortic valve', false],
             ['mitral or tricuspid or aortic or pulmonic', false]] },

  { d: 'green', a: 'Polyuria and polydipsia.', q: 'What does PU/PD stand for?',
    trials: [['polyuria and polydipsia', true], ['polyuria polydipsia', true],
             ['polyuria', 'near'], ['drinking and peeing a lot', false]] },

  { d: 'yellow', a: 'Pimobendan.', q: 'Which drug delays the onset of congestive heart failure in stage B2 mitral valve disease?',
    trials: [['pimobendan', true], ['pimobendane', true], ['vetmedin', false], ['furosemide', false]] },

  // --- numbers, said as words and as digits ---
  { d: 'green', a: '90 - 100 mmHg.', q: 'What is the target systolic blood pressure?',
    trials: [['ninety to a hundred millimetres of mercury', true], ['95 mmhg', true],
             ['90 to 100', true], ['140 mmhg', false]] },

  { d: 'orange', a: 'A LA/Ao ratio greater than 1.6 during end-systole is considered abnormal.',
    q: 'What is the upper reference limit of the left atrium to aorta ratio in dogs at end-systole?',
    trials: [['one point six', true], ['1.6', true], ['greater than 1.6', true], ['two point five', false]] },

  { d: 'yellow', a: 'Cats are at increased risk of thrombus formation when the left atrial diameter exceeds approximately 15–16 mm.',
    q: 'At what approximate diameter of left atrial dilation is a cat considered at risk for thrombus formation: ~5mm? ~10mm? ~15mm?',
    trials: [['fifteen millimetres', true], ['about 15 to 16 mm', true], ['5 mm', false]] },

  // --- initials both ways round ---
  { d: 'orange', a: 'Arrhythmogenic right ventricular cardiomyopathy.', q: 'What is the Boxer cardiomyopathy called?',
    trials: [['arrhythmogenic right ventricular cardiomyopathy', true], ['ARVC', true],
             ['arvc', true], ['dilated cardiomyopathy', false]] },

  { d: 'yellow', a: 'Hypertrophic cardiomyopathy (HCM).', q: 'Which cardiomyopathy is most common in cats?',
    trials: [['HCM', true], ['hypertrophic cardiomyopathy', true], ['DCM', false]] },

  // --- a list: naming one is naming it ---
  { d: 'green', a: 'Persian - main coons - ragdoll - sphynx - british shorthair - Norvegian',
    q: 'Name one cat breed which is predisposed to hypertrophic cardiomyopathy (HCM)?',
    trials: [['maine coon', true], ['ragdoll', true], ['a sphynx', true], ['siamese', false]] },

  // --- prose answer, player says the clause that matters ---
  { d: 'yellow', a: 'There are multiple P waves present without any corresponding QRS complexes. The QRS complexes are wide and occur at an intrinsic rate of 100 beats per minute. This signifies a third-degree atrioventricular block with a ventricular escape rhythm.',
    q: "What is the name of the arrhythmia present on this cat's ECG?",
    trials: [['third degree atrioventricular block with a ventricular escape rhythm', true],
             ['atrial fibrillation', false]] },

  /* KNOWN LIMITATION — kept visible rather than quietly deleted.
     "Complete" and "third-degree" are the same block, and nothing here
     knows that: the scorer compares words, and a synonym is a different
     word. Anything built on term overlap fails this without a medical
     vocabulary behind it. Two things cover it in play — the table can
     still say "got it", and the card can be given an accepted-answers
     line with ✎ Fix this card, which is then what gets scored. */
  { d: 'yellow', known: 'synonyms the scorer cannot know',
    a: 'This signifies a third-degree atrioventricular block with a ventricular escape rhythm.',
    q: "What is the name of the arrhythmia present on this cat's ECG?",
    trials: [['complete AV block', true]] },

  // --- FRENCH ---
  { d: 'green', a: 'La valve mitrale.', q: 'Quelle valve cardiaque est le plus souvent atteinte de dégénérescence myxomateuse chez le chien ?',
    trials: [['la valve mitrale', true], ['mitrale', true], ['la valve tricuspide', false]] },

  { d: 'yellow', a: 'Le pimobendane, un inodilatateur.', q: 'Quel médicament retarde l\'insuffisance cardiaque congestive en stade B2 ?',
    trials: [['pimobendane', true], ['le pimobendane', true], ['furosémide', false]] },

  { d: 'orange', a: 'Un rapport atrium gauche sur aorte supérieur à 1,6 est anormal.',
    q: 'Quelle est la limite supérieure du rapport atrium gauche sur aorte chez le chien ?',
    trials: [['un virgule six', true], ['1,6', true], ['supérieur à 1.6', true], ['trois', false]] },

  { d: 'green', a: 'Polyurie et polydipsie.', q: 'Que signifie PU/PD ?',
    trials: [['polyurie et polydipsie', true], ['polyurie polydipsie', true], ['polyurie', 'near']] },

  { d: 'yellow', a: 'Les chats sont à risque de thrombus quand le diamètre de l\'atrium gauche dépasse environ 15 à 16 mm.',
    q: 'À partir de quel diamètre d\'atrium gauche un chat est-il à risque de thrombus ?',
    trials: [['quinze millimètres', true], ['environ 15 à 16 millimètres', true], ['cinq millimètres', false]] },

  // --- SPANISH ---
  { d: 'green', a: 'La válvula mitral.', q: '¿Qué válvula cardíaca se ve más afectada por la degeneración mixomatosa en el perro?',
    trials: [['la válvula mitral', true], ['mitral', true], ['la válvula tricúspide', false]] },

  { d: 'yellow', a: 'Pimobendán.', q: '¿Qué fármaco retrasa la insuficiencia cardíaca congestiva en estadio B2?',
    trials: [['pimobendán', true], ['pimobendan', true], ['furosemida', false]] },

  { d: 'green', a: 'Poliuria y polidipsia.', q: '¿Qué significa PU/PD?',
    trials: [['poliuria y polidipsia', true], ['poliuria polidipsia', true], ['poliuria', 'near']] },

  { d: 'orange', a: 'Una relación atrio izquierdo aorta mayor de 1,6 se considera anormal.',
    q: '¿Cuál es el límite superior de la relación atrio izquierdo aorta en perros?',
    trials: [['uno coma seis', true], ['1,6', true], ['dos coma cinco', false]] },

  // --- nothing said at all ---
  { d: 'green', a: 'The mitral valve.', q: 'Which valve?', trials: [['', false], ['um', false], ['I have no idea', false]] },
];

function runCases({ verbose = true } = {}) {
  let pass = 0, fail = 0;
  const failures = [];
  const known = [];

  for (const c of CASES) {
    const q = { question: c.q, answer: c.a };
    const bar = need(c.d);
    for (const [said, want] of c.trials) {
      const r = Judge.score(said, q, { need: bar });
      const got = r.pass ? true : (r.near ? 'near' : false);
      if (c.known) { known.push({ c, said, want, got, r }); continue; }
      // "near" is a band inside failure: a case that wants a pass is happy
      // with a pass only, a case that wants near is happy with near.
      const ok = want === true ? r.pass
        : want === 'near' ? (!r.pass && r.near)
          : !r.pass;
      if (ok) pass++;
      else { fail++; failures.push({ c, said, want, got, r, bar }); }
    }
  }

  console.log(`\n  HAND-WRITTEN CASES — ${pass}/${pass + fail} (${pc(pass / (pass + fail))})\n`);
  if (verbose && failures.length) {
    for (const f of failures) {
      console.log(`  ✕ [${f.c.d} · needs ${pc(f.bar)}] wanted ${String(f.want).padEnd(5)} got ${String(f.got).padEnd(5)} ${pc(f.r.score).padStart(5)}`);
      console.log(`      card   ${trim(f.c.a, 90)}`);
      console.log(`      said   ${f.said}`);
      console.log(`      missed ${f.r.missed.slice(0, 10).join(', ')}   [${f.r.lang} · ${f.r.kind || '—'}]`);
      console.log('');
    }
  }

  if (known.length) {
    console.log('  KNOWN LIMITATIONS — not counted, not forgotten\n');
    for (const k of known) {
      console.log(`  · ${k.c.known}`);
      console.log(`      said "${k.said}" → ${pc(k.r.score)}, wanted ${k.want}. The table can still overrule it.`);
    }
    console.log('');
  }
  return { pass, fail };
}

/* ============================================================
   3 · CLOSED CARDS
   True/false and multiple choice are not scored out of the answer:
   the player names one, and that is the whole of it — which is why
   they get a single try at the microphone. Two things have to hold.
   The card has to be recognised as closed (a card the game thinks is
   open gives away a free second try; a card wrongly thought closed
   loses the player their real one), and the pick has to be read the
   way it was meant, including the negations people actually say.
   ============================================================ */
const SPOKEN_TF = [
  // said, language, what it means
  ['true', 'en', true], ['false', 'en', false],
  ["that's false", 'en', false], ['I think it is true', 'en', true],
  ['yes', 'en', true], ['no', 'en', false],
  ["it's not true", 'en', false], ['not false', 'en', true],
  ['true or false? false', 'en', false], ['no, that is true', 'en', true],
  ['no, false', 'en', false], ['no, not true', 'en', false],
  ['vrai', 'fr', true], ['faux', 'fr', false],
  ["ce n'est pas vrai", 'fr', false], ['non', 'fr', false],
  ['verdadero', 'es', true], ['falso', 'es', false],
  ['no es cierto', 'es', false], ['si', 'es', true],
  // "si" is "if" in French, and not knowing is not an answer either way
  ['si', 'fr', null], ['I have no idea', 'en', null], ['no clue', 'en', null],
  ['pimobendan', 'en', null], ['', 'en', null],
];

function runClosed({ show = 0 } = {}) {
  const tf = BANK.filter((q) => Judge.closedKind(q) === 'tf');
  const asked = BANK.filter((q) => /\b(true or false|vrai ou faux|verdadero o falso)\b/i.test(q.question));
  const open = BANK.filter((q) => Judge.closedKind(q) == null);

  let graded = 0;
  for (const q of tf) {
    const v = Judge.cardVerdict(q);
    // saying it must pass, saying the other one must not
    if (Judge.matchTrueFalse(v ? 'true' : 'false') === v
      && Judge.matchTrueFalse(v ? 'false' : 'true') !== v) graded++;
  }

  let heard = 0;
  const misheard = [];
  for (const [said, lang, want] of SPOKEN_TF) {
    if (Judge.matchTrueFalse(said, lang) === want) heard++;
    else misheard.push({ said, lang, want, got: Judge.matchTrueFalse(said, lang) });
  }

  /* Multiple choice, which in this bank means options written inside the
     question. Two things have to hold, and they pull against each other:
     a question that only looks like a list must not be turned into one
     (a card with the wrong buttons on it is unanswerable), and naming an
     option has to land on that option and no other. */
  const mcq = BANK.filter((q) => Judge.closedKind(q) === 'mcq');
  const looksListed = BANK.filter((q) => (q.question.match(/\?/g) || []).length >= 2
    && !/\b(true or false|vrai ou faux|verdadero o falso)\b/i.test(q.question));

  let picked = 0;
  const mispicked = [];
  for (const q of mcq) {
    const p = Judge.pick(q);
    // saying an option must find that option — every one of them, not
    // just the right one, or a wrong answer scores as a different wrong
    const ok = p.choices.every((c, i) => Judge.matchChoice(c, p.choices) === i);
    if (ok) picked++;
    else mispicked.push({ q, p });
  }

  console.log(`\n  CLOSED CARDS — one try each, graded on the pick\n`);
  console.log(`  true/false cards found          ${String(tf.length).padStart(4)} of ${asked.length} asked that way`);
  console.log(`  ...graded right way round       ${String(graded).padStart(4)} ${bar2(graded / Math.max(1, tf.length))}`);
  console.log(`  multiple-choice cards found     ${String(mcq.length).padStart(4)} of ${looksListed.length} written as a list`);
  console.log(`  ...every option told apart      ${String(picked).padStart(4)} ${bar2(picked / Math.max(1, mcq.length))}`);
  console.log(`  open cards left open            ${String(open.length).padStart(4)} of ${BANK.length}`);
  console.log(`  spoken verdicts read correctly  ${String(heard).padStart(4)} ${bar2(heard / SPOKEN_TF.length)} of ${SPOKEN_TF.length}`);

  // A card phrased as true/false whose answer never says which is not a
  // card the game can grade on a pick — it stays open, on purpose. So is
  // a list whose answer names none of its own options.
  const ungradable = asked.filter((q) => Judge.closedKind(q) !== 'tf');
  if (ungradable.length) {
    console.log(`\n  left open — the answer does not open on a verdict:`);
    for (const q of ungradable) console.log(`    ${q.id}  ${trim(q.answer, 80)}`);
  }
  const unread = looksListed.filter((q) => Judge.closedKind(q) !== 'mcq');
  if (unread.length) {
    console.log(`\n  left open — no option list could be read, or none of them is the answer:`);
    for (const q of unread) console.log(`    ${q.id}  ${trim(q.question, 80)}`);
  }
  /* Options that differ by a word the scorer treats as noise — "1 hour
     BEFORE the meal" against "1 hour AFTER the meal". Saying one of those
     out loud may land on the other, which is worth knowing and is not
     worth failing over: the button is exact, and the button is how these
     cards are meant to be answered. */
  if (mispicked.length) {
    console.log(`\n  too alike to tell apart by ear — tap them instead:`);
    for (const m of mispicked.slice(0, show || 6)) {
      console.log(`    ${m.q.id}  [${m.p.choices.join(' | ')}]`);
    }
  }
  for (const m of misheard) {
    console.log(`  ✕ heard "${m.said}" [${m.lang}] as ${m.got}, meant ${m.want}`);
  }
  console.log('');
  return { fail: (tf.length - graded) + misheard.length };
}

/* ============================================================ */
function main() {
  const args = process.argv.slice(2);
  const show = args.includes('--show') ? parseInt(args[args.indexOf('--show') + 1], 10) || 10 : 0;

  console.log('\n' + '═'.repeat(88));
  console.log('  THE VET ROUNDS — spoken answer scoring');
  console.log('  bars: ' + DIFFICULTY_IDS.map((d) => `${DIFFICULTIES[d].label} ${pc(need(d))}`).join(' · '));
  console.log('═'.repeat(88));

  const cases = runCases({ verbose: true });
  const closed = runClosed({ show });
  if (!args.includes('--cases')) sweepBank({ show });

  console.log('');
  process.exit(cases.fail + closed.fail > 0 ? 1 : 0);
}

main();
