#!/usr/bin/env node
/* Market blend per sport: is a fitted mix of the model and the market's no-vig chance better than what the site
   shows today, on games the fit never saw?

   node tools/market_blend.mjs --dir history [--out reports] [--write]

   Data: tools/heldout_v2.mjs rows on tools/fetch_history.py's ESPN games (the live model as model/params/flags.json
   has it), priced games only. Market: the no-vig closing moneyline (basketball falls back to the closing spread turned
   into a chance, as heldout_v2 does); the opening line where the history kept it is a second check.

   Per sport, the older 60% of priced games by date trains and the newer 40% is held out.
   - Basketball: p = s(b0 + b1·logit(model) + b2·logit(market)), model/blend.js fit() (a light pull toward the
     hand-set 30/70), saved as the sport's 'model+market' stack.
   - Soccer: the same per outcome (home, draw, away), renormalised, saved as soccer:<outcome> stacks; soccer.js uses them
     only when all three are present.
   - The plain mix w·model + (1 − w)·market, w from 0 to 1 in steps of 0.05 (w = 0 is the market alone), saved as
     { mix: w }.
   Which form goes forward is decided on the training games only (older 75% fits, newer 25% judges), then refitted on all
   of them, so the held-out games judge exactly one blend per sport.
   Today: the stack in model/params/stack.json when there is one, otherwise the hand-set weights (basketball 70/30
   market/model, soccer 60/40).
   Adopted (with --write) only when, on the held-out games, the blend has a lower log loss AND a lower Brier than today,
   from 150 training games, and is no worse than today at the opening line where 100+ held-out games have one. A paired
   bootstrap (2000 draws, fixed seed) gives a 90% range for the log loss change, so a tiny gain reads as tiny. */
import fs from 'fs'; import path from 'path'; import { createRequire } from 'module'; import { fileURLToPath } from 'url';
import { soccerRows, basketballRows, HELD } from './heldout_v2.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), require = createRequire(import.meta.url);
global.window = globalThis; require(path.join(ROOT, 'core.js'));
const B = require(path.join(ROOT, 'model', 'base.js')), BL = require(path.join(ROOT, 'model', 'blend.js'));
const EPS = 1e-6, clip = p => Math.min(1 - EPS, Math.max(EPS, p)), OUT3 = ['home', 'draw', 'away'];
export const MIN_TRAIN = 150, MIN_OPEN = 100, HAND_BB = .7, HAND_SO = .6;
const flags = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'model', 'params', 'flags.json'), 'utf8')).flags || {} } catch { return {} } };
const STACK = path.join(ROOT, 'model', 'params', 'stack.json');
const stackParams = () => { try { return JSON.parse(fs.readFileSync(STACK, 'utf8')) } catch { return null } };
const byDate = R => R.slice().sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
export const split = R => { const s = byDate(R), cut = Math.floor(s.length * (1 - HELD)); return [s.slice(0, cut), s.slice(cut)] };

// per-row log loss and Brier, two-way (p, y in {0,1}) or three-way (p = {home,draw,away}, y = outcome)
const ll2 = (p, y) => -Math.log(clip(y ? p : 1 - p)), br2 = (p, y) => (p - y) ** 2;
const ll3 = (p, y) => -Math.log(clip(p[y])), br3 = (p, y) => OUT3.reduce((a, o) => a + (p[o] - (o === y ? 1 : 0)) ** 2, 0);
function score(rows, f, three) {
  const n = rows.length; if (!n) return { n: 0, logLoss: null, brier: null };
  let ll = 0, br = 0; for (const r of rows) { const p = f(r); ll += three ? ll3(p, r.y) : ll2(p, r.y); br += three ? br3(p, r.y) : br2(p, r.y) }
  return { n, logLoss: ll / n, brier: br / n };
}
// paired bootstrap of the mean log loss change (b − a), deterministic
export function bootstrap(rows, fa, fb, three, draws = 2000, seed = 7) {
  if (!rows.length) return null;
  const d = rows.map(r => three ? ll3(fb(r), r.y) - ll3(fa(r), r.y) : ll2(fb(r), r.y) - ll2(fa(r), r.y));
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 };
  const means = []; for (let k = 0; k < draws; k++) { let t = 0; for (let i = 0; i < d.length; i++) t += d[Math.floor(rnd() * d.length)]; means.push(t / d.length) }
  means.sort((a, b) => a - b);
  return { mean: d.reduce((a, x) => a + x, 0) / d.length, lo: means[Math.floor(draws * .05)], hi: means[Math.floor(draws * .95)], draws };
}
const bestW = (rows, mix, three) => { let best = null;
  for (let i = 0; i <= 20; i++) { const w = i / 20, s = score(rows, r => mix(r, w), three); if (!best || s.logLoss < best.logLoss) best = { w, logLoss: s.logLoss } }
  return best };
