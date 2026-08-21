/* ============================================================
   THE VET ROUNDS — game configuration
   Change colours, dice faces and challenges here.
   ============================================================ */

const CATEGORIES = {
  cardio:    { id: 'cardio',    label: 'Cardiology',         short: 'Cardio',    icon: '❤️', color: '#ff4d5e', glow: '255,77,94'   },
  neuro:     { id: 'neuro',     label: 'Neurology',          short: 'Neuro',     icon: '🧠', color: '#37d67a', glow: '55,214,122'  },
  infect:    { id: 'infect',    label: 'Infectious Disease', short: 'Infect',    icon: '🦠', color: '#ff9330', glow: '255,147,48'  },
  git:       { id: 'git',       label: 'Gastro-Intestinal',  short: 'GIT',       icon: '🍽️', color: '#ffd23f', glow: '255,210,63'  },
  nephro:    { id: 'nephro',    label: 'Nephrology',         short: 'Nephro',    icon: '🫘', color: '#4d8dff', glow: '77,141,255'  },
  endo:      { id: 'endo',      label: 'Endocrinology',      short: 'Endo',      icon: '🦋', color: '#b06cff', glow: '176,108,255' },
  emergency: { id: 'emergency', label: 'Emergency',          short: 'ER',        icon: '🚑', color: '#00d9d0', glow: '0,217,208'   },
};

const CATEGORY_IDS = Object.keys(CATEGORIES);

/* `points` is what a card of that colour is worth toward a challenge goal.
   The scale is deliberately linear against a success rate that is not: an
   orange answered 45% of the time pays 3, a green answered 85% of the time
   pays 1, and the expected value per roll comes out nearly flat (0.85 / 1.30 /
   1.35 / 1.20). So there is no difficulty that is simply correct to pick —
   it depends on the player, the discipline and who is waiting to steal. */
/* `pass` is how much of the answer you have to actually say when the
   table is playing out loud — see js/judge.js. It tightens as the card
   gets easier, which sounds backwards and is not: an easy answer is one
   or two words and you either know them or you don't, while a very hard
   one is a paragraph nobody recites, so hitting the substance of it is
   the most that can fairly be asked. */
const DIFFICULTIES = {
  green:  { id: 'green',  label: 'Easy',      points: 1, pass: 0.90, color: '#37d67a', glow: '55,214,122'  },
  yellow: { id: 'yellow', label: 'Medium',    points: 2, pass: 0.80, color: '#ffd23f', glow: '255,210,63'  },
  orange: { id: 'orange', label: 'Hard',      points: 3, pass: 0.70, color: '#ff9330', glow: '255,147,48'  },
  red:    { id: 'red',    label: 'Very Hard', points: 4, pass: 0.60, color: '#ff4d5e', glow: '255,77,94'   },
};

const DIFFICULTY_IDS = Object.keys(DIFFICULTIES);

/* --- The two dice --------------------------------------------------- */
// N-1 Category die: 10 faces -> 7 categories + 3 "choose"
const DIE_CATEGORY = [
  'cardio', 'neuro', 'infect', 'git', 'nephro', 'endo', 'emergency',
  'choose', 'choose', 'choose',
];

// N-2 Difficulty die: 6 faces -> 4 colours + 2 "choose"
const DIE_DIFFICULTY = [
  'green', 'yellow', 'orange', 'red', 'choose', 'choose',
];

