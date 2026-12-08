/* Floodlight · motion: two small, shared moves for the front pages (landing and Home), both off under reduced motion.
   flMotion.count(root)  -> every [data-count] inside root counts up from 0 to its own text once it is on screen.
                            The element is drawn with its final text (what a screen reader, a test or a no-JS reader sees);
                            only the figures change while it runs, the format (%, +, –, decimals) is kept. One run per
                            element per value: a redraw with the same number does not count again.
   flMotion.reveal(root) -> every [data-reveal] inside root fades and lifts 8 px into place the first time it scrolls in.
                            Content is visible by default; the hidden start is only set where the move can run.
   Additive and documented in docs/landing-home-spec.md; Design can fold it into the shared kit later. */
(() => {
  const still = () => !window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const seen = new Map();   // the last value each counter ran to, by its data-count key
  const IO = window.IntersectionObserver;
  // "65%" -> { pre: '', n: 65, dec: 0, post: '%' }; "+12.4" -> { pre: '+', n: 12.4, dec: 1 }; "26–14" stays as it is
  function parse(t) {
    const m = /^([^\d]*?)(\d{1,3}(?:,\d{3})*(?:\.\d+)?)([^\d]*)$/.exec(t.trim());
    if (!m) return null;
    const raw = m[2].replace(/,/g, ''), dec = (raw.split('.')[1] || '').length;
    return { pre: m[1], n: +raw, dec, post: m[3], comma: m[2].includes(',') };
  }
  function run(el) {
    const end = el.textContent, p = parse(end); if (!p || !p.n) return;
    const key = el.dataset.count || '', dur = 700, t0 = performance.now();
    if (key) seen.set(key, end);
    const fmt = v => p.pre + (p.comma ? v.toLocaleString('en-US', { minimumFractionDigits: p.dec, maximumFractionDigits: p.dec }) : v.toFixed(p.dec)) + p.post;
    // the box keeps the width of the final figure, so nothing beside it moves while it counts
    el.style.minWidth = el.getBoundingClientRect().width + 'px'; el.style.display ||= 'inline-block';
    el.textContent = fmt(0);
    const step = now => {
      if (!el.isConnected) return;
      const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
      el.textContent = k < 1 ? fmt(p.n * e) : end;
      if (k < 1) requestAnimationFrame(step); else el.style.minWidth = '';
    };
    requestAnimationFrame(step);
  }
  function count(root) {
    if (!root || still()) return;
    const els = [...root.querySelectorAll('[data-count]')].filter(el => { const k = el.dataset.count; return !k || seen.get(k) !== el.textContent });
    if (!els.length) return;
    if (!IO) return els.forEach(run);
    const io = new IO(es => es.forEach(e => { if (e.isIntersecting) { io.unobserve(e.target); run(e.target) } }), { threshold: .4 });
    els.forEach(el => io.observe(el));
  }
  function reveal(root) {
    if (!root || still() || !IO) return;
    const els = [...root.querySelectorAll('[data-reveal]:not(.mo-in)')];
    const io = new IO(es => es.forEach(e => { if (!e.isIntersecting) return; io.unobserve(e.target); e.target.classList.add('mo-in') }), { rootMargin: '0px 0px -8% 0px' });
    // only what starts below the first screen waits to come in; what is already on screen is simply there
    els.forEach(el => { if (el.getBoundingClientRect().top < innerHeight) { el.classList.add('mo-in'); return } el.classList.add('mo-wait'); io.observe(el) });
  }
  window.flMotion = { count, reveal, still };
})();
