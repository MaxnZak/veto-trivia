#!/usr/bin/env node
/* ============================================================
   Génère les annexes de la spec fonctionnelle depuis l'ancienne application.
   Ne s'exécute que sur la branche `main` : il lit js/ et data/, absents de `rebuild`.

     node docs/spec/generate-annexes.cjs

   Lit la banque, les corrections, les traductions, la config, les
   résultats d'apprentissage et le dictionnaire d'interface, puis écrit :

     docs/spec/data/*.json              données canoniques pour la refonte
     docs/spec/annexes/*.md             les mêmes données, lisibles

   Le type de chaque carte (ouverte, vrai/faux, QCM) et sa bonne réponse
   sont calculés par le vrai js/judge.js, carte par carte et langue par
   langue : c'est exactement ce que le jeu fait à l'exécution.
   ============================================================ */

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..', '..');
const OUT_DATA = path.join(__dirname, 'data');
const OUT_MD = path.join(__dirname, 'annexes');
fs.mkdirSync(OUT_DATA, { recursive: true });
fs.mkdirSync(OUT_MD, { recursive: true });

/* --- charger le code du navigateur sans navigateur ------------------ */
const memory = {};
const ctx = vm.createContext({
  console, TextEncoder, WeakMap, Map, Set, Math, JSON, Promise, Date,
  navigator: { language: 'en-GB', languages: ['en-GB'] },
  localStorage: { getItem: (k) => memory[k] ?? null, setItem: (k, v) => { memory[k] = v; } },
  document: { documentElement: {} },
  module: undefined,
});
ctx.window = ctx;
const load = (rel) => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
const get = (expr) => vm.runInContext(expr, ctx);

['js/i18n.js', 'js/config.js', 'js/judge.js', 'js/outcomes.js', 'js/qlang.js',
  'js/questions.sample.js', 'js/questions.sample.fr.js', 'js/questions.sample.es.js',
  'js/questions.fr.js', 'js/questions.es.js'].forEach(load);

const [CATEGORIES, CATEGORY_IDS, DIFFICULTIES, DIFFICULTY_IDS] =
  ['CATEGORIES', 'CATEGORY_IDS', 'DIFFICULTIES', 'DIFFICULTY_IDS'].map(get);
const [DIE_CATEGORY, DIE_DIFFICULTY, CHALLENGES, SOLO_CHALLENGES, VOICE, DEFAULT_RULES, PLAYER_COLORS, MAX_PLAYERS] =
  ['DIE_CATEGORY', 'DIE_DIFFICULTY', 'CHALLENGES', 'SOLO_CHALLENGES', 'VOICE', 'DEFAULT_RULES', 'PLAYER_COLORS', 'MAX_PLAYERS'].map(get);
const Judge = get('Judge');
const Cards = get('Cards');
const Outcomes = get('Outcomes');
const I18N = get('I18N');

const COMMIT = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();

/* --- carte canonique ------------------------------------------------- */
const LANGS = ['en', 'fr', 'es'];
const DIFF_DOT = { green: '🟢', yellow: '🟡', orange: '🟠', red: '🔴' };
const LETTERS = 'ABCDE';
const TYPE_LABEL = { open: 'Ouverte', true_false: 'Vrai/Faux', mcq: 'QCM' };
const TYPE_OF = { tf: 'true_false', mcq: 'mcq' };
const flat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Ce que l'écran affiche quand les options ont été sorties de l'énoncé. */
function prompt(raw, pick) {
  if (!pick || !pick.stem) return raw;
  const whole = pick.tail ? `${pick.stem} … ${pick.tail}` : pick.stem;
  return /[.!?:]$/.test(whole) ? whole : `${whole}?`;
}

function normalise(raw) {
  return {
    id: raw.id,
    category: raw.category,
    difficulty: raw.difficulty,
    image: raw.image || null,
    accept: raw.accept || null,
    question: String(raw.question).trim(),
    answer: String(raw.answer).trim(),
    explanation: raw.explanation ? String(raw.explanation).trim() : null,
    choices: raw.choices || null,
    correct: raw.correct != null ? raw.correct : null,
  };
}

