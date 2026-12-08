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

export const SETS = {
  'prop:nba:pts': { file: 'nba_logs.json', stat: 'pts', keep: (g, prev) => prev.slice(0, PRIOR).reduce((a, x) => a + (x.min || 0), 0) / Math.min(PRIOR, prev.length) >= 15,
    role: (g, prev) => { const m = prev.slice(0, PRIOR).reduce((a, x) => a + (x.min || 0), 0) / Math.min(PRIOR, prev.length); return m < 24 ? 'under 24 min' : m < 32 ? '24-32 min' : '32+ min' } },
  'prop:mlb:pk': { file: 'mlb_logs.json', stat: 'pk', only: g => g.starter, prior: g => g.starter,
    role: (g, prev) => { const b = prev.slice(0, PRIOR).reduce((a, x) => a + (x.stats.bf || 0), 0) / Math.min(PRIOR, prev.length); return b < 20 ? 'under 20 batters' : b < 24 ? '20-24 batters' : '24+ batters' } },
  'prop:soccer:shots': { file: 'soccer_logs.json', stat: 'shots', only: g => g.starter,
    role: (g, prev) => { const s = prev.slice(0, PRIOR).filter(x => x.starter).length; return s >= 8 ? 'regular starter' : 'rotation' } },
  'prop:soccer:sot': { file: 'soccer_logs.json', stat: 'sot', only: g => g.starter,
    role: (g, prev) => { const s = prev.slice(0, PRIOR).filter(x => x.starter).length; return s >= 8 ? 'regular starter' : 'rotation' } }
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
      rows.push({ t: Date.parse(g.date) / 1000, date: g.date, player: name, line, p: over ? J.p : 1 - J.p, y: (over ? v > line : v < line) ? 1 : 0, side: over ? 'over' : 'under',
        ev: J.n, bucket: bucketOf(line), role: S.role(g, prev) });
    }
  }
  return rows.sort((a, b) => a.t - b.t);
}

const sc = R => ({ n: R.length, logLoss: B.logLoss(R.map(r => r.p), R.map(r => r.y)), brier: B.brier(R.map(r => r.p), R.map(r => r.y)),
  said: R.length ? R.reduce((a, r) => a + r.p, 0) / R.length : null, won: R.length ? R.reduce((a, r) => a + r.y, 0) / R.length : null });
const by = (R, k) => { const m = new Map(); for (const r of R) { if (!m.has(r[k])) m.set(r[k], []); m.get(r[k]).push(r) } return [...m.entries()].map(([g, rs]) => ({ g, ...sc(rs) })) };

export function evaluate(dir) {
  const out = [];
  const cache = {};
  for (const [key, S] of Object.entries(SETS)) {
    const f = path.join(dir, S.file); if (!fs.existsSync(f)) { out.push({ key, missing: true }); continue }
    const logs = cache[f] ||= JSON.parse(fs.readFileSync(f, 'utf8'));
    const R = rowsFor(logs, S), cut = Math.floor(R.length * .6), held = R.slice(cut);
    const F = CAL.fit(R.map(r => ({ t: r.t, p: r.p, y: r.y, ev: r.ev })));
    out.push({ key, n: R.length, all: sc(R), held: sc(held), bucket: by(held, 'bucket'), role: by(held, 'role'), side: by(held, 'side'),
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
  fs.writeFileSync(path.join(out, 'props-heldout.json'), JSON.stringify(res.map(({ fit, ...r }) => ({ ...r, fit: { chosen: fit.chosen, reason: fit.reason, methods: fit.methods } })), null, 1) + '\n');
  console.log(md);
  if (a.includes('--write')) {
    const p = path.join(ROOT, 'model', 'params', 'calibration.json'), J = JSON.parse(fs.readFileSync(p, 'utf8'));
    J.groups ||= {}; let added = 0;
    for (const r of res) if (r.fit?.chosen && r.fit.params) { J.groups[r.key] = { ...r.fit.params, data: 'real box scores at reference lines (tools/props_heldout.mjs)' }; added++ }
    if (added) { J.generated = new Date().toISOString().slice(0, 10); J.source = 'tools/props_heldout.mjs: props meter on real box scores at reference lines, held out by date' }
    fs.writeFileSync(p, JSON.stringify(J, null, 1) + '\n');
  }
}