/* --- Challenges ------------------------------------------------------
   A challenge is a list of {category, points}. Bank that many points in
   each discipline to win. A card pays its colour: 🟢1 🟡2 🟠3 🔴4, and
   overshooting a goal is free — a 🔴 answered when you need 1 finishes it.

   `est` is the measured average number of QUESTIONS a 4-player game takes
   to finish this challenge — not minutes. Re-measure with
   `node tools/simulate.js` after editing a goal; the script's assumptions
   are listed at the top of it, and its success rates are the knob to turn
   if your table runs faster or slower than the numbers here.

   Game length is driven by the LARGEST single category target, not the
   point total: 11 points of one discipline costs far more than 2 points
   in each of five, because the dice only land on any given category about
   1 roll in 2.5 (counting the Choose faces). Depth is expensive — though
   less so than it was under card counts, since a 🔴 banks four at once.
--------------------------------------------------------------------- */
const CHALLENGES = [
  // ---- SHORT (~30-45 min) ----
  { id: 'ch-short-1', tier: 'short', name: 'Triage', est: 21,
    blurb: 'A little of everything that walks through the door.',
    goal: [ { category: 'emergency', points: 2 }, { category: 'cardio', points: 2 }, { category: 'neuro', points: 2 },
            { category: 'nephro', points: 2 }, { category: 'git', points: 2 } ] },
  { id: 'ch-short-2', tier: 'short', name: 'First Opinion', est: 22,
    blurb: 'Bread and butter general practice, with a cardiac twist.',
    goal: [ { category: 'cardio', points: 3 }, { category: 'git', points: 2 }, { category: 'endo', points: 2 },
            { category: 'infect', points: 2 }, { category: 'emergency', points: 2 } ] },
  { id: 'ch-short-3', tier: 'short', name: 'Ward Round', est: 31,
    blurb: 'Every discipline, none of them deeply.',
    goal: [ { category: 'cardio', points: 2 }, { category: 'neuro', points: 2 }, { category: 'infect', points: 2 },
            { category: 'git', points: 2 }, { category: 'nephro', points: 2 }, { category: 'endo', points: 2 },
            { category: 'emergency', points: 2 } ] },

  // ---- STANDARD (~45 min - 1.5 h) ----
  { id: 'ch-std-1', tier: 'standard', name: 'The Internist', est: 34,
    blurb: 'Master the slow burners.',
    goal: [ { category: 'endo', points: 4 }, { category: 'nephro', points: 4 },
            { category: 'git', points: 4 }, { category: 'infect', points: 4 } ] },
  { id: 'ch-std-2', tier: 'standard', name: 'The Critical Care Resident', est: 34,
    blurb: 'Everything is on fire and you are holding the extinguisher.',
    goal: [ { category: 'emergency', points: 6 }, { category: 'cardio', points: 4 },
            { category: 'nephro', points: 4 }, { category: 'neuro', points: 3 } ] },
  { id: 'ch-std-3', tier: 'standard', name: 'Ward Cover', est: 63,
    blurb: 'Four points in every discipline. The whole hospital is yours tonight.',
    goal: [ { category: 'cardio', points: 4 }, { category: 'neuro', points: 4 }, { category: 'infect', points: 4 },
            { category: 'git', points: 4 }, { category: 'nephro', points: 4 }, { category: 'endo', points: 4 },
            { category: 'emergency', points: 4 } ] },

  // ---- MARATHON (2 h+) ----
  { id: 'ch-long-1', tier: 'marathon', name: 'The Diplomate', est: 90,
    blurb: 'Six points in every discipline. No shortcuts.',
    goal: [ { category: 'cardio', points: 6 }, { category: 'neuro', points: 6 }, { category: 'infect', points: 6 },
            { category: 'git', points: 6 }, { category: 'nephro', points: 6 }, { category: 'endo', points: 6 },
            { category: 'emergency', points: 6 } ] },
  { id: 'ch-long-2', tier: 'marathon', name: 'The Referral Clinician', est: 67,
    blurb: 'Cardiology and neurology to the hilt, with infectious disease on top. The original.',
    goal: [ { category: 'cardio', points: 11 }, { category: 'neuro', points: 11 }, { category: 'infect', points: 6 } ] },

  // ---- "ONE EACH" ----
  // Dealt to every player by challengeMode, never picked from the list — its
  // tier is deliberately not one of the three, so it stays out of the picker.
  // Same goal as Ward Round, hence the same measured estimate.
  { id: 'ch-one-each', tier: 'one-each', name: 'One of Each', est: 31,
    blurb: 'Two points in every discipline. The whole table, same finish line.',
    goal: CATEGORY_IDS.map((id) => ({ category: id, points: 2 })) },
];

const ONE_EACH_ID = 'ch-one-each';

/* --- One discipline --------------------------------------------------
   With `challengeMode: 'one-cat'` the table spends the whole game inside a
   single discipline: the category die stays in the box and only the
   difficulty die is thrown. The challenge is still a point target and a
   card is still worth its colour — 🟢1 🟡2 🟠3 🔴4 — except every point is
   owed to the one discipline picked at setup.

   These carry `points` rather than a `goal` because the discipline is not
   known until kick-off; Game.start() fills it in through soloChallenge().

   A point costs far fewer questions here than in a spread challenge —
   nothing is ever drawn off-target and no roll is wasted — so the targets
   are correspondingly bigger for the same evening. `est` is measured the
   same way as the challenges above, with `node tools/simulate.js --solo`.
--------------------------------------------------------------------- */
const SOLO_CHALLENGES = [
  { id: 'solo-short', tier: 'short', name: 'Rotation', points: 16, est: 20,
    blurb: 'A stint on one service. Long enough to find the gaps.' },
  { id: 'solo-standard', tier: 'standard', name: 'The Deep Dive', points: 24, est: 33,
    blurb: 'One discipline, properly. The easy points will not carry you.' },
  { id: 'solo-marathon', tier: 'marathon', name: 'The Specialist', points: 44, est: 70,
    blurb: 'Board-certified depth in a single subject. Bring coffee.' },
];