const TF_LABELS = { en: ['True', 'False'], fr: ['Vrai', 'Faux'], es: ['Verdadero', 'Falso'] };

function localeBlock(card, lang) {
  const p = Judge.pick(card);
  return {
    type: p ? TYPE_OF[p.kind] : 'open',
    prompt: prompt(card.question, p),
    sourceText: card.question,
    answer: card.answer,
    explanation: card.explanation || null,
    accept: card.accept || null,
    choices: p ? (p.kind === 'tf' ? TF_LABELS[lang] : p.choices) : null,
    correctIndex: p ? p.correct : null,
  };
}

/** Fusion traduction + source, avec le même garde-fou que Cards.view(). */
function view(src, tr) {
  const out = { ...src };
  if (tr.q) out.question = tr.q;
  if (tr.a) out.answer = tr.a;
  if (tr.x != null) out.explanation = tr.x;
  if (tr.k != null) out.accept = tr.k;
  if (Array.isArray(tr.c) && src.choices && tr.c.length === src.choices.length) out.choices = tr.c;
  return out;
}

function buildBank(rawList, packs, corrections, label) {
  const bank = rawList.map(normalise);
  const applied = []; const stale = []; const retired = [];
  const byId = new Map(bank.map((q) => [q.id, q]));
  const originals = new Map(bank.map((q) => [q.id, { ...q }]));

  for (const [id, c] of Object.entries(corrections || {})) {
    const q = byId.get(id);
    if (!q || (c.was != null && originals.get(id).question !== c.was)) { stale.push(id); continue; }
    if (c.retired) { retired.push(id); continue; }
    const fields = [];
    for (const f of ['question', 'answer', 'explanation', 'category', 'difficulty', 'accept']) {
      if (f in c) { q[f] = c[f]; fields.push(f); }
    }
    applied.push({ id, fields });
  }
  const live = bank.filter((q) => !retired.includes(q.id));
  Judge.indexBank(live);      // comme Bank.setQuestions(), après les corrections

  const cards = live.map((src) => {
    const en = localeBlock(src, 'en');
    const c = (corrections || {})[src.id];
    const isApplied = applied.find((a) => a.id === src.id);
    const fp = Cards.fingerprint(src);
    const locales = { en };
    const translations = {};
    for (const lang of ['fr', 'es']) {
      const tr = packs[lang][src.id];
      if (!tr) { translations[lang] = 'missing'; locales[lang] = null; continue; }
      const isStale = tr.src && tr.src !== fp;
      translations[lang] = isStale ? 'stale' : (tr.reviewed ? 'reviewed' : 'machine');
      locales[lang] = localeBlock(view(src, tr), lang);
    }

    const flags = [];
    for (const lang of ['fr', 'es']) {
      const L = locales[lang];
      if (!L) continue;
      if (L.type !== en.type) flags.push(`type_${lang}_differe`);
      else if (L.correctIndex !== en.correctIndex) flags.push(`bonne_reponse_${lang}_differe`);
      else if (L.choices && en.choices && L.choices.length !== en.choices.length) flags.push(`nb_options_${lang}_differe`);
      if (translations[lang] === 'stale') flags.push(`traduction_${lang}_perimee`);
    }

    // Liste d'options écrite dans l'énoncé mais que le moteur a refusé de lire.
    const qMarks = (src.question.match(/\?/g) || []).length;
    const tfAsked = /\b(true or false|true\s*\/\s*false)\b/i.test(src.question);
    if (en.type === 'open' && tfAsked) flags.push('vrai_faux_sans_verdict');
    else if (en.type === 'open' && qMarks >= 2) flags.push('plusieurs_questions_ou_options_non_lues');

    // La bonne réponse d'un QCM est déduite du texte : à faire valider.
    if (en.type === 'mcq') {
      const ans = flat(src.answer);
      const seen = en.choices.filter((o) => ans.includes(flat(o).replace(/^[~<>≤≥]+/, ''))).length;
      flags.push('qcm_reponse_deduite');
      if (seen !== 1) flags.push('qcm_reponse_a_verifier_en_priorite');
    }
    if (src.answer.length < 3) flags.push('reponse_tres_courte');
    if (src.question.length < 15) flags.push('question_tres_courte');
    if (/~~/.test(`${src.question} ${src.answer}`)) flags.push('barree_dans_notion');
    if (/<\/?[a-z]+|\*\*|&[a-z]+;/i.test(`${src.question} ${src.answer}`)) flags.push('balisage_residuel');
    if (src.answer === '(no answer recorded)' || !src.answer) flags.push('sans_reponse');

    return {
      id: src.id,
      category: src.category,
      difficulty: src.difficulty,
      points: DIFFICULTIES[src.difficulty].points,
      type: en.type,
      image: src.image,
      locales,
      translationStatus: translations,
      correction: isApplied ? { fields: isApplied.fields, editedAt: new Date(c.ts).toISOString(), originalQuestion: c.was } : null,
      flags,
    };
  });

  // Doublons d'énoncé.
  const seen = new Map();
  for (const c of cards) {
    const k = flat(c.locales.en.sourceText).trim();
    if (seen.has(k)) { c.flags.push(`doublon_de_${seen.get(k)}`); } else seen.set(k, c.id);
  }
  return { label, cards, applied, stale, retired };
}

