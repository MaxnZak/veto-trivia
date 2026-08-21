/* ============================================================
   CPD UI — the three screens that turn a finished game into
   evidence: who confirms they were there, what each person's
   record says, and what the practice manager sees across a year.

   Kept out of js/ui.js on purpose. That file is the game; this one
   is the paperwork, and the two share nothing but the DOM and the
   engine's state. Everything below reads from js/cpd.js and
   js/outcomes.js — no figure is computed here.
   ============================================================ */

const CPDUI = (() => {
  'use strict';

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const T = I18N.t;

  const DIFF_DOT = { green: '🟢', yellow: '🟡', orange: '🟠', red: '🔴' };

  function showScreen(id) {
    $$('.screen').forEach((s) => s.classList.remove('active'));
    const el = document.getElementById(id);
    if (el) el.classList.add('active');
    if (el) el.scrollTop = 0;
  }

  function toast(text, kind) {
    const el = document.createElement('div');
    el.className = `fix-toast ${kind || ''}`;
    el.textContent = text;
    document.body.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 4200);
  }

  const beep = (name) => { try { FX.play(name); } catch (e) {} };

  /* --- dates, in the reader's language ------------------------------ */
  const DAY_FMT = { day: 'numeric', month: 'short', year: 'numeric' };
  const TIME_FMT = { hour: '2-digit', minute: '2-digit' };

  // CPD.locale() and not I18N.lang: a bare 'en' dates a British practice's
  // record the American way round.
  const fmtDay = (ts) => new Date(ts).toLocaleDateString(CPD.locale(), DAY_FMT);
  const fmtTime = (ts) => new Date(ts).toLocaleTimeString(CPD.locale(), TIME_FMT);
  const fmtStamp = (ts) => `${fmtDay(ts)}, ${fmtTime(ts)}`;

  /** Hours as a CPD log wants to read them: 1.5, not 1.50 or 1½. */
  const fmtHours = (h) => (Math.round(h * 100) / 100).toLocaleString(CPD.locale());

  const pct = (c, n) => (n ? Math.round((c / n) * 100) : 0);

  function download(filename, text, mime) {
    const blob = new Blob([text], { type: `${mime || 'text/plain'};charset=utf-8` });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 0);
  }

  function reportSave(ok) {
    if (ok) toast(T('✓ Saved to data/cpd-sessions.json'), 'good');
    else toast(T('Saved in this browser only — start the game with “Play The Vet Rounds.command” to write records to disk.'), 'warn');
  }

  /* ============================================================
     1. ATTENDANCE
     One tap per player, before any record exists.
     ============================================================ */

  let pending = null;        // { S, confirmations }

  /** `keep` re-renders the screen without losing the taps already made —
      what a mid-session language switch needs, and nothing else should
      ever pass it. */
  function attend(S, keep) {
    if (!S || !S.players) return;
    Game.endSession();
    pending = { S, confirmations: (keep && pending && pending.confirmations) || {} };

    const s = S.session || {};
    const mins = Math.max(0, Math.round(((s.endedAt || Date.now()) - (s.startedAt || Date.now())) / 60000));
    $('#attend-sub').innerHTML = T('{activity} · {date} · {mins} minutes · session <b>{id}</b>', {
      activity: esc(Game.challengeById(s.challengeId).name),
      date: fmtDay(s.startedAt || Date.now()),
      mins,
      id: esc(s.id || '—'),
    });

    renderAttendList();
    showScreen('screen-attend');
  }

  function renderAttendList() {
    if (!pending) return;
    const { S, confirmations } = pending;
    $('#attend-list').innerHTML = S.players.map((p) => {
      const on = !!confirmations[p.id];
      const faced = (p.history || []).length;
      return `
        <li>
          <button type="button" class="attend-row ${on ? 'on' : ''}" data-confirm="${esc(p.id)}">
            <span class="attend-tick" style="border-color:${ink(p.color)}">${on ? '✓' : ''}</span>
            <span class="attend-who">
              <b style="color:${ink(p.color)}">${esc(p.name)}</b>
              <em>${T('{n} questions faced', { n: faced })}</em>
            </span>
            <span class="attend-state">${on ? T('I took part in this session') : T('Tap to confirm')}</span>
          </button>
        </li>`;
    }).join('');

    const n = Object.keys(confirmations).length;
    $('#attend-done').textContent = n === S.players.length
      ? T('Create the records')
      : T('Create the records ({n} of {all} confirmed)', { n, all: S.players.length });
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-confirm]');
    if (!b || !pending) return;
    const id = b.dataset.confirm;
    if (pending.confirmations[id]) delete pending.confirmations[id];
    else pending.confirmations[id] = Date.now();
    beep('click');
    renderAttendList();
  });

  /* ============================================================
     2. THE RECORDS
     ============================================================ */

  let current = null;        // the session being shown

  function makeRecords() {
    if (!pending) return;
    const session = CPD.build(pending.S, pending.confirmations);
    pending = null;
    CPD.save(session).then(reportSave);
    openSession(session.id);
  }

  function openSession(id, opts) {
    const session = CPD.session(id);
    if (!session) return;
    current = session;
    $('#records-wrap').innerHTML = sessionDoc(session, opts || {});
    wireRecords(session);
    showScreen('screen-records');
  }

  /** The header above the stack of records, then one record each. */
  function sessionDoc(session, opts) {
    const back = opts.from === 'dashboard'
      ? `<button type="button" class="btn btn-ghost subtle" data-go="dashboard">← ${T('Dashboard')}</button>`
      : `<button type="button" class="btn btn-ghost subtle" data-go="setup">← ${T('Back to setup')}</button>`;

    return `
      <header class="doc-head no-print">
        <div>
          <p class="doc-kicker">${T('Session records')}</p>
          <h1>${esc(session.challenge.name)}</h1>
          <p class="doc-sub">${T('{date} · {mins} minutes · {n} participants · session <b>{id}</b>', {
            date: fmtDay(session.startedAt), mins: session.minutes, n: session.records.length, id: esc(session.id),
          })}</p>
        </div>
        <div class="doc-tools">
          ${back}
          <button type="button" class="btn btn-ghost" data-export="csv">⬇ ${T('CSV')}</button>
          <button type="button" class="btn btn-primary" data-print="all">🖨 ${T('Print / Save as PDF')}</button>
        </div>
      </header>
      <p class="hint no-print">${T('Printing produces one page per participant. Choose “Save as PDF” in the print dialog to file the pack electronically.')}</p>
      <div class="record-stack">${session.records.map((r) => recordDoc(session, r)).join('')}</div>`;
  }

  /* ---------- one participant's record ---------- */

  function recordDoc(session, rec) {
    return `
      <article class="record" data-record="${esc(rec.recordId)}">
        ${recordHead(session, rec)}
        ${recordFacts(session, rec)}
        ${recordCoverage(rec)}
        ${recordOutcomes(rec)}
        ${recordMisses(rec)}
        ${recordReflection(session, rec)}
        ${recordFooter(!!rec.confirmedAt)}
      </article>`;
  }

  function recordHead(session, rec) {
    return `
      <header class="record-head">
        <div class="record-brand"><span>🐾</span> The Vet <b>Rounds</b></div>
        <div class="record-stamp">
          <span class="record-stamp-label">${T('Record')}</span>
          <b class="record-id">${esc(rec.recordId)}</b>
          <em>${T('issued {stamp}', { stamp: fmtStamp(session.issuedAt) })}</em>
        </div>
        <button type="button" class="fix-btn no-print" data-print="${esc(rec.recordId)}"><span>🖨</span>${T('this one')}</button>
      </header>
      <h2 class="record-title">${T('Continuing professional development — record of participation')}</h2>`;
  }

  function recordFacts(session, rec) {
    const disciplines = Object.keys(rec.byDiscipline);
    const row = (k, v) => `<tr><th>${k}</th><td>${v}</td></tr>`;
    const attested = rec.confirmedAt
      ? `<span class="ok">✓ ${T('Self-confirmed by the participant at {stamp}', { stamp: fmtStamp(rec.confirmedAt) })}</span>`
      : `<span class="warn">${T('Not confirmed by the participant at the end of the session')}</span>`;

    return `
      <table class="record-facts">
        ${row(T('Participant'), `<b>${esc(rec.name)}</b>`)}
        ${row(T('Attendance'), attested)}
        ${row(T('Activity'), `${T('The Vet Rounds')} — ${esc(session.challenge.name)}`)}
        ${row(T('Type of activity'), T('Structured group learning, facilitated, in practice — question-and-answer format across seven clinical disciplines at four levels of difficulty'))}
        ${row(T('Date'), fmtDay(session.startedAt))}
        ${row(T('Time'), `${fmtTime(session.startedAt)} – ${fmtTime(session.endedAt)}`)}
        ${row(T('Duration'), `<b>${session.hours === 1
          ? T('{h} hour', { h: fmtHours(session.hours) })
          : T('{h} hours', { h: fmtHours(session.hours) })}</b> <em>(${T('{mins} minutes of elapsed session time', { mins: session.minutes })})</em>`)}
        ${row(T('Questions faced'), `${rec.faced} <em>(${T('{n} answered correctly', { n: rec.correct })}${rec.faced ? ` — ${pct(rec.correct, rec.faced)}%` : ''})</em>`)}
        ${row(T('Disciplines covered'), disciplines.length
          ? disciplines.map((c) => `${CATEGORIES[c].icon} ${esc(T(CATEGORIES[c].label))}`).join(' · ')
          : `<em>${T('none — this participant did not face a question')}</em>`)}
        ${row(T('Learning outcomes engaged'), T('{n} of {all}', { n: rec.outcomes.length, all: Outcomes.count() }))}
        ${row(T('Session reference'), `<code>${esc(session.id)}</code>`)}
      </table>`;
  }

  /** Discipline × band, which is the shape the outcomes library is in —
      so the reader can see exactly where each stated outcome came from. */
  function recordCoverage(rec) {
    if (!rec.faced) return '';
    const seen = {};
    for (const g of rec.grid) seen[`${g.category}/${g.difficulty}`] = g;

    const cats = CATEGORY_IDS.filter((c) => rec.byDiscipline[c]);
    return `
      <section class="record-section">
        <h3>${T('What was covered')}</h3>
        <div class="table-scroll">
        <table class="record-grid">
          <thead>
            <tr><th></th>${DIFFICULTY_IDS.map((d) =>
              `<th>${DIFF_DOT[d]} ${esc(T(DIFFICULTIES[d].label))}</th>`).join('')}<th>${T('Total')}</th></tr>
          </thead>
          <tbody>
            ${cats.map((c) => `
              <tr>
                <th>${CATEGORIES[c].icon} ${esc(T(CATEGORIES[c].label))}</th>
                ${DIFFICULTY_IDS.map((d) => {
                  const g = seen[`${c}/${d}`];
                  return `<td>${g ? `${g.correct}/${g.faced}` : '<span class="nil">·</span>'}</td>`;
                }).join('')}
                <td class="tot">${rec.byDiscipline[c].correct}/${rec.byDiscipline[c].faced}</td>
              </tr>`).join('')}
          </tbody>
          <tfoot>
            <tr>
              <th>${T('Total')}</th>
              ${DIFFICULTY_IDS.map((d) => {
                const b = rec.byBand[d];
                return `<td>${b ? `${b.correct}/${b.faced}` : '<span class="nil">·</span>'}</td>`;
              }).join('')}
              <td class="tot">${rec.correct}/${rec.faced}</td>
            </tr>
          </tfoot>
        </table>
        </div>
        <p class="record-note">${T('Read as answered correctly / faced. Difficulty is the level the question was set at, not a mark awarded.')}</p>
      </section>`;
  }

  function recordOutcomes(rec) {
    if (!rec.outcomes.length) return '';
    return `
      <section class="record-section">
        <h3>${T('Learning outcomes engaged')}</h3>
        <p class="record-note">${esc(Outcomes.preamble())}</p>
        <ul class="record-outcomes">
          ${rec.outcomes.map((o) => {
            const band = Outcomes.band(o.difficulty);
            return `<li>
              <span class="ro-tag" style="border-color:${ink(CATEGORIES[o.category].color)};color:${ink(CATEGORIES[o.category].color)}">
                ${CATEGORIES[o.category].icon} ${esc(T(CATEGORIES[o.category].label))} · ${DIFF_DOT[o.difficulty]} ${esc(band.verb)}
              </span>
              <span class="ro-text">${esc(Outcomes.get(o.category, o.difficulty))}</span>
            </li>`;
          }).join('')}
        </ul>
      </section>`;
  }

  function recordMisses(rec) {
    if (!rec.misses.length) return '';
    const role = { turn: T('own turn'), steal: T('steal attempt'), bonus: T('bonus question') };
    return `
      <section class="record-section">
        <h3>${T('Questions not answered correctly')}</h3>
        <p class="record-note">${T('The specific content behind the reflection below. These are the questions this participant did not answer correctly on the night.')}</p>
        <ol class="record-misses">
          ${rec.misses.map((m) => `
            <li>
              <p class="rm-q">${esc(m.question || m.topic)}</p>
              ${m.answer ? `<p class="rm-a"><b>${T('Answer')}:</b> ${esc(m.answer)}</p>` : ''}
              <p class="rm-tag">${CATEGORIES[m.category].icon} ${esc(T(CATEGORIES[m.category].label))} · ${DIFF_DOT[m.difficulty]} ${esc(T(DIFFICULTIES[m.difficulty].label))} · ${role[m.role] || m.role}</p>
            </li>`).join('')}
        </ol>
      </section>`;
  }

  function recordReflection(session, rec) {
    const edited = rec.reflectionEditedAt
      ? T('Reflection last edited {stamp}.', { stamp: fmtStamp(rec.reflectionEditedAt) })
      : T('This draft was generated from this participant\'s own answers. It is theirs to edit — the record id, the timestamps and every figure above are not editable.');
    return `
      <section class="record-section record-reflection">
        <h3>${T('Reflection')}</h3>
        <textarea class="reflection-box" data-reflect="${esc(rec.recordId)}"
                  rows="${Math.min(26, 8 + rec.misses.length * 2)}"
                  aria-label="${esc(T('Reflection'))}">${esc(rec.reflection)}</textarea>
        <!-- A textarea prints as a fixed box with the overflow cut off. The
             record has to print every word of the reflection, so the same
             text lives here too, hidden on screen and swapped in on paper. -->
        <pre class="reflection-print" data-reflect-print="${esc(rec.recordId)}" aria-hidden="true">${esc(rec.reflection)}</pre>
        <p class="record-note reflect-note" data-note="${esc(rec.recordId)}">${edited}</p>
      </section>`;
  }

  function recordFooter(confirmed) {
    return `<footer class="record-foot">${CPD.footer(confirmed).map((p) => `<p>${esc(p)}</p>`).join('')}</footer>`;
  }

  /* ---------- wiring ---------- */

  function wireRecords(session) {
    const wrap = $('#records-wrap');

    wrap.querySelectorAll('[data-go]').forEach((b) => {
      b.onclick = () => {
        beep('click');
        if (b.dataset.go === 'dashboard') dashboard();
        else showScreen('screen-setup');
      };
    });

    wrap.querySelectorAll('[data-export]').forEach((b) => {
      b.onclick = () => { beep('click'); exportCSV(); };
    });

    wrap.querySelectorAll('[data-print]').forEach((b) => {
      b.onclick = () => print(b.dataset.print === 'all' ? null : b.dataset.print);
    });

    wrap.querySelectorAll('[data-reflect]').forEach((box) =>
      wireReflection(wrap, session.id, box.dataset.reflect));
  }

  /** The reflection saves itself as it is typed — a record that needed a
      save button would be a record somebody lost. The printable copy is
      kept in step on every keystroke, the save debounced behind it. */
  function wireReflection(wrap, sessionId, recordId) {
    const box = wrap.querySelector(`[data-reflect="${CSS.escape(recordId)}"]`);
    if (!box) return;
    const mirror = wrap.querySelector(`[data-reflect-print="${CSS.escape(recordId)}"]`);
    const note = wrap.querySelector(`[data-note="${CSS.escape(recordId)}"]`);
    let timer = null;

    box.oninput = () => {
      if (mirror) mirror.textContent = box.value;
      clearTimeout(timer);
      timer = setTimeout(() => {
        CPD.setReflection(sessionId, recordId, box.value);
        if (note) note.textContent = T('Reflection last edited {stamp}.', { stamp: fmtStamp(Date.now()) });
      }, 700);
    };
  }

  /** Print the whole pack, or isolate one record. `beforeprint` is not
      reliable enough to build the isolation on, so the class goes on
      before the dialog opens and comes off after it closes. */
  function print(recordId) {
    const wrap = $('#records-wrap');
    wrap.querySelectorAll('.record').forEach((el) => {
      el.classList.toggle('print-only', !!recordId && el.dataset.record === recordId);
    });
    document.body.classList.toggle('printing-one', !!recordId);
    window.print();
    setTimeout(() => {
      document.body.classList.remove('printing-one');
      wrap.querySelectorAll('.record').forEach((el) => el.classList.remove('print-only'));
    }, 500);
  }

  function exportCSV(year) {
    const stamp = new Date().toISOString().slice(0, 10);
    download(year ? `the-vet-rounds-cpd-${year}.csv` : `the-vet-rounds-cpd-${stamp}.csv`, CPD.csv(year), 'text/csv');
  }

  /* ============================================================
     3. THE PRACTICE MANAGER DASHBOARD
     Who attended what, hours per person for the year, and the whole
     lot out of the door in one click. This is the screen the person
     holding the budget actually looks at.
     ============================================================ */

  let dashYear = null;       // null = every year

  function dashboard() {
    const years = CPD.years();
    if (dashYear != null && !years.includes(dashYear)) dashYear = null;
    $('#dashboard-wrap').innerHTML = dashboardDoc(years);
    wireDashboard();
    showScreen('screen-dashboard');
  }

  function dashboardDoc(years) {
    const all = CPD.sessions();
    const inYear = dashYear == null ? all : all.filter((s) => new Date(s.startedAt).getFullYear() === dashYear);
    const people = CPD.people(dashYear);
    const hours = people.reduce((n, p) => n + p.hours, 0);

    return `
      <header class="doc-head no-print">
        <div>
          <p class="doc-kicker">${T('Practice CPD')}</p>
          <h1>${T('Who did what, and for how long')}</h1>
          <p class="doc-sub">${T('Every session played on this machine, and every record it produced.')}</p>
        </div>
        <div class="doc-tools">
          <button type="button" class="btn btn-ghost subtle" data-go="setup">← ${T('Back to setup')}</button>
          <button type="button" class="btn btn-ghost" data-export="json">⬇ ${T('All records (JSON)')}</button>
          <button type="button" class="btn btn-primary" data-export="csv">⬇ ${T('Export the lot (CSV)')}</button>
        </div>
      </header>

      ${years.length > 1 ? `
        <div class="seg wide year-picker no-print" role="group" aria-label="${esc(T('Year'))}">
          <button type="button" class="seg-btn ${dashYear == null ? 'active' : ''}" data-year="">${T('All years')}</button>
          ${years.map((y) => `<button type="button" class="seg-btn ${dashYear === y ? 'active' : ''}" data-year="${y}">${y}</button>`).join('')}
        </div>` : ''}

      ${all.length ? `
        <div class="tiles">
          ${tile(people.length, T('people'))}
          ${tile(inYear.length, T('sessions'))}
          <!-- Person-hours, not wall-clock: three people in a 1.5 h session
               is 4.5 hours of CPD delivered, and that is the number the
               practice is buying. The label has to say so. -->
          ${tile(fmtHours(hours), T('CPD hours across the team'))}
          ${tile(inYear.reduce((n, s) => n + s.records.length, 0), T('records issued'))}
        </div>

        ${peoplePanel(people)}
        ${sessionsPanel(inYear)}
      ` : `
        <div class="panel empty-panel">
          <p>${T('No sessions recorded yet. Play a game, confirm who took part at the end, and the records land here.')}</p>
        </div>`}

      ${outcomesPanel()}

      <p class="hint">${esc(CPD.footer()[1])}</p>`;
  }

  const tile = (n, label) => `<div class="tile"><b>${n}</b><span>${label}</span></div>`;

  function peoplePanel(people) {
    if (!people.length) return '';
    return `
      <div class="panel">
        <div class="panel-head">
          <h2>${T('Hours per person')}</h2>
          <span class="counter">${dashYear == null ? T('all time') : dashYear}</span>
        </div>
        <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr>
              <th>${T('Person')}</th><th>${T('Sessions')}</th><th>${T('Hours')}</th>
              <th>${T('Questions')}</th><th>${T('Correct')}</th><th>${T('Outcomes')}</th>
              <th>${T('Last attended')}</th><th></th>
            </tr>
          </thead>
          <tbody>
            ${people.map((p) => `
              <tr>
                <td><b>${esc(p.name)}</b>${p.confirmed < p.sessions
                  ? ` <span class="flag-warn" title="${esc(T('{n} of their records were never confirmed by them', { n: p.sessions - p.confirmed }))}">!</span>` : ''}</td>
                <td>${p.sessions}</td>
                <td><b>${fmtHours(p.hours)}</b></td>
                <td>${p.faced}</td>
                <td>${pct(p.correct, p.faced)}%</td>
                <td>${p.outcomes}/${Outcomes.count()}</td>
                <td>${fmtDay(p.last)}</td>
                <td class="row-act no-print"><button type="button" class="btn btn-ghost subtle tiny" data-person="${esc(p.key)}">${T('Records')}</button></td>
              </tr>`).join('')}
          </tbody>
        </table>
        </div>
        <p class="hint">${T('People are matched by the name typed at setup. Type it the same way each time and the hours add up; type “A. Patel” one week and “Anita Patel” the next and they will not.')}</p>
      </div>`;
  }

  function sessionsPanel(list) {
    if (!list.length) return '';
    return `
      <div class="panel">
        <div class="panel-head"><h2>${T('Sessions')}</h2><span class="counter">${list.length}</span></div>
        <div class="table-scroll">
        <table class="data-table">
          <thead>
            <tr><th>${T('Date')}</th><th>${T('Activity')}</th><th>${T('Hours')}</th><th>${T('Took part')}</th>
                <th>${T('Confirmed')}</th><th>${T('Session')}</th><th></th></tr>
          </thead>
          <tbody>
            ${list.map((s) => {
              const ok = s.records.filter((r) => r.confirmedAt).length;
              return `
              <tr>
                <td>${fmtDay(s.startedAt)}</td>
                <td>${esc(s.challenge.name)}</td>
                <td>${fmtHours(s.hours)}</td>
                <td>${s.records.map((r) => esc(r.name)).join(', ')}</td>
                <td>${ok}/${s.records.length}</td>
                <td><code>${esc(s.id)}</code></td>
                <td class="row-act no-print"><button type="button" class="btn btn-ghost subtle tiny" data-session="${esc(s.id)}">${T('Open')}</button></td>
              </tr>`;
            }).join('')}
          </tbody>
        </table>
        </div>
      </div>`;
  }

  /** The syllabus, in full. A practice manager deciding whether this is
      training or a party game reads this panel and stops asking. */
  function outcomesPanel() {
    const rows = Outcomes.all();
    return `
      <details class="panel outcomes-panel">
        <summary>
          <span class="panel-head-inline">
            <h2>${T('The learning outcomes')}</h2>
            <span class="counter">${T('{n} statements', { n: Outcomes.count() })}</span>
          </span>
        </summary>
        <p class="hint">${esc(Outcomes.preamble())}</p>
        ${CATEGORY_IDS.map((c) => `
          <div class="outcome-block">
            <h4 style="color:${ink(CATEGORIES[c].color)}">${CATEGORIES[c].icon} ${esc(T(CATEGORIES[c].label))}</h4>
            <ul>
              ${rows.filter((r) => r.category === c).map((r) => `
                <li><b>${DIFF_DOT[r.difficulty]} ${esc(Outcomes.band(r.difficulty).verb)}</b> — ${esc(r.text)}</li>`).join('')}
            </ul>
          </div>`).join('')}
      </details>`;
  }

  function wireDashboard() {
    const wrap = $('#dashboard-wrap');

    wrap.querySelectorAll('[data-go]').forEach((b) => {
      b.onclick = () => { beep('click'); showScreen('screen-setup'); };
    });
    wrap.querySelectorAll('[data-year]').forEach((b) => {
      b.onclick = () => { beep('click'); dashYear = b.dataset.year ? +b.dataset.year : null; dashboard(); };
    });
    wrap.querySelectorAll('[data-session]').forEach((b) => {
      b.onclick = () => { beep('click'); openSession(b.dataset.session, { from: 'dashboard' }); };
    });
    wrap.querySelectorAll('[data-person]').forEach((b) => {
      b.onclick = () => { beep('click'); openPerson(b.dataset.person); };
    });
    wrap.querySelectorAll('[data-export]').forEach((b) => {
      b.onclick = () => {
        beep('click');
        if (b.dataset.export === 'csv') exportCSV(dashYear);
        else download(`the-vet-rounds-cpd-${new Date().toISOString().slice(0, 10)}.json`, CPD.toJSON(), 'application/json');
      };
    });
  }

  /** One person's own pack: every record they hold, oldest last, ready
      to print as a single PDF for an appraisal or a regulator. */
  function openPerson(key) {
    const rows = CPD.forPerson(key);
    if (!rows.length) return;
    const name = rows[0].record.name;
    const hours = rows.reduce((n, r) => n + (r.session.hours || 0), 0);

    $('#records-wrap').innerHTML = `
      <header class="doc-head no-print">
        <div>
          <p class="doc-kicker">${T('Personal CPD pack')}</p>
          <h1>${esc(name)}</h1>
          <p class="doc-sub">${T('{n} sessions · {hours} hours recorded', { n: rows.length, hours: fmtHours(hours) })}</p>
        </div>
        <div class="doc-tools">
          <button type="button" class="btn btn-ghost subtle" data-go="dashboard">← ${T('Dashboard')}</button>
          <button type="button" class="btn btn-primary" data-print="all">🖨 ${T('Print / Save as PDF')}</button>
        </div>
      </header>
      <div class="record-stack">${rows.map((r) => recordDoc(r.session, r.record)).join('')}</div>`;

    // Every record on the page belongs to a different session, so the
    // reflection has to know which one it is saving into.
    const wrap = $('#records-wrap');
    wrap.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { beep('click'); dashboard(); }; });
    wrap.querySelectorAll('[data-print]').forEach((b) => {
      b.onclick = () => print(b.dataset.print === 'all' ? null : b.dataset.print);
    });
    rows.forEach(({ session, record }) => wireReflection(wrap, session.id, record.recordId));

    current = null;
    showScreen('screen-records');
  }

  /* ============================================================
     ENDING A GAME
     Called by js/ui.js in place of its own confirm(), so that ✕ can
     end a session into a set of records instead of throwing the
     evening away. A game nobody answered a question in has nothing
     to record, and is not asked about.
     ============================================================ */

  function confirmQuit(onDiscard, onCancel) {
    const back = onCancel || (() => {});
    const S = Game.state();
    const played = S && S.players.some((p) => (p.history || []).length);
    if (!played) {
      if (confirm(T('End this game and go back to setup?'))) onDiscard();
      else back();
      return;
    }

    const wrap = document.createElement('div');
    wrap.className = 'editor-backdrop';
    wrap.innerHTML = `
      <div class="editor quit-dialog" role="dialog" aria-modal="true" aria-label="${esc(T('End the session'))}">
        <header class="editor-head"><h2>${T('End the session')}</h2></header>
        <div class="editor-body">
          <p>${T('{n} questions have been answered. Records can be produced for everyone who took part — it takes one tap each.', {
            n: S.players.reduce((a, p) => a + (p.history || []).length, 0),
          })}</p>
        </div>
        <footer class="editor-foot">
          <button type="button" class="btn btn-ghost subtle" data-quit="discard">${T('End without records')}</button>
          <span class="editor-spacer"></span>
          <button type="button" class="btn btn-ghost" data-quit="cancel">${T('Keep playing')}</button>
          <button type="button" class="btn btn-primary" data-quit="records">📋 ${T('End and create records')}</button>
        </footer>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('editing');

    const close = () => { wrap.remove(); document.body.classList.remove('editing'); };
    wrap.querySelectorAll('[data-quit]').forEach((b) => {
      b.onclick = () => {
        const what = b.dataset.quit;
        close();
        beep('click');
        if (what === 'records') guarded(() => attend(Game.state()));
        else if (what === 'discard') onDiscard();
        else back();
      };
    });
  }

  /* ============================================================
     WIRING & BOOT
     ============================================================ */

  $('#attend-done').addEventListener('click', () => { beep('correct'); makeRecords(); });
  $('#attend-skip').addEventListener('click', () => {
    pending = null;
    beep('click');
    showScreen('screen-setup');
  });
  /* CPD records are the practice's, so on a hosted deployment they need
     a practice to belong to. This is the one gate in front of all three
     ways in — the dashboard, the button after a game, and the quit
     dialog — and it runs the thing that was asked for once somebody is
     signed in, so nobody has to ask twice.

     Opened from the file system or the local helper there is no server
     and so no account to have, and the gate stands aside: that is the
     development path and the way the game worked before any of this
     existed. Auth.whenReady() is what tells the two apart, and waiting
     for it is why this cannot simply be an `if`. */
  function guarded(run) {
    if (typeof Auth === 'undefined' || !Auth.whenReady) { run(); return; }
    Auth.whenReady().then(() => {
      if (!Auth.hosted || Auth.user) { run(); return; }
      Auth.gate(CPD.sessions().length, run);
    });
  }

  $('#make-records').addEventListener('click', () => { beep('click'); guarded(() => attend(Game.state())); });
  $('#open-dashboard').addEventListener('click', () => { beep('click'); guarded(dashboard); });

  // A language switch re-renders whatever is on screen, the same way the
  // game does — the record is a document, not a snapshot.
  I18N.onChange(() => {
    if ($('#screen-attend').classList.contains('active')) { attend(pending ? pending.S : Game.state(), true); return; }
    if ($('#screen-dashboard').classList.contains('active')) dashboard();
    else if ($('#screen-records').classList.contains('active') && current) openSession(current.id);
  });

  /* Signing out has to take the records off the screen as well as out of
     the browser — leaving somebody else's dashboard up on a shared
     laptop is the whole thing this was meant to stop. Signing in
     re-renders it, because the practice's own records have just
     arrived. */
  if (typeof Auth !== 'undefined' && Auth.onChange) {
    Auth.onChange((who) => {
      const onRecords = $('#screen-dashboard').classList.contains('active')
        || $('#screen-records').classList.contains('active');
      if (!onRecords) return;
      if (who) dashboard();
      else if (Auth.hosted) showScreen('screen-setup');
    });
  }

  CPD.boot();
  CPD.loadFile().then((changed) => {
    if (changed && $('#screen-dashboard').classList.contains('active')) dashboard();
  });

  return { attend, dashboard, openSession, openPerson, confirmQuit, print };
})();
