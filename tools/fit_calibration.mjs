#!/usr/bin/env node
/* Fits the calibration layer (model/calibrate.js) on graded picks and writes the before/after report.

   node tools/fit_calibration.mjs --record record.json --props props.json [--write] [--out reports] [--name calibration-2026-12-08]
   node tools/fit_calibration.mjs --synthetic [--write]      # the made-up ledger in tests/fixtures/calibration (tests the tool only)

   record   the /api/record?receipts=1 export (or record.json): graded match forecasts, pick, top, modelInfo, market
   props    the /api/props/record?receipts=1 export (or propbook.json): graded props, first.{ours, market, price, n}, close

   Each pick gives (time, the chance shown for the picked side, won or lost, the games behind it when known). Groups:
   game:<league>, prop:<sport>:<stat>, and the broader prop:<sport>, game, prop and all. For every group with enough
   picks, calibrate.fit() trains on the older 60% and judges on the newer 40%; a method is kept only when the held-out
   picks are better on log loss AND Brier and no worse on calibration error. --write saves the winners to
   model/params/calibration.json (a group with no winner is left out, so its chances stay as they are).

   Calibration never changes which side is picked, so the hit rate, ROI at the saved price and closing-line value are
   the same before and after; the report prints them so that is visible. Reliability diagrams (SVG) go beside the
   report: one per fitted group, before and after, on the held-out picks. */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
const B = require(path.join(ROOT, 'model', 'base.js')), CAL = require(path.join(ROOT, 'model', 'calibrate.js'));

const read = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const list = d => !d ? [] : Array.isArray(d) ? d : Array.isArray(d.entries) ? d.entries : Object.entries(d).filter(([k, v]) => !k.startsWith('_') && v && typeof v === 'object').map(([k, v]) => ({ key: k, ...v }));
const sec = t => typeof t === 'number' ? (t > 1e11 ? t / 1000 : t) : Date.parse(t) / 1000;
const decOf = am => { const a = +am; return !isFinite(a) || !a ? null : a > 0 ? 1 + a / 100 : 1 + 100 / -a };

/* ---------- the ledgers as samples ---------- */
export function samples({ record, props }) {
  const out = [];
  for (const e of list(record)) {
    if (e.test || (e.result !== 'won' && e.result !== 'lost')) continue;
    const mi = e.modelInfo || {}, p = mi.raw_prob ?? mi.blended_prob ?? e.top;   // raw: before any calibration, so a refit never stacks on itself
    if (typeof p !== 'number') continue;
    const lg = e.sport === 'soccer' ? 'soccer' : (e.lg || e.sport || 'game');
    out.push({ t: sec(e.ko), p, y: e.result === 'won' ? 1 : 0, key: `game:${lg}`, sport: lg, kind: 'game', ev: null,
      mkt: mi.market_prob ?? (e.market || {})[e.pick] ?? null, close: mi.close_market_prob ?? null, dec: null, version: mi.model_version || null });
  }
  for (const e of list(props)) {
    if (e.test || (e.result !== 'won' && e.result !== 'lost')) continue;
    const f = e.first || {}, mi = e.modelInfo || {}, p = mi.raw_prob ?? mi.blended_prob ?? f.ours ?? e.ours;
    if (typeof p !== 'number') continue;
    out.push({ t: sec(e.start), p, y: e.result === 'won' ? 1 : 0, key: `prop:${e.sport}:${e.k}`, sport: e.sport, kind: 'prop', ev: f.n ?? e.n ?? null,
      mkt: mi.market_prob ?? f.market ?? e.market ?? null, close: mi.close_market_prob ?? e.close?.market ?? null, dec: decOf(f.price), version: mi.model_version || null });
  }
  // units as the site pays them (history.js): the saved book price, else the market's no-vig chance for the side
  for (const s of out) if (!s.dec && typeof s.mkt === 'number' && s.mkt > 0 && s.mkt < 1) s.dec = 1 / s.mkt;
  return out.filter(s => isFinite(s.t)).sort((a, b) => a.t - b.t);
}