/* --- charger et construire ------------------------------------------- */
const rawFull = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/questions.json'), 'utf8'));
const corrections = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/corrections.json'), 'utf8'));
const full = buildBank(rawFull, { fr: get('window.VETO_QUESTIONS_FR'), es: get('window.VETO_QUESTIONS_ES') }, corrections, 'full');

const rawSample = get('window.SAMPLE_QUESTIONS');
const sample = buildBank(rawSample, { fr: get('window.VETO_QUESTIONS_SAMPLE_FR'), es: get('window.VETO_QUESTIONS_SAMPLE_ES') }, {}, 'sample');

/* --- JSON ------------------------------------------------------------ */
const writeJson = (name, value) => fs.writeFileSync(path.join(OUT_DATA, name), `${JSON.stringify(value, null, 1)}\n`);

const meta = (extra) => ({ schemaVersion: 1, extractedFromCommit: COMMIT, ...extra });

function statsOf(cards) {
  const grid = {};
  for (const c of CATEGORY_IDS) { grid[c] = { green: 0, yellow: 0, orange: 0, red: 0, total: 0 }; }
  for (const q of cards) { grid[q.category][q.difficulty]++; grid[q.category].total++; }
  const types = { open: 0, true_false: 0, mcq: 0 };
  for (const q of cards) types[q.type]++;
  const translations = {};
  for (const lang of ['fr', 'es']) {
    translations[lang] = { reviewed: 0, machine: 0, stale: 0, missing: 0 };
    for (const q of cards) translations[lang][q.translationStatus[lang]]++;
  }
  return { total: cards.length, grid, types, translations };
}

const fullStats = statsOf(full.cards);
const sampleStats = statsOf(sample.cards);

writeJson('questions.json', meta({ bank: 'full', stats: fullStats, questions: full.cards }));
writeJson('questions-demo.json', meta({ bank: 'demo', stats: sampleStats, questions: sample.cards }));