// the form is chosen without looking at the held-out games: the training games are split again by date (older 75%
// fits, newer 25% judges), the better form there is refitted on all the training games
const INNER = .25;
export function choose(train, forms, three) {
  const s = byDate(train), cut = Math.floor(s.length * (1 - INNER)), a = s.slice(0, cut), v = s.slice(cut), inner = {};
  for (const [name, fitF] of Object.entries(forms)) { const f = fitF(a); inner[name] = score(v, f, three) }
  const name = Object.keys(inner).reduce((x, y) => inner[y].logLoss < inner[x].logLoss ? y : x);
  return { name, inner };
}
const better = (a, b) => a.n > 0 && b.n > 0 && b.logLoss < a.logLoss && b.brier < a.brier;
const notWorse = (a, b) => !a.n || a.n < MIN_OPEN || (b.logLoss <= a.logLoss + 1e-9 && b.brier <= a.brier + 1e-9);

/* basketball: the home side */
export function basketball(rows, key, live, S = stackParams()) {
  const R = rows.filter(r => r.market != null).map(r => ({ date: r.date, y: r.y, model: live ? r.v2 : r.v1, market: r.market, open: r.open }));
  const [train, test] = split(R), out = { key, games: rows.length, priced: R.length, train: train.length, held: test.length };
  const today = (r, mk = r.market) => BL.stack(key, { model: r.model, market: mk }, () => HAND_BB * mk + (1 - HAND_BB) * r.model, S || undefined).p;
  out.today = S?.stacks?.[key]?.['model+market'] ? { how: 'fitted stack', b: S.stacks[key]['model+market'].b } : { how: `hand-set ${HAND_BB * 100}/${100 - HAND_BB * 100} market/model` };
  const lin = (r, w) => w * r.model + (1 - w) * r.market;
  out.weight = bestW(train, lin, false);
  out.scores = { model: score(test, r => r.model), market: score(test, r => r.market), today: score(test, r => today(r)) };
  if (train.length < MIN_TRAIN) { out.reason = `${train.length} training games; a blend needs ${MIN_TRAIN}`; out.adopt = false; return out }
  const fitStack = rows => { const F = BL.fit(rows, ['model', 'market'], { start: [0, 1 - HAND_BB, HAND_BB] }); return Object.assign((r, mk = r.market) => BL.sig(F.b[0] + F.b[1] * BL.logit(clip(r.model)) + F.b[2] * BL.logit(clip(mk))), { b: F.b }) };
  const fitMix = rows => { const w = bestW(rows, lin, false).w; return Object.assign((r, mk = r.market) => w * r.model + (1 - w) * mk, { w }) };
  out.choice = choose(train, { stack: fitStack, mix: fitMix }, false);
  const st = fitStack(train), mx = fitMix(train), bl = out.choice.name === 'mix' ? mx : st;
  out.chosen = out.choice.name; out.fit = st.b.map(v => +v.toFixed(5)); out.mix = mx.w;
  out.scores.stack = score(test, r => st(r)); out.scores.linear = score(test, r => mx(r)); out.scores.blend = out.chosen === 'mix' ? out.scores.linear : out.scores.stack;
  out.boot = bootstrap(test, r => today(r), r => bl(r), false);
  const op = test.filter(r => typeof r.open === 'number');
  out.open = { n: op.length, market: score(op, r => r.open), today: score(op, r => today(r, r.open)), blend: score(op, r => bl(r, r.open)) };
  out.adopt = better(out.scores.today, out.scores.blend) && notWorse(out.open.today, out.open.blend);
  out.reason = out.adopt ? 'the blend beat what the site shows today on the held-out games' : 'the blend did not beat what the site shows today on the held-out games';
  return out;
}

