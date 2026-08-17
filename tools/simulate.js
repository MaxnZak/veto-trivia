#!/usr/bin/env node
/* ============================================================
   CHALLENGE LENGTH SIMULATOR

     node tools/simulate.js            # measure every challenge
     node tools/simulate.js --compare  # new point goals vs the old card goals
     node tools/simulate.js --sweep    # what multiplier of the old card
                                       # counts preserves each game's length
     node tools/simulate.js --solo     # the one-discipline targets, plus a
                                       # sweep of point targets to pick from
     node tools/simulate.js --players 6 --games 4000

   Prints the average number of questions a game takes, which is the
   `est` value on each challenge card in js/config.js. Re-run after
   editing a goal and paste the new numbers back in.

   What it models: both dice including the Choose faces, the difficulty
   the player picks when they get a choice, per-difficulty success rates,
   steal-on-a-miss, the streak limit, escapes spent on a useless roll,
   monkeys spent on a question the player would probably miss, and the
   free question the helper then earns.

   What it does not: a table that argues, reads the explanation out loud,
   or stops for coffee. It counts questions, not minutes.
   ============================================================ */

const fs = require('fs');
const path = require('path');

/* --- load js/config.js without a browser ---------------------------- */
const configSrc = fs.readFileSync(path.join(__dirname, '..', 'js', 'config.js'), 'utf8');
const CFG = new Function(`${configSrc}
  return { CATEGORY_IDS, DIFFICULTIES, DIFFICULTY_IDS, DIE_CATEGORY, DIE_DIFFICULTY,
           CHALLENGES, SOLO_CHALLENGES, DEFAULT_RULES };`)();

const { CATEGORY_IDS, DIFFICULTIES, DIE_CATEGORY, DIE_DIFFICULTY,
        CHALLENGES, SOLO_CHALLENGES, DEFAULT_RULES } = CFG;

/* --- assumptions ----------------------------------------------------
   Success rate per difficulty for a table that knows its stuff. These
   drive everything; they are the honest guess in the model. The mix they
   produce lands near 60-65% overall, which is what the original card-count
   estimates were measured at.
------------------------------------------------------------------- */
const SUCCESS = { green: 0.85, yellow: 0.65, orange: 0.45, red: 0.30 };

/** A monkey's hint is worth this much added success, and is spent on a
    question the player is more likely to miss than to get. */
const MONKEY_BOOST = 0.25;
const MONKEY_FLOOR = 0.55;   // don't waste a monkey on a question you'd get anyway

/** How often the Choose face is played optimally. Real players sometimes
    take the discipline they like rather than the one they need. */
const PLAYS_OPTIMALLY = 0.7;

/* The card goals as they were before the point system, kept here purely
   so --compare can show that the new targets preserve each tier's length. */
const OLD_GOALS = {
  'ch-short-1': { emergency: 1, cardio: 1, neuro: 1, nephro: 1, git: 1 },
  'ch-short-2': { cardio: 2, git: 1, endo: 1, infect: 1, emergency: 1 },
  'ch-short-3': { cardio: 1, neuro: 1, infect: 1, git: 1, nephro: 1, endo: 1, emergency: 1 },
  'ch-std-1':   { endo: 2, nephro: 2, git: 2, infect: 2 },
  'ch-std-2':   { emergency: 3, cardio: 2, nephro: 2, neuro: 1 },
  'ch-std-3':   { cardio: 2, neuro: 2, infect: 2, git: 2, nephro: 2, endo: 2, emergency: 2 },
  'ch-long-1':  { cardio: 3, neuro: 3, infect: 3, git: 3, nephro: 3, endo: 3, emergency: 3 },
  'ch-long-2':  { cardio: 5, neuro: 5, infect: 3 },
  'ch-one-each': Object.fromEntries(CATEGORY_IDS.map((c) => [c, 1])),
};

const pick = (a) => a[Math.floor(Math.random() * a.length)];

/* --- the player's two decisions -------------------------------------
   Both come from the same rule: take the option with the best expected
   value. In points mode a card is worth its colour, so that resolves to
   "orange, unless a cheaper one finishes the goal". In cards mode every
   card is worth 1, so it resolves to "always green" — which is exactly
   the flaw the point system was built to fix.
------------------------------------------------------------------- */
function valueOf(diff, mode) {
  return mode === 'points' ? DIFFICULTIES[diff].points : 1;
}

function bestDifficulty(need, mode) {
  let best = null, bestEV = -1;
  for (const d of Object.keys(SUCCESS)) {
    const ev = SUCCESS[d] * Math.min(valueOf(d, mode), need);
    if (ev > bestEV) { bestEV = ev; best = d; }
  }
  return best;
}

/** The discipline a player takes on a Choose face: usually the unfinished
    one they are furthest from, sometimes just one they still need. */