writeJson('game-config.json', meta({
  disciplines: CATEGORY_IDS.map((id) => {
    const c = CATEGORIES[id];
    return { id, label: c.label, short: c.short, icon: c.icon, color: c.color,
      label_fr: I18N.DICT.fr[c.label] || c.label, label_es: I18N.DICT.es[c.label] || c.label };
  }),
  difficulties: DIFFICULTY_IDS.map((id) => {
    const d = DIFFICULTIES[id];
    return { id, label: d.label, points: d.points, spokenPassBar: d.pass, color: d.color };
  }),
  dice: { category: DIE_CATEGORY, difficulty: DIE_DIFFICULTY },
  // « One each » est supprimé de la refonte (décision D2).
  challenges: CHALLENGES.filter((c) => c.id !== 'ch-one-each'),
  soloTargets: SOLO_CHALLENGES,
  defaultRules: DEFAULT_RULES,
  presets: {
    relaxed: { monkeys: 3, escapes: 4, streakLimit: 3, stealOnMiss: true, timerSeconds: 0 },
    standard: { monkeys: 2, escapes: 3, streakLimit: 3, stealOnMiss: true, timerSeconds: 0 },
    competitive: { monkeys: 1, escapes: 1, streakLimit: 3, stealOnMiss: true, timerSeconds: 60 },
  },
  ruleBounds: { monkeys: [0, 9], escapes: [0, 9], streakLimit: [1, 9], timerSeconds: [0, 30, 60, 90] },
  voice: VOICE,
  players: { min: 1, max: MAX_PLAYERS, nameMaxLength: 18, colors: PLAYER_COLORS },
}));

const outcomeRows = [];
for (const c of CATEGORY_IDS) {
  for (const d of DIFFICULTY_IDS) {
    const en = Outcomes.STATEMENTS[c][d];
    outcomeRows.push({ category: c, difficulty: d, band: Outcomes.BANDS[d].verb, level: Outcomes.BANDS[d].level,
      en, fr: I18N.DICT.fr[en] || null, es: I18N.DICT.es[en] || null });
  }
}
writeJson('learning-outcomes.json', meta({
  preamble: { en: get("Outcomes.preamble()"), fr: I18N.DICT.fr[get('Outcomes.preamble()')] || null, es: I18N.DICT.es[get('Outcomes.preamble()')] || null },
  bands: Outcomes.BANDS,
  outcomes: outcomeRows,
}));

const keys = Array.from(new Set([...Object.keys(I18N.DICT.fr), ...Object.keys(I18N.DICT.es)])).sort();
writeJson('ui-strings.json', meta({
  note: "Dictionnaire d'interface actuel : la clé est le texte anglais, {x} est une variable.",
  count: keys.length,
  strings: Object.fromEntries(keys.map((k) => [k, { fr: I18N.DICT.fr[k] ?? null, es: I18N.DICT.es[k] ?? null }])),
}));

/* --- Markdown : le catalogue ----------------------------------------- */
const md = (s) => String(s == null ? '' : s).replace(/\s*\n\s*/g, ' ').trim();

function renderLocale(lang, L, status) {
  const tag = lang.toUpperCase();
  const note = status && status !== 'reviewed' ? ` _(${{ machine: 'traduction machine', stale: 'périmée : le jeu affiche l’anglais', missing: 'absente' }[status]})_` : '';
  if (!L) return `- **${tag}**${note}`;
  const out = [`- **${tag}**${note} — ${md(L.prompt)}`];
  if (L.choices) {
    out.push(`  - Options : ${L.choices.map((c, i) => {
      const lab = `${LETTERS[i]}. ${md(c)}`;
      return i === L.correctIndex ? `**${lab} ✓**` : lab;
    }).join(' · ')}`);
  }
  out.push(`  - Réponse : ${md(L.answer)}`);
  if (L.explanation) out.push(`  - Explication : ${md(L.explanation)}`);
  if (L.accept) out.push(`  - Accepté à l’oral : ${md(L.accept)}`);
  return out.join('\n');
}

