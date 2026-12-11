/* Floodlight · motion for the front doors. Erez, Dec 11: "Avoid animated counters, chart entrance theatrics, and
   decorative motion." Numbers are drawn at their value and sections are simply there; the only motion left in the
   product is a short fade or colour change on a control (tokens.css, --k-t1 to --k-t3). The calls stay, so every page
   that used them keeps working, but none of them moves anything.

   flMotion.count(el)        does nothing: the number is already its real text.
   flMotion.countAll(root, seen)   does nothing.
   flMotion.reveal(root)     every [data-rv] under root is shown at once (.is-in); nothing waits to be scrolled to.
   flMotion.ok()             whether motion is allowed right now (reduced motion, data saver), for the short fades. */
(() => {
  const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const ok = () => !(mq && mq.matches) && !window.flSaver?.() && typeof requestAnimationFrame === 'function';
  const count = () => {};
  const countAll = () => {};
  function reveal(root) { root?.querySelectorAll('[data-rv]:not(.is-in)').forEach(e => e.classList.add('is-in')) }

  window.flMotion = { ok, count, countAll, reveal };
})();
