/* ============================================================
   SPEECH — the microphone, wrapped.

   One recogniser, reused. The browser's own SpeechRecognition does
   the listening (Chrome, Edge and Safari have it; Firefox does not),
   and everything awkward about it is handled here rather than in the
   game: it fires `end` for a dozen reasons, it fires `no-speech` when
   a player thinks about it too long, and on some builds it returns
   results after being told to stop.

   Nothing is recorded and nothing is stored — the transcript exists
   for as long as the question is on screen.
   ============================================================ */

const Speech = (() => {
  /** Read at call time, not at load time: Safari has been known to define
      it late, and it keeps the whole path drivable from the console. */
  const Ctor = () => window.SpeechRecognition || window.webkitSpeechRecognition || null;

  let rec = null;
  let active = false;
  let handlers = {};
  let finalText = '';
  let stopping = false;

  /** Whether this browser can do it at all. */
  function supported() { return !!Ctor(); }

  /** Whether the page is in a context that is allowed a microphone —
      https, or localhost, which is what tools/serve.py gives you.
      Opened as a file:// straight off the disk, it is not. */
  function allowed() {
    return window.isSecureContext !== false && location.protocol !== 'file:';
  }

  /** Why it will not work, in a sentence a player can act on. */
  function unavailableReason() {
    if (!Ctor()) return I18N.t('This browser has no speech recognition. Chrome, Edge or Safari can do it — Firefox cannot.');
    if (!allowed()) return I18N.t('The microphone needs the game served over http://localhost — start it with “Play The Vet Rounds.command”.');
    return null;
  }

  /** BCP-47 for the recogniser, from a two-letter game language. */
  function speechTag(lang) {
    const found = (typeof VOICE !== 'undefined' ? VOICE.languages : []).find((l) => l.id === lang);
    return (found && found.speech) || { en: 'en-GB', fr: 'fr-FR', es: 'es-ES' }[lang] || 'en-GB';
  }

  function build(lang) {
    const r = new (Ctor())();
    r.lang = speechTag(lang);
    r.continuous = true;          // a clinical answer has pauses in it
    r.interimResults = true;      // so the player sees it landing
    r.maxAlternatives = 1;

    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const chunk = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += (finalText ? ' ' : '') + chunk.trim();
        else interim += chunk;
      }
      if (handlers.onhear) handlers.onhear((finalText + ' ' + interim).trim(), !interim);
    };

    r.onerror = (e) => {
      // `aborted` is us calling stop(), and `no-speech` is a player who
      // said nothing — neither is worth an error message.
      if (e.error === 'aborted' || e.error === 'no-speech') return;
      const msg = e.error === 'not-allowed' || e.error === 'service-not-allowed'
        ? I18N.t('The microphone was blocked. Allow it for this page and try again.')
        : e.error === 'audio-capture'
          ? I18N.t('No microphone found.')
          : I18N.t('The microphone stopped: {err}.', { err: e.error });
      if (handlers.onerror) handlers.onerror(msg, e.error);
    };

    r.onend = () => {
      // Chrome ends the session on its own after a silence. If we did not
      // ask for that, the turn is simply over: hand back what was heard.
      const was = active;
      active = false;
      stopping = false;
      if (was && handlers.ondone) handlers.ondone(finalText.trim());
    };

    return r;
  }

  /**
   * Start listening.
   *   opts.lang     'en' | 'fr' | 'es'
   *   opts.onhear   (text, isFinal) — every update, including interim
   *   opts.ondone   (text)          — stopped, for any reason
   *   opts.onerror  (message, code)
   * Returns false if it could not start.
   */
  function start(opts = {}) {
    if (!supported() || !allowed()) {
      if (opts.onerror) opts.onerror(unavailableReason(), 'unsupported');
      return false;
    }
    if (active) stop();

    handlers = opts;
    finalText = '';
    stopping = false;

    try {
      rec = build(opts.lang || 'en');
      rec.start();
      active = true;
      return true;
    } catch (err) {
      // start() throws if called twice in a row too quickly.
      active = false;
      if (opts.onerror) opts.onerror(I18N.t('The microphone did not start. Try again.'), 'start-failed');
      return false;
    }
  }

  /** Stop and settle. `ondone` fires from onend, with whatever was heard. */
  function stop() {
    if (!rec || !active || stopping) return;
    stopping = true;
    try { rec.stop(); } catch (err) { /* already stopped */ }
  }

  /** Drop the session without reporting a result — used when the question
      leaves the screen under the player, so a late callback cannot judge
      a card that is no longer there. */
  function cancel() {
    handlers = {};
    active = false;
    stopping = false;
    if (rec) {
      try { rec.abort(); } catch (err) { /* nothing to abort */ }
      rec = null;
    }
  }

  function listening() { return active; }
  function heard() { return finalText.trim(); }

  return { supported, allowed, unavailableReason, start, stop, cancel, listening, heard, speechTag };
})();
