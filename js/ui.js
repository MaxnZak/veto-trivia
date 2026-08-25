/* ============================================================
   UI — screens, rendering, event wiring.
   ============================================================ */

(() => {
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  // Named T, not t: `t` is already this file's name for the current turn
  // (S.turn) inside every render function, and the two must never collide.
  const T = I18N.t;

  const DIFF_DOT = { green: '🟢', yellow: '🟡', orange: '🟠', red: '🔴' };

  /* ============================================================
     LANGUAGE — the interface only. js/judge.js already scores an
     answer in whichever language the card is written in, regardless
     of this setting.
     ============================================================ */

  /** Elements whose translated text or attribute is captured once from
      the DOM (their true English source) and re-applied on every
      language change, so repeated switches never translate a
      translation. */
  function applyStaticI18n(root) {
    const scope = root || document;
    const swap = (sel, get, set) => scope.querySelectorAll(sel).forEach((el) => {
      if (el.dataset.i18nSrc == null) el.dataset.i18nSrc = get(el);
      set(el, T(el.dataset.i18nSrc));
    });
    swap('[data-i18n]', (el) => el.textContent, (el, v) => { el.textContent = v; });
    swap('[data-i18n-html]', (el) => el.innerHTML, (el, v) => { el.innerHTML = v; });
    swap('[data-i18n-placeholder]', (el) => el.getAttribute('placeholder'), (el, v) => el.setAttribute('placeholder', v));
    swap('[data-i18n-aria]', (el) => el.getAttribute('aria-label'), (el, v) => el.setAttribute('aria-label', v));
    swap('[data-i18n-title]', (el) => el.getAttribute('title'), (el, v) => el.setAttribute('title', v));
  }

  function renderLangSwitch(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.innerHTML = I18N.LANGS.map((l) => `
      <button type="button" class="lang-btn ${l.id === I18N.lang ? 'active' : ''}" data-lang="${l.id}" title="${esc(l.label)}">${l.tag}</button>
    `).join('');
    el.querySelectorAll('[data-lang]').forEach((b) => b.onclick = () => { FX.play('click'); I18N.setLang(b.dataset.lang); });
  }

  /* ============================================================
     THEME — the same button in all three headers. js/theme.js owns
     the choice and the storage; this only shows which way it is set
     and passes the press along.
     ============================================================ */
  function paintThemeButtons() {
    const light = THEME.get() === 'light';
    document.querySelectorAll('[data-theme-btn]').forEach((b) => {
      // The icon is the theme it switches *to*, which is how every
      // other toggle on the page reads.
      b.textContent = light ? '🌙' : '☀️';
    });
  }

  function wireThemeButtons() {
    document.querySelectorAll('[data-theme-btn]').forEach((b) => {
      b.addEventListener('click', () => { FX.play('click'); THEME.toggle(); });
    });
    THEME.onChange(() => {
      paintThemeButtons();
      // Discipline and player colours are chosen per theme at render
      // time (see ink() in js/config.js), so the screen has to be drawn
      // again for the switch to reach them. relabel() is exactly that
      // pass — it re-renders without touching any game state.
      relabel(false);
    });
    paintThemeButtons();
  }

  function renderLangSwitches() {
    renderLangSwitch('lang-switch-landing');
    renderLangSwitch('lang-switch-setup');
    renderLangSwitch('lang-switch-game');
  }

  /* ============================================================
     LANDING SCREEN AND DEMO MODE

     Everything here that carries a number is rendered rather than
     written into index.html, because the numbers are the honest part:
     how many questions a demo deals against how many the bank holds.
     ============================================================ */

  /** Counts, said once, in the two places that quote them. */
  const bankSizes = () => ({
    demo: Demo.sampleCount(),
    full: Demo.fullCount().toLocaleString(I18N.lang),
  });

  function renderLanding() {
    const n = bankSizes();
    const lead = $('#landing-lead');
    if (lead) {
      lead.innerHTML = T('A trivia game built for the practice, with <b>{full} clinical questions</b> across cardiology, neurology, infectious disease, gastro-intestinal, nephrology, endocrinology and emergency medicine. Play it around one screen at lunch, and finish with a CPD record for every person who took part.', n);
    }
    const note = $('#landing-demo-note');
    if (note) {
      note.textContent = T('The demo needs no account and deals {demo} sample questions. The full bank and the CPD records come with a practice.', n);
    }
  }

  /** Show or hide everything that only exists while a demo is running. */
  function renderDemo() {
    const on = Demo.active();
    const n = bankSizes();

    const strip = $('#demo-strip');
    if (strip) strip.hidden = !on;
    const stripText = $('#demo-strip-text');
    if (stripText) {
      stripText.innerHTML = T('You are playing the demo: <b>{demo} sample questions</b> instead of the full bank of {full}. It plays exactly like the real thing, and it makes no CPD records.', n);
    }

    const pill = $('#demo-pill');
    if (pill) pill.hidden = !on;

    const outro = $('#demo-outro');
    if (outro) outro.hidden = !on;
    const outroText = $('#demo-outro-text');
    if (outroText) {
      outroText.textContent = T('That game used {demo} sample questions and produced no records. A practice account opens the full bank of {full}, and turns every session from here on into a CPD record for everyone at the table.', n);
    }

    /* Records are the one thing a demo must not produce. The hours would
       be real and the learning would not, and a record that cannot say
       what was studied is worse than no record at all. */
    const make = $('#make-records');
    if (make) make.hidden = on;
  }

  /* Which bank this visit is entitled to, decided in exactly one place.

     It has to be one place. The bank is loaded on the way in, again when
     a demo starts or ends, again when somebody signs in or out, and
     again if data/corrections.json turns up — and a plain Bank.load() in
     one of those dealt the real bank into a running demo, a second after
     the visitor had pressed Start.

     Everything here is asynchronous now: the real bank arrives over the
     network rather than in a <script> tag, so every caller waits. */
  function reloadBank() {
    if (Demo.active()) return Promise.resolve(Bank.loadSample());

    /* A bank the player imported themselves outranks both — it is their
       file, and load() finds it without asking anybody. It also leaves
       the sample in place when there is none, so nothing below renders
       against an empty bank while a fetch is in flight. */
    const local = Bank.load();
    if (local.imported) return Promise.resolve(local);

    const hosted = typeof Auth !== 'undefined' && Auth.hosted;
    const signedIn = hosted && !!Auth.user;

    // Signed out on the hosted site: the bank is not ours to hand over.
    if (hosted && !signedIn) return Promise.resolve(local);

    return (hosted ? Bank.loadFromApi() : Bank.loadFromLocalFile())
      .catch((err) => {
        /* Not fatal, and not silent. The sample bank keeps the game
           playable, and the console says why it is the one on the table. */
        console.warn('[bank] could not load the full bank —', err.message);
        return Bank.loadSample();
      });
  }

  /** Everything that reads the bank, after the bank has changed. */
  function afterBankChange() {
    renderDemo();
    renderBank();
    renderChallenges();
    validate();
  }

  /* The cards in the interface language. Worth fetching for the real bank
     and for the demo's sample bank, both of which have translations; an
     imported file of somebody's own questions has none. */
  function loadLangPack() {
    const src = Bank.source();
    if (src !== 'notion' && src !== 'sample') return Promise.resolve(false);
    return Cards.setLang(I18N.lang).then((loaded) => { if (loaded) renderBank(); return loaded; });
  }

  /** Deal the sample bank and drop the visitor into setup. */
  function startDemo() {
    Demo.start();
    return reloadBank().then(() => {
      afterBankChange();
      showScreen('screen-setup');
      // The sample bank is translated too, so a demo started in French
      // deals French cards rather than waiting for a language switch.
      return loadLangPack();
    });
  }

  /** End the demo and put back whatever this visit is entitled to,
      without deciding where the visitor goes next — signing in and
      pressing "Leave the demo" both end it, and they land in different
      places. */
  function endDemo() {
    Demo.stop();
    return reloadBank().then(afterBankChange);
  }

  /** The button: end it and go back to the landing page. */
  function leaveDemo() {
    return endDemo().then(() => showScreen('screen-landing'));
  }

  const openSignUp = () => { FX.play('click'); Auth.panel('up'); };

  function wireLanding() {
    const on = (sel, fn) => { const el = $(sel); if (el) el.addEventListener('click', fn); };
    on('#landing-signin', () => { FX.play('click'); Auth.panel('in'); });
    on('#landing-signup', openSignUp);
    on('#landing-signup-2', openSignUp);
    on('#landing-demo', () => { FX.play('click'); startDemo(); });
    on('#landing-demo-2', () => { FX.play('click'); startDemo(); });
    on('#demo-signup', openSignUp);
    on('#demo-outro-signup', openSignUp);
    on('#demo-exit', () => { FX.play('click'); leaveDemo(); });
  }

  /* Which screen this visit opens on. Three cases, and the middle one is
     the whole point of the landing page:

       - no server behind the page (the file system, the local helper):
         there is no account to have, so the game starts as it always did;
       - hosted and signed out: the landing page, or the setup screen if
         a demo from this session is still running;
       - hosted and signed in: straight to setup, as before.  */
  function routeFirstScreen() {
    const hosted = typeof Auth !== 'undefined' && Auth.hosted;
    const signedIn = hosted && !!Auth.user;
    const done = () => document.body.classList.remove('booting');

    /* The landing page needs no bank, so it goes up straight away rather
       than behind a request that would only be refused. */
    if (hosted && !signedIn && !Demo.active()) {
      afterBankChange();
      showScreen('screen-landing');
      done();
      return Promise.resolve();
    }

    if (signedIn && Demo.active()) Demo.stop();   // a practice has the real bank

    /* Everyone else is going to the setup screen, and the setup screen is
       a lie without its questions — the bank count, the challenge cards
       and the Start button all read from it. So the splash stays up until
       it is here. */
    return reloadBank().then(() => {
      afterBankChange();
      showScreen('screen-setup');
      done();
      return loadLangPack();
    });
  }

  /* ============================================================
     SETUP SCREEN
     ============================================================ */
  const setup = {
    players: [],
    tier: 'short',
    challengeId: 'ch-short-1',
    soloId: SOLO_CHALLENGES[0].id,   // the target, in one-discipline mode
    rules: { ...DEFAULT_RULES },
  };

  const isSolo = () => setup.rules.challengeMode === 'one-cat';

  /** What Start hands the engine: which card off whichever picker is up. */
  const challengeChoice = () => ({
    id: isSolo() ? setup.soloId : setup.challengeId,
    tier: setup.tier,
  });

  /* --- house-rule presets ---
     The fast path through step 3: one press sets the helps, the streak and
     the clock at once. `standard` is DEFAULT_RULES, so the setup opens on
     it; touch any control and currentPreset() reads back 'custom'. Voice
     and challenge mode are answering choices, not difficulty, so they are
     deliberately not part of a preset. */
  const RULE_PRESETS = {
    relaxed:     { monkeys: 3, escapes: 4, streakLimit: 3, stealOnMiss: true,  timerSeconds: 0 },
    standard:    { monkeys: 2, escapes: 3, streakLimit: 3, stealOnMiss: true,  timerSeconds: 0 },
    competitive: { monkeys: 1, escapes: 1, streakLimit: 3, stealOnMiss: true,  timerSeconds: 60 },
  };
  const PRESET_KEYS = ['monkeys', 'escapes', 'streakLimit', 'stealOnMiss', 'timerSeconds'];

  const presetLabel = (id) => ({
    relaxed: T('Relaxed'), standard: T('Standard'),
    competitive: T('Competitive'), custom: T('Custom'),
  }[id] || T('Custom'));

  /** Which preset the current rules match, or 'custom' if none. */
  function currentPreset() {
    for (const id of Object.keys(RULE_PRESETS)) {
      if (PRESET_KEYS.every((k) => setup.rules[k] === RULE_PRESETS[id][k])) return id;
    }
    return 'custom';
  }

  /** Push a preset's values into the rules and re-sync every control. */
  function applyPreset(id) {
    const p = RULE_PRESETS[id];
    if (!p) return;
    PRESET_KEYS.forEach((k) => { setup.rules[k] = p[k]; });
    syncRuleControls();
    renderPresets();
    validate();
  }

  /** Set the stepper numbers and the on/off segments from the rules —
      used after a preset is applied, so the tiles reflect the new values. */
  function syncRuleControls() {
    ['monkeys', 'escapes', 'streakLimit'].forEach((k) => {
      const el = $(`#rule-${k}`); if (el) el.textContent = setup.rules[k];
    });
    $$('#steal-picker .seg-btn').forEach((x) => x.classList.toggle('active', (x.dataset.steal === '1') === setup.rules.stealOnMiss));
    $$('#timer-picker .seg-btn').forEach((x) => x.classList.toggle('active', +x.dataset.timer === setup.rules.timerSeconds));
  }

  /** Light the matching preset (or none) and say what is set. */
  function renderPresets() {
    const cur = currentPreset();
    $$('#preset-picker .preset').forEach((b) => b.classList.toggle('active', b.dataset.preset === cur));
    const note = $('#preset-note');
    if (note) {
      note.textContent = cur === 'custom'
        ? T('Custom rules — tap a preset to reset, or keep tuning below.')
        : T('The {preset} preset is set — change any rule below and it becomes Custom.', { preset: presetLabel(cur) });
    }
  }

  /** A rule was changed by hand: the preset may no longer match, and the
      summary bar needs the new state. */
  function afterRuleChange() {
    renderPresets();
    validate();
  }

  function showScreen(id) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    $(`#${id}`).classList.add('active');
  }

  /* --- players --- */
  function renderPlayers() {
    const list = $('#player-list');
    list.innerHTML = setup.players.map((name, i) => `
      <li class="player-chip">
        <span class="dot" aria-hidden="true" style="background:${ink(PLAYER_COLORS[i % PLAYER_COLORS.length])}">${esc(name[0].toUpperCase())}</span>
        <span class="pc-name">${esc(name)}</span>
        <button type="button" data-remove="${i}" title="${esc(T('Remove {name}', { name }))}" aria-label="${esc(T('Remove {name}', { name }))}">×</button>
      </li>`).join('');
    // The empty state speaks for itself rather than leaving a blank box.
    list.dataset.empty = T('Nobody at the table yet');
    $('#player-count').textContent = setup.players.length;
    const full = setup.players.length >= MAX_PLAYERS;
    $('#player-input').disabled = full;
    $('#player-input').placeholder = full ? T('The table is full') : T('Add a player…');
    validate();
  }

  $('#add-player-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = $('#player-input');
    const name = input.value.trim();
    if (!name || setup.players.length >= MAX_PLAYERS) return;
    setup.players.push(name);
    input.value = '';
    FX.play('click');
    renderPlayers();
  });

  $('#player-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove]');
    if (!btn) return;
    setup.players.splice(+btn.dataset.remove, 1);
    renderPlayers();
  });

  /* --- challenges --- */
  function goalPips(goal) {
    return goal.map((g) => {
      const c = CATEGORIES[g.category];
      return `<span class="goal-pip" style="color:${ink(c.color)};border-color:${ink(c.color)}55;background:rgba(${c.glow},.10)">
                ${c.icon} ${g.points}<small>pt</small> ${esc(T(c.short))}</span>`;
    }).join('');
  }

  /** 🟢1 🟡2 🟠3 🔴4 — what each colour pays, shown wherever points are new. */
  const POINT_LEGEND = DIFFICULTY_IDS
    .map((d) => `${DIFF_DOT[d]}${DIFFICULTIES[d].points}`).join(' ');

  /** Rough wall clock at ~90 s per question, read out loud and judged. */
  function estHours(questions) {
    const mins = Math.round(questions * 1.5);
    return mins < 90 ? `~${Math.round(mins / 15) * 15} min` : `~${(mins / 60).toFixed(1).replace('.0', '')} h`;
  }

  /** The inside of a challenge card — shared by the picker and the one-each card. */
  function challengeBody(c) {
    return `<div class="cc-head">
          <h3>${esc(T(c.name))}</h3>
          <span class="cc-est" title="${esc(T('Measured average for a 4-player game'))}">≈ ${c.est} ${T('questions')} · ${estHours(c.est)}</span>
        </div>
        <p>${esc(T(c.blurb))}</p>
        <div class="goal-row">${goalPips(c.goal)}</div>
        <div class="cc-legend">${T('a card pays its colour')} · ${POINT_LEGEND}</div>`;
  }

  /** The seven disciplines as chips — one of them is the whole game in
      one-discipline mode, so it says how many questions are behind it. */
  function renderSoloCats() {
    const stats = Bank.stats();
    $('#solo-cat-picker').innerHTML = CATEGORY_IDS.map((id) => {
      const c = CATEGORIES[id];
      const n = DIFFICULTY_IDS.reduce((s, d) => s + stats[id][d], 0);
      const on = id === setup.rules.soloCategory;
      return `<button type="button" class="cat-chip ${on ? 'active' : ''} ${n ? '' : 'empty'}" data-solo-cat="${id}"
                ${on ? `style="border-color:${ink(c.color)};background:rgba(${c.glow},.12);color:${ink(c.color)}"` : ''}>
                <span>${c.icon}</span>${esc(T(c.short))}<em>${n}</em>
              </button>`;
    }).join('');
  }

  function renderChallenges() {
    const oneEach = setup.rules.challengeMode === 'one-each';
    const solo = isSolo();
    // Length comes from the goal in one-each mode, and from the target
    // itself in one-discipline mode, so the tier picker is off for both.
    $('#tier-picker').classList.toggle('off', oneEach || solo);
    $('#solo-cat').hidden = !solo;

    if (solo) {
      renderSoloCats();
      const cat = CATEGORIES[setup.rules.soloCategory];
      const list = SOLO_CHALLENGES.map((s) => soloChallenge(s.id, setup.rules.soloCategory));
      if (!list.some((c) => c.id === setup.soloId)) setup.soloId = list[0].id;

      $('#challenge-cards').innerHTML = list.map((c) => `
        <button type="button" class="challenge-card ${c.id === setup.soloId ? 'selected' : ''}"
                data-challenge="${c.id}">
          ${challengeBody(c)}
        </button>`).join('')
        + `<p class="hint">${T('Only the difficulty die is thrown — every question of the game is <b style="color:{color}">{cat}</b>. A card still pays its colour, and every point is owed to that one discipline.',
          { color: ink(cat.color), cat: esc(T(cat.label)) })}</p>`;
      validate();
      return;
    }

    if (oneEach) {
      const c = Game.challengeById(ONE_EACH_ID);
      $('#challenge-cards').innerHTML = `
        <div class="challenge-card selected static">${challengeBody(c)}</div>
        <p class="hint">${T('Every player races the same goal: <b>2 points in each of the {n} disciplines</b> — one 🟡, or two 🟢. First to fill all {n} wins.', { n: CATEGORY_IDS.length })}</p>`;
      validate();
      return;
    }

    const list = CHALLENGES.filter((c) => c.tier === setup.tier);
    if (!list.some((c) => c.id === setup.challengeId)) setup.challengeId = list[0].id;

    $('#challenge-cards').innerHTML = list.map((c) => `
      <button type="button" class="challenge-card ${c.id === setup.challengeId ? 'selected' : ''}"
              data-challenge="${c.id}">
        ${challengeBody(c)}
      </button>`).join('');
    validate();
  }

  $('#challenge-cards').addEventListener('click', (e) => {
    const card = e.target.closest('[data-challenge]');
    if (!card) return;
    if (isSolo()) setup.soloId = card.dataset.challenge;
    else setup.challengeId = card.dataset.challenge;
    FX.play('click');
    renderChallenges();
  });

  $('#solo-cat-picker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-solo-cat]'); if (!b) return;
    setup.rules.soloCategory = b.dataset.soloCat;
    FX.play('click');
    renderChallenges();
  });

  $('#tier-picker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-tier]'); if (!b) return;
    setup.tier = b.dataset.tier;
    $$('#tier-picker .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    FX.play('click');
    renderChallenges();
  });

  $('#challenge-mode').addEventListener('click', (e) => {
    const b = e.target.closest('[data-mode]'); if (!b) return;
    setup.rules.challengeMode = b.dataset.mode;
    $$('#challenge-mode .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    FX.play('click');
    renderChallenges();
  });

  /* --- house rules --- */
  const RULE_MIN = { streakLimit: 1 };   // a streak of 1 means one question per turn, as before

  $('#preset-picker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-preset]'); if (!b) return;
    FX.play('click');
    applyPreset(b.dataset.preset);
  });

  $('#panel-rules').addEventListener('click', (e) => {
    const b = e.target.closest('[data-rule]'); if (!b) return;
    const key = b.dataset.rule;
    setup.rules[key] = Math.max(RULE_MIN[key] || 0, Math.min(9, setup.rules[key] + (+b.dataset.delta)));
    $(`#rule-${key}`).textContent = setup.rules[key];
    FX.play('click');
    afterRuleChange();
  });

  $('#steal-picker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-steal]'); if (!b) return;
    setup.rules.stealOnMiss = b.dataset.steal === '1';
    $$('#steal-picker .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    FX.play('click');
    afterRuleChange();
  });

  $('#timer-picker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-timer]'); if (!b) return;
    setup.rules.timerSeconds = +b.dataset.timer;
    $$('#timer-picker .seg-btn').forEach((x) => x.classList.toggle('active', x === b));
    FX.play('click');
    afterRuleChange();
  });

  /* --- say it out loud --- */
  function renderVoiceRule() {
    const on = setup.rules.voiceAnswers;
    $('#voice-detail').hidden = !on;
    $$('#voice-picker .seg-btn').forEach((x) => x.classList.toggle('active', (x.dataset.voice === '1') === on));
    if (!on) return;

    $('#voice-lang-picker').innerHTML = VOICE.languages.map((l) => `
      <button type="button" class="voice-lang ${l.id === setup.rules.voiceLang ? 'active' : ''}" data-lang="${l.id}">
        <span>${l.tag}</span>${esc(T(l.label))}
      </button>`).join('');

    const blocked = Speech.unavailableReason();
    const bars = DIFFICULTY_IDS.map((d) => `${DIFF_DOT[d]} ${Math.round(DIFFICULTIES[d].pass * 100)}%`).join(' · ');
    $('#voice-hint').innerHTML = blocked
      ? `<span class="warn">${esc(blocked)}</span>`
      : T('Answer into the microphone and the game scores what it heard, out of the card\'s answer.'
        + ' How much you have to get: {bars}. <b>{tries} tries</b> each — miss twice and the card'
        + ' goes up for grabs like any other miss. A true/false or a multiple choice is'
        + ' <b>{closed}</b>: you name one and'
        + ' that is your answer. The table can always overrule it.',
        { bars, tries: VOICE.tries, closed: triesLabel(VOICE.closedTries) });
  }

  $('#voice-picker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-voice]'); if (!b) return;
    setup.rules.voiceAnswers = b.dataset.voice === '1';
    FX.play('click');
    renderVoiceRule();
  });

  $('#voice-lang-picker').addEventListener('click', (e) => {
    const b = e.target.closest('[data-lang]'); if (!b) return;
    setup.rules.voiceLang = b.dataset.lang;
    FX.play('click');
    renderVoiceRule();
  });

  /* --- question bank --- */
  function renderBank(msg) {
    const stats = Bank.stats();
    const total = Bank.all().length;
    $('#bank-count').innerHTML = `<b>${total}</b> ${T('questions')}`;

    const src = Bank.source();
    const status = src === 'notion'
      ? T('Your full <b>Notion bank</b> — {n} questions across all {cats} disciplines, difficulty taken from your colour coding. <span class="ok">Ready.</span>', { n: total, cats: CATEGORY_IDS.length })
      : src === 'sample'
        ? T('Running on the built-in <b>sample bank</b> ({n} questions). The Notion export is missing — check <code>js/questions.js</code>.', { n: total })
        : T('Loaded from <b>{src}</b> ({n} questions). <span class="ok">Ready.</span>', { src: esc(src), n: total });
    // While a translation is partial, say so rather than letting a French
    // player meet English cards with no explanation.
    let coverage = '';
    if (Cards.current() !== 'en') {
      const c = Cards.coverage(Bank.all());
      coverage = c.done >= c.total
        ? `<br><span class="ok">${T('All {n} cards are translated.', { n: c.total })}</span>`
        : `<br><span class="warn">${T('{done} of {total} cards translated', { done: c.done, total: c.total })}</span> — ${T('the rest are dealt in English, and scored in English.')}`;
      // A translation whose English has since been edited is withheld, not shown.
      if (c.stale) {
        coverage += `<br><span class="warn">${T('{n} translation(s) are out of date', { n: c.stale })}</span> — ${T('their English has changed since; those cards stay in English until re-translated.')}`;
      }
    }
    $('#bank-status').innerHTML = (msg || status) + coverage;

    $('#bank-grid').innerHTML =
      `<div></div>` + DIFFICULTY_IDS.map((d) => `<div class="bg-h">${DIFF_DOT[d]}</div>`).join('')
      + CATEGORY_IDS.map((c) => {
        const cat = CATEGORIES[c];
        return `<div class="bg-cat"><span>${cat.icon}</span>${esc(T(cat.short))}</div>`
          + DIFFICULTY_IDS.map((d) => {
            const n = stats[c][d];
            return `<div class="bg-cell ${n > 0 ? 'has' : 'empty'}">${n}</div>`;
          }).join('');
      }).join('');
    validate();
  }

  /* --- start ---
     The dock above the button reads the setup back: either what is
     still missing, or what pressing Start is about to begin. */
  /** How many questions the bank holds in the one discipline a
      one-discipline game would spend the whole evening on. */
  function soloBankCount() {
    const stats = Bank.stats();
    return DIFFICULTY_IDS.reduce((s, d) => s + stats[setup.rules.soloCategory][d], 0);
  }

  /** One step's node: filled ✓ when done, its number otherwise. */
  function stepNode(sel, done, n) {
    const el = $(sel); if (!el) return;
    el.classList.toggle('done', done);
    el.textContent = done ? '✓' : n;
  }

  /** The sticky "Your game" bar, the step nodes and the spine fill — the
      running recap of the game being built. Reads back either what is
      still missing or what pressing Start is about to begin. */
  function renderResume(enough, hasQ, soloEmpty) {
    const step2ok = hasQ && !soloEmpty;   // a playable challenge is on the table

    // --- the spine: nodes done, and the fill that climbs through them ---
    stepNode('#node-players', enough, '1');
    stepNode('#node-challenge', step2ok, '2');
    const done = (enough ? 1 : 0) + (step2ok ? 1 : 0);
    const fill = $('#flow-fill');
    if (fill) fill.style.height = done === 0 ? '6%' : done === 1 ? '52%' : '100%';

    // --- the per-step status pills ---
    const sp = $('#status-players');
    if (sp) {
      if (enough) { sp.className = 'stage-status done'; sp.textContent = T('Ready · {n}', { n: setup.players.length }); }
      else { sp.className = 'stage-status pending'; sp.textContent = T('Add a player'); }
    }
    const sc = $('#status-challenge');
    if (sc) {
      if (step2ok) { sc.className = 'stage-status done'; sc.textContent = T('Ready'); }
      else { sc.className = 'stage-status pending'; sc.textContent = hasQ ? T('Empty discipline') : T('No questions'); }
    }

    // --- the summary bar itself ---
    const bar = $('#game-summary');
    if (bar) {
      const items = [];
      if (setup.players.length) {
        const avs = setup.players.slice(0, 5).map((name, i) =>
          `<span class="gb-av" style="background:${ink(PLAYER_COLORS[i % PLAYER_COLORS.length])}">${esc(name[0].toUpperCase())}</span>`).join('');
        const more = setup.players.length > 5 ? `<span class="gb-av gb-more">+${setup.players.length - 5}</span>` : '';
        items.push(`<span class="gb-item"><span class="gi-l">${T('Players')}</span><span class="gb-avs">${avs}${more}</span></span>`);
      } else {
        items.push(`<span class="gb-item pending"><span class="gi-l">${T('Players')}</span><span class="gi-v">0</span></span>`);
      }

      if (step2ok) {
        const solo = isSolo();
        const oneEach = setup.rules.challengeMode === 'one-each';
        const c = solo
          ? soloChallenge(setup.soloId, setup.rules.soloCategory)
          : Game.challengeById(oneEach ? ONE_EACH_ID : setup.challengeId);
        const cat = CATEGORIES[setup.rules.soloCategory];
        const name = `${esc(T(c.name))}${solo ? ` <span style="color:${ink(cat.color)}">${cat.icon}</span>` : ''}`;
        items.push(`<span class="gb-item"><span class="gi-l">${T('Challenge')}</span><span class="gi-v">${name}</span></span>`);
        items.push(`<span class="gb-item"><span class="gi-l">${T('Length')}</span><span class="gi-v">${estHours(c.est)}</span></span>`);
      }

      items.push(`<span class="gb-item"><span class="gi-l">${T('Rules')}</span><span class="gi-v">${esc(presetLabel(currentPreset()))}</span></span>`);

      if (enough && step2ok) {
        items.push(`<span class="gb-item ready"><span class="gi-v">✓ ${T('Ready')}</span></span>`);
      } else {
        const why = !hasQ ? T('No questions in the bank')
          : soloEmpty ? T('No {cat} questions — pick another discipline', { cat: esc(T(CATEGORIES[setup.rules.soloCategory].short)) })
            : T('Add a player to begin');
        items.push(`<span class="gb-item pending"><span class="gi-v">${why}</span></span>`);
      }
      bar.innerHTML = items.join('');
    }

    const btn = $('#start-btn');
    if (btn) btn.disabled = !(enough && step2ok);
  }

  function validate() {
    // One player is a valid game — a solo round against the challenge, with
    // no steals or Monkeys to call (both need someone else at the table).
    const enough = setup.players.length >= 1;
    const hasQ = Bank.all().length > 0;
    // A one-discipline game with nothing in that discipline has no game in it.
    const soloEmpty = hasQ && isSolo() && soloBankCount() === 0;
    $('#player-hint').textContent = !enough
      ? T('Add a player to begin. Everyone plays around this one screen, taking turns.')
      : setup.players.length === 1
        ? T('Just you — a solo round. Add more to play around the table.')
        : T('{n} players. Everyone plays around this one screen, taking turns.', { n: setup.players.length });
    renderResume(enough, hasQ, soloEmpty);
  }

  $('#start-btn').addEventListener('click', () => {
    FX.play('deal');
    Game.start(setup.players, setup.rules, challengeChoice());
    showScreen('screen-game');
  });

  /* ============================================================
     GAME SCREEN
     ============================================================ */
  let primaryAction = null;   // what Space / Enter triggers
  let rolling = false;
  let timerId = null;

  function stopTimer() { if (timerId) { clearInterval(timerId); timerId = null; } }

  /* --- the microphone, as the screen sees it -------------------------
     Game state holds the attempts that have been scored; this holds the
     one in flight, which is not the game's business. `key` ties it to a
     card and a speaker, so a new question — or the same question passed
     to a stealer — starts clean.
  ------------------------------------------------------------------- */
  let mic = { status: 'idle', text: '', error: null, key: null };
  let autoId = null;
  let shown = null;   // the panel state the screen has already scrolled to

  function clearAuto() { if (autoId) { clearTimeout(autoId); autoId = null; } }

  function micKey(S) {
    const t = S.turn;
    const who = S.phase === 'steal-answer' && t.steal ? t.steal.stealerId : t.answererId;
    return `${t.question ? t.question.id : '—'}|${who}|${t.escapesUsed}`;
  }

  function resetMic(key) {
    Speech.cancel();
    mic = { status: 'idle', text: '', error: null, key };
  }

  Game.on(render);

  function render(S) {
    if (!S) return;
    if (S.phase === 'victory') { renderVictory(S); return; }
    $('#round-no').textContent = S.round;
    renderStage(S);
    renderSide(S);
    renderRail(S);
    renderLog(S);
  }

  /* ---------------- STAGE ---------------- */
  function renderStage(S) {
    const stage = $('#stage');
    const p = Game.answerer();
    const t = S.turn;
    primaryAction = null;
    clearAuto();
    if (S.phase !== 'question' && S.phase !== 'steal-answer') {
      stopTimer();
      if (mic.status !== 'idle' || mic.key) resetMic(null);
    }

    switch (S.phase) {

      /* --- whose turn --- */
      case 'turn-intro': {
        const onStreak = t.streak > 1;
        const locked = Game.soloCategory();
        stage.innerHTML = `
          <div class="turn-intro">
            ${onStreak ? `<div class="streak-banner">${I18N.t('🔥 On a roll — question {n} of {limit}', { n: t.streak, limit: S.rules.streakLimit })}</div>` : ''}
            <p class="turn-kicker">${onStreak ? I18N.t('Still you — you earned another') : I18N.t('Round {n} · it\'s your turn', { n: S.round })}</p>
            <h2 class="turn-name" style="color:${ink(p.color)}">${esc(p.name)}</h2>
            <p class="turn-sub">${onStreak
              ? I18N.t('Get this one too and {rest}.', { rest: t.streak < S.rules.streakLimit ? I18N.t('you go again') : I18N.t('you still hand over — {limit} in a row is the cap', { limit: S.rules.streakLimit }) })
              : locked
                ? I18N.t('Throw the difficulty die — the discipline is already settled.')
                : I18N.t('Throw both dice to see what you\'re up against.')}</p>
            ${diceRow(null, null)}
            <div class="center-actions">
              <button class="btn btn-primary btn-lg" id="roll-btn">🎲 ${locked ? I18N.t('Throw the die') : I18N.t('Throw the dice')}</button>
              ${p.escapes > 0 ? '' : ''}
            </div>
          </div>`;
        $('#roll-btn').onclick = doRoll;
        primaryAction = doRoll;
        break;
      }

      /* --- helper's free question --- */
      case 'bonus-intro': {
        stage.innerHTML = `
          <div class="turn-intro">
            <div class="bonus-banner">🐒 ${I18N.t('Monkey reward — free question')}</div>
            <p class="turn-kicker">${I18N.t('You helped. Now claim your card.')}</p>
            <h2 class="turn-name" style="color:${ink(p.color)}">${esc(p.name)}</h2>
            <p class="turn-sub">${Game.soloCategory()
              ? I18N.t('No dice. Pick <b>any</b> difficulty you like.')
              : I18N.t('No dice. Pick <b>any</b> category and <b>any</b> difficulty you like.')}</p>
            <div class="center-actions">
              <button class="btn btn-primary btn-lg" id="pick-btn">${I18N.t('Choose my card')}</button>
            </div>
          </div>`;
        const go = () => { FX.play('click'); Game.beginChoice(); };
        $('#pick-btn').onclick = go;
        primaryAction = go;
        break;
      }

      /* --- dice tumbling --- */
      case 'rolling': {
        stage.innerHTML = `
          <div class="turn-intro">
            <p class="turn-kicker">${I18N.t('{p} is rolling…', { p: esc(p.name) })}</p>
            ${diceRow(null, null, true)}
          </div>`;
        animateDice(S);
        break;
      }

      /* --- pick a category --- */
      case 'choose-category': {
        stage.innerHTML = `
          <h2 class="picker-title">🎯 ${I18N.t('Your choice')}</h2>
          <p class="picker-sub">${t.isBonus ? I18N.t('Pick any discipline.') : I18N.t('The category die landed on <b>choose</b>. Pick your discipline.')}</p>
          <div class="picker-grid">
            ${CATEGORY_IDS.map((c) => {
              const cat = CATEGORIES[c];
              return `<button class="pick" data-cat="${c}"
                        style="border-color:${ink(cat.color)}55;background:rgba(${cat.glow},.07)"
                        onmouseover="this.style.borderColor='${ink(cat.color)}';this.style.boxShadow='0 10px 30px rgba(${cat.glow},.25)'"
                        onmouseout="this.style.borderColor='${ink(cat.color)}55';this.style.boxShadow='none'">
                        <span class="pick-icon">${cat.icon}</span>
                        <span class="pick-name" style="color:${ink(cat.color)}">${esc(I18N.t(cat.label))}</span>
                      </button>`;
            }).join('')}
          </div>`;
        stage.querySelectorAll('[data-cat]').forEach((b) => b.onclick = () => {
          FX.play('click'); Game.chooseCategory(b.dataset.cat);
        });
        break;
      }

      /* --- pick a difficulty --- */
      case 'choose-difficulty': {
        const cat = CATEGORIES[t.category];
        // How much this discipline still owes them — the whole basis of the choice.
        const g = Game.progressFor(p).find((x) => x.category === t.category);
        const need = g ? g.points - g.have : 0;
        stage.innerHTML = `
          <h2 class="picker-title">🎯 ${I18N.t('Your choice')}</h2>
          <p class="picker-sub">${cat.icon} <b style="color:${ink(cat.color)}">${esc(I18N.t(cat.label))}</b> —
            ${need > 0
              ? (need > 1
                ? I18N.t('you need <b style="color:{color}">{n} more points</b> there. How greedy are you?', { color: ink(cat.color), n: need })
                : I18N.t('you need <b style="color:{color}">{n} more point</b> there. How greedy are you?', { color: ink(cat.color), n: need }))
              : I18N.t('already banked. Nothing to win here — play it for the sport.')}</p>
          <div class="picker-grid">
            ${DIFFICULTY_IDS.map((d) => {
              const df = DIFFICULTIES[d];
              const n = Bank.remaining(t.category, d);
              const finishes = need > 0 && df.points >= need;
              return `<button class="pick ${n === 0 ? 'disabled' : ''}" data-diff="${d}"
                        style="border-color:${ink(df.color)}55;background:rgba(${df.glow},.07)"
                        onmouseover="this.style.borderColor='${ink(df.color)}';this.style.boxShadow='0 10px 30px rgba(${df.glow},.25)'"
                        onmouseout="this.style.borderColor='${ink(df.color)}55';this.style.boxShadow='none'">
                        <span class="pick-icon">${DIFF_DOT[d]}</span>
                        <span class="pick-name" style="color:${ink(df.color)}">${esc(I18N.t(df.label))}</span>
                        <span class="pick-pts" style="color:${ink(df.color)}">+${df.points} pt${df.points > 1 ? 's' : ''}</span>
                        <span class="pick-meta">${finishes ? I18N.t('finishes it') + ' · ' : ''}${I18N.t('{n} left', { n })}</span>
                      </button>`;
            }).join('')}
          </div>`;
        stage.querySelectorAll('[data-diff]').forEach((b) => b.onclick = () => {
          FX.play('click'); Game.chooseDifficulty(b.dataset.diff);
        });
        break;
      }

      /* --- dice resolved, about to draw --- */
      case 'ready': {
        const cat = CATEGORIES[t.category], df = DIFFICULTIES[t.difficulty];
        stage.innerHTML = `
          <div class="turn-intro">
            <p class="turn-kicker">${I18N.t('{p} draws', { p: esc(p.name) })}</p>
            ${diceRow(t.category, t.difficulty)}
            <p class="turn-sub" style="margin-top:24px">
              <b style="color:${ink(cat.color)}">${cat.icon} ${esc(I18N.t(cat.label))}</b> ·
              <b style="color:${ink(df.color)}">${DIFF_DOT[t.difficulty]} ${esc(I18N.t(df.label))}</b>
            </p>
            <div class="center-actions">
              <button class="btn btn-primary btn-lg" id="draw-btn">${I18N.t('Draw the question')}</button>
              ${p.escapes > 0 ? `<button class="btn help-btn" id="escape-btn">🪂 ${I18N.t('Escape')} <span class="count">${p.escapes}</span></button>` : ''}
            </div>
          </div>`;
        const go = () => { FX.play('deal'); Game.drawQuestion(); };
        $('#draw-btn').onclick = go;
        primaryAction = go;
        if ($('#escape-btn')) $('#escape-btn').onclick = () => { FX.play('escape'); Game.useEscape(); };
        break;
      }

      /* --- the question --- */
      case 'question': {
        syncMic(S);
        stage.innerHTML = questionCard(S, 'answering');
        wireQuestion(S, 'answering');
        if (!t.answerShown) startTimer(S);   // nothing left to time once it's revealed
        break;
      }

      /* --- missed: who buzzed in? --- */
      case 'steal-pick': {
        const others = S.players.filter((x) => x.id !== p.id);
        stage.innerHTML = `
          <h2 class="picker-title steal-title">⚡ ${I18N.t('Up for grabs!')}</h2>
          <p class="picker-sub">${I18N.t('<b>{p}</b> missed it. Who buzzed in first? Get it right and the card is yours.', { p: esc(p.name) })}</p>
          <div class="picker-grid">
            ${others.map((o) => `
              <button class="pick steal-pick-btn" data-stealer="${o.id}" style="border-color:${ink(o.color)}55"
                      onmouseover="this.style.borderColor='${ink(o.color)}';this.style.boxShadow='0 10px 30px ${ink(o.color)}33'"
                      onmouseout="this.style.borderColor='${ink(o.color)}55';this.style.boxShadow='none'">
                <span class="pick-icon" style="color:${ink(o.color)}">⚡</span>
                <span class="pick-name">${esc(o.name)}</span>
                <span class="pick-meta">${Game.totalHave(o)}/${Game.totalNeeded(o)} pts</span>
              </button>`).join('')}
          </div>
          <div class="center-actions" style="margin-top:24px">
            <button class="btn btn-ghost" id="no-steal">${I18N.t('Nobody went for it →')}</button>
          </div>`;
        stage.querySelectorAll('[data-stealer]').forEach((b) => b.onclick = () => {
          FX.play('monkey'); Game.pickStealer(b.dataset.stealer);
        });
        const skip = () => { FX.play('click'); Game.noSteal(); };
        $('#no-steal').onclick = skip;
        primaryAction = skip;
        break;
      }

      /* --- the stealer's one shot --- */
      case 'steal-answer': {
        syncMic(S);
        stage.innerHTML = questionCard(S, 'stealing');
        wireQuestion(S, 'stealing');
        startTimer(S);
        break;
      }

      /* --- choose who to ask --- */
      case 'monkey-pick': {
        const others = S.players.filter((x) => x.id !== p.id);
        stage.innerHTML = `
          <h2 class="picker-title">🐒 ${I18N.t('Call a Monkey')}</h2>
          <p class="picker-sub">${I18N.t('Who do you want a hint from? If their hint lands, <b>they</b> get a free question afterwards.')}</p>
          <div class="picker-grid">
            ${others.map((o) => `
              <button class="pick" data-helper="${o.id}" style="border-color:${ink(o.color)}55;background:var(--raise)"
                      onmouseover="this.style.borderColor='${ink(o.color)}'" onmouseout="this.style.borderColor='${ink(o.color)}55'">
                <span class="pick-icon" style="color:${ink(o.color)}">👤</span>
                <span class="pick-name">${esc(o.name)}</span>
                <span class="pick-meta">${Game.totalHave(o)}/${Game.totalNeeded(o)} pts</span>
              </button>`).join('')}
          </div>
          <div class="center-actions" style="margin-top:24px">
            <button class="btn btn-ghost" id="cancel-monkey">${I18N.t('Never mind')}</button>
          </div>`;
        stage.querySelectorAll('[data-helper]').forEach((b) => b.onclick = () => {
          FX.play('monkey'); Game.pickHelper(b.dataset.helper);
        });
        $('#cancel-monkey').onclick = () => Game.cancelMonkey();
        break;
      }

      /* --- did the helper earn their card? --- */
      case 'monkey-judge': {
        const helper = Game.playerById(t.helperId);
        stage.innerHTML = `
          <div class="verdict">
            <div class="verdict-emoji">🐒</div>
            <h2>${I18N.t('Did {p} help?', { p: esc(helper.name) })}</h2>
            <p>${I18N.t('The table decides. A hint that genuinely got {p} there earns {helper} a free question of their own choosing, right now.', { p: esc(p.name), helper: esc(helper.name) })}</p>
            <div class="center-actions">
              <button class="btn btn-good btn-lg" id="helped-yes">${I18N.t('Yes — they earned it')}</button>
              <button class="btn btn-bad btn-lg" id="helped-no">${I18N.t('No, not really')}</button>
            </div>
          </div>`;
        $('#helped-yes').onclick = () => { FX.play('monkey'); Game.judgeHelper(true); };
        $('#helped-no').onclick = () => { FX.play('click'); Game.judgeHelper(false); };
        break;
      }

      /* --- result of the turn, with the answer for everyone to learn from --- */
      case 'turn-end': {
        const cat = CATEGORIES[t.category], df = DIFFICULTIES[t.difficulty];
        const stolen = t.steal && t.steal.result === 'correct';
        const winnerP = t.result === 'correct' ? p : (stolen ? Game.playerById(t.steal.stealerId) : null);
        const goesAgain = !S.pendingBonus && S.pendingContinue;
        const nextUp = S.pendingBonus
          ? I18N.t('{name} (monkey reward)', { name: Game.playerById(S.pendingBonus).name })
          : S.pendingContinue
            ? I18N.t('{name} again', { name: Game.playerById(S.pendingContinue.playerId).name })
            : S.players[(S.turnIndex + 1) % S.players.length].name;
        const cappedOut = t.result === 'correct' && !t.isBonus && !S.pendingContinue
          && S.rules.streakLimit > 1 && t.streak >= S.rules.streakLimit;

        let emoji, headline, sub;
        if (t.result === 'correct') {
          emoji = '🎉';
          headline = df.points > 1 ? I18N.t('+{n} points!', { n: df.points }) : I18N.t('+{n} point!', { n: df.points });
          if (goesAgain) sub = I18N.t('{p} keeps the dice — question {n} of {limit}.', { p: p.name, n: S.pendingContinue.streak, limit: S.rules.streakLimit });
          else if (cappedOut) sub = I18N.t('{limit} in a row — that\'s the limit. Turn passes.', { limit: S.rules.streakLimit });
        } else if (stolen) {
          emoji = '⚡'; headline = I18N.t('{p} stole it!', { p: winnerP.name });
          sub = I18N.t('{p} missed, and the table pounced.', { p: p.name });
        } else if (t.steal && t.steal.stealerId) {
          emoji = '💀'; headline = I18N.t('Nobody got it');
          sub = I18N.t('{p} could not steal it either — the card goes back in the deck.', { p: Game.playerById(t.steal.stealerId).name });
        } else {
          emoji = '💀'; headline = I18N.t('No card this time');
          sub = I18N.t('{p} keeps their helps but leaves empty-handed.', { p: p.name });
        }

        stage.innerHTML = `
          <div class="verdict wide">
            <div class="verdict-emoji">${emoji}</div>
            <h2 ${winnerP ? `style="color:${ink(winnerP.color)}"` : ''}>${esc(headline)}</h2>
            ${sub ? `<p>${esc(sub)}</p>` : ''}
            ${winnerP ? `
              <div class="card-won" style="border-color:${ink(cat.color)};background:rgba(${cat.glow},.12);color:${ink(cat.color)}">
                <span class="cw-icon">${cat.icon}</span>
                <span class="cw-name">${esc(I18N.t(cat.label))}</span>
                <span class="cw-diff">${DIFF_DOT[t.difficulty]} ${esc(I18N.t(df.label))}</span>
                <span class="cw-pts">+${df.points}</span>
              </div>` : ''}
            ${answerRecap(S)}
            ${t.question ? `<div class="verdict-answer">${answerBlock(t.question)}</div>` : ''}
            <div class="center-actions">
              <button class="btn btn-primary btn-lg" id="next-btn">${goesAgain
                ? `🔥 ${I18N.t('Keep going: {name} →', { name: esc(Game.playerById(S.pendingContinue.playerId).name) })}`
                : I18N.t('Next: {name} →', { name: esc(nextUp) })}</button>
            </div>
          </div>`;
        const go = () => { FX.play('click'); Game.next(); };
        $('#next-btn').onclick = go;
        primaryAction = go;
        break;
      }
    }
  }

  /* ---------------- dice ---------------- */
  function dieFace(kind, value) {
    if (value == null) return { icon: '❔', label: '—', sub: '', color: null };
    if (value === 'choose') return { icon: '🎯', label: I18N.t('YOUR CHOICE'), sub: I18N.t('pick anything'), color: '#ffd23f' };
    if (kind === 'category') {
      const c = CATEGORIES[value];
      return { icon: c.icon, label: I18N.t(c.label), sub: '', color: ink(c.color) };
    }
    const d = DIFFICULTIES[value];
    return { icon: DIFF_DOT[value], label: I18N.t(d.label), sub: '', color: ink(d.color) };
  }

  function dieHTML(kind, label, value, isRolling) {
    const f = dieFace(kind, value);
    const cls = [
      'die',
      isRolling ? 'rolling' : (value != null ? 'settled' : ''),
      value === 'choose' ? 'choose-face' : '',
    ].filter(Boolean).join(' ');
    return `<div class="${cls}" data-die="${kind}" ${f.color && !isRolling ? `style="border-color:${ink(f.color)}66;box-shadow:var(--die-shadow),0 0 24px ${ink(f.color)}22"` : ''}>
      <div class="die-label">${label}</div>
      <div class="die-face">${f.icon}</div>
      <div class="die-value" ${f.color && !isRolling ? `style="color:${ink(f.color)}"` : ''}>${esc(f.label)}${f.sub ? `<small>${esc(f.sub)}</small>` : ''}</div>
    </div>`;
  }

  /** The discipline in a one-discipline game: not a die at all, so it is
      drawn as the settled tile it is and never tumbles. It still earns its
      place next to the die — it is what the difficulty is being chosen
      against, and the newest player at the table has to see it. */
  function lockedCatHTML(cat) {
    const c = CATEGORIES[cat];
    return `<div class="die locked" style="border-color:${ink(c.color)}66;box-shadow:var(--die-shadow),0 0 24px ${ink(c.color)}22">
      <div class="die-label">${I18N.t('Tonight · Discipline')}</div>
      <div class="die-face">${c.icon}</div>
      <div class="die-value" style="color:${ink(c.color)}">${esc(I18N.t(c.label))}<small>${I18N.t('no dice')}</small></div>
    </div>`;
  }

  function diceRow(cat, diff, isRolling) {
    const locked = Game.soloCategory();
    return `<div class="dice-row">
      ${locked ? lockedCatHTML(locked) : dieHTML('category', I18N.t('Die N-1 · Category'), cat, isRolling)}
      ${dieHTML('difficulty', I18N.t('Die N-2 · Difficulty'), diff, isRolling)}
    </div>`;
  }

  function doRoll() {
    if (rolling) return;
    Game.roll();
  }

  function animateDice(S) {
    if (rolling) return;          // never run two tumbles at once
    rolling = true;
    const t = S.turn;
    const catEl = document.querySelector('[data-die="category"]');
    const diffEl = document.querySelector('[data-die="difficulty"]');
    if (!diffEl) { rolling = false; Game.rollSettled(); return; }
    // Only one die is in the air in a one-discipline game.
    const hasCat = !!(catEl && t.dice && t.dice.category);

    const paint = (el, kind, value, spinning) => {
      const f = dieFace(kind, value);
      el.querySelector('.die-face').textContent = f.icon;
      const v = el.querySelector('.die-value');
      v.innerHTML = esc(f.label) + (f.sub && !spinning ? `<small>${esc(f.sub)}</small>` : '');
      v.style.color = spinning ? '' : (f.color || '');
      el.classList.toggle('choose-face', !spinning && value === 'choose');
      if (!spinning) {
        el.classList.remove('rolling');
        el.classList.add('settled');
        if (f.color) el.style.boxShadow = `var(--die-shadow), 0 0 24px ${ink(f.color)}33`;
      }
    };

    let step = 0;
    const TOTAL = 20;
    const tickOnce = () => {
      const spinCat = hasCat && step < TOTAL - 3;      // category die stops slightly first
      const spinDiff = step < TOTAL;
      if (spinCat) paint(catEl, 'category', DIE_CATEGORY[(Math.random() * DIE_CATEGORY.length) | 0], true);
      else if (hasCat && step === TOTAL - 3) { paint(catEl, 'category', t.dice.category, false); FX.play('land'); }
      if (spinDiff) paint(diffEl, 'difficulty', DIE_DIFFICULTY[(Math.random() * DIE_DIFFICULTY.length) | 0], true);

      FX.play('tick');
      step++;
      if (step > TOTAL) {
        paint(diffEl, 'difficulty', t.dice.difficulty, false);
        FX.play('land');
        setTimeout(() => { rolling = false; Game.rollSettled(); }, 850);
        return;
      }
      // ease out: fast then slow
      const delay = 45 + Math.pow(step / TOTAL, 3) * 190;
      setTimeout(tickOnce, delay);
    };
    tickOnce();
  }

  /* ---------------- question card ----------------
     mode: 'answering' = the turn holder is up
           'stealing'  = someone buzzed in on a miss                        */
  function questionCard(S, mode) {
    const t = S.turn;
    const q = t.question;
    const holder = Game.answerer();
    const stealing = mode === 'stealing';
    const onSpot = stealing ? Game.playerById(t.steal.stealerId) : holder;
    const revealed = t.answerShown;
    const cat = CATEGORIES[t.category], df = DIFFICULTIES[t.difficulty];
    const helper = t.helperId ? Game.playerById(t.helperId) : null;

    const pick = Judge.pick(q);
    const choicesHTML = pick ? pickRow(S, pick, revealed) : '';

    const answerHTML = revealed ? answerBlock(q) : '';

    // With the microphone judging, the table's own buttons stay — they are
    // the override, not the main road, so they take a back seat.
    const speaking = voiceOn(S);
    const judgeCls = speaking ? 'btn-ghost subtle' : 'btn-good btn-lg';
    const missCls = speaking ? 'btn-ghost subtle' : 'btn-bad btn-lg';

    const actions = stealing
      ? `<button class="btn ${judgeCls}" id="steal-yes">✓ ${speaking ? T('Overrule: stolen') : T('Stolen — {name} takes the card', { name: esc(onSpot.name) })}</button>
         <button class="btn ${missCls}" id="steal-no">✕ ${speaking ? T('Overrule: missed') : T('Missed it too')}</button>`
      : `${revealed ? `<button class="btn ${judgeCls}" id="judge-yes">✓ ${speaking ? T('Overrule: got it') : T('Got it')}</button>` : ''}
         <button class="btn ${missCls}" id="judge-no">✕ ${speaking ? T('Overrule: missed') : (revealed ? T("I was wrong") : T("I don't know"))}</button>
         ${(holder.monkeys > 0 && !t.monkeyUsed && S.players.length > 1) ? `<button class="btn help-btn" id="monkey-btn">🐒 ${T('Monkey')} <span class="count">${holder.monkeys}</span></button>` : ''}
         ${holder.escapes > 0 ? `<button class="btn help-btn" id="escape-btn">🪂 ${T('Escape')} <span class="count">${holder.escapes}</span></button>` : ''}
         ${!revealed && S.rules.stealOnMiss
            ? `<button class="btn btn-ghost subtle" id="show-answer" title="${esc(T('Reveals the answer to everyone — no steal after this'))}">👁 ${T('Show answer')}</button>`
            : (!revealed ? `<button class="btn btn-ghost subtle" id="show-answer">👁 ${T('Show answer')}</button>` : '')}`;

    return `
      <div class="qcard ${stealing ? 'stealing' : ''}">
        <div class="qcard-top">
          <div class="qcard-tags">
            <span class="tag" style="color:${ink(cat.color)};border-color:${ink(cat.color)}55;background:rgba(${cat.glow},.10)">${cat.icon} ${esc(T(cat.label))}</span>
            <span class="tag" style="color:${ink(df.color)};border-color:${ink(df.color)}55;background:rgba(${df.glow},.10)">${DIFF_DOT[t.difficulty]} ${esc(T(df.label))}</span>
            <span class="tag" style="color:${ink(onSpot.color)};border-color:${ink(onSpot.color)}55;background:var(--raise)">👤 ${esc(onSpot.name)}</span>
            ${t.isBonus ? `<span class="tag" style="color:#ffd23f;border-color:#ffd23f55;background:rgba(255,210,63,.1)">🐒 ${T('Monkey reward')}</span>` : ''}
            ${(!t.isBonus && t.streak > 1) ? `<span class="tag" style="color:#ff9330;border-color:#ff933055;background:rgba(255,147,48,.1)">🔥 ${T('Streak {n}/{limit}', { n: t.streak, limit: S.rules.streakLimit })}</span>` : ''}
            ${stealing ? `<span class="tag steal-tag">⚡ ${T('Steal')}</span>` : ''}
          </div>
          <div class="qcard-timer" id="qtimer"></div>
        </div>
        <div class="qcard-body">
          <p class="qtext">${esc(questionText(q, pick))}</p>
          ${q.image ? `<div class="qimage"><img src="${esc(q.image)}" alt="${esc(T('Image for this question'))}" loading="lazy"></div>` : ''}
          ${choicesHTML}
          ${helper && !stealing ? `<div class="monkey-banner"><span class="big">🐒</span><div>${T('<b>{name}</b> has been called in for a hint — talk it through out loud.', { name: esc(helper.name) })}</div></div>` : ''}
          ${stealing ? `<div class="monkey-banner steal"><span class="big">⚡</span><div>${T('<b>{holder}</b> missed it. <b>{stealer}</b> buzzed in — same question, {tries}, no helps.', { holder: esc(holder.name), stealer: esc(onSpot.name), tries: speaking ? triesLabel(Game.triesFor()) : T('one shot') })}</div></div>` : ''}
          ${speaking ? voicePanel(S) : ''}
          ${answerHTML}
        </div>
        <div class="qcard-actions">${actions}</div>
      </div>`;
  }

  /* ============================================================
     PICKING IT — true/false and multiple choice as buttons

     Roughly three cards in ten are answered by choosing rather than by
     talking: 222 true/false and 191 multiple choice, most of the latter
     with their options written inside the question rather than in a
     column of their own (js/judge.js pulls them back out). Those are
     tapped, not recited, and the tap is the answer — the game already
     knows which button was right, so it settles the card the way the
     microphone does. The table's ✓ / ✕ never leave the screen: they
     become the overrule, for the card the bank has wrong.
     ============================================================ */

  /** The question as it should read on screen. When the options were
      lifted out of the question text they must not also stay in it, so
      what is shown is the part that is actually being asked. The card in
      the bank is untouched — ✎ Fix this card still edits the real thing. */
  function questionText(q, pick) {
    if (!pick || !pick.stem) return q.question;
    // "…tissues will have regained ~35%? ~55%? ~75%? of their strength?" —
    // the options sat in the middle of the sentence, so the rest of it
    // goes back on the end with the gap they left showing.
    const whole = pick.tail ? `${pick.stem} … ${pick.tail}` : pick.stem;
    return /[.!?:]$/.test(whole) ? whole : `${whole}?`;
  }

  /** The options as buttons. Before an answer they are live; after one
      the tapped button says how it went — and only the tapped one, because
      lighting up the right answer here would hand the card to the stealer
      on a card that still has three options left to guess between. */
  function pickRow(S, pick, revealed) {
    const t = S.turn;
    const choices = pickChoices(pick);
    const log = Game.answerState();
    const answered = !!(log && log.tries.length);
    const done = revealed || answered;
    const last = answered ? log.tries[log.tries.length - 1] : null;

    const buttons = choices.map((c, i) => {
      let cls = '';
      if (revealed) cls = i === pick.correct ? 'right' : (i === t.selectedChoice ? 'wrong' : '');
      else if (answered && i === t.selectedChoice) cls = last.pass ? 'right' : 'wrong';
      else if (i === t.selectedChoice) cls = 'picked';
      const key = pick.kind === 'tf' ? (i === 0 ? '✓' : '✕') : 'ABCDE'[i];
      return `<button class="qchoice ${cls}" data-choice="${i}" ${done ? 'disabled' : ''}>
                <span class="letter">${key}</span><span>${esc(c)}</span></button>`;
    }).join('');

    return `<div class="qchoices ${pick.kind === 'tf' ? 'verdict' : ''}">${buttons}</div>
            ${!voiceOn(S) && answered ? pickVerdict(S, last) : ''}`;
  }

  /** What the tap did, for a table that is not using the microphone —
      the microphone panel says all of this itself, and says it better. */
  function pickVerdict(S, last) {
    const msg = last.pass ? T('✓ That is the one')
      : last.unheard ? T('That did not name one of the options')
        : `✕ ${T('That is not the one')}`;
    const after = last.pass
      ? T('Booking the card…')
      : Game.stealAhead()
        ? T('The card goes up for grabs.')
        : T('That is a miss.');
    return `<p class="pick-verdict ${last.pass ? 'pass' : 'wrong'}">
              <b>${msg}</b> <span>${esc(after)}</span></p>`;
  }

  /* ============================================================
     SAYING IT OUT LOUD
     The microphone panel, and what the game does with what it heard.
     ============================================================ */

  /** Which language to listen in: the table's choice, or the card's own. */
  function voiceLangFor(S, q) {
    const pick = S.rules.voiceLang || 'auto';
    return pick === 'auto' ? Judge.detect(`${q.question} ${q.answer}`) : pick;
  }

  function voiceOn(S) {
    return S.rules.voiceAnswers && (S.phase === 'question' || S.phase === 'steal-answer')
      && S.turn.question && !S.turn.answerShown;
  }

  /** The verdict on a pick: right one, wrong one, or none of them named.
      A closed card is graded on the option, not on the words of the
      answer — there is no half of "false" to have said — which is why
      `need` is a flat 1 and there is no near band. */
  function pickResult(pick, i, heard, lang) {
    const right = i >= 0 && i === pick.correct;
    return {
      heard, need: 1, score: right ? 1 : 0, pass: right,
      // Naming an option and naming the wrong one is a wrong answer;
      // saying something that names none of them is not even that.
      near: false, matched: [], missed: [], lang: lang || null,
      closed: pick.kind, choice: i, unheard: i < 0,
    };
  }

  /** Score one spoken or typed answer against the card in front of the
      player — as a pick where the card is a pick, and out of the answer's
      own words where it is not. */
  function scoreSpoken(S, text) {
    const t = S.turn;
    const q = t.question;
    const lang = voiceLangFor(S, q);
    const pick = Judge.pick(q);

    if (pick) {
      const i = pick.kind === 'tf'
        ? verdictIndex(Judge.matchTrueFalse(text, lang))
        : Judge.matchChoice(text, pick.choices, lang);
      return pickResult(pick, i, text, lang);
    }
    return Judge.score(text, q, { need: DIFFICULTIES[t.difficulty].pass, lang });
  }

  /* True is option 0 and false is option 1, everywhere — the two buttons,
     the card's own verdict, and what the microphone heard all count the
     same way, so a pick is one number from end to end. */
  const verdictIndex = (v) => (v == null ? -1 : v ? 0 : 1);
  const TF_LABELS = ['True', 'False'];

  /** The options as buttons: the card's own for a multiple choice, and
      true / false for a verdict card. */
  function pickChoices(pick) {
    return pick.kind === 'tf' ? TF_LABELS.map((l) => T(l)) : pick.choices;
  }

  /** The whole point: what happens after the game has made up its mind.
      A pass books the card itself — the same as the table pressing "Got
      it". Out of tries books the miss, which is what opens the steal. */
  function applyOutcome(S, outcome) {
    const stealing = S.phase === 'steal-answer';
    clearAuto();
    if (outcome === 'pass') {
      autoId = setTimeout(() => {
        autoId = null;
        FX.burst({ count: stealing ? 90 : 70, y: innerHeight * 0.5 });
        stealing ? Game.judgeSteal(true) : Game.judge(true);
      }, VOICE.autoJudgeDelay);
    } else if (outcome === 'fail') {
      autoId = setTimeout(() => {
        autoId = null;
        stealing ? Game.judgeSteal(false) : Game.judge(false);
      }, VOICE.autoMissDelay);
    }
    // 'retry' waits for the player to press the microphone again.
  }

  function listen(S) {
    const q = S.turn.question;
    if (!q) return;
    stopTimer();
    mic.status = 'listening';
    mic.text = '';
    mic.error = null;
    paintMic(S);

    const started = Speech.start({
      lang: voiceLangFor(S, q),
      onhear: (text) => { mic.text = text; paintMic(S); },
      onerror: (msg) => {
        mic.error = msg;
        mic.status = 'idle';
        FX.play('wrong');
        paintMic(S);
      },
      ondone: (text) => {
        if (mic.status !== 'listening') return;      // cancelled under us
        submitAnswer(S, text);
      },
    });
    if (!started) { mic.status = 'idle'; paintMic(S); }
  }

  /** Score whatever text came in — spoken or typed — the same way. Both
      paths land here so a typed answer gets the exact verdict a spoken
      one would, and the recap can't tell the two apart. */
  function submitAnswer(S, text) {
    mic.text = text;
    if (!text) { mic.status = 'idle'; mic.error = T('Nothing was heard. Try again.'); paintMic(S); return; }
    mic.status = 'scored';
    commit(S, scoreSpoken(S, text));
  }

  /** Tapped an option. That is the answer — the same commitment as saying
      it out loud, and settled the same way, because the game already knows
      which button was the right one. One tap, one shot: there is no more
      precise second go at a list of options, only the next option along. */
  function submitPick(S, i) {
    const pick = Judge.pick(S.turn.question);
    if (!pick || S.turn.answerShown) return;
    const log = Game.answerState();
    if (log && log.tries.length >= Game.triesFor()) return;    // already answered
    stopTimer();
    clearAuto();
    // A tap is an answer like any other, so where the microphone panel is
    // on screen it is the microphone panel that reports it — one place
    // saying what happened, whichever way the answer got there.
    const label = pickChoices(pick)[i];
    if (voiceOn(S)) { Speech.cancel(); mic.status = 'scored'; mic.text = label; mic.error = null; }
    commit(S, pickResult(pick, i, label));
  }

  /** Hand a scored answer to the game and play out what it says to do. */
  function commit(S, result) {
    FX.play(result.pass ? 'correct' : 'wrong');
    // Recording the attempt re-renders the card with the verdict on it.
    const outcome = Game.recordAnswer(result);
    applyOutcome(Game.state(), outcome);
  }

  /** Typed answer, the fast path for anyone who'd rather not say it out
      loud — same commit-before-reveal shape, same scoring, no microphone. */
  function submitTyped(S) {
    const input = document.querySelector('#type-input');
    if (!input) return;
    const text = input.value.trim();
    if (!text) { input.focus(); return; }
    stopTimer();
    submitAnswer(S, text);
  }

  /** Repaint just the panel. Listening must not go through render(),
      which would rebuild the card and lose the live transcript. */
  function paintMic(S) {
    const el = document.querySelector('.voice-panel');
    if (!el) return;
    el.outerHTML = voicePanel(S);
    wireVoice(S);
  }

  const pct = (x) => `${Math.round(x * 100)}%`;

  /** "one shot" reads; "try 1 of 1" does not. */
  const triesLabel = (n) => (n === 1 ? T('one shot') : T('{n} tries', { n }));

  function voicePanel(S) {
    const t = S.turn;
    const v = Game.answerState();
    const tries = Game.triesFor();
    const used = v ? v.tries.length : 0;
    const last = v && v.tries.length ? v.tries[v.tries.length - 1] : null;
    const bar = DIFFICULTIES[t.difficulty].pass;
    const df = DIFFICULTIES[t.difficulty];
    const who = Game.spotlight();
    const blocked = Speech.unavailableReason();
    const closed = Judge.closedKind(t.question);

    // A closed card is not scored out of the answer, so it does not carry
    // the colour's bar — what it carries instead is the single try.
    const need = closed === 'tf'
      ? T('{dot} say <b style="color:{color}">true or false</b>', { dot: DIFF_DOT[t.difficulty], color: ink(df.color) })
      : closed === 'mcq'
        ? T('{dot} name <b style="color:{color}">one option</b>', { dot: DIFF_DOT[t.difficulty], color: ink(df.color) })
        : T('{dot} needs <b style="color:{color}">{pct}</b> of the answer', { dot: DIFF_DOT[t.difficulty], color: ink(df.color), pct: pct(bar) });

    const head = `
      <div class="voice-head">
        <span class="voice-who" style="color:${ink(who.color)}">🎤 ${esc(who.name)}</span>
        <span class="voice-need">${need}</span>
        <span class="voice-tries">${used >= tries ? T('no tries left')
          : tries === 1 ? T('one shot') : T('try {n} of {total}', { n: used + 1, total: tries })}</span>
      </div>`;

    if (blocked) {
      return `<div class="voice-panel blocked">${head}
        <p class="voice-blocked">${esc(blocked)}<br><span class="subtle">${T('Type the answer instead, or judge it by hand below.')}</span></p>
        ${typeRow()}
      </div>`;
    }

    if (mic.status === 'listening') {
      return `<div class="voice-panel listening">${head}
        <div class="voice-live">
          <span class="mic-wave"><i></i><i></i><i></i><i></i><i></i></span>
          <p class="voice-transcript">${mic.text ? esc(mic.text) : `<em>${T('listening…')}</em>`}</p>
        </div>
        <div class="voice-actions">
          <button class="btn btn-primary btn-lg" id="mic-done">${T('Done — score it')}</button>
        </div>
      </div>`;
    }

    if (mic.status === 'scored' && last) {
      const state = last.pass ? 'pass' : (last.near ? 'near' : 'wrong');
      const outOfTries = !last.pass && used >= tries;
      const msg = last.closed
        ? (last.pass ? T('✓ That is the one')
          : !last.unheard ? T('That is not the one')
            : last.closed === 'tf' ? T('Neither true nor false was heard')
              : T('That did not name one of the options'))
        : last.pass
          ? T('✓ That\'s it — <b>{pct}</b>', { pct: pct(last.score) })
          : last.near
            ? T('On the right track, but not precise enough — <b>{pct}</b>', { pct: pct(last.score) })
            : T('That\'s not the answer — <b>{pct}</b>', { pct: pct(last.score) });
      const after = last.pass
        ? T('Booking the card…')
        : outOfTries
          ? (Game.stealAhead() ? T('Out of tries — the card goes up for grabs.') : T('Out of tries — that is a miss.'))
          : T('{n} try left. Say it again, more precisely.', { n: tries - used });

      // Nothing to draw a bar of on a card that is right or wrong.
      const track = last.closed ? '' : `
          <div class="vs-track">
            <div class="vs-fill" style="width:${Math.min(100, last.score * 100)}%"></div>
            <div class="vs-need" style="left:${bar * 100}%" title="${esc(T('the bar for this colour'))}"></div>
          </div>`;

      return `<div class="voice-panel scored ${state}">${head}
        <div class="voice-score">${track}
          <div class="vs-msg">${msg}</div>
        </div>
        <p class="voice-heard">${last.choice != null
          ? T('picked: “{text}”', { text: esc(last.heard) })
          : T('heard: “{text}”', { text: esc(last.heard) })}</p>
        <p class="voice-after">${esc(after)}</p>
        ${!last.pass && !outOfTries ? `
          <div class="voice-actions">
            <button class="btn btn-primary btn-lg" id="mic-go">🎤 ${T('Try again')}</button>
          </div>
          ${typeRow()}` : ''}
      </div>`;
    }

    const tip = closed === 'tf'
      ? T('One shot on a true or false — tap it above, say the one you mean, or type it below.')
      : closed === 'mcq'
        ? T('One shot on a multiple choice — tap it above, name the option or its letter, or type it below.')
        : T('Say it in your own words, or type it — the game scores whichever you give it against the card.');

    return `<div class="voice-panel">${head}
      ${mic.error ? `<p class="voice-error">${esc(mic.error)}</p>` : ''}
      <div class="voice-actions">
        <button class="btn btn-primary btn-lg" id="mic-go">🎤 ${T('Answer out loud')}</button>
      </div>
      ${typeRow()}
      <p class="voice-tip">${tip}</p>
    </div>`;
  }

  /** The typed path, sitting next to the mic button. Same commit-before-
      reveal shape as speaking: nothing is scored until "Submit". */
  function typeRow() {
    return `
      <div class="type-row">
        <span class="type-or">${T('or')}</span>
        <input type="text" id="type-input" class="type-input" placeholder="${esc(T('Type your answer…'))}" autocomplete="off">
        <button class="btn" id="type-go">${T('Submit')}</button>
      </div>`;
  }

  /** What was answered, and what it scored — on the turn verdict, where
      the table finds out whether to argue with the machine. Shown for a
      tapped option as much as a spoken one: both are the player answering
      for themselves, and both are worth reading back. */
  function answerRecap(S) {
    const t = S.turn;
    const runs = [
      { who: Game.playerById(t.answererId), v: t.attempts },
      t.steal && t.steal.stealerId ? { who: Game.playerById(t.steal.stealerId), v: t.steal.attempts } : null,
    ].filter((r) => r && r.v && r.v.tries.length);
    if (!runs.length) return '';

    return `<div class="voice-recap">${runs.map((r) => `
      <div class="vr-run">
        <span class="vr-who" style="color:${ink(r.who.color)}">${r.v.tries.some((a) => a.choice != null) ? '👆' : '🎤'} ${esc(r.who.name)}</span>
        ${r.v.tries.map((a) => `
          <span class="vr-try ${a.pass ? 'pass' : a.near ? 'near' : 'wrong'}">
            “${esc(a.heard)}” <b>${a.closed ? (a.pass ? '✓' : '✕') : pct(a.score)}</b>
          </span>`).join('')}
      </div>`).join('')}</div>`;
  }

  function wireVoice(S) {
    const go = document.querySelector('#mic-go');
    if (go) go.onclick = () => { FX.play('click'); listen(S); };
    const done = document.querySelector('#mic-done');
    if (done) done.onclick = () => { FX.play('click'); Speech.stop(); };

    const typeGo = document.querySelector('#type-go');
    if (typeGo) typeGo.onclick = () => { FX.play('click'); submitTyped(S); };
    const typeInput = document.querySelector('#type-input');
    if (typeInput) typeInput.onkeydown = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); FX.play('click'); submitTyped(S); }
    };

    // The card body scrolls, and on a long question the panel starts below
    // the fold — where nobody would see the verdict that has just decided
    // their turn. Once per change of state, not on every interim word.
    if (mic.status !== 'idle' && mic.status !== shown) {
      shown = mic.status;
      // Scroll the card body itself rather than calling scrollIntoView,
      // which walks up and scrolls every ancestor with it — on a narrow
      // window that drags the whole card off the top of the screen.
      const panel = document.querySelector('.voice-panel');
      const box = panel && panel.closest('.qcard-body');
      // Aim at the verdict, not the top of the panel: on a short screen the
      // player already knows whose turn it is and what the bar was, and the
      // line that matters is the one that just decided their card.
      const aim = panel && (panel.querySelector('.voice-score') || panel);
      if (box && aim) {
        const delta = aim.getBoundingClientRect().top - box.getBoundingClientRect().top;
        box.scrollTo({ top: box.scrollTop + delta - 8, behavior: 'smooth' });
      }
    } else if (mic.status === 'idle') {
      shown = null;
    }
  }

  /** Shown wherever the answer is revealed — inside the question card after
      "Show answer", and again on the turn verdict. The ✎ button is the moment
      the table spots a wrong question, so the fix lives right there. */
  function answerBlock(q) {
    const fixed = Corrections.get(q.id);
    return `
      <div class="answer-block">
        <div class="answer-head">
          <div class="answer-label">${T('Answer')}</div>
          <button type="button" class="fix-btn" data-fix="${esc(q.id)}"
                  title="${esc(T('Correct this question, answer or tags'))}">
            ✎ ${T('Fix this card')}${fixed ? `<span class="fix-flag">${T('edited')}</span>` : ''}
          </button>
        </div>
        <div class="answer-text">${esc(q.answer)}</div>
        ${q.explanation ? `<div class="answer-expl">${esc(q.explanation)}</div>` : ''}
      </div>`;
  }

  /** Scroll the card's own body — never scrollIntoView, which walks up and
      scrolls every ancestor with it, dragging the whole card off the top of
      a narrow window. Moves as little as it will take, and not at all if
      there is nothing to be gained. */
  function showInCard(el) {
    const box = el.closest('.qcard-body');
    if (!box) return;
    const card = box.closest('.qcard');

    const go = () => {
      const a = el.getBoundingClientRect(), b = box.getBoundingClientRect();
      // Taller than the body it sits in: scrolling cannot show all of it,
      // and would take the question away before anyone has read it.
      if (a.height > b.height - 24) return;
      // Far enough to bring it fully into view, but never so far that the
      // question above it is pushed off the top.
      const by = Math.min(a.bottom - b.bottom + 12, a.top - b.top);
      if (by > 0) box.scrollTo({ top: box.scrollTop + by, behavior: 'smooth' });
    };

    // A card deals itself in on a transform, and everything measured
    // through that transform is measured at the wrong scale. Wait for it
    // to land.
    const running = card && card.getAnimations ? card.getAnimations() : [];
    if (running.length) Promise.all(running.map((x) => x.finished)).then(go, () => {});
    else go();
  }

  /** A new card, or the same card passed to a stealer: forget the last
      one. Runs before the card is drawn, so the panel is never painted
      from the previous speaker's attempt. */
  function syncMic(S) {
    if (!voiceOn(S)) return;
    const key = micKey(S);
    if (mic.key !== key) resetMic(key);
  }

  function wireQuestion(S, mode) {
    if (voiceOn(S)) wireVoice(S);

    if (!S.turn.answerShown) {
      document.querySelectorAll('[data-choice]').forEach((b) => b.onclick = () => submitPick(S, +b.dataset.choice));
      // On a long question the options start below the fold, and on this
      // card they are the answer, not a footnote — so bring them up.
      const row = document.querySelector('.qchoices');
      const answered = Game.answerState();
      if (row && !(answered && answered.tries.length)) showInCard(row);
    } else {
      const ab = document.querySelector('.answer-block');
      if (ab) ab.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    if (mode === 'stealing') {
      $('#steal-yes').onclick = () => {
        stopTimer(); FX.play('correct'); FX.burst({ count: 90, y: innerHeight * 0.5 }); Game.judgeSteal(true);
      };
      $('#steal-no').onclick = () => { stopTimer(); FX.play('wrong'); Game.judgeSteal(false); };
      return;
    }

    if ($('#judge-yes')) $('#judge-yes').onclick = () => {
      stopTimer(); FX.play('correct'); FX.burst({ count: 70, y: innerHeight * 0.5 }); Game.judge(true);
    };
    $('#judge-no').onclick = () => { stopTimer(); FX.play('wrong'); Game.judge(false); };
    if ($('#monkey-btn')) $('#monkey-btn').onclick = () => { FX.play('monkey'); Game.useMonkey(); };
    if ($('#escape-btn')) $('#escape-btn').onclick = () => { FX.play('escape'); Game.useEscape(); };
    if ($('#show-answer')) $('#show-answer').onclick = () => { stopTimer(); FX.play('deal'); Game.showAnswer(); };
  }

  /* ============================================================
     QUESTION EDITOR — "✎ Fix this card"
     A wrong question is usually spotted the second the answer goes up,
     so it is fixed from there without leaving the game. The change lands
     in the live bank immediately and in data/corrections.json for good.
     ============================================================ */
  let editorOpen = false;

  $('#stage').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-fix]');
    if (btn) openEditor(btn.dataset.fix);
  });

  function options(ids, table, selected) {
    return ids.map((id) =>
      `<option value="${id}" ${id === selected ? 'selected' : ''}>${esc(T(table[id].label))}</option>`).join('');
  }

  /** A card with buttons on it is worth saying so in the editor, because
      where those buttons come from decides what editing does. Options read
      out of the question text move with it; a true/false is decided by the
      word the answer opens on, so rewriting that answer can turn the card
      back into an ordinary one. */
  function editorPickNote(q) {
    const pick = Judge.pick(q);
    if (!pick) return '';
    const note = pick.kind === 'tf'
      ? T('This card is answered with <b>True / False</b> buttons — read off the verdict the answer starts with.')
      : pick.stem
        ? T('This card is answered with <b>option buttons</b>, read out of the question text itself. Edit the options there and the buttons follow.')
        : T('This is a multiple-choice card — its options are left as they are.');
    return `<p class="editor-note">${note}</p>`;
  }

  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = `fix-toast ${kind || ''}`;
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 4200);
  }

  function reportSave(ok) {
    if (ok) toast(T('✓ Saved to data/corrections.json'), 'good');
    else toast(T('Saved in this browser only — start the game with “Play The Vet Rounds.command” to write corrections to disk.'), 'warn');
  }

  function openEditor(id) {
    if (editorOpen) return;
    const S = Game.state();
    const live = S && S.turn && S.turn.question;
    // Prefer the card on screen: a retired question is no longer in the bank.
    // Always edit the *source* card, never a translated rendering of it —
    // a fix saved from the French screen must not overwrite the English bank.
    const q = Cards.source((live && live.id === id) ? live : Bank.byId(id));
    if (!q) return;
    const pristine = Bank.original(id) || q;
    const fixed = Corrections.get(id);

    editorOpen = true;
    stopTimer();
    document.body.classList.add('editing');

    const wrap = document.createElement('div');
    wrap.className = 'editor-backdrop';
    wrap.innerHTML = `
      <div class="editor" role="dialog" aria-modal="true" aria-label="${esc(T('Fix this card'))}">
        <header class="editor-head">
          <h2>✎ ${T('Fix this card')}</h2>
          <span class="editor-id">${esc(id)}</span>
          <button type="button" class="icon-btn" data-close aria-label="${esc(T('Close'))}">✕</button>
        </header>

        <div class="editor-body">
          ${fixed && fixed.retired ? `<p class="editor-flag">${T('This card is <b>retired</b> — it will not be dealt again. Revert to put it back.')}</p>` : ''}
          <label class="field">
            <span>${T('Question')}</span>
            <textarea id="fix-question" rows="3" spellcheck="false">${esc(q.question)}</textarea>
          </label>
          <label class="field">
            <span>${T('Answer')}</span>
            <textarea id="fix-answer" rows="4" spellcheck="false">${esc(q.answer)}</textarea>
          </label>
          <label class="field">
            <span>${T('Explanation')} <em>${T('optional — shown under the answer')}</em></span>
            <textarea id="fix-expl" rows="2" spellcheck="false">${esc(q.explanation || '')}</textarea>
          </label>
          <label class="field">
            <span>${T('Accepted out loud')} <em>${T('optional — what counts as saying it, several answers separated by /')}</em></span>
            <textarea id="fix-accept" rows="2" spellcheck="false"
                      placeholder="mitral valve / mitral">${esc(q.accept || '')}</textarea>
          </label>
          <div class="field-row">
            <label class="field">
              <span>${T('Discipline')}</span>
              <select id="fix-cat">${options(CATEGORY_IDS, CATEGORIES, q.category)}</select>
            </label>
            <label class="field">
              <span>${T('Difficulty')}</span>
              <select id="fix-diff">${options(DIFFICULTY_IDS, DIFFICULTIES, q.difficulty)}</select>
            </label>
          </div>
          ${editorPickNote(q)}
          <p class="editor-note">${T('Saved to <code>data/corrections.json</code> next to the game, on top of the Notion bank. Re-exporting from Notion keeps every fix.')}</p>
          <p class="editor-error" id="fix-error"></p>
        </div>

        <footer class="editor-foot">
          <button type="button" class="btn btn-ghost subtle" data-retire>🗑 ${T('Retire this card')}</button>
          ${fixed ? `<button type="button" class="btn btn-ghost subtle" data-revert>↺ ${T('Revert to original')}</button>` : ''}
          <span class="editor-spacer"></span>
          <button type="button" class="btn btn-ghost" data-close>${T('Cancel')}</button>
          <button type="button" class="btn btn-primary" data-save>${T('Save correction')}</button>
        </footer>
      </div>`;
    document.body.appendChild(wrap);

    const field = (sel) => wrap.querySelector(sel).value.trim();

    function close() {
      editorOpen = false;
      document.body.classList.remove('editing');
      wrap.remove();
    }

    function edited() {
      return {
        question: field('#fix-question'),
        answer: field('#fix-answer'),
        explanation: field('#fix-expl') || null,
        accept: field('#fix-accept') || null,
        category: wrap.querySelector('#fix-cat').value,
        difficulty: wrap.querySelector('#fix-diff').value,
      };
    }

    function save(retired) {
      const edit = edited();
      if (!edit.question || !edit.answer) {
        wrap.querySelector('#fix-error').textContent = T('Both a question and an answer are needed.');
        return;
      }
      if (retired) edit.retired = true;
      Bank.applyCorrection(id, edit);
      Corrections.record(id, edit, pristine).then(reportSave);
      close();
      FX.play(retired ? 'wrong' : 'correct');
      render(Game.state());
    }

    function revert() {
      const back = Bank.restore(id);       // no-op unless it was retired
      if (back) Bank.applyCorrection(id, pristine);
      Corrections.revert(id).then(reportSave);
      close();
      FX.play('click');
      render(Game.state());
    }

    wrap.querySelectorAll('[data-close]').forEach((b) => b.onclick = close);
    wrap.querySelector('[data-save]').onclick = () => save(false);
    wrap.querySelector('[data-retire]').onclick = () => {
      if (confirm(T('Retire this card? It stays in your bank file but is never dealt again.'))) save(true);
    };
    if (wrap.querySelector('[data-revert]')) wrap.querySelector('[data-revert]').onclick = revert;
    wrap.addEventListener('mousedown', (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      // Enter saves from a one-line field; textareas keep their newlines.
      if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(false);
    });
    wrap.querySelector('#fix-question').focus();
  }

  function startTimer(S) {
    stopTimer();
    const secs = S.rules.timerSeconds;
    const el = $('#qtimer');
    if (!secs || !el) return;
    let left = secs;
    const paint = () => {
      el.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      el.classList.toggle('low', left <= 10);
    };
    paint();
    timerId = setInterval(() => {
      left--;
      paint();
      if (left <= 5 && left > 0) FX.play('tick');
      // Time's up buzzes but does not reveal — the table still has to judge,
      // and revealing here would kill the steal.
      if (left <= 0) { stopTimer(); FX.play('wrong'); left = 0; paint(); }
    }, 1000);
  }

  /* ---------------- sidebar ---------------- */
  function renderSide(S) {
    const p = Game.spotlight();
    const ch = Game.challengeById(p.challengeId);
    const prog = Game.progressFor(p);
    const isBonus = S.turn && S.turn.isBonus;
    const isSteal = S.phase === 'steal-answer';
    const streak = (!isSteal && !isBonus && S.turn) ? S.turn.streak : 1;

    $('#side-player').style.borderLeftColor = ink(p.color);
    $('#side-player').innerHTML = `
      <div class="sp-top">
        <div class="sp-avatar" style="background:${ink(p.color)}">${esc(p.name[0].toUpperCase())}</div>
        <div>
          <div class="sp-name">${esc(p.name)}</div>
          <div class="sp-role">${isSteal ? `⚡ ${T('stealing')}` : isBonus ? `🐒 ${T('free question')}`
            : streak > 1 ? `🔥 ${T('streak {n}/{limit} · {c}/{a} correct', { n: streak, limit: S.rules.streakLimit, c: p.correct, a: p.answered })}`
            : T('now playing · {c}/{a} correct', { c: p.correct, a: p.answered })}</div>
        </div>
      </div>
      <div class="sp-helps">
        <div class="sp-help ${p.monkeys ? '' : 'spent'}">🐒 ${p.monkeys}</div>
        <div class="sp-help ${p.escapes ? '' : 'spent'}">🪂 ${p.escapes}</div>
      </div>`;

    const have = prog.reduce((s, g) => s + g.have, 0);
    const need = prog.reduce((s, g) => s + g.points, 0);
    $('#side-challenge').innerHTML = `
      <div class="sc-head">
        <span class="sc-title">${T('Challenge')}</span>
        <span class="sc-frac">${have}/${need} pts</span>
      </div>
      <div class="sc-name">${esc(T(ch.name))}</div>
      ${prog.map((g) => {
        const c = CATEGORIES[g.category];
        return `<div class="goal-line">
          <div class="gl-top">
            <span class="gl-name" style="color:${ink(c.color)}">${c.icon} ${esc(T(c.short))}</span>
            <span class="gl-count ${g.done ? 'done' : ''}">${g.have}/${g.points}${g.done ? ' ✓' : ''}</span>
          </div>
          ${g.points > 16
            // A one-discipline target runs to 24 or 44 points, and forty-odd
            // pips in a sidebar is a hairline, not a scoreboard. Past that
            // size it reads better as the bar it has become.
            ? `<div class="gl-bar"><div class="gl-fill" style="width:${(g.have / g.points) * 100}%;background:${ink(c.color)};box-shadow:0 0 10px rgba(${c.glow},.5)"></div></div>`
            : `<div class="gl-pips ${g.points > 6 ? 'many' : ''}">
            ${Array.from({ length: g.points }, (_, i) =>
              `<span class="pip ${i < g.have ? 'filled' : ''}" ${i < g.have
                ? `style="background:${ink(c.color)};box-shadow:0 0 10px rgba(${c.glow},.6)"` : ''}></span>`).join('')}
          </div>`}
        </div>`;
      }).join('')}`;
  }

  function renderLog(S) {
    $('#side-log').innerHTML = S.log.map((e) =>
      `<li class="${esc(e.kind)}">${e.text.replace(/^(\S+)/, '<b>$1</b>')}</li>`).join('');
  }

  /* ---------------- player rail ---------------- */
  function renderRail(S) {
    const activeId = Game.spotlight().id;
    $('#player-rail').innerHTML = S.players.map((p) => {
      const have = Game.totalHave(p), need = Game.totalNeeded(p);
      const pct = need ? (have / need) * 100 : 0;
      return `<div class="rail-card ${p.id === activeId ? 'active' : ''}" style="color:${ink(p.color)}">
        <div class="rc-top">
          <span class="rc-dot" style="background:${ink(p.color)}"></span>
          <span class="rc-name">${esc(p.name)}</span>
        </div>
        <div class="rc-bar"><div class="rc-fill" style="width:${pct}%;background:${ink(p.color)}"></div></div>
        <div class="rc-meta">
          <span>${have}/${need} pts</span>
          <span class="rc-helps">${'🐒'.repeat(p.monkeys)}${'🪂'.repeat(p.escapes)}</span>
        </div>
      </div>`;
    }).join('');
  }

  /* ---------------- victory ---------------- */
  function renderVictory(S) {
    stopTimer();
    const w = Game.playerById(S.winner);
    const ch = Game.challengeById(w.challengeId);
    $('#victory-name').textContent = w.name;
    $('#victory-name').style.color = ink(w.color);
    $('#victory-challenge').innerHTML = S.round > 1
      ? T('completed <b>{name}</b> in {n} rounds — {c}/{a} correct', { name: esc(ch.name), n: S.round, c: w.correct, a: w.answered })
      : T('completed <b>{name}</b> in {n} round — {c}/{a} correct', { name: esc(ch.name), n: S.round, c: w.correct, a: w.answered });

    $('#victory-cards').innerHTML = w.cards.map((c, i) => {
      const cat = CATEGORIES[c.category];
      return `<div class="vc-card" style="border-color:${ink(cat.color)};background:rgba(${cat.glow},.15);animation-delay:${i * 55}ms">
                ${cat.icon}<span class="vc-pts">${Game.cardPoints(c)}</span>
              </div>`;
    }).join('');

    const ranked = S.players.slice().sort((a, b) => Game.totalHave(b) - Game.totalHave(a));
    $('#victory-scores').innerHTML = `
      <thead><tr><th>${T('Player')}</th><th>${T('Points')}</th><th>${T('Correct')}</th><th>${T('Helps left')}</th></tr></thead>
      <tbody>${ranked.map((p) => `
        <tr class="${p.id === w.id ? 'winner' : ''}">
          <td><span class="vs-name"><span class="rc-dot" style="background:${ink(p.color)}"></span>${esc(p.name)}</span></td>
          <td>${Game.totalHave(p)}/${Game.totalNeeded(p)}</td>
          <td>${p.correct}/${p.answered}</td>
          <td>${p.monkeys + p.escapes}</td>
        </tr>`).join('')}</tbody>`;

    showScreen('screen-victory');
    FX.play('victory');
    FX.celebrate();
  }

  $('#play-again').addEventListener('click', () => {
    Game.start(setup.players, setup.rules, challengeChoice());
    showScreen('screen-game');
  });
  $('#back-setup').addEventListener('click', () => showScreen('screen-setup'));
  // Ending a game is also the moment its CPD records can be made, so ✕
  // hands over to js/cpd-ui.js when there is anything worth recording.
  // It stays a plain confirm() if that file is not loaded.
  $('#quit-btn').addEventListener('click', () => {
    const discard = () => { stopTimer(); showScreen('screen-setup'); };
    if (typeof CPDUI !== 'undefined') {
      // The question timer stops while the dialog is up rather than
      // buzzing behind it; backing out re-renders, which starts it again
      // from the top of the clock.
      stopTimer();
      CPDUI.confirmQuit(discard, () => render(Game.state()));
      return;
    }
    if (confirm(T('End this game and go back to setup?'))) discard();
  });
  $('#sound-btn').addEventListener('click', (e) => {
    const on = FX.toggle();
    e.currentTarget.textContent = on ? '🔊' : '🔇';
    e.currentTarget.classList.toggle('off', !on);
  });

  /* ---------------- keyboard ---------------- */
  document.addEventListener('keydown', (e) => {
    // Never steal a keystroke that is being typed into a field.
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable) return;
    if (editorOpen) return;
    if (e.code === 'Space' || e.code === 'Enter') {
      if (primaryAction) { e.preventDefault(); primaryAction(); }
      return;
    }
    // 1-5 answers a card with buttons on it, from across the room.
    const n = /^Digit([1-5])$/.exec(e.code);
    const S = Game.state();
    if (!n || !S || (S.phase !== 'question' && S.phase !== 'steal-answer')) return;
    const btn = document.querySelector(`[data-choice="${+n[1] - 1}"]:not([disabled])`);
    if (btn) { e.preventDefault(); btn.click(); }
  });

  /* ---------------- language ----------------
     Everything static gets its data-i18n treatment; everything dynamic
     just needs a re-render, since every render function above already
     asks I18N for its strings fresh. A language switch mid-game
     re-renders the live screen exactly as it is — same phase, same
     card — just relabelled. */
  I18N.onChange((id) => {
    // The cards follow the chrome. The pack is fetched on the first
    // switch into a language, so this waits for it before re-rendering —
    // otherwise the first switch would repaint in English and only come
    // right on the one after.
    Cards.setLang(id).then(() => relabel(true));
    relabel(false);
  });

  function relabel(cardsReady) {
    applyStaticI18n();
    renderLangSwitches();
    renderLanding();
    renderDemo();
    renderPlayers();
    renderChallenges();
    renderPresets();
    renderVoiceRule();
    renderBank();
    const S = Game.state();
    // A card already on the table is re-viewed in the new language, so a
    // switch mid-question changes the card the table is looking at too.
    if (cardsReady && S && S.turn && S.turn.question) S.turn.question = Cards.view(S.turn.question);
    // Re-rendering a finished game means renderVictory(), which shows the
    // victory screen — so this stays out of the way while a CPD document
    // is on screen. js/cpd-ui.js re-renders those itself.
    if (S && !document.querySelector('#screen-attend.active, #screen-records.active, #screen-dashboard.active')) render(S);
  }

  /* ---------------- boot ---------------- */
  applyStaticI18n();
  renderLangSwitches();
  wireThemeButtons();
  renderLanding();
  wireLanding();
  Corrections.boot();          // this browser's fixes, synchronously
  Bank.load();                 // an imported file, or the sample — never a fetch
  renderPlayers();
  renderChallenges();
  renderPresets();
  renderBank();

  /* The screen this visit opens on depends on an answer from the server,
     so it is chosen once that answer is in — and until then index.html's
     `booting` class keeps every screen off the page. A missing server
     resolves too: refresh() swallows the failure and reports not hosted. */
  if (typeof Auth !== 'undefined' && Auth.whenReady) {
    /* A hung request would otherwise leave the splash up for good, and a
       blank page is a worse answer than the landing page. Whichever
       settles first wins; routeFirstScreen reads the state as it stands. */
    const timeout = new Promise((r) => setTimeout(r, 4000));
    Promise.race([Auth.whenReady(), timeout])
      .then(routeFirstScreen, routeFirstScreen)
      .then(loadLocalCorrections);
  } else {
    routeFirstScreen().then(loadLocalCorrections);
  }

  /* Signing in from the landing page is the way in; signing out is the
     way back to it. A demo in progress ends either way — the questions
     it was dealing are not the ones a signed-in practice should see, and
     they are not the ones a signed-out visitor keeps. */
  if (typeof Auth !== 'undefined' && Auth.onChange) {
    Auth.onChange((who) => {
      if (document.body.classList.contains('booting')) return;   // routeFirstScreen has it
      if (who) {
        // Signing in is what earns the bank: fetch it, then move.
        if (Demo.active()) Demo.stop();
        reloadBank().then(() => {
          afterBankChange();
          if ($('#screen-landing').classList.contains('active')) showScreen('screen-setup');
          return loadLangPack();
        });
      } else if (Auth.hosted && !Demo.active()) {
        /* And signing out is what loses it. The questions go out of
           memory with the session rather than lingering in a page whose
           practice has left — the same reasoning that takes the CPD
           records off a shared laptop. */
        reloadBank().then(afterBankChange);
        showScreen('screen-landing');
      }
    });
  }

  /* Fixes from data/corrections.json — the local helper's file, and only
     it serves them. On the hosted site a correction carries the question
     text it corrects, so the file is not public and the same records
     arrive with the bank instead. Asking for it there would be a 404 in
     every visitor's console, so it is not asked for. */
  function loadLocalCorrections() {
    if (typeof Auth !== 'undefined' && Auth.hosted) return Promise.resolve();
    return Corrections.loadFile().then((changed) => {
      if (!changed) return undefined;
      return reloadBank().then(afterBankChange);
    });
  }
})();
