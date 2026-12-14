// The shared helpers (core.js) and the numbers they must not change. Characterization tests, pinned before the
// Prompt 3 refactor: the props meter (meter.js flMeter.judge, and the Lab's own reading of it in lab.html), the one
// Hot rule (market.js hotRead, and markets.py is_hot on the same games), and the small maths and format helpers.
// Run: node tests/core.test.js        (node tests/core.test.js --pin rewrites tests/core_pins.json from today's code)
const path = require('path'), fs = require('fs'), vm = require('vm'), assert = require('assert'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), PINS = path.join(__dirname, 'core_pins.json'), PIN = process.argv.includes('--pin');
const pins = PIN ? {} : JSON.parse(fs.readFileSync(PINS, 'utf8'));
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };
const round = x => typeof x === 'number' ? Math.round(x * 1e10) / 1e10 : Array.isArray(x) ? x.map(round) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, round(v)])) : x;
const pin = (key, val) => { val = round(JSON.parse(JSON.stringify(val ?? null))); if (PIN) { pins[key] = val; return } assert.deepStrictEqual(val, pins[key], key) };

// a browser-ish context with the shared scripts loaded in page order
function browser(files) {
  const win = { console, Math, Date, JSON, Number, String, Array, Object, Set, Map, isNaN, parseFloat, parseInt, Intl, setTimeout, clearTimeout, Promise };
  win.window = win; win.self = win; win.globalThis = win;
  win.document = { addEventListener() {}, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, documentElement: { dataset: {} } };
  win.addEventListener = () => {}; win.localStorage = { getItem: () => null, setItem() {} }; win.location = { hash: '', search: '' };
  const ctx = vm.createContext(win);
  for (const f of files) if (fs.existsSync(path.join(ROOT, f))) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  return ctx;
}

// ---------- fixtures: newest first, like every page passes them ----------
const G = (vals, o = {}) => vals.map((v, i) => ({ v, home: o.home ? o.home(i) : i % 2 === 0, min: o.min ? o.min(i) : 32 - (i % 4), opp: o.opp ? o.opp(i) : i % 3 === 0 ? 'Boston Celtics' : 'New York Knicks', oppAbbr: o.opp ? '' : i % 3 === 0 ? 'BOS' : 'NYK' }));
const PTS = [31, 28, 22, 30, 27, 33, 24, 29, 26, 35, 30, 28, 27, 31, 22, 25, 29, 30, 21, 34, 27, 26];
const CASES = {
  points: [G(PTS), { line: 27.5, side: 'over', stat: 'pts' }],
  pointsUnder: [G(PTS), { line: 27.5, side: 'under', stat: 'pts' }],
  lowCount: [G([1, 0, 2, 1, 0, 1, 3, 0, 1, 1, 2, 0]), { line: .5, side: 'over', stat: 'stl' }],
  yesNo: [G([1, 0, 1, 1, 0, 1, 1, 1, 0, 1]), { line: .5, side: 'over', yes: true, stat: 'dd' }],
  withOpp: [G(PTS), { line: 27.5, side: 'over', stat: 'pts', opp: 'BOS' }],
  withHome: [G(PTS), { line: 27.5, side: 'over', stat: 'pts', nextHome: true }],
  minutesUp: [G(PTS, { min: i => i < 5 ? 38 : 30 }), { line: 27.5, side: 'over', stat: 'pts' }],
  team: [G([112, 108, 119, 101, 115, 110, 122, 104, 109, 117, 113]), { line: 110.5, side: 'over', stat: 'pts', team: true }],
  onTheLine: [G([20, 20, 21, 19, 20, 22, 20, 18]), { line: 20, side: 'over', stat: 'pts' }],
  twoGames: [G([30, 25]), { line: 27.5, side: 'over', stat: 'pts' }],
};

