/* ============================================================
   ACCOUNTS — signing a practice in, so its CPD records leave the
   laptop they were played on.

   The game does not need this. Signed out, everything works exactly
   as it always has: records are written to this browser and stay
   there. Signing in is what makes them sync, and nothing else. A
   trivia game that demands an account before you can roll a die is a
   worse game, and a practice trying it for the first time should not
   meet a login screen.

   All of this talks to the server in server/, same origin, so the
   session cookie travels on its own and there is no token to keep
   anywhere. `credentials: 'same-origin'` is the default, but it is
   written out below because it is the whole mechanism.
   ============================================================ */

const Auth = (() => {
  'use strict';

  const T = (s, v) => I18N.t(s, v);
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  let user = null;              // { email, displayName, practiceId, role } or null
  let ready = false;            // has the first /api/auth/me answered?
  /* Is there a practice server behind this page at all? True when
     /api/auth/me replies — even with {user:null}. False when the game is
     opened from the file system, or served by the local helper in
     tools/serve.py, which has no accounts. It is what tells js/cpd.js
     whether data/cpd-sessions.json is worth asking for: on the hosted
     server that file is deliberately not served, and asking anyway puts
     a 404 in the console of every practice that ever opens the game. */
  let hosted = false;
  const listeners = [];

  function announce() {
    for (const fn of listeners) { try { fn(user); } catch (e) { /* a listener is not our problem */ } }
  }

  async function call(path, body) {
    const res = await fetch(path, {
      method: body ? 'POST' : 'GET',
      credentials: 'same-origin',
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    let data = null;
    try { data = await res.json(); } catch (e) { /* a 502 from the platform is not JSON */ }
    if (!res.ok) throw new Error((data && data.error) || `${res.status}`);
    return data;
  }

  /* ---- state -------------------------------------------------- */

  /** Ask who we are. Answers `{user:null}` when signed out rather than
      401, so this is safe to call on every boot, and safe to fail: a
      game opened from the file system has no server at all, and that
      must not stop it starting. */
  async function refresh() {
    try {
      const data = await call('api/auth/me');
      user = (data && data.user) || null;
      hosted = true;
    } catch (e) {
      user = null;
      hosted = false;
    }
    // A cookie can outlive a reload, so this is also the path a signed-in
    // practice takes on every visit — and the one that has to notice a
    // store left behind by somebody else.
    if (user && CPD.adopt(user.practiceId)) {
      note(T('Another practice’s records were on this device. They have been removed; they are safe in that practice’s own account.'), 'warn');
    }
    ready = true;
    announce();
    return user;
  }

  async function signIn(email, password) {
    return arrive(await call('api/auth/login', { email, password }));
  }

  async function signUp(fields) {
    return arrive(await call('api/auth/signup', fields));
  }

  /** Everything both routes have to do once the server says who we are.
      Signing up and signing in differ in one request and nothing else,
      and when they were written apart the discard warning was only in
      one of them — the same records, dropped just as silently. */
  async function arrive(data) {
    user = data.user;
    /* Records already in this browser join the practice. Anything
       belonging to a *different* practice is dropped right here, before
       a single byte of it is pushed anywhere. */
    const dropped = CPD.adopt(user.practiceId);
    announce();
    await sync();
    if (dropped) {
      note(T('Another practice’s records were on this device. They have been removed; they are safe in that practice’s own account.'), 'warn');
    }
    return user;
  }

  async function signOut() {
    /* Get this browser's copy onto the server before letting go of it.
       If the network is down the records stay here rather than being
       deleted — a lost CPD record is worse than a stale one, and
       adopt() will clear them anyway if a different practice signs in
       on this machine. */
    const safe = await CPD.flush();
    try { await call('api/auth/logout', {}); } catch (e) { /* going anyway */ }
    user = null;
    if (safe) CPD.release();
    announce();
    return safe;
  }

  /* ---- records ------------------------------------------------ */

  // One endpoint both ways: the push replies with the practice's merged store.
  const sync = () => (user && CPD.syncNow ? CPD.syncNow() : Promise.resolve(false));

  /* ---- the panel ---------------------------------------------- */

  let open = false;

  /** The sign-in / create-a-practice card.
      `mode` is 'in' or 'up'; `then` runs once somebody is actually
      signed in, so the thing they were trying to reach can carry on
      by itself instead of making them ask for it twice. */
  function panel(mode, then) {
    if (open) return;
    open = true;
    const wrap = document.createElement('div');
    wrap.className = 'editor-backdrop';
    /* The shell is built once and only the body is re-rendered when the
       tabs are used, so switching does not replay the card's entrance. */
    wrap.innerHTML = `
      <div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" class="auth-close" data-close
                aria-label="${esc(T('Close'))}">✕</button>
        <div class="auth-top">
          <div class="auth-mark" aria-hidden="true">🐾</div>
          <h2 id="auth-title"></h2>
          <p data-blurb></p>
        </div>
        <div class="auth-body"></div>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('editing');

    const $ = (sel) => wrap.querySelector(sel);
    const body = $('.auth-body');
    let now = mode === 'up' ? 'up' : 'in';
    let email = '';                       // survives a tab switch

    function close() {
      open = false;
      document.body.classList.remove('editing');
      wrap.remove();
    }

    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    $('[data-close]').onclick = close;

    function draw() {
      const up = now === 'up';
      $('#auth-title').textContent = up ? T('Create a practice') : T('Welcome back');
      $('[data-blurb]').textContent = up
        ? T('One account for the practice. Everyone’s CPD records land in the same place.')
        : T('Sign in to reach this practice’s CPD records.');
      body.innerHTML = form(up);
      wire(up);
    }

    function wire(up) {
      const val = (sel) => { const el = body.querySelector(sel); return el ? el.value.trim() : ''; };
      const fail = (msg) => { body.querySelector('#auth-error').textContent = msg; };
      const submit = body.querySelector('[data-auth-go]');
      const busy = (on) => {
        body.querySelectorAll('button, input').forEach((el) => { el.disabled = on; });
        if (on) submit.setAttribute('data-busy', ''); else submit.removeAttribute('data-busy');
      };

      body.querySelectorAll('[data-mode]').forEach((b) => {
        b.onclick = () => {
          if (b.dataset.mode === now) return;
          email = val('#auth-email');
          now = b.dataset.mode;
          draw();
        };
      });

      const secret = body.querySelector('#auth-password');
      const peek = body.querySelector('[data-peek]');
      if (peek) {
        peek.onclick = () => {
          const shown = secret.type === 'text';
          secret.type = shown ? 'password' : 'text';
          peek.textContent = shown ? T('Show') : T('Hide');
          secret.focus();
        };
      }

      async function go() {
        fail('');
        busy(true);
        try {
          if (up) {
            await signUp({
              practiceName: val('#auth-practice'),
              displayName: val('#auth-name'),
              email: val('#auth-email'),
              password: body.querySelector('#auth-password').value,
              country: (navigator.language || 'en-GB').slice(-2).toUpperCase(),
            });
          } else {
            await signIn(val('#auth-email'), body.querySelector('#auth-password').value);
          }
          close();
          note(up
            ? T('Practice created. Records from this device have been saved to it.')
            : T('Signed in. Your records are syncing.'));
          if (then) then();
        } catch (err) {
          busy(false);
          fail(readable(err.message));
        }
      }

      submit.onclick = go;
      body.querySelectorAll('input').forEach((el) => {
        el.addEventListener('keydown', (e) => {
          if (e.key === 'Enter') { e.preventDefault(); go(); }
        });
      });

      const first = body.querySelector('input:placeholder-shown, input');
      const start = body.querySelector(up ? '#auth-practice' : '#auth-email');
      (start || first).focus();
    }

    function form(up) {
      return `
        <div class="seg wide" role="group" aria-label="${esc(T('Sign in'))}">
          <button type="button" class="seg-btn ${up ? '' : 'active'}" data-mode="in">${T('Sign in')}</button>
          <button type="button" class="seg-btn ${up ? 'active' : ''}" data-mode="up">${T('Create a practice')}</button>
        </div>
        ${up ? `
        <label class="auth-field">
          <span>${T('Practice name')}</span>
          <input id="auth-practice" type="text" autocomplete="organization"
                 placeholder="${esc(T('Riverside Veterinary Centre'))}">
        </label>
        <label class="auth-field">
          <span>${T('Your name')} <em>${T('this is the name on your CPD records')}</em></span>
          <input id="auth-name" type="text" autocomplete="name">
        </label>` : ''}
        <label class="auth-field">
          <span>${T('Email')}</span>
          <input id="auth-email" type="email" autocomplete="email" spellcheck="false"
                 value="${esc(email)}" placeholder="you@practice.co.uk">
        </label>
        <label class="auth-field">
          <span>${T('Password')}${up ? ` <em>${T('at least 12 characters')}</em>` : ''}</span>
          <span class="auth-secret">
            <input id="auth-password" type="password"
                   autocomplete="${up ? 'new-password' : 'current-password'}">
            <button type="button" class="auth-peek" data-peek>${T('Show')}</button>
          </span>
        </label>
        <p class="auth-error" id="auth-error" role="alert"></p>
        <button type="button" class="btn btn-primary auth-go" data-auth-go>
          ${up ? T('Create practice') : T('Sign in')}
        </button>
        ${up
          ? `<p class="auth-note warn">${T('There is no password reset yet, so keep this somewhere safe.')}</p>`
          : `<p class="auth-note">${T('The game itself needs no account. Signing in is what keeps CPD records together across the devices you play on.')}</p>`}`;
    }

    draw();
  }

  /* ---- the locked CPD panel ------------------------------------
     CPD records belong to a practice, so on the hosted site they need
     one. This is what the records buttons open when nobody is signed
     in. It is deliberately not the sign-in card with a scolding on
     top: it says what CPD records are for, says plainly that anything
     already on this device is not lost, and then gets out of the way. */
  function gate(held, then) {
    if (open) return;
    open = true;
    const wrap = document.createElement('div');
    wrap.className = 'editor-backdrop';
    wrap.innerHTML = `
      <div class="auth-card auth-gate" role="dialog" aria-modal="true" aria-labelledby="gate-title">
        <button type="button" class="auth-close" data-close
                aria-label="${esc(T('Close'))}">✕</button>
        <div class="auth-top">
          <div class="auth-mark" aria-hidden="true">📋</div>
          <h2 id="gate-title">${T('CPD records belong to a practice')}</h2>
          <p>${T('A CPD record names a person, a date and the hours they earned, and it has to be the same record wherever it is opened. That needs an account, so sign in or create a practice to reach them.')}</p>
        </div>
        <div class="auth-body">
          ${held ? `<p class="auth-held">${T('Sessions already recorded in this browser: {n}. Creating a practice saves them into it — nothing is lost.', { n: held })}</p>` : ''}
          <div class="auth-actions">
            <button type="button" class="btn btn-ghost" data-open="in">${T('Sign in')}</button>
            <button type="button" class="btn btn-primary" data-open="up">${T('Create a practice')}</button>
          </div>
          <p class="auth-note">${T('The game needs no account. Only the records do.')}</p>
        </div>
      </div>`;
    document.body.appendChild(wrap);
    document.body.classList.add('editing');

    function close() {
      open = false;
      document.body.classList.remove('editing');
      wrap.remove();
    }

    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener('keydown', (e) => { if (e.key === 'Escape') close(); });
    wrap.querySelector('[data-close]').onclick = close;
    wrap.querySelectorAll('[data-open]').forEach((b) => {
      b.onclick = () => { const to = b.dataset.open; close(); panel(to, then); };
    });
    wrap.querySelector('[data-open="up"]').focus();
  }

  /** The server's errors are already sentences; these are the two a
      person is most likely to hit, said in their own language. */
  function readable(message) {
    if (/email or password is wrong/i.test(message)) return T('That email or password is not right.');
    if (/already has an account/i.test(message)) return T('That email address already has an account. Sign in instead.');
    if (/at least 12/i.test(message)) return T('Choose a password of at least 12 characters.');
    if (/^\d+$/.test(message) || /failed|network/i.test(message)) {
      return T('Could not reach the server. Your records are still saved on this device.');
    }
    return message;
  }

  /** The toast the rest of the app already uses. It was `.toast` here,
      which no stylesheet has ever defined — the confirmation appeared
      as bare text in the corner of the page. */
  function note(message, tone) {
    const el = document.createElement('div');
    el.className = `fix-toast ${tone || 'good'}`;
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 4200);
  }

  /* ---- the button in the header -------------------------------- */

  function paint() {
    for (const btn of document.querySelectorAll('[data-auth-btn]')) {
      /* Hidden until we know, and hidden for good when there is no
         server behind the page: offering to sign in to nothing is a
         button whose only outcome is an error. */
      if (!ready || !hosted) { btn.hidden = true; continue; }
      btn.hidden = false;
      btn.textContent = user ? `👤 ${user.displayName}` : `👤 ${T('Sign in')}`;
      btn.title = user
        ? T('Signed in to {practice} — click to sign out', { practice: user.displayName })
        : T('Sign in to keep this practice’s records together');
      btn.onclick = user
        ? () => signOut().then((safe) => note(
            safe
              ? T('Signed out. The records are on the practice’s account.')
              : T('Signed out, but the last save did not reach the server. The records are still on this device.'),
            safe ? 'good' : 'warn'))
        : () => panel('in');
    }
  }

  onChange(paint);
  function onChange(fn) { listeners.push(fn); }
  if (typeof I18N !== 'undefined' && I18N.onChange) I18N.onChange(paint);

  // The server may not exist at all — opened from the file system, or the
  // static game on its own. refresh() swallows that and leaves us signed
  // out, which is the correct state for a game with nowhere to sync to.
  const settled = refresh();

  /** Resolves once the first /api/auth/me has answered, so anything that
      needs to know whether there is a server can wait for the answer
      instead of guessing at load order. */
  const whenReady = () => settled;

  return {
    get user() { return user; },
    get ready() { return ready; },
    get hosted() { return hosted; },
    refresh, whenReady, signIn, signUp, signOut, panel, gate, note, onChange, paint,
  };
})();
