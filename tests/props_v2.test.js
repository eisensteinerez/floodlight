// Prompt 7: props model v2. Distribution choice, over/under/push, calibration, the side-selection fix, the breakdown.
// Run: node tests/props_v2.test.js
const path = require('path'), assert = require('assert');
const ROOT = path.join(__dirname, '..');
global.window = global;
global.document = { hidden: false, documentElement: {}, addEventListener() {}, dispatchEvent() {} };
global.CustomEvent = class { constructor(type, o) { this.type = type; this.detail = o?.detail } };
const disk = new Map(); global.localStorage = { getItem: k => disk.has(k) ? disk.get(k) : null, setItem: (k, v) => disk.set(k, String(v)), removeItem: k => disk.delete(k) };
global.location = { search: '', hash: '' };
for (const f of ['core.js', 'model/base.js', 'model/props.js', 'meter.js', 'market.js', 'labcore.js', 'edge.js']) require(path.join(ROOT, f));
const P = window.flModel.props, E = window.flEdge, K = window.flLabCore;

let pass = 0, fail = 0;
const t = (name, fn) => { try { fn(); pass++; console.log('ok', name) } catch (e) { fail++; console.log('FAIL', name, '\n  ', e.message) } };

// newest first, the shape edge.js gives the meter: [v, home, min, opp, oppAbbr, date]
const row = (vals, line, side, mOver, k = 'pts') => ({ player: 'Test Player', k, label: 'Points', line, side, team: 'AAA', opp: 'BBB',
  games: vals.map((v, i) => [v, i % 2, 32, 'Team B', 'BBB', new Date(Date.UTC(2026, 11, 7) - (i + 1) * 2 * 864e5).toISOString().slice(0, 10)]),
  offers: mOver == null ? [] : [{ book: 'x', line, pOver: mOver }, { book: 'y', line, pOver: mOver }] });
const PTS = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34];

t('the side is the one the model prefers, never chosen by comparing with the market', () => {
  // the model leans over 24.5 (about 3 in 4); the market leans over even harder (90%): the pick stays Over, with a negative edge
  const p = E.propPick(row(PTS, 24.5, 'over', .9), 'nba');
  assert.strictEqual(p.side, 'over');
  assert.ok(p.ours > .5, 'our chance is for the side the model prefers');
  assert.ok(p.edge < 0, `the edge is honest when the market is keener (${p.edge})`);
  // the board ranked Under; the model prefers Over: the model wins, with or without a market
  assert.strictEqual(E.propPick(row(PTS, 24.5, 'under', .9), 'nba').side, 'over');
  assert.strictEqual(E.propPick(row(PTS, 24.5, 'under', null), 'nba').side, 'over');
  // a line the model thinks is too high: Under, whatever the market says
  assert.strictEqual(E.propPick(row(PTS, 30.5, 'over', .2), 'nba').side, 'under');
});

t('the code does not flip a pick by comparing our chance with the market', () => {
  const src = require('fs').readFileSync(path.join(ROOT, 'edge.js'), 'utf8');
  assert.ok(!/J\.p\s*<\s*market/.test(src), 'edge.js still flips the side when our chance is below the market');
});

t('breakdown rows still add up to the supported edge', () => {
  const p = E.propPick(row(PTS, 24.5, 'over', .6), 'nba');
  const b = K.breakdown(p.edge, [[.8, 'Small sample'], [.9, 'Questionable on the injury report'], [.95, 'Stale price']]);
  assert.strictEqual(b.raw + b.rows.reduce((a, r) => a + r.pts, 0), b.edge);
});

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
