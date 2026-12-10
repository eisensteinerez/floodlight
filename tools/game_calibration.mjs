#!/usr/bin/env node
/* Game calibration per sport and market: reliability against the closing market, and recalibration of the model's
   own chance where it helps on held-out games.

   node tools/game_calibration.mjs --dir history [--out reports] [--write]

   Data and model rows: tools/heldout_v2.mjs on tools/fetch_history.py's ESPN games (the live model: soccer with the
   low-score correction, college basketball with the poll prior, as model/params/flags.json has them).
   Markets: the NBA and men's college basketball moneyline (home win), soccer's three outcomes (home, draw, away).

   1. Reliability: ten 10-point ranges of the chance given, with n, the average chance and the share that happened, for
      the model alone, the closing market and the chance the site shows (basketball: the stack when the game is
      priced; soccer: the 60/40 blend when priced). Log loss and Brier for each.
   2. Recalibration of the model alone: model/calibrate.js fit() per market (the older 60% by date trains, the newer
      40% is held out; a map is kept only when held-out log loss AND Brier are lower and the calibration error is no
      worse). Soccer's three maps are applied together and renormalised, and judged three-way on the held-out games
      and inside the 60/40 blend.
   --write saves the kept maps to model/params/calibration.json as model:<sport> / model:soccer:<outcome>, and sets
   gameCal in model/params/flags.json only when every sport's kept map also improves the three-way (soccer) or
   two-way score on the held-out games. Pages apply them only where the model's own chance is what is shown. */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import { soccerRows, basketballRows, heldOut, HELD } from './heldout_v2.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
global.window = globalThis; require(path.join(ROOT, 'core.js'));
const B = require(path.join(ROOT, 'model', 'base.js')), CAL = require(path.join(ROOT, 'model', 'calibrate.js')), BL = require(path.join(ROOT, 'model', 'blend.js'));
const EPS = 1e-6, clip = p => Math.min(1 - EPS, Math.max(EPS, p)), OUT3 = ['home', 'draw', 'away'];
const flags = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'params', 'flags.json'), 'utf8')).flags || {} } catch { return {} } };
const stackParams = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'params', 'stack.json'), 'utf8')) } catch { return null } };
const t = d => Date.parse(d) / 1000;

export function reliability(ps, ys, bins = 10) {
  const out = Array.from({ length: bins }, (_, i) => ({ lo: i / bins, hi: (i + 1) / bins, n: 0, said: 0, won: 0 }));
  ps.forEach((p, i) => { const b = out[Math.min(bins - 1, Math.floor(p * bins))]; b.n++; b.said += p; b.won += ys[i] });
  return out.map(b => ({ lo: b.lo, hi: b.hi, n: b.n, said: b.n ? b.said / b.n : null, rate: b.n ? b.won / b.n : null }));
}
const two = (ps, ys) => ({ n: ps.length, logLoss: ps.length ? B.logLoss(ps, ys) : null, brier: ps.length ? B.brier(ps, ys) : null, ece: ps.length ? CAL.ece(ps, ys) : null });
function three(rows, key) {
  const n = rows.length; if (!n) return { n: 0 };
  let ll = 0, br = 0; for (const r of rows) { const p = r[key]; ll -= Math.log(clip(p[r.y])); for (const o of OUT3) br += (p[o] - (o === r.y ? 1 : 0)) ** 2 }
  return { n, logLoss: ll / n, brier: br / n };
}
const better = (a, b) => b.n > 0 && b.logLoss < a.logLoss && b.brier < a.brier;
const mapP = (fit, p) => fit && fit.params ? CAL.map(fit.params, p) : p;

/* basketball: the home side's chance */
export function basketball(rows, key, live) {
  const S = stackParams(); if (S) BL.setParams(S);
  const all = rows.map(r => ({ t: t(r.date), date: r.date, p: live ? r.v2 : r.v1, y: r.y, market: r.market }));
  const fit = CAL.fit(all.map(r => ({ t: r.t, p: r.p, y: r.y })));
  const held = heldOut(rows.map((r, i) => ({ ...all[i], date: r.date }))), priced = held.filter(r => r.market != null);
  const shown = r => BL.stack(key, { model: r.p, market: r.market }, () => r.market * .7 + r.p * .3).p;
  const ys = held.map(r => r.y), yp = priced.map(r => r.y);
  return { key, games: rows.length, held: held.length, priced: priced.length, fit: { chosen: fit.chosen, reason: fit.reason, methods: fit.methods.map(m => ({ method: m.method, test: m.test, skipped: m.skipped })), params: fit.params },
    scores: { model: two(held.map(r => r.p), ys), modelPriced: two(priced.map(r => r.p), yp), market: two(priced.map(r => r.market), yp), shown: two(priced.map(shown), yp),
      recal: two(held.map(r => mapP(fit, r.p)), ys) },
    reliability: { model: reliability(held.map(r => r.p), ys), market: reliability(priced.map(r => r.market), yp), shown: reliability(priced.map(shown), yp), recal: fit.params ? reliability(held.map(r => mapP(fit, r.p)), ys) : null } };
}