const M = browser(['core.js', 'model/props.js', 'meter.js']);
t('the props meter (flMeter.judge) gives today’s numbers for every kind of input', () => {
  for (const [k, [gs, o]] of Object.entries(CASES)) { const j = M.flMeter.judge(gs, o); const { notes, fair, ...rest } = j || {}; pin('judge.' + k, j ? rest : null) }
  assert.strictEqual(M.flMeter.judge(G([30, 25]), { line: 27.5 }), null);   // under 3 games: no reading
  pin('heat.points', M.flMeter.heat(...CASES.points));
});

// The Lab's own reading: lab.html's meterOf(gs) on its state S. Its top-level definitions are pulled out of the page
// and run beside meter.js, so the test reads whatever lab.html has today (its own judge before Prompt 3, the shared one after).
function labMeter() {
  const src = fs.readFileSync(path.join(ROOT, 'lab.html'), 'utf8'), lines = src.split('\n');
  const grab = name => { const i = lines.findIndex(l => l.startsWith(`const ${name} =`) || l.startsWith(`function ${name}(`)); if (i < 0) return '';
    if (lines[i].startsWith('const ') || /\}\s*$/.test(lines[i]) && !lines[i].trimEnd().endsWith('{')) return lines[i];
    let j = i; while (j < lines.length && lines[j] !== '}') j++; return lines.slice(i, j + 1).join('\n') };
  const code = ['norm', 'avg', 'YES', 'isYes', 'sameOpp', 'erf', 'Phi', 'poisCdf', 'judge', 'meterOf'].map(grab).filter(Boolean).join('\n');
  const ctx = browser(['core.js', 'model/props.js', 'meter.js', 'statread.js']);   // W6: meterOf reads flRead.estimate (statread.js)
  vm.runInContext(code + '\n;globalThis.__lab = { meterOf, setS: s => { S = s } };', Object.assign(ctx, {}), { filename: 'lab.html' });
  return ctx;
}
const LAB = { venue: 'all', comp: 'all' };
const labGames = (gs, k) => gs.map(g => ({ ...g, v: { [k]: g.v } }));
const LABCASES = {
  points: [labGames(CASES.points[0], 'pts'), { k: 'pts', line: 27.5, side: 'over', p: { kind: 'player', next: { home: true, opp: 'Boston Celtics' } }, opp: 'Boston Celtics' }],
  pointsHomeFilter: [labGames(CASES.points[0], 'pts'), { k: 'pts', line: 27.5, side: 'over', venue: 'home', p: { kind: 'player', next: { home: true } }, opp: '' }],
  under: [labGames(CASES.points[0], 'pts'), { k: 'pts', line: 24.5, side: 'under', p: { kind: 'player', next: { home: false, opp: 'New York Knicks' } }, opp: 'New York Knicks' }],
  lowCount: [labGames(CASES.lowCount[0], 'stl'), { k: 'stl', line: .5, side: 'over', p: { kind: 'player', next: null }, opp: '' }],
  yesNo: [labGames(CASES.yesNo[0], 'dd'), { k: 'dd', line: .5, side: 'over', p: { kind: 'player', next: null }, opp: '' }],
  minutes: [labGames(CASES.minutesUp[0], 'pts'), { k: 'pts', line: 27.5, side: 'over', p: { kind: 'player', next: null }, opp: '' }],
  team: [labGames(CASES.team[0], 'pts'), { k: 'pts', line: 110.5, side: 'over', p: { kind: 'team', next: { home: true, opp: 'BOS' } }, opp: 'BOS' }],
  twoGames: [labGames(CASES.twoGames[0], 'pts'), { k: 'pts', line: 27.5, side: 'over', p: { kind: 'player' }, opp: '' }],
};
t('the Lab’s meter (lab.html meterOf) gives today’s numbers, fair line and notes included', () => {
  const L = labMeter();
  for (const [k, [gs, s]] of Object.entries(LABCASES)) {
    // W6 (Dec 13): meterOf reads every game the player has for the stat (S.p.games), not the filtered pool it is given
    const S = { ...LAB, ...s, p: { sport: 'nba', ...s.p, games: gs } }; vm.runInContext('0', L); L.__lab.setS(S);
    const p = L.__lab.meterOf(gs); pin('lab.' + k, { p, J: S.J });
  }
});
t('the Lab and every other page read the same chance for the same games, line and side', () => {
  const L = labMeter(), S = { ...LAB, ...LABCASES.points[1] }; S.p = { sport: 'nba', ...S.p, games: LABCASES.points[0] }; L.__lab.setS(S); L.__lab.meterOf(LABCASES.points[0]);
  // W6 (Dec 13): the published options (edge.js propPick, v1): no venue nudge, the opponent as given
  const j = M.flMeter.judge(CASES.points[0], { line: 27.5, side: 'over', stat: 'pts', opp: 'Boston Celtics' });
  for (const k of ['p', 'emp', 'model', 'mu', 'sd', 'n', 'conf']) assert.strictEqual(round(S.J[k]), round(j[k]), k);
});