/* ---------- the made-up ledger (tests the tool; says nothing about the real model) ---------- */
export function synthetic(n = 700, seed = 7) {
  let s = seed; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const kinds = [['game', 'nfl', null], ['game', 'soccer', null], ['prop', 'nba', 'pts'], ['prop', 'nba', 'reb'], ['prop', 'nhl', 'sog']];
  const record = [], props = [], t0 = Date.UTC(2026, 8, 1) / 1000;
  for (let i = 0; i < n; i++) {
    const [kind, sport, k] = kinds[Math.floor(rnd() * kinds.length)];
    // the truth: a fair chance for the favoured side; the stated chance is too sure of itself (logit x 1.5), more so
    // when the reading rests on few games
    const q = .5 + rnd() * .3, games = 3 + Math.floor(rnd() * 30), stretch = 1.25 + 4 / games;
    const p = Math.min(.97, CAL.sig(stretch * CAL.logit(q))), y = rnd() < q ? 1 : 0, t = t0 + i * 3 * 3600;
    const mkt = Math.min(.95, Math.max(.05, q + (rnd() - .5) * .06)), close = Math.min(.95, Math.max(.05, mkt + (rnd() - .5) * .04));
    if (kind === 'game') record.push({ key: `g${i}`, sport: sport === 'soccer' ? 'soccer' : 'football', lg: sport, ko: t, pick: 'home', top: +p.toFixed(3), result: y ? 'won' : 'lost',
      market: { home: +mkt.toFixed(3) }, modelInfo: { model_version: `${sport}-server-1`, blended_prob: +p.toFixed(3), market_prob: +mkt.toFixed(3), close_market_prob: +close.toFixed(3) } });
    else props.push({ key: `p${i}`, sport, k, start: t, result: y ? 'won' : 'lost', first: { ours: +p.toFixed(3), market: +mkt.toFixed(3), price: -110, n: games }, close: { market: +close.toFixed(3) } });
  }
  return { record: { entries: record, _synthetic: true }, props: { entries: props, _synthetic: true } };
}

/* ---------- groups ---------- */
export function groups(S) {
  const G = new Map(), add = (k, s) => { if (!G.has(k)) G.set(k, []); G.get(k).push(s) };
  for (const s of S) for (const k of CAL.chain(s.key)) add(k, s);
  return [...G.entries()].sort((a, b) => b[1].length - a[1].length);
}

const money = R => { const b = R.filter(r => r.dec), u = b.reduce((a, r) => a + (r.y ? r.dec - 1 : -1), 0); return { bets: b.length, units: u, roi: b.length ? u / b.length : null } };
const clv = R => { const c = R.filter(r => r.mkt != null && r.close != null); return { n: c.length, mean: c.length ? c.reduce((a, r) => a + (r.close - r.mkt), 0) / c.length : null } };

export function run(S, opts = {}) {
  const out = { generated: new Date().toISOString().slice(0, 10), n: S.length, groups: [] };
  for (const [key, R] of groups(S)) {
    const F = CAL.fit(R, opts), cut = Math.floor(R.length * (opts.split ?? CAL.C.SPLIT)), test = R.slice().sort((a, b) => a.t - b.t).slice(cut);
    const g = { key, n: R.length, train: F.train, test: F.test, chosen: F.chosen, reason: F.reason, methods: F.methods, params: F.params,
      hit: R.length ? R.reduce((a, r) => a + r.y, 0) / R.length : null, said: R.length ? R.reduce((a, r) => a + r.p, 0) / R.length : null, money: money(R), clv: clv(R) };
    if (F.chosen) {
      const fitted = F.methods.find(m => m.method === F.chosen).fitted;
      const q = test.map(r => CAL.map(fitted, r.p, r.ev)), before = B.calibration(test.map(r => r.p), test.map(r => r.y), 10);
      // the same held-out picks, bucketed by the chance we gave; "after" is what the map would have said for them
      const rows = before.map(b => { const ix = test.map((r, i) => i).filter(i => test[i].p >= b.lo && (test[i].p < b.hi || (b.hi === 1 && test[i].p <= 1)));
        return { ...b, saidAfter: ix.length ? ix.reduce((a, i) => a + q[i], 0) / ix.length : null } });
      g.reliability = { before, after: B.calibration(q, test.map(r => r.y), 10), rows };
    }
    out.groups.push(g);
  }
  return out;
}