/* soccer: three outcomes, one map each, renormalised */
export function soccer(rows, live) {
  const R = rows.map(r => ({ t: t(r.date), date: r.date, y: r.y, m: live ? r.v2 : r.v1, market: r.market }));
  const fits = Object.fromEntries(OUT3.map(o => [o, CAL.fit(R.map(r => ({ t: r.t, p: r.m[o], y: r.y === o ? 1 : 0 })))]));
  const recal = m => { const q = Object.fromEntries(OUT3.map(o => [o, mapP(fits[o], m[o])])), s = q.home + q.draw + q.away; return { home: q.home / s, draw: q.draw / s, away: q.away / s } };
  const blend = (m, k) => ({ home: .6 * k.home + .4 * m.home, draw: .6 * k.draw + .4 * m.draw, away: .6 * k.away + .4 * m.away });
  const held = heldOut(R).map(r => ({ ...r, rc: recal(r.m) })), priced = held.filter(r => r.market).map(r => ({ ...r, sh: blend(r.m, r.market), shRc: blend(r.rc, r.market) }));
  const rel = (xs, f) => Object.fromEntries(OUT3.map(o => [o, reliability(xs.map(r => f(r)[o]), xs.map(r => r.y === o ? 1 : 0))]));
  const anyFit = OUT3.some(o => fits[o].params);
  return { key: 'soccer', games: rows.length, held: held.length, priced: priced.length,
    fits: Object.fromEntries(OUT3.map(o => [o, { chosen: fits[o].chosen, reason: fits[o].reason, methods: fits[o].methods.map(m => ({ method: m.method, test: m.test, skipped: m.skipped })), params: fits[o].params }])),
    scores: { model: three(held, 'm'), recal: three(held, 'rc'), modelPriced: three(priced, 'm'), market: three(priced, 'market'), shown: three(priced, 'sh'), shownRecal: three(priced, 'shRc') },
    reliability: { model: rel(held, r => r.m), market: rel(priced, r => r.market), shown: rel(priced, r => r.sh), recal: anyFit ? rel(held, r => r.rc) : null } };
}

export function evaluate({ soccer: sg = [], cbb = [], nba = [] }, F = flags()) {
  const out = { held: HELD, flags: F, sports: {} };
  if (sg.length) out.sports.soccer = soccer(soccerRows(sg), !!F.soccerDC);
  if (nba.length) out.sports.nba = basketball(basketballRows(nba, 'nba'), 'nba', false);
  if (cbb.length) out.sports.cbb = basketball(basketballRows(cbb, 'cbb'), 'cbb', !!F.cbbPrior);
  // a sport's maps are switched on only if the model's own chance improves on the held-out games as a whole
  for (const s of Object.values(out.sports)) s.ship = better(s.scores.model, s.scores.recal) && (s.key === 'soccer' ? Object.values(s.fits).some(f => f.params) : !!s.fit.params);
  return out;
}

const NAME = { soccer: 'Soccer (top five leagues), 1X2', nba: 'NBA moneyline', cbb: "Men's college basketball moneyline" };
const f = (v, d = 4) => v == null ? '–' : (+v).toFixed(d), pc = v => v == null ? '–' : `${(v * 100).toFixed(1)}%`;
const relTable = (rs, cols) => { const H = `| Range | ${cols.map(c => `${c[0]} n | said | happened`).join(' | ')} |`, sep = `|---|${cols.map(() => '---:|---:|---:').join('|')}|`;
  const lines = rs[cols[0][1]].map((b, i) => `| ${Math.round(b.lo * 100)}–${Math.round(b.hi * 100)}% | ${cols.map(([, k]) => { const x = rs[k]?.[i]; return x && x.n ? `${x.n} | ${pc(x.said)} | ${pc(x.rate)}` : '0 | – | –' }).join(' | ')} |`);
  return [H, sep, ...lines].join('\n') };