function chosenCategory(p, goal) {
  const open = Object.keys(goal).filter((c) => (p.banked[c] || 0) < goal[c]);
  if (!open.length) return pick(Object.keys(goal));
  if (Math.random() > PLAYS_OPTIMALLY) return pick(open);
  return open.reduce((a, b) =>
    (goal[b] - (p.banked[b] || 0)) > (goal[a] - (p.banked[a] || 0)) ? b : a);
}

const remainingIn = (p, goal, cat) => Math.max(0, goal[cat] - (p.banked[cat] || 0));
const isDone = (p, goal) => Object.keys(goal).every((c) => (p.banked[c] || 0) >= goal[c]);

function bank(p, goal, cat, diff, mode) {
  if (!(cat in goal)) return;              // off-target card: nothing to bank
  p.banked[cat] = (p.banked[cat] || 0) + valueOf(diff, mode);
}

/* --- one game --------------------------------------------------------
   `solo` is the one-discipline game: the category die stays in the box,
   so every question is on target and no roll is ever wasted. Escapes go
   unspent there — the only thing an escape could buy is a different
   colour, and overshooting a goal is free, so there is never a roll that
   cannot pay. That makes these estimates a touch pessimistic, which is
   the right way round for a number printed on a card.
------------------------------------------------------------------- */
function playGame(goal, mode, nPlayers, rules, solo) {
  const players = Array.from({ length: nPlayers }, () => ({
    banked: {}, escapes: rules.escapes, monkeys: rules.monkeys,
  }));

  let questions = 0, seat = 0, streak = 1, bonusFor = null;
  const CAP = 4000;                         // safety net, never reached in practice

  while (questions < CAP) {
    // A monkey that landed buys its helper a free question, picked freely.
    const isBonus = bonusFor !== null;
    const p = isBonus ? players[bonusFor] : players[seat];

    /* --- the dice, with one escape spent on a roll that cannot pay --- */
    let cat;
    if (solo) {
      cat = Object.keys(goal)[0];                       // the only discipline in play
    } else if (isBonus) {
      cat = chosenCategory(p, goal);                    // no dice on a bonus turn
    } else {
      const roll = () => {
        const face = pick(DIE_CATEGORY);
        return face === 'choose' ? chosenCategory(p, goal) : face;
      };
      cat = roll();
      if ((!(cat in goal) || remainingIn(p, goal, cat) === 0) && p.escapes > 0) {
        p.escapes--;                                    // re-roll, no question drawn
        cat = roll();
      }
    }

    const need = remainingIn(p, goal, cat) || 1;
    const dFace = isBonus ? 'choose' : pick(DIE_DIFFICULTY);
    const diff = dFace === 'choose' ? bestDifficulty(need, mode) : dFace;

    /* --- a monkey, on a question they would probably miss --- */
    let rate = SUCCESS[diff];
    let helper = null;
    if (!isBonus && p.monkeys > 0 && nPlayers > 1 && rate < MONKEY_FLOOR) {
      p.monkeys--;
      rate = Math.min(0.9, rate + MONKEY_BOOST);
      helper = pick(players.filter((x) => x !== p));
    }

    /* --- the question --- */
    questions++;
    bonusFor = null;
    if (Math.random() < rate) {
      bank(p, goal, cat, diff, mode);
      if (isDone(p, goal)) return questions;
      // The helper earned their free question — it does not chain into another.
      if (helper && !isBonus) bonusFor = players.indexOf(helper);
      // A right answer buys another question, up to the streak limit.
      if (isBonus) { seat = (seat + 1) % nPlayers; streak = 1; }
      else if (!rules.streakLimit || streak >= rules.streakLimit) { seat = (seat + 1) % nPlayers; streak = 1; }
      else streak++;
      continue;
    }

    /* --- missed: up for grabs --- */
    if (rules.stealOnMiss && nPlayers > 1) {
      const others = players.filter((x) => x !== p);
      // Whoever still needs that discipline shouts loudest; otherwise anyone.
      const keen = others.filter((x) => remainingIn(x, goal, cat) > 0);
      const stealer = pick(keen.length ? keen : others);
      if (Math.random() < SUCCESS[diff]) {          // no helps on a steal attempt
        bank(stealer, goal, cat, diff, mode);
        if (isDone(stealer, goal)) return questions;
      }
    }
    if (!isBonus) { seat = (seat + 1) % nPlayers; streak = 1; }
  }
  return questions;
}

/* --- runner ---------------------------------------------------------- */
function measure(goal, mode, nPlayers, games, rules, solo) {
  const runs = [];
  for (let i = 0; i < games; i++) runs.push(playGame(goal, mode, nPlayers, rules, solo));
  runs.sort((a, b) => a - b);
  const mean = runs.reduce((s, n) => s + n, 0) / runs.length;
  return { mean, median: runs[Math.floor(runs.length / 2)], p90: runs[Math.floor(runs.length * 0.9)] };
}

