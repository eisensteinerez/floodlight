/* Floodlight · motion for the front doors (the signed-out landing page and Home): numbers that count up once, and
   sections that fade and slide in as they scroll into view. Nothing else moves.
   Both stand still when the visitor asks for reduced motion, in data-saver mode, and where the browser lacks the
   pieces; the page is complete without them, because the real text is always in the page and only its paint is animated.

   flMotion.count(el)        the first number in el's text counts up from 0 to its value over about 0.9 s. The element
                             keeps its real text the whole time (screen readers, copy and tests read the final value);
                             the moving figure is painted over it from the data-n attribute (.fl-cu in pages.css).
   flMotion.countAll(root, seen)   count every [data-count] under root. With `seen` (a Set), a key counts only once,
                             so a page that redraws itself every 30 seconds doesn't count again.
   flMotion.reveal(root)     every [data-rv] under root gets .is-in when it scrolls into view, and its numbers count then.
                             The hidden-until-seen style only applies under .fl-rv-on, which this sets on root when
                             motion is allowed, so without it everything is simply visible.
   flMotion.ok()             whether motion is allowed right now. */
(() => {
  const mq = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : null;
  const ok = () => !(mq && mq.matches) && !window.flSaver?.() && typeof requestAnimationFrame === 'function';
  const NUM = /[-+−]?\d[\d,]*(?:\.\d+)?/;
  const ease = t => 1 - Math.pow(1 - t, 3);

  function count(el, ms = 900) {
    if (!el || !ok() || el.dataset.n != null) return;
    const text = el.textContent, m = NUM.exec(text); if (!m) return;
    const raw = m[0], sign = /^[-+−]/.test(raw) ? raw[0] : '', digits = raw.replace(/^[-+−]/, '').replace(/,/g, ''), to = parseFloat(digits);
    if (!isFinite(to) || !to) return;
    const dp = (digits.split('.')[1] || '').length, pre = text.slice(0, m.index), post = text.slice(m.index + raw.length);
    const fmt = v => pre + sign + (raw.includes(',') ? Number(v.toFixed(dp)).toLocaleString('en-US', { minimumFractionDigits: dp, maximumFractionDigits: dp }) : v.toFixed(dp)) + post;
    let t0 = 0;
    el.classList.add('fl-cu'); el.dataset.n = fmt(0);
    const step = now => {
      if (!el.isConnected) return;
      t0 = t0 || now; const k = Math.min(1, (now - t0) / ms);
      if (k < 1) { el.dataset.n = fmt(to * ease(k)); requestAnimationFrame(step) } else { delete el.dataset.n; el.classList.remove('fl-cu') }
    };
    requestAnimationFrame(step);
  }
  function countAll(root, seen) {
    if (!root || !ok()) return;
    root.querySelectorAll('[data-count]').forEach(el => {
      const key = el.dataset.count || el.textContent;
      if (seen) { if (seen.has(key)) return; seen.add(key) }
      count(el);
    });
  }

  let io = null;
  function reveal(root) {
    if (!root) return;
    const els = [...root.querySelectorAll('[data-rv]:not(.is-in)')];
    if (!ok() || typeof IntersectionObserver !== 'function') { els.forEach(e => e.classList.add('is-in')); return }
    root.classList.add('fl-rv-on');
    io = io || new IntersectionObserver(list => { for (const e of list) { if (!e.isIntersecting) continue; io.unobserve(e.target); e.target.classList.add('is-in'); countAll(e.target) } }, { rootMargin: '0px 0px -8% 0px', threshold: .08 });
    els.forEach(e => io.observe(e));
  }

  window.flMotion = { ok, count, countAll, reveal };
})();