/* soccer: three outcomes */
export function soccer(rows, live, S = stackParams()) {
  const R = rows.filter(r => r.market).map(r => ({ date: r.date, y: r.y, m: live ? r.v2 : r.v1, market: r.market, open: r.open }));
  const [train, test] = split(R), out = { key: 'soccer', games: rows.length, priced: R.length, train: train.length, held: test.length };
  const norm = q => { const s = q.home + q.draw + q.away; return { home: q.home / s, draw: q.draw / s, away: q.away / s } };
  const today = (r, mk = r.market) => { const st = OUT3.map(o => BL.stack('soccer:' + o, { model: r.m[o], market: mk[o] }, () => HAND_SO * mk[o] + (1 - HAND_SO) * r.m[o], S || undefined));
    return st.every(s => s.blend === 'fitted') ? norm({ home: st[0].p, draw: st[1].p, away: st[2].p }) : { home: HAND_SO * mk.home + (1 - HAND_SO) * r.m.home, draw: HAND_SO * mk.draw + (1 - HAND_SO) * r.m.draw, away: HAND_SO * mk.away + (1 - HAND_SO) * r.m.away } };
  out.today = OUT3.every(o => S?.stacks?.['soccer:' + o]?.['model+market']) ? { how: 'fitted stacks' } : { how: `hand-set ${HAND_SO * 100}/${100 - HAND_SO * 100} market/model` };
  const lin = (r, w) => ({ home: w * r.m.home + (1 - w) * r.market.home, draw: w * r.m.draw + (1 - w) * r.market.draw, away: w * r.m.away + (1 - w) * r.market.away });
  out.weight = bestW(train, lin, true);
  out.scores = { model: score(test, r => r.m, true), market: score(test, r => r.market, true), today: score(test, r => today(r), true) };
  if (train.length < MIN_TRAIN) { out.reason = `${train.length} training games; a blend needs ${MIN_TRAIN}`; out.adopt = false; return out }
  const fitStack = rows => { const F = Object.fromEntries(OUT3.map(o => [o, BL.fit(rows.map(r => ({ model: clip(r.m[o]), market: clip(r.market[o]), y: r.y === o ? 1 : 0 })), ['model', 'market'], { start: [0, 1 - HAND_SO, HAND_SO] })]));
    return Object.assign((r, mk = r.market) => norm(Object.fromEntries(OUT3.map(o => [o, BL.sig(F[o].b[0] + F[o].b[1] * BL.logit(clip(r.m[o])) + F[o].b[2] * BL.logit(clip(mk[o])))]))), { b: Object.fromEntries(OUT3.map(o => [o, F[o].b])) }) };
  const fitMix = rows => { const w = bestW(rows, lin, true).w; return Object.assign((r, mk = r.market) => lin({ m: r.m, market: mk }, w), { w }) };
  out.choice = choose(train, { stack: fitStack, mix: fitMix }, true);
  const st = fitStack(train), mx = fitMix(train), bl = out.choice.name === 'mix' ? mx : st;
  out.chosen = out.choice.name; out.fit = Object.fromEntries(OUT3.map(o => [o, st.b[o].map(v => +v.toFixed(5))])); out.mix = mx.w;
  out.scores.stack = score(test, r => st(r), true); out.scores.linear = score(test, r => mx(r), true); out.scores.blend = out.chosen === 'mix' ? out.scores.linear : out.scores.stack;
  out.boot = bootstrap(test, r => today(r), r => bl(r), true);
  const op = test.filter(r => r.open && OUT3.every(o => typeof r.open[o] === 'number'));
  out.open = { n: op.length, market: score(op, r => r.open, true), today: score(op, r => today(r, r.open), true), blend: score(op, r => bl(r, r.open), true) };
  out.adopt = better(out.scores.today, out.scores.blend) && notWorse(out.open.today, out.open.blend);
  out.reason = out.adopt ? 'the blend beat what the site shows today on the held-out games' : 'the blend did not beat what the site shows today on the held-out games';
  return out;
}

export function evaluate({ soccer: sg = [], cbb = [], nba = [] }, F = flags(), S = stackParams()) {
  const out = { held: HELD, flags: F, sports: {} };
  if (sg.length) out.sports.soccer = soccer(soccerRows(sg), !!F.soccerDC, S);
  if (nba.length) out.sports.nba = basketball(basketballRows(nba, 'nba'), 'nba', false, S);
  if (cbb.length) out.sports.cbb = basketball(basketballRows(cbb, 'cbb'), 'cbb', !!F.cbbPrior, S);
  return out;
}