const argv = process.argv.slice(2);
const flag = (name, dflt) => {
  const i = argv.indexOf(`--${name}`);
  return i === -1 ? dflt : Number(argv[i + 1]);
};
const nPlayers = flag('players', 4);
const games = flag('games', 3000);
const compare = argv.includes('--compare');
// --no-steal answers "how much is steal-on-a-miss actually worth?"
const rules = { ...DEFAULT_RULES, stealOnMiss: !argv.includes('--no-steal') };

const goalOf = (ch) => Object.fromEntries(ch.goal.map((g) => [g.category, g.points]));
const pad = (s, n) => String(s).padEnd(n);
const num = (s, n) => String(s).padStart(n);

console.log(`\n${nPlayers} players · ${games} games each · steal ${rules.stealOnMiss ? 'on' : 'off'} · streak limit ${rules.streakLimit}`);
console.log(`success rates: ${Object.entries(SUCCESS).map(([d, v]) => `${d} ${Math.round(v * 100)}%`).join(' · ')}\n`);

/* --- solo: the one-discipline targets, and the point scale behind them --- */
if (argv.includes('--solo')) {
  const cat = CATEGORY_IDS[0];   // any one of them: the model does not care which
  console.log(`${pad('target', 22)}${pad('tier', 11)}${num('pts', 5)}${num('est', 5)}${num('mean', 7)}${num('median', 8)}${num('p90', 6)}`);
  console.log('-'.repeat(64));
  for (const s of SOLO_CHALLENGES) {
    const r = measure({ [cat]: s.points }, 'points', nPlayers, games, rules, true);
    console.log(pad(s.name, 22) + pad(s.tier, 11) + num(s.points, 5) + num(s.est, 5) +
      num(r.mean.toFixed(1), 7) + num(r.median, 8) + num(r.p90, 6));
  }

  console.log(`\npoint scale — what any target costs in questions:`);
  console.log(`${pad('points', 10)}${num('mean', 7)}${num('median', 8)}${num('p90', 6)}`);
  console.log('-'.repeat(31));
  for (const pts of [6, 8, 10, 12, 16, 20, 22, 26, 30, 36, 40, 44, 50]) {
    const r = measure({ [cat]: pts }, 'points', nPlayers, games, rules, true);
    console.log(pad(pts, 10) + num(r.mean.toFixed(1), 7) + num(r.median, 8) + num(r.p90, 6));
  }
  console.log(`\nPaste the mean column into \`est\` in SOLO_CHALLENGES.\n`);
  process.exit(0);
}

/* --- sweep: which multiplier of the old card counts keeps the length? --- */
if (argv.includes('--sweep')) {
  const mults = [1.6, 1.8, 2.0, 2.2, 2.4];
  const scale = (cards, m) => Object.fromEntries(
    Object.entries(cards).map(([c, n]) => [c, Math.max(2, Math.round(n * m))]));

  console.log(`${pad('challenge', 28)}${num('old', 7)}${mults.map((m) => num(`x${m}`, 8)).join('')}`);
  console.log('-'.repeat(28 + 7 + mults.length * 8));
  for (const ch of CHALLENGES) {
    const cards = OLD_GOALS[ch.id];
    if (!cards) continue;
    const base = measure(cards, 'cards', nPlayers, games, rules).mean;
    const cells = mults.map((m) => {
      const mean = measure(scale(cards, m), 'points', nPlayers, games, rules).mean;
      return num(`${mean.toFixed(0)}/${(mean / base).toFixed(2)}`, 8);
    });
    console.log(pad(ch.name, 28) + num(base.toFixed(1), 7) + cells.join(''));
  }
  console.log('\ncell = questions / ratio against the old card goal. Aim for 1.00.\n');
  process.exit(0);
}

const rows = CHALLENGES.map((ch) => {
  const now = measure(goalOf(ch), 'points', nPlayers, games, rules);
  const was = compare && OLD_GOALS[ch.id]
    ? measure(OLD_GOALS[ch.id], 'cards', nPlayers, games, rules) : null;
  return { ch, now, was };
});

console.log(`${pad('challenge', 28)}${pad('tier', 11)}${num('est', 5)}${num('mean', 7)}${num('median', 8)}${num('p90', 6)}${compare ? num('old cards', 11) : ''}`);
console.log('-'.repeat(compare ? 76 : 65));
for (const { ch, now, was } of rows) {
  console.log(
    pad(ch.name, 28) + pad(ch.tier, 11) + num(ch.est, 5) +
    num(now.mean.toFixed(1), 7) + num(now.median, 8) + num(now.p90, 6) +
    (compare ? num(was ? was.mean.toFixed(1) : '—', 11) : '')
  );
}
console.log(`\nPaste the mean column into \`est\` in js/config.js.\n`);
