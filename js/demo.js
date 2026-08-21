/* ============================================================
   DEMO MODE — the game with nothing to lose in it.

   A visitor who has not signed in can still play, using the sample
   bank in js/questions.sample.js rather than the real one. That is a
   deliberate trade: 56 placeholder questions are worth nothing to a
   competitor and everything to a practice manager deciding whether
   this is worth an account.

   The flag lives in sessionStorage, not localStorage: a demo is one
   sitting. Reloading mid-game keeps you in it; opening the site
   tomorrow starts you back at the landing page, which is where the
   decision to sign up actually gets made.
   ============================================================ */

const Demo = (() => {
  'use strict';

  const KEY = 'vetotrivia.demo';

  /* What the landing page claims the full bank holds, for the moment
     when the real bank is not in the page to be counted — which is
     every signed-out visitor once the bank moves behind the session.
     Regenerating the bank from Notion changes this number; the header
     comment of js/questions.js is where the true count is written. */
  const ADVERTISED_BANK = 1429;

  let on = false;
  try { on = sessionStorage.getItem(KEY) === '1'; } catch (e) { /* private browsing */ }

  const listeners = [];
  function onChange(fn) { listeners.push(fn); }
  function announce() {
    for (const fn of listeners) { try { fn(on); } catch (e) { /* not our problem */ } }
  }

  function set(next) {
    if (next === on) return on;
    on = next;
    try {
      if (on) sessionStorage.setItem(KEY, '1');
      else sessionStorage.removeItem(KEY);
    } catch (e) { /* the flag is a convenience, not a requirement */ }
    announce();
    return on;
  }

  const start = () => set(true);
  const stop = () => set(false);
  const active = () => on;

  /** How many questions the demo actually deals. */
  function sampleCount() {
    return Array.isArray(window.SAMPLE_QUESTIONS) ? window.SAMPLE_QUESTIONS.length : 0;
  }

  /** How many the real bank holds. Counted when the bank is in the page,
      and otherwise taken on trust from the constant above — never
      guessed upward, because this number goes on the landing page. */
  function fullCount() {
    return Array.isArray(window.VETO_QUESTIONS) && window.VETO_QUESTIONS.length
      ? window.VETO_QUESTIONS.length
      : ADVERTISED_BANK;
  }

  return { start, stop, active, onChange, sampleCount, fullCount };
})();
