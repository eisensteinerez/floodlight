#!/usr/bin/env node
/* Props sharpness: replays the props meter the site runs today (model/props.js judge, props-meter-1, as edge.js calls
   it) on real box scores, walk-forward, and checks whether a calibration map makes its chances more honest.

   node tools/props_heldout.mjs --dir history [--out reports] [--write]

   Data: tools/fetch_props_history.py (ESPN and MLB Stats API box scores, run in GitHub Actions because the cloud proxy
   blocks those hosts). Past posted prop lines are not kept by any source the site reads, so each player-game is judged
   at a reference line: the player's median over their previous 10 games, rounded to the half below, plus a half
   (a median of 7 gives 7.5, a median of 6.5 gives 6.5). That line is known before the game and sits where a book would
   start, but it is not a posted line, and the report says so. It tests what the meter is: a chance of clearing a line.

   Sets (the board's stat keys, so a saved map is the one edge.js looks up as prop:<sport>:<stat>):
     prop:nba:pts      NBA points; players averaging 15+ minutes over their last 10; role = those minutes
     prop:mlb:pk       pitcher strikeouts, starts only, judged on previous starts; role = batters faced a start
     prop:soccer:shots, prop:soccer:sot   starters in the top five leagues, judged on every appearance; role = how
                       many of the last 10 they started
   The side is the one the meter prefers (over 50%), as on the board. Bias = mean chance said - share that won, by
   line bucket and by role. Calibration: model/calibrate.js fit() on the older 60% of each set by date, judged on the
   newer 40%; a map is kept only when held-out log loss AND Brier are lower and the calibration error is no worse.
   --write adds the kept maps to model/params/calibration.json (other groups untouched). */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
global.window = globalThis; require(path.join(ROOT, 'core.js'));
const B = require(path.join(ROOT, 'model', 'base.js')), PROPS = require(path.join(ROOT, 'model', 'props.js')), CAL = require(path.join(ROOT, 'model', 'calibrate.js'));

export const PRIOR = 10;
const median = xs => { const s = xs.slice().sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 };
export const refLine = prev => Math.floor(median(prev)) + .5;

const avgMin = prev => { const ms = prev.slice(0, PRIOR).map(x => x.min).filter(m => m != null); return ms.length ? ms.reduce((a, m) => a + m, 0) / ms.length : null };
const NBA_KEEP = (g, prev) => (avgMin(prev) || 0) >= 15;
const NBA_ROLE = (g, prev) => { const m = avgMin(prev); return m < 24 ? 'under 24 min' : m < 32 ? '24-32 min' : '32+ min' };
// NHL skaters with 10+ minutes a night over their last 10 (goalies have no goals column, so they never appear)
const NHL_KEEP = (g, prev) => (avgMin(prev) || 0) >= 10;
const NHL_ROLE = (g, prev) => { const m = avgMin(prev); return m < 14 ? 'under 14 min' : m < 18 ? '14-18 min' : '18+ min' };

export const SETS = {
  'prop:nba:pts': { file: 'nba_logs.json', stat: 'pts', keep: (g, prev) => prev.slice(0, PRIOR).reduce((a, x) => a + (x.min || 0), 0) / Math.min(PRIOR, prev.length) >= 15,
    role: (g, prev) => { const m = prev.slice(0, PRIOR).reduce((a, x) => a + (x.min || 0), 0) / Math.min(PRIOR, prev.length); return m < 24 ? 'under 24 min' : m < 32 ? '24-32 min' : '32+ min' } },
  'prop:mlb:pk': { file: 'mlb_logs.json', stat: 'pk', only: g => g.starter, prior: g => g.starter,
    role: (g, prev) => { const b = prev.slice(0, PRIOR).reduce((a, x) => a + (x.stats.bf || 0), 0) / Math.min(PRIOR, prev.length); return b < 20 ? 'under 20 batters' : b < 24 ? '20-24 batters' : '24+ batters' } },
  'prop:soccer:shots': { file: 'soccer_logs.json', stat: 'shots', only: g => g.starter,
    role: (g, prev) => { const s = prev.slice(0, PRIOR).filter(x => x.starter).length; return s >= 8 ? 'regular starter' : 'rotation' } },
  'prop:soccer:sot': { file: 'soccer_logs.json', stat: 'sot', only: g => g.starter,
    role: (g, prev) => { const s = prev.slice(0, PRIOR).filter(x => x.starter).length; return s >= 8 ? 'regular starter' : 'rotation' } },
  ...Object.fromEntries(['reb', 'ast', '3pm', 'stl', 'blk'].map(k => [`prop:nba:${k}`, { file: 'nba_logs.json', stat: k, keep: NBA_KEEP, role: NBA_ROLE }])),
  ...Object.fromEntries(['goals', 'ast', 'pts', 'sog'].map(k => [`prop:nhl:${k}`, { file: 'nhl_logs.json', stat: k, keep: NHL_KEEP, role: NHL_ROLE }]))
};
const bucketOf = l => l < 1 ? '0.5' : l < 2 ? '1.5' : l < 5 ? '2.5-4.5' : l < 10 ? '5.5-9.5' : l < 20 ? '10.5-19.5' : l < 30 ? '20.5-29.5' : '30.5+';