export function params(R, S = stackParams() || { version: BL.VERSION, stacks: {}, gap: {} }, date = new Date().toISOString().slice(0, 10)) {
  const J = JSON.parse(JSON.stringify(S)); J.stacks ||= {};
  const data = 'held-out ESPN games and closing lines (tools/market_blend.mjs)';
  for (const [k, X] of Object.entries(R.sports)) {
    if (!X.adopt) continue;
    const heldOut = { before: X.scores.today, after: X.scores.blend, logLossChange90: X.boot ? [+X.boot.lo.toFixed(5), +X.boot.hi.toFixed(5)] : null };
    const form = o => X.chosen === 'mix' ? { mix: X.mix } : { b: o ? X.fit[o] : X.fit };
    if (k === 'soccer') for (const o of OUT3) J.stacks['soccer:' + o] = { ...(J.stacks['soccer:' + o] || {}), 'model+market': { ...form(o), n: X.train, heldOut, data } };
    else J.stacks[k] = { ...(J.stacks[k] || {}), 'model+market': { ...form(), n: X.train, heldOut, data } };
    J.generated = date;
  }
  return J;
}

const NAME = { soccer: 'Soccer (top five leagues), 1X2', nba: 'NBA moneyline', cbb: "Men's college basketball moneyline" };
const f = (v, d = 4) => v == null ? '–' : (+v).toFixed(d), s2 = x => x && x.n ? `${f(x.logLoss)} / ${f(x.brier)}` : '–';
const sg = v => v == null ? '–' : `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(4)}`;
export function markdown(R) {
  const L = ['# Market blend per sport', '',
    `Priced games only. The newest ${R.held * 100}% by date is held out; the blend is fitted on the older games, and its form (fitted stack or plain mix) is chosen on those older games alone. Market: the no-vig closing line. Today: what the site shows on a priced game now. Each cell: log loss / Brier (soccer three-way). Lower is better. Adopted only when the held-out log loss AND Brier both beat today, and it is no worse at the opening line.`, '',
    '| Sport and market | Training | Held out | Model alone | Market alone | Today | Fitted stack | Plain mix (model share) | Chosen on training games | Change in log loss vs today (90% range) | Adopted |',
    '|---|---:|---:|---|---|---|---|---|---|---|---|'];
  for (const [k, X] of Object.entries(R.sports)) L.push(`| ${NAME[k]} | ${X.train} | ${X.held} | ${s2(X.scores.model)} | ${s2(X.scores.market)} | ${s2(X.scores.today)} | ${s2(X.scores.stack)} | ${s2(X.scores.linear)}${X.mix != null ? ` (${Math.round(X.mix * 100)}%)` : ''} | ${X.chosen === 'mix' ? 'plain mix' : X.chosen === 'stack' ? 'stack' : '–'} | ${X.boot ? `${sg(X.boot.mean)} (${sg(X.boot.lo)} to ${sg(X.boot.hi)})` : '–'} | ${X.adopt ? 'yes' : 'no'} |`);
  L.push('', 'At the opening line (held-out games where the history kept one):', '', '| Sport | Games | Opening market | Today | Fitted blend |', '|---|---:|---|---|---|');
  for (const [k, X] of Object.entries(R.sports)) L.push(`| ${NAME[k]} | ${X.open?.n ?? 0} | ${s2(X.open?.market)} | ${s2(X.open?.today)} | ${s2(X.open?.blend)} |`);
  L.push('');
  for (const [k, X] of Object.entries(R.sports)) {
    const fit = X.fit ? (k === 'soccer' ? OUT3.map(o => `${o} b = ${X.fit[o].map(v => v.toFixed(3)).join(', ')}`).join('; ') : `b = ${X.fit.map(v => v.toFixed(3)).join(', ')}`) : '';
    L.push(`- ${NAME[k]}: ${X.reason}. Today: ${X.today.how}.${fit ? ` Fitted (intercept, model, market on the logit scale): ${fit}.` : ''}`);
  }
  return L.join('\n') + '\n';
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const arg = k => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null };
  const dir = arg('--dir') || 'history', out = arg('--out');
  const read = k => { try { return JSON.parse(fs.readFileSync(path.join(dir, `${k}.json`), 'utf8')).games || [] } catch { return [] } };
  const R = evaluate({ soccer: read('soccer'), cbb: read('cbb'), nba: read('nba') });
  const md = markdown(R);
  if (out) { fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'market-blend.md'), md); fs.writeFileSync(path.join(out, 'market-blend.json'), JSON.stringify(R, null, 1) + '\n') }
  process.stdout.write(md);
  if (process.argv.includes('--write')) fs.writeFileSync(STACK, JSON.stringify(params(R), null, 1) + '\n');
}