// ---------- the one Hot rule ----------
const MK = require(path.join(ROOT, 'market.js'));
const HOTCASES = {
  exactly7of10and3of5: [[30, 30, 30, 20, 20, 30, 30, 30, 30, 20], 25.5],
  sixOf10: [[30, 30, 30, 20, 20, 30, 30, 30, 20, 20], 25.5],
  sevenOf10but2of5: [[30, 20, 30, 20, 20, 30, 30, 30, 30, 30], 25.5],
  eightGames6hit: [[30, 30, 30, 20, 30, 30, 20, 30], 25.5],
  sevenGames: [[30, 30, 30, 30, 30, 30, 30], 25.5],
  pushesDontCount: [[30, 25, 30, 25, 30, 30, 20, 30, 30, 30], 25],
  under: [[20, 20, 20, 30, 20, 20, 20, 30, 20, 30], 25.5, 'under'],
};
t('hotRead on the boundaries: 7 of 10 and 3 of 5 with 8 or more games', () => {
  const got = Object.fromEntries(Object.entries(HOTCASES).map(([k, [vals, line, side]]) => [k, MK.hotRead(vals.map(v => ({ v })), line, side || 'over').hot]));
  pin('hot', got);
  assert.deepStrictEqual(got, { exactly7of10and3of5: true, sixOf10: false, sevenOf10but2of5: false, eightGames6hit: true, sevenGames: false, pushesDontCount: true, under: true });
});
t('markets.py is_hot agrees with hotRead on the same games, with the same thresholds', () => {
  const py = `import json,sys; sys.path.insert(0, ${JSON.stringify(ROOT)}); import discord_bot as B, markets as M
cases = json.loads(sys.stdin.read()); out = {}
for k, (vals, line, side) in cases.items():
    gs = [{"v": v} for v in vals]; get = lambda g: g["v"]
    l5, l10 = B.rate(gs[:5], get, line, side), B.rate(gs[:10], get, line, side)
    out[k] = M.is_hot({"l5": l5["pct"], "l10": l10["pct"], "n": l10["n"]})
print(json.dumps({"hot": out, "consts": [M.HOT_L10, M.HOT_L5, M.HOT_N]}))`;
  const cases = Object.fromEntries(Object.entries(HOTCASES).map(([k, [v, l, s]]) => [k, [v, l, s || 'over']]));
  const r = JSON.parse(execFileSync('python3', ['-c', py], { input: JSON.stringify(cases), cwd: ROOT, stdio: ['pipe', 'pipe', 'ignore'] }).toString().trim().split('\n').pop());
  const js = Object.fromEntries(Object.entries(cases).map(([k, [vals, line, side]]) => [k, MK.hotRead(vals.map(v => ({ v })), line, side).hot]));
  assert.deepStrictEqual(r.hot, js);
  assert.deepStrictEqual(r.consts, [MK.HOT.l10, MK.HOT.l5, MK.HOT.n]);
});