export function rowsFor(logs, S) {
  const rows = [];
  for (const [name, P] of Object.entries(logs.players || {})) {
    const all = (P.games || []).filter(g => g.stats && g.stats[S.stat] != null).sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
    for (let i = 0; i < all.length; i++) {
      const g = all[i]; if (S.only && !S.only(g)) continue;
      // the games before this one's day, newest first, in the meter's shape
      const prev = all.slice(0, i).filter(x => x.date < g.date && (!S.prior || S.prior(x))).reverse();
      if (prev.length < PRIOR) continue;
      if (S.keep && !S.keep(g, prev)) continue;
      const line = refLine(prev.slice(0, PRIOR).map(x => x.stats[S.stat]));
      const games = prev.map(x => ({ v: x.stats[S.stat], home: x.home, min: x.min, opp: x.opp, oppAbbr: x.oppAbbr, date: x.date }));
      const J = PROPS.judge(games, { line, side: 'over', stat: S.stat, opp: g.opp, nextHome: g.home });
      if (!J) continue;
      const over = J.p > .5, v = g.stats[S.stat];
      if (J.p === .5 || v === line) continue;
      // the last-10 hit rate on the same side and line, pushes left out: the number the board ranks by
      const last = prev.slice(0, PRIOR).map(x => x.stats[S.stat]).filter(x => x !== line), h10 = last.filter(x => over ? x > line : x < line).length;
      rows.push({ t: Date.parse(g.date) / 1000, date: g.date, player: name, line, p: over ? J.p : 1 - J.p, y: (over ? v > line : v < line) ? 1 : 0, side: over ? 'over' : 'under',
        ev: J.n, bucket: bucketOf(line), role: S.role(g, prev), h10, n10: last.length });
    }
  }
  return rows.sort((a, b) => a.t - b.t);
}

/* ---------- the hit-rate prior (Bayesian shrink per stat) ----------
   A last-10 hit rate of 10 of 10 is not a 100% chance. Each stat gets a Beta prior per side: its mean m is how often
   that side of a reference line cleared across all players in the training part, and its strength k (in games) is
   the value that predicts the next game best on the training part. The shrunk rate is (hits + k·m) / (games + k).
   Judged on the held-out part against the raw rate and the meter's chance. */
export const K_GRID = [0, 1, 2, 3, 5, 8, 12, 16, 20, 30, 40, 60, 100];
export const shrink = (h, n, m, k) => (h + k * m) / (n + k);
export function fitPrior(train) {
  const m = {}; for (const side of ['over', 'under']) { const xs = train.filter(r => r.side === side); m[side] = xs.length ? xs.reduce((a, r) => a + r.y, 0) / xs.length : .5 }
  let best = null;
  for (const k of K_GRID) { if (k === 0) continue;
    const ll = B.logLoss(train.map(r => shrink(r.h10, r.n10, m[r.side], k)), train.map(r => r.y));
    if (!best || ll < best.ll) best = { k, ll } }
  return { k: best ? best.k : 10, over: m.over, under: m.under, n: train.length };
}
export const priorRate = (r, P) => shrink(r.h10, r.n10, r.side === 'over' ? P.over : P.under, P.k);
const rawRate = r => r.n10 ? r.h10 / r.n10 : .5;

const sc = R => ({ n: R.length, logLoss: B.logLoss(R.map(r => r.p), R.map(r => r.y)), brier: B.brier(R.map(r => r.p), R.map(r => r.y)),
  said: R.length ? R.reduce((a, r) => a + r.p, 0) / R.length : null, won: R.length ? R.reduce((a, r) => a + r.y, 0) / R.length : null });
const by = (R, k) => { const m = new Map(); for (const r of R) { if (!m.has(r[k])) m.set(r[k], []); m.get(r[k]).push(r) } return [...m.entries()].map(([g, rs]) => ({ g, ...sc(rs) })) };

