// soccerrank.js: the order of the Soccer page's headline matches, table-driven, every tie-break.
// Run: node tests/soccer_rank.test.js
const assert = require('assert');
const R = require('../soccerrank.js');
const T0 = Date.parse('2026-12-08T20:00:00Z'), m = n => T0 + n * 60000;
const ev = (id, slug, state, date, extra = {}) => ({ id, slug, state, date: new Date(date), ...extra });
const FAV_TEAMS = new Set(['fav']), FAV_LG = new Set(['ksa.1']);
const o = { team: e => FAV_TEAMS.has(e.team), league: e => FAV_LG.has(e.slug), minute: e => e.min || 0 };
const E = [
  ev('bol-live-30', 'all', 'in', m(-30), { min: 30 }),
  ev('bol-live-80', 'all', 'in', m(-80), { min: 80 }),
  ev('pl-live-10', 'eng.1', 'in', m(-10), { min: 10 }),
  ev('pl-pre-60', 'eng.1', 'pre', m(60)),
  ev('cl-pre-120', 'uefa.champions', 'pre', m(120)),
  ev('pt-pre-30', 'por.1', 'pre', m(30)),
  ev('bol-pre-5', 'all', 'pre', m(5)),
  ev('fav-team-pre-200', 'all', 'pre', m(200), { team: 'fav' }),
  ev('fav-lg-pre-300', 'ksa.1', 'pre', m(300)),
  ev('cl-post-old', 'uefa.champions', 'post', m(-400)),
  ev('cl-post-new', 'uefa.champions', 'post', m(-200)),
  ev('bol-post-latest', 'all', 'post', m(-100)),
  ev('nl-post', 'ned.1', 'post', m(-150)),
];
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name) };

t('the whole order: live, to come, finished; yours first; then tier; then minute, kick-off or finish', () => {
  assert.deepStrictEqual(R.rank(E, o).map(e => e.id), [
    'pl-live-10',                         // live, tier 1 beats tier 3 even at an earlier minute
    'bol-live-80', 'bol-live-30',         // live, same tier: the most advanced minute first
    'fav-team-pre-200', 'fav-lg-pre-300', // to come: a team you follow, then a league you follow (both outrank tier)
    'pl-pre-60', 'cl-pre-120',            // to come, tier 1: the sooner kick-off first
    'pt-pre-30',                          // tier 2
    'bol-pre-5',                          // tier 3, though it kicks off first
    'cl-post-new', 'cl-post-old',         // finished, tier 1: the latest finish first
    'nl-post',                            // tier 2
    'bol-post-latest',                    // tier 3, though it finished last
  ]);
});
const cases = [
  ['live beats to come', 'bol-live-30', 'cl-pre-120'],
  ['to come beats finished', 'bol-pre-5', 'cl-post-new'],
  ['a followed team beats a bigger league', 'fav-team-pre-200', 'cl-pre-120'],
  ['a followed league beats a bigger league', 'fav-lg-pre-300', 'pl-pre-60'],
  ['tier 1 beats tier 2', 'cl-pre-120', 'pt-pre-30'],
  ['tier 2 beats tier 3', 'pt-pre-30', 'bol-pre-5'],
  ['live: the later minute first in the same tier', 'bol-live-80', 'bol-live-30'],
  ['to come: the sooner kick-off first in the same tier', 'pl-pre-60', 'cl-pre-120'],
  ['finished: the latest finish first in the same tier', 'cl-post-new', 'cl-post-old'],
  ['finished: tier before the latest finish', 'nl-post', 'bol-post-latest'],
];
for (const [name, a, b] of cases) t(name, () => { const A = E.find(e => e.id === a), B = E.find(e => e.id === b); assert.ok(R.compare(A, B, o) < 0, `${a} before ${b}`); assert.ok(R.compare(B, A, o) > 0) });

t('the tiers come from the one list; an unlisted league is tier 3', () => {
  assert.strictEqual(R.tier('uefa.champions'), 1); assert.strictEqual(R.tier('eng.2'), 2); assert.strictEqual(R.tier('bol.1'), 3); assert.strictEqual(R.tier('all'), 3);
});
t('why the first match leads', () => {
  assert.strictEqual(R.why(E.find(e => e.id === 'fav-team-pre-200'), E, o), 'your team');
  assert.strictEqual(R.why(E.find(e => e.id === 'fav-lg-pre-300'), E, o), 'a league you follow');
  assert.strictEqual(R.why(E.find(e => e.id === 'bol-live-80'), E, o), 'live now');
  const pre = E.filter(e => e.state === 'pre' && !e.team && e.slug !== 'ksa.1');
  assert.strictEqual(R.why(E.find(e => e.id === 'pl-pre-60'), pre, o), 'biggest league on today’s slate');
  assert.strictEqual(R.why(E.find(e => e.id === 'bol-pre-5'), [E.find(e => e.id === 'bol-pre-5')], o), 'next to kick off');
  const done = E.filter(e => e.state === 'post');
  assert.strictEqual(R.why(E.find(e => e.id === 'cl-post-new'), done, o), 'biggest league on today’s slate');
  assert.strictEqual(R.why(E.find(e => e.id === 'bol-post-latest'), [E.find(e => e.id === 'bol-post-latest')], o), 'the latest result');
});
console.log(`\n${n} passed`);