// ---------- the small helpers every page used to define for itself ----------
t('the maths helpers give today’s numbers', () => {
  const C = browser(['core.js', 'model/props.js', 'meter.js']);
  const erf = x => { const s = x < 0 ? -1 : 1; x = Math.abs(x); const tt = 1 / (1 + .3275911 * x); return s * (1 - (((((1.061405429 * tt - 1.453152027) * tt) + 1.421413741) * tt - .284496736) * tt + .254829592) * tt * Math.exp(-x * x)) };
  const pois = (k, l) => { let p = Math.exp(-l); for (let i = 1; i <= k; i++) p *= l / i; return p };
  pin('erf', [-2, -.5, 0, .3, 1, 2.5].map(erf));
  pin('pois', [[0, 1.4], [2, 1.4], [5, 2.7], [9, 3.1]].map(([k, l]) => pois(k, l)));
  if (C.flCore) {
    assert.deepStrictEqual(round([-2, -.5, 0, .3, 1, 2.5].map(C.flCore.erf)), pins.erf);
    assert.deepStrictEqual(round([[0, 1.4], [2, 1.4], [5, 2.7], [9, 3.1]].map(([k, l]) => C.flCore.poisPmf(k, l))), pins.pois);
  }
});

// ---------- fetchJSON: one JSON request for every page ----------
const C = require(path.join(ROOT, 'core.js'));
const res = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => { if (body === undefined) throw new SyntaxError('Unexpected end of JSON input'); return body } });
async function fetchCases() {
  const calls = []; global.fetch = async (url, init) => { calls.push([url, init]); return fake.shift() }; let fake;
  fake = [res(200, { a: 1 })];
  assert.deepStrictEqual(await C.fetchJSON('/x'), { a: 1 }); assert.strictEqual(calls[0][1].credentials, 'same-origin');
  fake = [res(403, { error: 'Only admins can see this.' })];
  await assert.rejects(C.fetchJSON('/x'), e => e.status === 403 && e.message === 'Only admins can see this.');
  fake = [res(502)];
  await assert.rejects(C.fetchJSON('/x'), e => e.status === 502 && e.message === '502');
  fake = [res(500, {}), res(200, { ok: 1 })];
  assert.deepStrictEqual(await C.fetchJSON('/x', { retries: 1 }), { ok: 1 });                     // a 5xx GET is tried again
  calls.length = 0; fake = [res(500, {}), res(200, { ok: 1 })];
  await assert.rejects(C.fetchJSON('/x', { body: { a: 1 }, retries: 3 }), e => e.status === 500);  // a POST never is
  assert.strictEqual(calls.length, 1); assert.strictEqual(calls[0][1].method, 'POST'); assert.strictEqual(calls[0][1].body, '{"a":1}');
  fake = [res(200)];
  assert.deepStrictEqual(await C.fetchJSON('/x', { lenient: true }), {});                       // not JSON: {} when lenient
  fake = [res(404, {})];
  await assert.rejects(C.fetchJSON('/x', { message: s => `Request failed (${s})` }), e => e.message === 'Request failed (404)');
  global.fetch = (url, init) => new Promise((_, no) => init.signal.addEventListener('abort', () => no(new Error('aborted'))));
  await assert.rejects(C.fetchJSON('/x', { timeout: 20, timeoutMessage: 'It took too long to answer.' }), e => e.status === 0 && e.timeout && e.message === 'It took too long to answer.');
  delete global.fetch;
}
fetchCases().then(() => { n++; console.log('ok fetchJSON: status on every error, retries for GET only, lenient bodies, timeouts'); finish() }, e => { console.error(e); process.exit(1) });
t('esc and pct', () => {
  assert.strictEqual(C.esc(`<a href="x">Tom & Jerry's</a>`), '&lt;a href=&quot;x&quot;&gt;Tom &amp; Jerry&#39;s&lt;/a&gt;');
  assert.strictEqual(C.esc(null), ''); assert.strictEqual(C.esc(0), '0');
  assert.strictEqual(C.pct(.634), 63); assert.strictEqual(C.pct(null, { label: true }), '–'); assert.strictEqual(C.pct(.634, { label: true }), '63%');
  assert.strictEqual(C.pct(.73149, { label: true, dp: 1 }), '73.1%');
});

function finish() {
if (PIN) { fs.writeFileSync(PINS, JSON.stringify(pins, null, 1) + '\n'); console.log('pinned', Object.keys(pins).length, 'values') }
console.log(`${n} tests passed`);
}