export function reliability(ps, ys, bins = 10) {
  const out = Array.from({ length: bins }, (_, i) => ({ lo: i / bins, hi: (i + 1) / bins, n: 0, said: 0, won: 0 }));
  ps.forEach((p, i) => { const b = out[Math.min(bins - 1, Math.floor(p * bins))]; b.n++; b.said += p; b.won += ys[i] });
  return out.map(b => ({ lo: b.lo, hi: b.hi, n: b.n, said: b.n ? +(b.said / b.n).toFixed(4) : null, rate: b.n ? +(b.won / b.n).toFixed(4) : null }));
}

export function evaluate(dir) {
  const out = [];
  const cache = {};
  for (const [key, S] of Object.entries(SETS)) {
    const f = path.join(dir, S.file); if (!fs.existsSync(f)) { out.push({ key, missing: true }); continue }
    const logs = cache[f] ||= JSON.parse(fs.readFileSync(f, 'utf8'));
    const R = rowsFor(logs, S), cut = Math.floor(R.length * .6), held = R.slice(cut);
    const F = CAL.fit(R.map(r => ({ t: r.t, p: r.p, y: r.y, ev: r.ev })));
    const P = fitPrior(R.slice(0, cut)), score = (xs, fn) => sc(xs.map(r => ({ p: fn(r), y: r.y })));
    // the "under 0.5" lines: the board's near-certain plays (a player who rarely records the stat)
    const u05 = held.filter(r => r.line === .5 && r.side === 'under'), u05full = u05.filter(r => r.n10 && r.h10 === r.n10);
    const prior = { ...P, held: { raw: score(held, rawRate), shrunk: score(held, r => priorRate(r, P)), meter: sc(held) },
      under05: { n: u05.length, meter: sc(u05), raw: score(u05, rawRate), shrunk: score(u05, r => priorRate(r, P)), perfect: { n: u05full.length, won: u05full.filter(r => r.y).length, shrunk: u05full.length ? priorRate(u05full[0], P) : null } } };
    // reliability on the held-out player-games: ten 10-point ranges of the chance, raw and through the kept map
    const rel = { meter: reliability(held.map(r => r.p), held.map(r => r.y)), mapped: F.params ? reliability(held.map(r => CAL.map(F.params, r.p, r.ev)), held.map(r => r.y)) : null };
    out.push({ key, n: R.length, all: sc(R), held: sc(held), bucket: by(held, 'bucket'), role: by(held, 'role'), side: by(held, 'side'), prior, rel,
      fit: { chosen: F.chosen, reason: F.reason, methods: F.methods.map(m => ({ method: m.method, test: m.test, skipped: m.skipped })), params: F.params } });
  }
  return out;
}

