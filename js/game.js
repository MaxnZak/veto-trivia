/* ============================================================
   GAME ENGINE — all rules live here, no DOM.
   Subscribe with Game.on(fn); every mutation re-emits the state.
   ============================================================ */

const Game = (() => {
  let S = null;                 // the single source of truth
  const listeners = [];

  const emit = () => listeners.forEach((f) => f(S));
  const on = (f) => { listeners.push(f); if (S) f(S); };

  const rollDie = (faces) => faces[Math.floor(Math.random() * faces.length)];
  const uid = (() => { let n = 0; return () => `id${++n}`; })();

  /** A session id has to survive being printed on a record and looked up
      months later, so it is made once at kick-off and never regenerated:
      the day it was played, plus enough randomness that two practices on
      the same morning cannot collide. Deliberately unambiguous to read
      aloud — no O/0, no I/1. */
  function sessionId(at) {
    const d = new Date(at);
    const day = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
    const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let tail = '';
    for (let i = 0; i < 6; i++) tail += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
    return `VT-${day}-${tail}`;
  }

  const article = (word) => `${/^[aeiou]/i.test(word) ? 'an' : 'a'} ${word}`;

  /** "3 pts in Cardiology" — what a won card is worth, for the log. English
      reads this as "{n} pt(s) in {cat}"; other languages get their own
      whole phrase, since "pts in" doesn't translate word-for-word. */
  const cardLabel = (t) => {
    const n = DIFFICULTIES[t.difficulty].points;
    const cat = I18N.t(CATEGORIES[t.category].label);
    return n > 1
      ? I18N.t('{n} pts in {cat}', { n, cat })
      : I18N.t('{n} pt in {cat}', { n, cat });
  };

  function log(text, kind = 'info', playerId = null) {
    S.log.unshift({ text, kind, playerId, t: Date.now() });
    if (S.log.length > 60) S.log.pop();
  }

  /* ---------------- Challenges ---------------- */

  function challengeById(id) {
    // A one-discipline game's challenge is built at kick-off — it names a
    // discipline the list cannot know in advance — so it is looked up from
    // the state rather than from CHALLENGES.
    if (S && S.soloChallenge && S.soloChallenge.id === id) return S.soloChallenge;
    return CHALLENGES.find((c) => c.id === id) || CHALLENGES[3];
  }

  /** The discipline the whole table is locked into, or null in a normal
      game. When it is set the category die never leaves the box: every
      turn is already in that discipline, whoever is holding the dice. */
  function soloCat() {
    return S && S.rules.challengeMode === 'one-cat' ? S.rules.soloCategory : null;
  }

  /** What a card is worth: its difficulty colour, 🟢1 🟡2 🟠3 🔴4. */
  function cardPoints(card) {
    const d = DIFFICULTIES[card.difficulty];
    return d ? d.points : 1;
  }

  /** How many points of each required category a player has banked.
      `have` is capped at the goal — overshooting it is free, never wasted. */
  function progressFor(player) {
    const ch = challengeById(player.challengeId);
    return ch.goal.map((g) => {
      const raw = player.cards
        .filter((c) => c.category === g.category)
        .reduce((s, c) => s + cardPoints(c), 0);
      return { ...g, have: Math.min(raw, g.points), raw, done: raw >= g.points };
    });
  }

  function isComplete(player) {
    return progressFor(player).every((g) => g.done);
  }

  function totalNeeded(player) {
    return challengeById(player.challengeId).goal.reduce((s, g) => s + g.points, 0);
  }

  function totalHave(player) {
    return progressFor(player).reduce((s, g) => s + g.have, 0);
  }

  /* ---------------- Setup ---------------- */

  function start(playerNames, rules, challengeChoice) {
    const R = { ...DEFAULT_RULES, ...rules };
    Bank.buildDecks();

    // One discipline all game: the target is a point total from
    // SOLO_CHALLENGES, pointed at the discipline chosen at setup.
    const solo = R.challengeMode === 'one-cat'
      ? soloChallenge(challengeChoice.id, R.soloCategory) : null;
    const challengeId = solo ? solo.id
      : R.challengeMode === 'one-each' ? ONE_EACH_ID : challengeChoice.id;

    const players = playerNames.map((name, i) => ({
      id: uid(),
      name: name.trim() || `Player ${i + 1}`,
      color: PLAYER_COLORS[i % PLAYER_COLORS.length],
      cards: [],
      monkeys: R.monkeys,
      escapes: R.escapes,
      answered: 0,
      correct: 0,
      // Every question this person actually faced, right or wrong — the
      // raw material of their session record. `cards` only ever holds
      // what they won, and a record that cannot name a miss is a
      // scoreboard, not a piece of learning evidence.
      history: [],
      // 'one-each' hands the whole table the same seven-card goal, and
      // 'one-cat' the same single-discipline target.
      challengeId,
    }));

    const startedAt = Date.now();
    S = {
      phase: 'turn-intro',
      // Stamped once, here, and never touched again — a record whose id
      // or start time could be regenerated is not a record.
      session: {
        id: sessionId(startedAt),
        startedAt,
        endedAt: null,
        challengeId,
      },
      rules: R,
      soloChallenge: solo,
      players,
      turnIndex: 0,
      round: 1,
      turn: null,
      pendingBonus: null,   // helper who earned a free question
      pendingContinue: null, // { playerId, streak } — answered right, goes again
      winner: null,
      log: [],
    };
    log(I18N.t('Game on. Good luck, doctors.'), 'system');
    newTurn();
    return S;
  }

  /* ---------------- Turn lifecycle ---------------- */

  function currentPlayer() { return S.players[S.turnIndex]; }
  function playerById(id) { return S.players.find((p) => p.id === id); }
  /** The player who holds the turn — the one who spends monkeys and escapes. */
  function answerer() { return S.turn ? playerById(S.turn.answererId) : currentPlayer(); }

  /** Who is on the spot right now — the turn holder, or the stealer mid-steal. */
  function spotlight() {
    if (S.phase === 'steal-answer' && S.turn && S.turn.steal && S.turn.steal.stealerId) {
      return playerById(S.turn.steal.stealerId);
    }
    return answerer();
  }

  function newTurn(opts = {}) {
    const holder = opts.playerId ? playerById(opts.playerId) : currentPlayer();
    S.turn = {
      playerId: holder.id,
      answererId: holder.id,
      isBonus: !!opts.isBonus,
      streak: opts.streak || 1,   // which question of this player's run — 1, 2, 3…
      dice: null,
      // Already settled in a one-discipline game — there is nothing to roll
      // for and nothing to choose, on a normal turn or a bonus one.
      category: soloCat(),
      difficulty: null,
      question: null,
      monkeyUsed: false,
      helperId: null,
      escapesUsed: 0,
      result: null,
      answerShown: false,
      steal: null,
    };
    S.phase = opts.isBonus ? 'bonus-intro' : 'turn-intro';
    emit();
  }

  function roll() {
    const t = S.turn;
    // The category die is only thrown when the category is still open —
    // in a one-discipline game it never is, and `dice.category` stays null
    // so the screen knows there is only one die tumbling.
    const locked = soloCat();
    t.dice = {
      category: locked ? null : rollDie(DIE_CATEGORY),
      difficulty: rollDie(DIE_DIFFICULTY),
    };
    t.category = locked || (t.dice.category === 'choose' ? null : t.dice.category);
    t.difficulty = t.dice.difficulty === 'choose' ? null : t.dice.difficulty;
    S.phase = 'rolling';
    emit();
  }

  /** Called by the UI once the dice animation has finished. Ignored if the
      turn has already moved on, so a late callback can never clobber it. */
  function rollSettled() {
    if (S.phase !== 'rolling') return;
    resolvePendingChoices();
  }

  function resolvePendingChoices() {
    const t = S.turn;
    if (!t.category) S.phase = 'choose-category';
    else if (!t.difficulty) S.phase = 'choose-difficulty';
    else S.phase = 'ready';
    emit();
  }

  function chooseCategory(cat) {
    S.turn.category = cat;
    log(I18N.t('{p} chose {value}.', { p: answerer().name, value: I18N.t(CATEGORIES[cat].label) }), 'choice', answerer().id);
    resolvePendingChoices();
  }

  function chooseDifficulty(diff) {
    S.turn.difficulty = diff;
    log(I18N.t('{p} chose {value}.', { p: answerer().name, value: I18N.t(DIFFICULTIES[diff].label) }), 'choice', answerer().id);
    resolvePendingChoices();
  }

  /** Deal the question and start answering. */
  function drawQuestion() {
    const t = S.turn;
    let q = Bank.draw(t.category, t.difficulty);
    if (!q) {
      // Nothing in that pile — slide to the nearest available difficulty.
      const order = DIFFICULTY_IDS.slice().sort(
        (a, b) => Math.abs(DIFFICULTY_IDS.indexOf(a) - DIFFICULTY_IDS.indexOf(t.difficulty))
               - Math.abs(DIFFICULTY_IDS.indexOf(b) - DIFFICULTY_IDS.indexOf(t.difficulty))
      );
      for (const d of order) {
        q = Bank.draw(t.category, d);
        if (q) { t.difficulty = d; t.substituted = true; break; }
      }
    }
    // Dealt in the interface language, so everything downstream — the
    // stage, the judge, the CPD record — sees one consistent card.
    t.question = q ? Cards.view(q) : q;
    t.selectedChoice = null;
    t.answerShown = false;
    t.steal = null;
    t.attempts = null;          // a new card is a fresh set of tries
    S.phase = q ? 'question' : 'ready';
    if (!q) log(I18N.t('No questions loaded for {cat}. Choose again.', { cat: I18N.t(CATEGORIES[t.category].label) }), 'warn');
    emit();
  }

  /* ---------------- The three helps ---------------- */

  function useEscape() {
    const p = answerer();
    if (p.escapes <= 0) return;
    p.escapes--;
    S.turn.escapesUsed++;
    S.turn.question = null;
    S.turn.category = soloCat();
    S.turn.difficulty = null;
    S.turn.dice = null;
    S.turn.answerShown = false;
    S.turn.steal = null;
    S.turn.attempts = null;
    log(I18N.t('{p} used an Escape and re-rolls.', { p: p.name }), 'escape', p.id);
    S.phase = S.turn.isBonus ? 'bonus-intro' : 'turn-intro';
    emit();
  }

  function useMonkey() {
    const p = answerer();
    // A Monkey is a hint from another player — there has to be one.
    if (p.monkeys <= 0 || S.turn.monkeyUsed || S.players.length <= 1) return;
    S.phase = 'monkey-pick';
    emit();
  }

  function pickHelper(helperId) {
    const p = answerer();
    p.monkeys--;
    S.turn.monkeyUsed = true;
    S.turn.helperId = helperId;
    log(I18N.t('{p} called a Monkey on {helper}.', { p: p.name, helper: playerById(helperId).name }), 'monkey', p.id);
    S.phase = 'question';
    emit();
  }

  function cancelMonkey() { S.phase = 'question'; emit(); }

  /* ---------------- Answering & judging ---------------- */

  /** Escape hatch when the table cannot judge from memory. Forfeits the steal. */
  function showAnswer() { S.turn.answerShown = true; emit(); }

  function award(player, t) {
    player.correct++;
    player.cards.push({ category: t.category, difficulty: t.difficulty, qid: t.question ? t.question.id : null });
  }

  /** Book one question against the person who faced it. The question text
      is copied in rather than looked up later: a card can be corrected or
      retired between the game ending and the record being read, and a
      record has to say what was actually asked on the night.

      `role` is how they came to it — their own turn, a steal, or the free
      question a monkey earned them. It matters on the record, because
      "missed on a steal attempt" is not the same admission as "missed on
      my own turn". */
  function faced(player, t, outcome, role) {
    const q = t.question;
    player.history.push({
      qid: q ? q.id : null,
      question: q ? q.question : null,
      answer: q ? q.answer : null,
      category: t.category,
      difficulty: t.difficulty,
      points: DIFFICULTIES[t.difficulty] ? DIFFICULTIES[t.difficulty].points : 1,
      role,
      outcome,                       // 'correct' | 'missed'
      helped: !!(t.monkeyUsed && role !== 'steal'),
      t: Date.now(),
    });
  }

  /** Close the session for the record: the moment play stopped, whether
      that was somebody winning or the table calling it a night. Stamped
      once — a second call leaves the first time alone, so re-opening the
      records screen never quietly stretches the hours. */
  function endSession() {
    if (S && S.session && !S.session.endedAt) S.session.endedAt = Date.now();
    return S ? S.session : null;
  }

  function victory(p) {
    S.winner = p.id;
    S.phase = 'victory';
    endSession();
    log(I18N.t('{p} completed their challenge!', { p: p.name }), 'victory', p.id);
    emit();
  }

  /** A right answer buys the same player another question — but a run stops at
      `streakLimit`. Bonus (monkey reward) questions are already a reward and
      never chain, or two players could feed each other turns forever. */
  function earnAnotherTurn(p, t) {
    const limit = S.rules.streakLimit || 0;
    if (t.isBonus || limit <= 1) return;
    if (t.streak >= limit) {
      log(I18N.t('{p} answered {n} in a row — turn passes.', { p: p.name, n: limit }), 'info', p.id);
      return;
    }
    S.pendingContinue = { playerId: p.id, streak: t.streak + 1 };
    log(I18N.t('{p} goes again — question {n} of {limit}.', { p: p.name, n: t.streak + 1, limit }), 'streak', p.id);
  }

  /** End of the line for this question — the answer is now shown to everyone. */
  function finishTurn() {
    S.turn.answerShown = true;
    S.phase = 'turn-end';
    emit();
  }

  /** The table judges the active player, BEFORE the answer is revealed. */
  function judge(correct) {
    const t = S.turn;
    const p = answerer();
    p.answered++;
    t.result = correct ? 'correct' : 'wrong';
    faced(p, t, correct ? 'correct' : 'missed', t.isBonus ? 'bonus' : 'turn');

    if (correct) {
      award(p, t);
      log(I18N.t('{p} won {card}.', { p: p.name, card: cardLabel(t) }), 'win-card', p.id);
      if (isComplete(p)) return victory(p);
      earnAnotherTurn(p, t);
      // A monkey was called — the table now decides whether the helper earned a card.
      if (t.monkeyUsed && t.helperId && !t.isBonus) { S.phase = 'monkey-judge'; emit(); return; }
      return finishTurn();
    }

    // English keeps its a/an; other languages don't need that distinction,
    // so they get their own whole phrase instead of a literal translation.
    const missCat = I18N.t(CATEGORIES[t.category].label);
    log(I18N.lang === 'en'
      ? `${p.name} missed ${article(missCat)} question.`
      : I18N.t('{p} missed a {cat} question.', { p: p.name, cat: missCat }), 'miss', p.id);

    // Up for grabs — but only if nobody has seen the answer yet.
    if (S.rules.stealOnMiss && !t.answerShown && S.players.length > 1) {
      if (!answerGivenAway(t)) { S.phase = 'steal-pick'; emit(); return; }
      log(I18N.t('Only one option was left — nothing to steal.'), 'info');
    }
    finishTurn();
  }

  /** A two-option card that has been answered wrong has nothing left to
      steal. The table watched the wrong option light up, so the other one
      is the answer, and whoever shouts first wins a card for knowing how
      to count to two. Three options or more is still a guess, and a card
      nobody actually attempted — the table simply pressed "missed it" —
      gave away nothing. */
  function answerGivenAway(t) {
    if (!t.attempts || !t.attempts.tries.length) return false;
    const p = typeof Judge !== 'undefined' ? Judge.pick(t.question) : null;
    if (!p) return false;
    return p.kind === 'tf' || (p.choices && p.choices.length === 2);
  }

  /** Would a miss right now put the card up for grabs? The card on screen
      says what happens next before it happens, and the two have to agree. */
  function stealAhead() {
    const t = S && S.turn;
    return !!(t && S.rules.stealOnMiss && !t.answerShown && S.phase !== 'steal-answer'
      && S.players.length > 1 && !answerGivenAway(t));
  }

  /* ---------------- Answering for yourself ----------------
     Three ways in, one road: tap an option, say it out loud, or type it.
     Each of them hands a scored result to recordAnswer() and the game
     decides instead of the table — clear the bar for the card's colour
     (or name the right option) and it books itself, miss it and you get
     another go where the card allows one, run out and it is a miss like
     any other, which is to say the rest of the table can steal it.

     A pick is different from prose in one way that matters: it is one
     shot. There is no more precise second go at a list of options, only
     the next option along.
     ------------------------------------------------------------------ */

  /** The attempt log belonging to whoever is on the spot: the turn holder,
      or the stealer once the card is up for grabs. */
  function answerLog(create) {
    const t = S.turn;
    if (S.phase === 'steal-answer' && t.steal) {
      if (!t.steal.attempts && create) t.steal.attempts = { tries: [] };
      return t.steal.attempts;
    }
    if (!t.attempts && create) t.attempts = { tries: [] };
    return t.attempts;
  }

  /** How many shots the player on the spot gets at the card in front of
      them. Open questions get the full set; a closed one — true/false, or
      multiple choice — gets one, because a second try at two or four
      options is not a better answer, it is the next option along. */
  function triesFor(question) {
    const V = (typeof VOICE !== 'undefined' && VOICE) || {};
    const card = question !== undefined ? question : (S && S.turn ? S.turn.question : null);
    if (card && typeof Judge !== 'undefined' && Judge.closedKind(card)) return V.closedTries || 1;
    return V.tries || 2;
  }

  /** Record one answer and say what happens next: 'pass' books the card,
      'retry' leaves a try on the table, 'fail' is out of tries. The UI
      plays the verdict back and then calls judge() — nothing is booked
      here, so the table can still overrule it. */
  function recordAnswer(result) {
    const v = answerLog(true);
    const p = spotlight();
    // Deliberately without the terms the player did not say: that list is
    // the answer, and putting it on screen mid-question hands it over.
    v.tries.push({
      heard: result.heard, score: result.score, need: result.need,
      pass: result.pass, near: result.near,
      closed: result.closed || null, unheard: !!result.unheard,
      choice: result.choice != null ? result.choice : null,
    });
    // Which button lit up, so the card can show it back.
    if (result.choice != null && result.choice >= 0) S.turn.selectedChoice = result.choice;
    v.left = Math.max(0, triesFor() - v.tries.length);
    v.outcome = result.pass ? 'pass' : (v.left > 0 ? 'retry' : 'fail');

    // A percentage of a true/false is not a thing that exists — a closed
    // card is reported as the pick it is.
    const pct = Math.round(result.score * 100);
    log(result.closed
      ? (result.pass ? I18N.t('{p} picked the right one.', { p: p.name })
        : result.unheard ? I18N.t('{p} did not name one.', { p: p.name }) : I18N.t('{p} picked the wrong one.', { p: p.name }))
      : result.pass
        ? I18N.t('{p} said it — {pct}%.', { p: p.name, pct })
        : I18N.t('{p} answered {pct}%, needed {need}%.', { p: p.name, pct, need: Math.round(result.need * 100) }),
    result.pass ? 'win-card' : 'miss', p.id);

    emit();
    return v.outcome;
  }

  /** What the card on screen is being scored against, and by whom. */
  function answerState() {
    return S && S.turn ? answerLog(false) : null;
  }

  /* ---------------- Steal on a miss ---------------- */

  function pickStealer(id) {
    const s = playerById(id);
    S.turn.steal = { stealerId: id, result: null, attempts: null };
    S.turn.selectedChoice = null;     // the stealer picks fresh on a multiple-choice
    log(I18N.t('{p} buzzed in to steal.', { p: s.name }), 'steal', id);
    S.phase = 'steal-answer';
    emit();
  }

  function noSteal() {
    S.turn.steal = { stealerId: null, result: 'none' };
    log(I18N.t('Nobody went for it.'), 'info');
    finishTurn();
  }

  function judgeSteal(correct) {
    const t = S.turn;
    const s = playerById(t.steal.stealerId);
    s.answered++;
    t.steal.result = correct ? 'correct' : 'wrong';
    faced(s, t, correct ? 'correct' : 'missed', 'steal');

    if (correct) {
      award(s, t);
      log(I18N.t('{p} stole {card}!', { p: s.name, card: cardLabel(t) }), 'steal', s.id);
      if (isComplete(s)) return victory(s);
    } else {
      log(I18N.t('{p} could not steal it either.', { p: s.name }), 'miss', s.id);
    }
    finishTurn();
  }

  /** Did the friend actually help? If yes they answer a question of their choice. */
  function judgeHelper(helped) {
    const t = S.turn;
    const helper = playerById(t.helperId);
    if (helped) {
      S.pendingBonus = helper.id;
      log(I18N.t('{p} helped, and earns a free question.', { p: helper.name }), 'monkey', helper.id);
    } else {
      log(I18N.t('{p}\'s hint did not land.', { p: helper.name }), 'info', helper.id);
    }
    finishTurn();
  }

  /* ---------------- Advancing ---------------- */

  function next() {
    if (S.pendingBonus) {
      const id = S.pendingBonus;
      S.pendingBonus = null;
      newTurn({ playerId: id, isBonus: true });
      return;
    }
    if (S.pendingContinue) {
      // Answered right and still inside the streak limit — same player, new question.
      const c = S.pendingContinue;
      S.pendingContinue = null;
      newTurn({ playerId: c.playerId, streak: c.streak });
      return;
    }
    advanceSeat();
  }

  function advanceSeat() {
    S.turnIndex = (S.turnIndex + 1) % S.players.length;
    if (S.turnIndex === 0) S.round++;
    newTurn();
  }

  /** Bonus turn: the helper picks freely, no dice. */
  function setBonusPick(cat, diff) {
    S.turn.category = cat;
    S.turn.difficulty = diff;
    S.phase = 'ready';
    emit();
  }

  /* ---------------- Misc ---------------- */

  function state() { return S; }

  return {
    on, state, start,
    currentPlayer, answerer, spotlight, playerById,
    roll, rollSettled, beginChoice: resolvePendingChoices,
    chooseCategory, chooseDifficulty, drawQuestion,
    useEscape, useMonkey, pickHelper, cancelMonkey,
    showAnswer, judge, judgeHelper,
    recordAnswer, answerState, triesFor, stealAhead,
    pickStealer, noSteal, judgeSteal,
    next, setBonusPick, endSession,
    progressFor, isComplete, challengeById, soloCategory: soloCat,
    totalNeeded, totalHave, cardPoints,
  };
})();