function renderCard(c) {
  const d = DIFFICULTIES[c.difficulty];
  const head = `### ${c.id} · ${DIFF_DOT[c.difficulty]} ${d.label} (${d.points} pt${d.points > 1 ? 's' : ''}) · ${TYPE_LABEL[c.type]}`;
  const bits = [head, ''];
  if (c.image) bits.push(`Image : \`${c.image}\``, '');
  if (c.correction) bits.push(`_Corrigée en jeu (${c.correction.fields.join(', ')}), énoncé d’origine : « ${md(c.correction.originalQuestion)} »_`, '');
  bits.push(renderLocale('en', c.locales.en));
  bits.push(renderLocale('fr', c.locales.fr, c.translationStatus.fr));
  bits.push(renderLocale('es', c.locales.es, c.translationStatus.es));
  const flags = c.flags.filter((f) => f !== 'qcm_reponse_deduite');
  if (flags.length) bits.push('', `À traiter : ${flags.map((f) => `\`${f}\``).join(', ')}`);
  bits.push('');
  return bits.join('\n');
}

function statsTable(stats) {
  const rows = CATEGORY_IDS.map((c) => {
    const g = stats.grid[c];
    return `| ${CATEGORIES[c].label} | ${g.green} | ${g.yellow} | ${g.orange} | ${g.red} | ${g.total} |`;
  });
  const tot = (d) => CATEGORY_IDS.reduce((n, c) => n + stats.grid[c][d], 0);
  return ['| Discipline | 🟢 Easy | 🟡 Medium | 🟠 Hard | 🔴 Very Hard | Total |', '|---|---:|---:|---:|---:|---:|', ...rows,
    `| **Total** | **${tot('green')}** | **${tot('yellow')}** | **${tot('orange')}** | **${tot('red')}** | **${stats.total}** |`].join('\n');
}

for (const cat of CATEGORY_IDS) {
  const cards = full.cards.filter((c) => c.category === cat);
  const label = CATEGORIES[cat].label;
  const body = [`# Annexe B — Questions : ${label}`, '',
    `${cards.length} cartes. Généré depuis le commit \`${COMMIT}\` par \`docs/spec/generate-annexes.cjs\` ; ne pas éditer à la main.`, ''];
  for (const d of DIFFICULTY_IDS) {
    const pile = cards.filter((c) => c.difficulty === d);
    body.push(`## ${DIFF_DOT[d]} ${DIFFICULTIES[d].label} — ${pile.length} cartes`, '');
    pile.forEach((c) => body.push(renderCard(c)));
  }
  fs.writeFileSync(path.join(OUT_MD, `B-questions-${cat}.md`), body.join('\n'));
}

{
  const body = ['# Annexe C — Questions de la démo', '',
    `${sample.cards.length} cartes publiques, jouables sans compte. Commit \`${COMMIT}\` ; ne pas éditer à la main.`, ''];
  for (const cat of CATEGORY_IDS) {
    body.push(`## ${CATEGORIES[cat].label}`, '');
    sample.cards.filter((c) => c.category === cat).forEach((c) => body.push(renderCard(c)));
  }
  fs.writeFileSync(path.join(OUT_MD, 'C-questions-demo.md'), body.join('\n'));
}

/* --- Markdown : résultats d'apprentissage ---------------------------- */
{
  const body = ['# Annexe D — Les 28 résultats d’apprentissage', '',
    `Commit \`${COMMIT}\` ; ne pas éditer à la main.`, '',
    `**Préambule (EN)** — ${get('Outcomes.preamble()')}`, '',
    `**Préambule (FR)** — ${I18N.DICT.fr[get('Outcomes.preamble()')] || '—'}`, '',
    `**Préambule (ES)** — ${I18N.DICT.es[get('Outcomes.preamble()')] || '—'}`, ''];
  for (const c of CATEGORY_IDS) {
    body.push(`## ${CATEGORIES[c].icon} ${CATEGORIES[c].label}`, '');
    for (const r of outcomeRows.filter((x) => x.category === c)) {
      body.push(`### ${DIFF_DOT[r.difficulty]} ${r.band} (${r.level})`, '', `- **EN** — ${r.en}`, `- **FR** — ${r.fr || '_(non traduit)_'}`, `- **ES** — ${r.es || '_(non traduit)_'}`, '');
    }
  }
  fs.writeFileSync(path.join(OUT_MD, 'D-resultats-apprentissage.md'), body.join('\n'));
}

