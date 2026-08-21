/* ============================================================
   THEME — dark (the default) and light.

   Loaded in <head>, before the stylesheet has painted anything, so
   the chosen theme is on <html> for the first frame. A visitor who
   has never chosen follows their system; once they press the button
   their choice is remembered and the system is no longer consulted.
   ============================================================ */
(() => {
  const KEY = 'veto.theme';
  const root = document.documentElement;

  const systemLight = () => window.matchMedia('(prefers-color-scheme: light)').matches;

  const stored = () => {
    try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' ? v : null; }
    catch { return null; }
  };

  let current = stored() || (systemLight() ? 'light' : 'dark');
  const listeners = [];

  function apply(theme) {
    current = theme;
    root.setAttribute('data-theme', theme);
    root.style.colorScheme = theme;
    listeners.forEach((fn) => fn(theme));
  }

  apply(current);

  // Only while the visitor has expressed no preference of their own.
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', (e) => {
    if (!stored()) apply(e.matches ? 'light' : 'dark');
  });

  window.THEME = {
    get: () => current,
    set(theme) {
      try { localStorage.setItem(KEY, theme); } catch { /* private mode: this session only */ }
      apply(theme);
    },
    toggle() { this.set(current === 'light' ? 'dark' : 'light'); return current; },
    onChange(fn) { listeners.push(fn); },
  };
})();
