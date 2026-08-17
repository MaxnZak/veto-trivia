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
    ready = true;
    announce();
    return user;
  }

  async function signIn(email, password) {
    const data = await call('api/auth/login', { email, password });
    user = data.user;
    announce();
    await pull();
    return user;
  }

  async function signUp(fields) {
    const data = await call('api/auth/signup', fields);
    user = data.user;
    announce();
    await push();          // the records already on this laptop join the new practice
    return user;
  }

  async function signOut() {
    try { await call('api/auth/logout', {}); } catch (e) { /* going anyway */ }
    user = null;
    announce();
  }

  /* ---- records ------------------------------------------------ */

  const push = () => (user && CPD.syncNow ? CPD.syncNow() : Promise.resolve(false));
  const pull = push;   // one endpoint: the push replies with the merged store

  /* ---- the panel ---------------------------------------------- */

  let open = false;

  function panel(mode) {
    if (open) return;
    open = true;
    const wrap = document.createElement('div');
    wrap.className = 'editor-backdrop';
    wrap.innerHTML = markup(mode || 'in');
    document.body.appendChild(wrap);
    document.body.classList.add('editing');

    const $ = (sel) => wrap.querySelector(sel);
    const val = (sel) => { const el = $(sel); return el ? el.value.trim() : ''; };
    const fail = (msg) => { $('#auth-error').textContent = msg; };
    const busy = (on) => wrap.querySelectorAll('button, input')
      .forEach((el) => { el.disabled = on; });

    function close() {
      open = false;
      document.body.classList.remove('editing');
      wrap.remove();
    }

    function swap(to) { close(); panel(to); }

    wrap.querySelectorAll('[data-close]').forEach((b) => { b.onclick = close; });
    wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
    wrap.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') close();
      if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); go(); }
    });
    const alt = $('[data-swap]');
    if (alt) alt.onclick = () => swap(alt.dataset.swap);

    async function go() {
      fail('');
      busy(true);
      try {
        if (mode === 'up') {
          await signUp({
            practiceName: val('#auth-practice'),
            displayName: val('#auth-name'),
            email: val('#auth-email'),
            password: val('#auth-password'),
            country: (navigator.language || 'en-GB').slice(-2).toUpperCase(),
          });
        } else {
          await signIn(val('#auth-email'), val('#auth-password'));
        }
        close();
        note(mode === 'up'
          ? T('Practice created. Records from this device have been saved to it.')
          : T('Signed in. Your records are syncing.'));
      } catch (err) {
        busy(false);
        fail(readable(err.message));
      }
    }

    const submit = $('[data-go]');
    if (submit) submit.onclick = go;
    const first = $('input');
    if (first) first.focus();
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

  function markup(mode) {
    const up = mode === 'up';
    return `
      <div class="editor editor-narrow" role="dialog" aria-modal="true"
           aria-label="${esc(up ? T('Create a practice') : T('Sign in'))}">
        <header class="editor-head">
          <h2>${up ? T('Create a practice') : T('Sign in')}</h2>
          <button type="button" class="icon-btn" data-close
                  aria-label="${esc(T('Close'))}">✕</button>
        </header>
        <div class="editor-body">
          <p class="editor-note">${T('Signing in is optional. It keeps this practice’s CPD records together across the devices you play on — the game itself works exactly the same either way.')}</p>
          ${up ? `
          <label class="field">
            <span>${T('Practice name')}</span>
            <input id="auth-practice" type="text" autocomplete="organization"
                   placeholder="${esc(T('Riverside Veterinary Centre'))}">
          </label>
          <label class="field">
            <span>${T('Your name')} <em>${T('this is the name on your CPD records')}</em></span>
            <input id="auth-name" type="text" autocomplete="name">
          </label>` : ''}
          <label class="field">
            <span>${T('Email')}</span>
            <input id="auth-email" type="email" autocomplete="email" spellcheck="false">
          </label>
          <label class="field">
            <span>${T('Password')}${up ? ` <em>${T('at least 12 characters')}</em>` : ''}</span>
            <input id="auth-password" type="password"
                   autocomplete="${up ? 'new-password' : 'current-password'}">
          </label>
          ${up ? `<p class="editor-note">${T('There is no password reset yet, so keep this somewhere safe.')}</p>` : ''}
          <p class="editor-error" id="auth-error"></p>
        </div>
        <footer class="editor-foot">
          <button type="button" class="btn btn-ghost subtle" data-swap="${up ? 'in' : 'up'}">
            ${up ? T('I already have an account') : T('Create a practice instead')}
          </button>
          <span class="editor-spacer"></span>
          <button type="button" class="btn btn-ghost" data-close>${T('Cancel')}</button>
          <button type="button" class="btn btn-primary" data-go>
            ${up ? T('Create practice') : T('Sign in')}
          </button>
        </footer>
      </div>`;
  }

  /** Reuses the toast the rest of the app already uses when it is there. */
  function note(message) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = message;
    document.body.appendChild(el);
    setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, 4200);
  }

  /* ---- the button in the header -------------------------------- */

  function paint() {
    for (const btn of document.querySelectorAll('[data-auth-btn]')) {
      if (!ready) { btn.hidden = true; continue; }
      btn.hidden = false;
      btn.textContent = user ? `👤 ${user.displayName}` : `👤 ${T('Sign in')}`;
      btn.title = user
        ? T('Signed in to {practice} — click to sign out', { practice: user.displayName })
        : T('Sign in to keep this practice’s records together');
      btn.onclick = user
        ? () => { signOut().then(() => note(T('Signed out. Records stay on this device.'))); }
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
    refresh, whenReady, signIn, signUp, signOut, panel, onChange, paint,
  };
})();