export function markdown(R) {
  const L = ['# Game calibration per sport and market', '',
    `Held out: the newest ${R.held * 100}% of each sport's games by date, with the live model. Market: the no-vig closing moneyline. Shown: what the site shows when the game is priced (basketball: the fitted stack; soccer: 60/40 market and model). Lower log loss and Brier are better. A recalibration map is fitted on the older 60% and kept only when the held-out log loss AND Brier are lower and the calibration error is no worse.`, '',
    '## Scores', '', '| Sport and market | Held out | Model | Model, recalibrated | Priced games | Model on them | Market | Shown | Switched on |', '|---|---:|---|---|---:|---|---|---|---|'];
  const s2 = x => x && x.n ? `${f(x.logLoss)} / ${f(x.brier)}` : '–';
  for (const [k, S] of Object.entries(R.sports)) L.push(`| ${NAME[k]} | ${S.held} | ${s2(S.scores.model)} | ${s2(S.scores.recal)} | ${S.priced} | ${s2(S.scores.modelPriced)} | ${s2(S.scores.market)} | ${s2(S.scores.shown)} | ${S.ship ? 'yes' : 'no'} |`);
  L.push('', 'Each cell: log loss / Brier. Soccer is scored three-way (Brier summed over the outcomes).');
  if (R.sports.soccer) L.push('', `Soccer, the 60/40 blend with the recalibrated model on priced games: ${s2(R.sports.soccer.scores.shownRecal)} (against ${s2(R.sports.soccer.scores.shown)} today).`);
  for (const [k, S] of Object.entries(R.sports)) {
    L.push('', `## ${NAME[k]}`, '');
    const fits = k === 'soccer' ? S.fits : { home: S.fit };
    for (const [o, F] of Object.entries(fits)) {
      L.push(`**${k === 'soccer' ? o : 'Home win'}**: ${F.reason}.`, '', '| Method | Log loss | Brier | ECE |', '|---|---:|---:|---:|');
      for (const m of F.methods) L.push(m.test ? `| ${m.method}${m.method === F.chosen ? ' (kept)' : ''} | ${f(m.test.logLoss)} | ${f(m.test.brier)} | ${f(m.test.ece)} |` : `| ${m.method} | ${m.skipped || '–'} | | |`);
      L.push('');
      const rs = k === 'soccer' ? { model: S.reliability.model[o], market: S.reliability.market[o], shown: S.reliability.shown[o], recal: S.reliability.recal?.[o] } : S.reliability;
      L.push(`Reliability on the held-out games (${k === 'soccer' ? `${o} chance` : 'home win chance'}):`, '', relTable(rs, [['Model', 'model'], ['Market', 'market'], ['Shown', 'shown'], ...(rs.recal ? [['Recalibrated', 'recal']] : [])]), '');
    }
  }
  return L.join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null };
  const dir = arg('--dir') || 'history', out = arg('--out');
  const read = k => { try { return JSON.parse(fs.readFileSync(path.join(dir, `${k}.json`), 'utf8')).games || [] } catch { return [] } };
  const R = evaluate({ soccer: read('soccer'), cbb: read('cbb'), nba: read('nba') });
  const md = markdown(R);
  if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'game-calibration.md'), md); fs.writeFileSync(path.join(out, 'game-calibration.json'), JSON.stringify(R, null, 1) + '\n') }
  process.stdout.write(md);
  if (process.argv.includes('--write')) {
    const p = path.join(ROOT, 'model', 'params', 'calibration.json'), J = JSON.parse(fs.readFileSync(p, 'utf8')); J.groups ||= {};
    const note = 'held-out ESPN games (tools/game_calibration.mjs)';
    for (const [k, S] of Object.entries(R.sports)) {
      if (!S.ship) continue;
      if (k === 'soccer') { for (const [o, F] of Object.entries(S.fits)) if (F.params) J.groups[`model:soccer:${o}`] = { ...F.params, data: note } }
      else J.groups[`model:${k}`] = { ...S.fit.params, data: note };
    }
    fs.writeFileSync(p, JSON.stringify(J, null, 1) + '\n');
    const fp = path.join(ROOT, 'model', 'params', 'flags.json'), FL = JSON.parse(fs.readFileSync(fp, 'utf8'));
    FL.flags = { ...FL.flags, gameCal: Object.values(R.sports).some(S => S.ship) };
    fs.writeFileSync(fp, JSON.stringify(FL, null, 1) + '\n');
  }
}