/* --- Markdown : qualité des données ---------------------------------- */
{
  const withFlag = (re, cards = full.cards) => cards.filter((c) => c.flags.some((f) => re.test(f)));
  const list = (cards, fn) => (cards.length ? cards.map(fn).join('\n') : '_Aucune._');
  const q = (c) => `- \`${c.id}\` — ${md(c.locales.en.sourceText)}`;
  const mcq = (c) => {
    const L = c.locales.en;
    return `- \`${c.id}\` — ${md(L.prompt)}\n  - Options : ${L.choices.map((o, i) => (i === L.correctIndex ? `**${LETTERS[i]}. ${md(o)} ✓**` : `${LETTERS[i]}. ${md(o)}`)).join(' · ')}\n  - Réponse de la carte : ${md(L.answer)}`;
  };

  const langDiff = withFlag(/_(fr|es)_differe$/);
  const priority = withFlag(/qcm_reponse_a_verifier_en_priorite/);
  const corrected = full.cards.filter((c) => c.correction);
  const bySection = [
    `# Annexe E — Qualité des données de la banque`, '',
    `Commit \`${COMMIT}\`. Rapport calculé, à relire par un·e vétérinaire avant l’import dans la nouvelle application.`, '',
    '## Résumé', '',
    `| Contrôle | Cartes |`, `|---|---:|`,
    `| Banque après corrections | ${full.cards.length} |`,
    `| Corrections appliquées | ${full.applied.length} |`,
    `| Corrections ignorées (énoncé d’origine changé) | ${full.stale.length} |`,
    `| Cartes retirées | ${full.retired.length} |`,
    `| Ouvertes / Vrai-Faux / QCM (EN) | ${fullStats.types.open} / ${fullStats.types.true_false} / ${fullStats.types.mcq} |`,
    `| Traductions FR relues / machine / périmées / absentes | ${Object.values(fullStats.translations.fr).join(' / ')} |`,
    `| Traductions ES relues / machine / périmées / absentes | ${Object.values(fullStats.translations.es).join(' / ')} |`,
    `| Type ou bonne réponse différent selon la langue | ${langDiff.length} |`,
    `| QCM : bonne réponse à vérifier en priorité | ${priority.length} |`,
    `| Plusieurs « ? » non lus comme des options | ${withFlag(/plusieurs_questions/).length} |`,
    `| « True or false » sans verdict dans la réponse | ${withFlag(/vrai_faux_sans_verdict/).length} |`,
    `| Doublons d’énoncé | ${withFlag(/^doublon/).length} |`,
    `| Réponse absente | ${withFlag(/sans_reponse/).length} |`,
    `| Réponse très courte (normal si c’est un chiffre, à vérifier sinon) | ${withFlag(/reponse_tres_courte/).length} |`,
    `| Question très courte | ${withFlag(/question_tres_courte/).length} |`,
    `| Barrées dans Notion (~~) mais toujours distribuées | ${withFlag(/barree_dans_notion/).length} |`,
    `| Autre balisage résiduel | ${withFlag(/balisage/).length} |`,
    '',
    '## Le type ou la bonne réponse change selon la langue', '',
    'Le jeu relit les options à partir du texte de chaque langue. Ces cartes n’ont donc pas la même mécanique, ou pas la même bonne réponse, en anglais et en traduction.', '',
    list(langDiff, (c) => `- \`${c.id}\` (${c.flags.filter((f) => /_(fr|es)_differe$/.test(f)).join(', ')}) — ${md(c.locales.en.sourceText)}`), '',
    '## QCM dont la bonne réponse est à vérifier en priorité', '',
    'La banque n’a pas de colonne « bonne réponse » : le moteur la déduit en comparant la réponse rédigée aux options. Ici, le texte de la réponse ne contient pas exactement une seule option, donc la déduction est la plus fragile.', '',
    list(priority, mcq), '',
    '## Cartes avec plusieurs « ? » jouées comme des questions ouvertes', '',
    list(withFlag(/plusieurs_questions/), q), '',
    '## « True or false » sans verdict', '',
    list(withFlag(/vrai_faux_sans_verdict/), (c) => `${q(c)}\n  - Réponse : ${md(c.locales.en.answer)}`), '',
    '## Doublons', '', list(withFlag(/^doublon/), (c) => `${q(c)} (${c.flags.find((f) => /^doublon/.test(f))})`), '',
    '## Réponses absentes ou très courtes, questions très courtes', '',
    list(withFlag(/reponse_tres_courte|sans_reponse|question_tres_courte/), (c) => `${q(c)}\n  - Réponse : ${md(c.locales.en.answer)}`), '',
    '## Cartes barrées dans Notion', '',
    'L’énoncé est encadré de `~~` : la carte a été barrée dans Notion, mais l’extraction l’a gardée, le jeu la distribue et affiche les `~~` tels quels. À trancher pour chacune : retirer la carte, ou la garder sans le barré.', '',
    list(withFlag(/barree_dans_notion/), q), '',
    '## Autre balisage résiduel', '', list(withFlag(/balisage/), q), '',
    '## Traductions périmées', '',
    'L’anglais a changé depuis la traduction (le plus souvent via une correction). Le jeu sert alors la carte en anglais, même en français ou en espagnol.', '',
    `FR : ${full.cards.filter((c) => c.translationStatus.fr === 'stale').map((c) => `\`${c.id}\``).join(', ') || 'aucune'}`, '',
    `ES : ${full.cards.filter((c) => c.translationStatus.es === 'stale').map((c) => `\`${c.id}\``).join(', ') || 'aucune'}`, '',
    '## Corrections appliquées', '',
    list(corrected, (c) => `- \`${c.id}\` — ${c.correction.fields.join(', ')} (${c.correction.editedAt.slice(0, 10)})`), '',
    '## Corrections ignorées', '', full.stale.map((id) => `- \`${id}\``).join('\n') || '_Aucune._', '',
  ];
  fs.writeFileSync(path.join(OUT_MD, 'E-qualite-donnees.md'), bySection.join('\n'));
}