export function params(o, meta = {}) {
  const groups = {};
  for (const g of o.groups) if (g.chosen && g.params) groups[g.key] = g.params;
  return { version: CAL.VERSION, generated: Object.keys(groups).length ? o.generated : null, source: meta.source || '', groups };
}

/* ---------- the report ---------- */
const f = (v, d = 3) => v == null ? '–' : (+v).toFixed(d), pc = v => v == null ? '–' : `${(v * 100).toFixed(1)}%`;
export function svg(rel, title) {
  // a reliability diagram: x = chance given, y = share that won; the diagonal is perfect; dot area by picks
  const W = 360, H = 300, L = 44, T = 24, S = 240, x = v => L + v * S, y = v => T + (1 - v) * S;
  const dots = (b, cls, fill) => b.filter(r => r.n).map(r => `<circle cx="${x(r.said).toFixed(1)}" cy="${y(r.rate).toFixed(1)}" r="${(2.5 + Math.sqrt(r.n)).toFixed(1)}" fill="${r.n < 10 ? 'none' : fill}" stroke="${fill}" stroke-width="1.5" class="${cls}"><title>${(r.lo * 100).toFixed(0)}–${(r.hi * 100).toFixed(0)}%: said ${(r.said * 100).toFixed(0)}%, won ${(r.rate * 100).toFixed(0)}% (n = ${r.n})</title></circle>`).join('');
  const ticks = [0, .25, .5, .75, 1].map(v => `<text x="${x(v)}" y="${T + S + 16}" text-anchor="middle">${v * 100}%</text><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v * 100}%</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="${title}" font-family="system-ui, sans-serif" font-size="11" fill="#3d4450">
<title>${title}</title><rect x="${L}" y="${T}" width="${S}" height="${S}" fill="#f6f7f9" stroke="#c9ced6"/>
<line x1="${x(0)}" y1="${y(0)}" x2="${x(1)}" y2="${y(1)}" stroke="#8a93a0" stroke-dasharray="4 3"/>${ticks}
${dots(rel.before, 'before', '#c2541b')}${dots(rel.after, 'after', '#1f6f8b')}
<text x="${L}" y="14" font-weight="600">${title}</text>
<circle cx="${L + S + 18}" cy="${T + 10}" r="5" fill="#c2541b"/><text x="${L + S + 27}" y="${T + 14}">before</text>
<circle cx="${L + S + 18}" cy="${T + 28}" r="5" fill="#1f6f8b"/><text x="${L + S + 27}" y="${T + 32}">after</text>
<text x="${L + S / 2}" y="${H - 4}" text-anchor="middle">Chance we gave (held-out picks)</text></svg>`;
}

export function markdown(o, meta = {}) {
  const fitted = o.groups.filter(g => g.chosen), tbl = o.groups.map(g => {
    const none = g.methods.find(m => m.method === 'none')?.test, best = g.chosen ? g.methods.find(m => m.method === g.chosen).test : null;
    return `| ${g.key} | ${g.n} | ${g.test || '–'} | ${pc(g.said)} | ${pc(g.hit)} | ${g.money.bets ? `${g.money.units.toFixed(1)}u, ${pc(g.money.roi)} (${g.money.bets})` : 'no price or market saved'} | ${g.clv.n ? `${(g.clv.mean * 100).toFixed(1)} pts (${g.clv.n})` : '–'} | ${f(none?.logLoss)} → ${best ? f(best.logLoss) : 'same'} | ${f(none?.brier)} → ${best ? f(best.brier) : 'same'} | ${f(none?.ece)} → ${best ? f(best.ece) : 'same'} | ${g.chosen || '—'} |`;
  }).join('\n');
  const detail = o.groups.filter(g => g.test).map(g => `### ${g.key}\n\n${g.reason}.\n\n| Method | Held-out log loss | Brier | Calibration error | Mean said | Won |\n|---|---:|---:|---:|---:|---:|\n` +
    g.methods.map(m => m.test ? `| ${m.method}${m.method === g.chosen ? ' (kept)' : ''} | ${f(m.test.logLoss, 4)} | ${f(m.test.brier, 4)} | ${f(m.test.ece, 4)} | ${pc(m.test.said)} | ${pc(m.test.won)} |` : `| ${m.method} | ${m.skipped} | | | | |`).join('\n') +
    (g.reliability ? `\n\n![${g.key} reliability, before and after](${meta.name}-${g.key.replace(/:/g, '-')}.svg)\n\n| Range | n | Said before | Said after | Won |\n|---|---:|---:|---:|---:|\n` +
      g.reliability.rows.map(b => b.n ? `| ${(b.lo * 100).toFixed(0)}–${(b.hi * 100).toFixed(0)}% | ${b.n} | ${pc(b.said)} | ${pc(b.saidAfter)} | ${pc(b.rate)} |` : '').filter(Boolean).join('\n') : '')).join('\n\n');
  return `# Calibration layer: before and after${meta.synthetic ? ' (SYNTHETIC)' : ''}

${meta.synthetic ? '> [!warning] Synthetic data\n> Made-up ledger (tests/fixtures/calibration), built to be over-confident on purpose. It tests the fitting tool. It says nothing about the real model, and nothing from it is saved to model/params/calibration.json.\n\n' : ''}Data: ${meta.source || '–'}. ${o.n} graded picks (hits and misses; push, void and not graded left out, as on the site).
Each group trains on its older 60% and is judged on its newer 40%. A map is kept only when those held-out picks get a
lower log loss AND a lower or equal Brier score AND no worse calibration error than the raw chances.

Calibration moves the stated chance only; it never changes the side, so the hit rate, units, ROI at the saved price
and closing-line value (CLV: the market's closing chance minus its chance when we picked, in points) are the same
before and after.

| Group | Picks | Held out | Said | Won | Units, ROI at saved price | CLV | Log loss (held out) | Brier | Calibration error | Kept |
|---|---:|---:|---:|---:|---|---|---|---|---|---|
${tbl}

${fitted.length ? `Kept: ${fitted.map(g => `${g.key} (${g.chosen})`).join(', ')}.` : 'Kept: none. Every chance stays as it is.'}

## Every group in detail

${detail}
`;
}

/* ---------- command line ---------- */
const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const a = process.argv.slice(2), arg = k => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : null }, has = k => a.includes(k);
  const syn = has('--synthetic'), fx = path.join(ROOT, 'tests', 'fixtures', 'calibration', 'synthetic-ledger.json');
  let data, source;
  if (syn) { if (!fs.existsSync(fx)) { fs.mkdirSync(path.dirname(fx), { recursive: true }); fs.writeFileSync(fx, JSON.stringify(synthetic())) } data = read(fx); source = 'SYNTHETIC ledger, tests/fixtures/calibration/synthetic-ledger.json' }
  else { data = { record: arg('--record') ? read(arg('--record')) : null, props: arg('--props') ? read(arg('--props')) : null }; source = [arg('--record'), arg('--props')].filter(Boolean).map(p => path.basename(p)).join(' and ') }
  if (!data.record && !data.props) { console.error('Give --record and/or --props (the /api/record?receipts=1 and /api/props/record?receipts=1 exports), or --synthetic.'); process.exit(2) }
  const S = samples(data), o = run(S), dir = arg('--out') || path.join(ROOT, 'reports'), name = arg('--name') || `calibration${syn ? '-synthetic' : ''}-${o.generated}`;
  fs.mkdirSync(dir, { recursive: true });
  for (const g of o.groups) if (g.reliability) fs.writeFileSync(path.join(dir, `${name}-${g.key.replace(/:/g, '-')}.svg`), svg(g.reliability, `${g.key}: before and after`));
  fs.writeFileSync(path.join(dir, `${name}.md`), markdown(o, { synthetic: syn, source, name }));
  fs.writeFileSync(path.join(dir, `${name}.json`), JSON.stringify({ ...o, synthetic: syn, source }, null, 1));
  if (has('--write') && !syn) fs.writeFileSync(path.join(ROOT, 'model', 'params', 'calibration.json'), JSON.stringify(params(o, { source }), null, 1) + '\n');
  if (!has('--quiet')) for (const g of o.groups) console.log(`${g.key.padEnd(16)} n=${String(g.n).padStart(4)}  ${g.chosen ? 'kept ' + g.chosen : 'none'}  ${g.reason}`);
}