/** The challenge a one-discipline game actually plays: a target from the
    list above, aimed at the discipline the table chose. Same shape as any
    other challenge, so nothing downstream has to know the difference. */
function soloChallenge(targetId, category) {
  const t = SOLO_CHALLENGES.find((x) => x.id === targetId) || SOLO_CHALLENGES[0];
  return { ...t, solo: true, goal: [{ category, points: t.points }] };
}

/* --- Saying it out loud ----------------------------------------------
   With `voiceAnswers` on, the player answers into the microphone and the
   game scores what it heard against the card, rather than the table
   deciding. Clear the bar for the card's colour and it books the card
   itself; miss it twice and the card goes up for grabs as any other miss
   does. The scoring is js/judge.js and the bars are `pass` above —
   `node tools/judge-test.js` measures both against the whole bank.
--------------------------------------------------------------------- */
const VOICE = {
  tries: 2,            // shots at an open card before it counts as missed
  /* A card whose answer is a pick — true or false, or one option out of a
     list — is one shot. A second try there is not a more precise answer,
     it is the other option, and on a true/false that is a coin the player
     cannot lose: two tries at two options is the answer every time. */
  closedTries: 1,
  nearBand: 0.22,      // this far under the bar is "right track", not "wrong"
  autoJudgeDelay: 1500,   // ms the verdict stays up before it books a right answer
  autoMissDelay: 2600,    // ms before a second miss hands the card to the table
  // What the recogniser listens for. 'auto' follows the card's own language.
  languages: [
    { id: 'auto', label: 'Match the card', tag: '🌍' },
    { id: 'en',   label: 'English',        tag: '🇬🇧', speech: 'en-GB' },
    { id: 'fr',   label: 'Français',       tag: '🇫🇷', speech: 'fr-FR' },
    { id: 'es',   label: 'Español',        tag: '🇪🇸', speech: 'es-ES' },
  ],
};

/* --- Default house rules -------------------------------------------- */
const DEFAULT_RULES = {
  monkeys: 2,          // hints from a friend
  escapes: 3,          // re-rolls
  timerSeconds: 0,     // 0 = no timer
  stealOnMiss: true,   // a missed question goes up for grabs to the rest of the table
  streakLimit: 3,      // answer right and you go again — but never more than this many in a row
  // 'same'     = the table picks one challenge
  // 'one-each' = everyone banks 2 points in every discipline
  // 'one-cat'  = one discipline all game, difficulty die only
  challengeMode: 'same',
  soloCategory: CATEGORY_IDS[0], // which discipline, when challengeMode is 'one-cat'
  voiceAnswers: false, // say the answer out loud and let the game score it
  voiceLang: 'auto',   // which language the microphone listens in
};

const PLAYER_COLORS = [
  '#ff4d5e', '#37d67a', '#ff9330', '#ffd23f', '#4d8dff', '#b06cff', '#00d9d0',
  '#ff6fb5', '#8de04a', '#ff8a5c', '#5ce1e6', '#c792ea', '#f7b267', '#7bdff2', '#e56399',
];

const MAX_PLAYERS = 15;

/* ============================================================
   PALETTE AND THEME

   Every colour above was picked to glow on a near-black page. On the
   light theme the same hues have to sit on white, where a neon yellow
   is simply invisible — so each one has an ink counterpart of the same
   hue, darkened until it reads as text. ink() is what the renderers
   call; it is the identity on the dark theme.
   ============================================================ */
const INK_LIGHT = {
  '#ff4d5e': '#c8213a', '#37d67a': '#12924c', '#ff9330': '#a1560d',
  '#ffd23f': '#8a5a00', '#4d8dff': '#2b5fd0', '#b06cff': '#6d34d6',
  '#00d9d0': '#06786f', '#ff6fb5': '#c02a76', '#8de04a': '#4a8f16',
  '#ff8a5c': '#b8501f', '#5ce1e6': '#0b7f88', '#c792ea': '#7a3fb0',
  '#f7b267': '#96601a', '#7bdff2': '#12707f', '#e56399': '#b03060',
};

/** The colour to actually paint with, for the theme in force. */
function ink(hex) {
  if (typeof THEME === 'undefined' || THEME.get() !== 'light') return hex;
  return INK_LIGHT[String(hex).toLowerCase()] || hex;
}