const pc = v => v == null ? '–' : (v * 100).toFixed(1) + '%', f = (v, d = 4) => v == null ? '–' : (+v).toFixed(d);
const gap = (s, w) => s == null || w == null ? '–' : ((s - w) * 100 >= 0 ? '+' : '−') + Math.abs((s - w) * 100).toFixed(1);
export function markdown(res) {
  const ok = res.filter(r => !r.missing);
  const head = ok.map(r => { const none = r.fit.methods.find(m => m.method === 'none')?.test, best = r.fit.chosen ? r.fit.methods.find(m => m.method === r.fit.chosen).test : null;
    return `| ${r.key} | ${r.n} | ${r.held.n} | ${pc(r.held.said)} | ${pc(r.held.won)} | ${gap(r.held.said, r.held.won)} | ${f(none?.logLoss)} → ${best ? f(best.logLoss) : 'same'} | ${f(none?.brier)} → ${best ? f(best.brier) : 'same'} | ${r.fit.chosen || 'none'} |` }).join('\n');
  const tbl = (r, k, title) => `| ${title} | n | Said | Won | Gap (pts) |\n|---|---:|---:|---:|---:|\n` + r[k].sort((a, b) => String(a.g).localeCompare(String(b.g), 'en', { numeric: true })).map(x => `| ${x.g} | ${x.n} | ${pc(x.said)} | ${pc(x.won)} | ${gap(x.said, x.won)} |`).join('\n');
  return `# Props sharpness: the props meter on real box scores

The meter the site runs today (props-meter-1) replayed walk-forward on real box scores: each player-game is judged
only from the player's earlier games. No source the site reads keeps past posted prop lines, so every game is judged at a
**reference line**: the player's median over their previous 10 games, rounded down to the half and plus a half. It is
known before the game and sits where a book would open, but it is **not a posted line**. The side is the one the meter
prefers. Held out: the newest 40% by date. A calibration map is kept only when the held-out log loss AND Brier are
lower and the calibration error is no worse. Gap = chance said minus share that won (positive: too confident).

| Set | Player-games | Held out | Said | Won | Gap (pts) | Log loss raw → map | Brier raw → map | Map kept |
|---|---:|---:|---:|---:|---:|---|---|---|
${head}
${res.filter(r => r.missing).map(r => `\n${r.key}: no data fetched.`).join('')}

## Last-10 hit rates, raw and shrunk

The board ranks by the last-10 hit rate. Shrunk = (hits + k·m) / (games + k), with m the side's base rate for the stat
and k fitted on the older 60%. Scored on the held-out 40% (log loss; lower is better). "Under 0.5": held-out games
where the meter took the under at a 0.5 line; "10 of 10": those where the player had cleared it in all of the last 10.

| Set | k | m over | m under | Raw L10 | Shrunk L10 | Meter | Under 0.5: n | said | won | 10 of 10: n | won | shrunk says |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
${ok.map(r => { const P = r.prior, U = P.under05; return `| ${r.key} | ${P.k} | ${pc(P.over)} | ${pc(P.under)} | ${f(P.held.raw.logLoss)} | ${f(P.held.shrunk.logLoss)} | ${f(P.held.meter.logLoss)} | ${U.n} | ${pc(U.meter.said)} | ${pc(U.meter.won)} | ${U.perfect.n} | ${U.perfect.n ? pc(U.perfect.won / U.perfect.n) : '–'} | ${pc(U.perfect.shrunk)} |` }).join('\n')}

${ok.map(r => `## ${r.key}

${r.fit.reason}.

${tbl(r, 'bucket', 'Line')}

${tbl(r, 'role', 'Role')}

${tbl(r, 'side', 'Side')}

| Method | Log loss | Brier | ECE |
|---|---:|---:|---:|
${r.fit.methods.map(m => m.test ? `| ${m.method}${m.method === r.fit.chosen ? ' (kept)' : ''} | ${f(m.test.logLoss)} | ${f(m.test.brier)} | ${f(m.test.ece)} |` : `| ${m.method} | ${m.skipped || '–'} | | |`).join('\n')}
`).join('\n')}`;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1]);
if (isMain) {
  const a = process.argv.slice(2), arg = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d };
  const res = evaluate(arg('--dir', 'history')), out = arg('--out', 'reports'), md = markdown(res);
  fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'props-heldout.md'), md);
  fs.writeFileSync(path.join(out, 'props-heldout.json'), JSON.stringify(res.map(({ fit, ...r }) => fit ? { ...r, fit: { chosen: fit.chosen, reason: fit.reason, methods: fit.methods } } : r), null, 1) + '\n');
  console.log(md);
  if (a.includes('--write')) {
    const p = path.join(ROOT, 'model', 'params', 'calibration.json'), J = JSON.parse(fs.readFileSync(p, 'utf8'));
    J.groups ||= {}; let added = 0;
    for (const r of res) if (r.fit?.chosen && r.fit.params) { J.groups[r.key] = { ...r.fit.params, data: 'real box scores at reference lines (tools/props_heldout.mjs)' }; added++ }
    if (added) { J.generated = new Date().toISOString().slice(0, 10); J.source = 'tools/props_heldout.mjs: props meter on real box scores at reference lines, held out by date' }
    fs.writeFileSync(p, JSON.stringify(J, null, 1) + '\n');
    // the hit-rate priors per stat, read by lab.py for the board's shrunk hit rates (keys: <sport>:<stat>)
    const pp = path.join(ROOT, 'model', 'params', 'props_prior.json'), stats = {};
    for (const r of res) if (r.prior && r.prior.held.shrunk.logLoss < r.prior.held.raw.logLoss) stats[r.key.replace(/^prop:/, '')] = { k: r.prior.k, over: +r.prior.over.toFixed(4), under: +r.prior.under.toFixed(4), n: r.prior.n,
      heldOut: { n: r.prior.held.raw.n, rawLogLoss: +r.prior.held.raw.logLoss.toFixed(4), shrunkLogLoss: +r.prior.held.shrunk.logLoss.toFixed(4) } };
    fs.writeFileSync(pp, JSON.stringify({ version: 'props-prior-1', generated: new Date().toISOString().slice(0, 10),
      source: 'tools/props_heldout.mjs: Beta prior per stat and side, fitted on the older 60% of real box scores at reference lines; kept only where it beats the raw last-10 rate on the newer 40%',
      stats }, null, 1) + '\n');
  }
}