/* --- le résumé que la spec cite --------------------------------------- */
const summary = {
  commit: COMMIT,
  full: { ...fullStats, applied: full.applied.length, stale: full.stale, retired: full.retired },
  sample: sampleStats,
  checks: {
    langDiff: full.cards.filter((c) => c.flags.some((f) => /_(fr|es)_differe$/.test(f))).length,
    mcqPriority: full.cards.filter((c) => c.flags.includes('qcm_reponse_a_verifier_en_priorite')).length,
    multiQ: full.cards.filter((c) => c.flags.includes('plusieurs_questions_ou_options_non_lues')).length,
    tfNoVerdict: full.cards.filter((c) => c.flags.includes('vrai_faux_sans_verdict')).length,
    dupes: full.cards.filter((c) => c.flags.some((f) => /^doublon/.test(f))).length,
    noAnswer: full.cards.filter((c) => c.flags.includes('sans_reponse')).length,
    veryShortAnswer: full.cards.filter((c) => c.flags.includes('reponse_tres_courte')).length,
    struckThrough: full.cards.filter((c) => c.flags.includes('barree_dans_notion')).length,
    shortQ: full.cards.filter((c) => c.flags.includes('question_tres_courte')).length,
    markup: full.cards.filter((c) => c.flags.includes('balisage_residuel')).length,
  },
  uiStrings: keys.length,
  outcomesUntranslated: outcomeRows.filter((r) => !r.fr || !r.es).length,
};
writeJson('_summary.json', summary);
console.log(JSON.stringify(summary, null, 1));
