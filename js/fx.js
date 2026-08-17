/* ============================================================
   FX — sound (WebAudio, no files) and confetti.
   ============================================================ */

const FX = (() => {
  let ctx = null;
  let enabled = true;

  function audio() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  function tone(freq, dur = 0.09, type = 'triangle', gain = 0.05, delay = 0) {
    if (!enabled) return;
    const a = audio(); if (!a) return;
    const t0 = a.currentTime + delay;
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(a.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  const sounds = {
    tick:    () => tone(160 + Math.random() * 90, 0.035, 'square', 0.022),
    land:    () => { tone(320, 0.09, 'triangle', 0.05); tone(480, 0.13, 'triangle', 0.035, 0.05); },
    deal:    () => { tone(220, 0.07, 'sine', 0.04); tone(330, 0.1, 'sine', 0.03, 0.05); },
    correct: () => { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.2, 'triangle', 0.055, i * 0.075)); },
    wrong:   () => { tone(200, 0.16, 'sawtooth', 0.04); tone(140, 0.26, 'sawtooth', 0.045, 0.11); },
    monkey:  () => { [660, 880, 740, 990].forEach((f, i) => tone(f, 0.08, 'square', 0.032, i * 0.055)); },
    escape:  () => { for (let i = 0; i < 9; i++) tone(300 + i * 85, 0.05, 'sine', 0.028, i * 0.028); },
    click:   () => tone(600, 0.03, 'sine', 0.025),
    victory: () => { [523, 659, 784, 1047, 1319, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.3, 'triangle', 0.06, i * 0.11)); },
  };

  function play(name) { if (sounds[name]) sounds[name](); }
  function toggle() { enabled = !enabled; return enabled; }
  function isOn() { return enabled; }

  /* ---------------- confetti ---------------- */
  const cv = document.getElementById('confetti');
  const cx = cv ? cv.getContext('2d') : null;
  let bits = [], raf = null;

  function size() { if (!cv) return; cv.width = innerWidth; cv.height = innerHeight; }
  addEventListener('resize', size); size();

  function burst(opts = {}) {
    if (!cx) return;
    const n = opts.count || 150;
    const colors = opts.colors || ['#00e5c0', '#7c5cff', '#ffd23f', '#ff4d5e', '#37d67a', '#4d8dff', '#ff9330'];
    const ox = opts.x != null ? opts.x : cv.width / 2;
    const oy = opts.y != null ? opts.y : cv.height * 0.38;
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const sp = 5 + Math.random() * 15;
      bits.push({
        x: ox, y: oy,
        vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 6,
        w: 5 + Math.random() * 8, h: 8 + Math.random() * 11,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.34,
        color: colors[(Math.random() * colors.length) | 0],
        life: 1, decay: 0.006 + Math.random() * 0.008,
      });
    }
    if (!raf) loop();
  }

  function loop() {
    cx.clearRect(0, 0, cv.width, cv.height);
    bits = bits.filter((b) => b.life > 0 && b.y < cv.height + 60);
    for (const b of bits) {
      b.vy += 0.34; b.vx *= 0.992;
      b.x += b.vx; b.y += b.vy; b.rot += b.vr; b.life -= b.decay;
      cx.save();
      cx.translate(b.x, b.y); cx.rotate(b.rot);
      cx.globalAlpha = Math.max(0, Math.min(1, b.life));
      cx.fillStyle = b.color;
      cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      cx.restore();
    }
    raf = bits.length ? requestAnimationFrame(loop) : (cx.clearRect(0, 0, cv.width, cv.height), null);
  }

  function celebrate() {
    burst({ count: 180 });
    setTimeout(() => burst({ count: 90, x: cv.width * 0.22, y: cv.height * 0.45 }), 260);
    setTimeout(() => burst({ count: 90, x: cv.width * 0.78, y: cv.height * 0.45 }), 460);
  }

  return { play, toggle, isOn, burst, celebrate };
})();
