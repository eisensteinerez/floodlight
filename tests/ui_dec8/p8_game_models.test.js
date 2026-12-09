// Prompt 8 in the real page: every prediction card shows the picked side's Model / Market / Gap apart, with no
// "Model vs market" tag until a threshold is fitted, and the v2 flag switches the page models' versions.
// Run: node tests/ui_dec8/p8_game_models.test.js [--shots]   (screenshots go to docs/releases/next/)
const path = require('path'), fs = require('fs'), assert = require('assert');
const { boot, t, done, ROOT } = require('./harness');
const SHOTS = process.argv.includes('--shots'), DIR = path.join(ROOT, 'docs', 'releases', 'next');
const NOW = Date.UTC(2026, 11, 8, 19, 41);

// three cards built from the real models (soccer with Kalshi, NBA with the books, NFL with a book and ESPN's FPI)
const CARDS = () => {
  const host = document.getElementById('p8host') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'p8host', style: 'max-width:760px;margin:16px auto;padding:0 12px' }));
  const so = flModel.soccer.model({ H: { gp: 15, gf: 31, ga: 14 }, A: { gp: 15, gf: 19, ga: 22 }, rows: [{ gp: 15, gf: 31 }, { gp: 15, gf: 19 }, { gp: 15, gf: 22 }],
    ml: { home: { p: .52 }, draw: { p: .27 }, away: { p: .24 } }, v2: flModel.blend.flagV2() });
  const bb = flModel.basketball.model({ H: { gp: 22, ppg: 118.2, oppg: 110.4 }, A: { gp: 21, ppg: 113.0, oppg: 114.9 }, M: { pH: .61, spread: -4.5, total: 229.5 }, l: { key: 'nba', hca: 2.4, sd: 12.5 }, rows: [], v2: flModel.blend.flagV2() });
  const fb = flModel.football.model({ H: { w: 9, l: 4, t: 0, pf: 340, pa: 260 }, A: { w: 7, l: 6, t: 0, pf: 290, pa: 300 }, l: { key: 'nfl', hfa: 1.8, sd: 13.5 }, ml: { home: { p: .66 }, away: { p: .34 } },
    sum: { predictor: { homeTeam: { gameProjection: '63.0' } } }, v2: flModel.blend.flagV2() });
  const team = (n, s, c) => ({ name: n, short: s, col: c });
  const cards = [
    ['soccer', flPred({ key: 'p8:s', home: team('Arsenal', 'ARS', '#c8102e'), away: team('Brentford', 'BRE', '#e30613'), probs: so.final, pick: so.pick, pickLabel: 'Arsenal win', line: 'Arsenal are favourites.', conf: so.conf, split: so.split, splitKey: 'soccer', score: so.score }), so],
    ['nba', flPredDeep({ key: 'p8:b', flip: true, model: { kind: 'normal', mean: bb.score, sd: 12.5, unit: 'points' }, home: team('Boston Celtics', 'BOS', '#007a33'), away: team('New York Knicks', 'NYK', '#006bb6'),
      probs: { home: bb.pH, away: 1 - bb.pH }, pick: bb.pick, pickLabel: (bb.pick === 'home' ? 'Boston Celtics' : 'New York Knicks') + ' win', conf: bb.conf, split: bb.split, splitKey: 'nba', score: bb.score, markets: [] }), bb],
    ['nfl', flPredDeep({ key: 'p8:f', flip: true, model: { kind: 'normal', mean: fb.score, sd: 13.5, unit: 'points' }, home: team('Kansas City Chiefs', 'KC', '#e31837'), away: team('Denver Broncos', 'DEN', '#fb4f14'),
      probs: { home: fb.pH, away: 1 - fb.pH }, pick: fb.pick, pickLabel: (fb.pick === 'home' ? 'Kansas City Chiefs' : 'Denver Broncos') + ' win', conf: fb.conf, split: fb.split, splitKey: 'nfl', score: fb.score, markets: [] }), fb]];
  host.innerHTML = cards.map(([k, html]) => `<section data-p8="${k}" style="margin-bottom:24px">${html}</section>`).join('');
  return cards.map(([k, , P]) => ({ k, text: host.querySelector(`[data-p8="${k}"] .pr-split`)?.textContent || null, alone: host.querySelector(`[data-p8="${k}"] .pr-alone`)?.textContent || '', split: P.split, version: P.version, blend: P.blend }));
};

(async () => {
  const B = await boot();
  for (const w of [1280, 390]) {
    await t(`cards show our forecast / Market / Gap, the team model alone apart, no tag without a fitted threshold (${w})`, async () => {
      const p = await B.page(w, '#/', { clock: NOW });
      const out = await p.evaluate(CARDS);
      for (const c of out) {
        // one set of numbers (Dec 2026): the published forecast against the market; the team model alone on its own line
        const pc = x => Math.round(x * 100), g = pc(c.split.shown) - pc(c.split.market), sg = g > 0 ? '+' + g : g < 0 ? '−' + -g : '0';
        // the market's own chance shown (priced soccer and NBA, mix 0): the line says Market, the model has its own line
        if (g === 0 && pc(c.split.model) !== pc(c.split.shown)) {
          const d = pc(c.split.model) - pc(c.split.market);
          assert.strictEqual(c.text, `Market ${pc(c.split.market)}% · the chance shown above`, c.k);
          assert.match(c.alone, new RegExp(`^Floodlight model ${pc(c.split.model)}% · ${Math.abs(d)} pts? ${d > 0 ? 'above' : 'below'} the market`), c.k);
          assert.ok(!/^Floodlight \d/.test(c.text), 'never "Floodlight" on the market’s number');
        } else {
          assert.strictEqual(c.text, `Floodlight ${pc(c.split.shown)}% · Market ${pc(c.split.market)}% · Gap ${sg}`, c.k);
          if (pc(c.split.model) !== pc(c.split.shown)) assert.match(c.alone, new RegExp(`Floodlight model on its own: ${pc(c.split.model)}%`), c.k);
        }
        if (c.k !== 'nfl') assert.strictEqual(g, 0, `${c.k}: the market's chance is shown`);
        // soccer and the NBA use the blend that beat what was shown on held-out games (model/params/stack.json,
        // tools/market_blend.mjs: the market alone on a priced game); the NFL keeps its hand-set weights
        assert.strictEqual(c.blend, c.k === 'nfl' ? 'default' : 'fitted', `${c.k}: the shown chance's combination step`);
        assert.ok(!/Model vs market|In line with the market/.test(c.text + c.alone));
      }
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no horizontal overflow');
      if (SHOTS) { fs.mkdirSync(DIR, { recursive: true }); for (const k of ['soccer', 'nba', 'nfl']) { const el = p.locator(`[data-p8="${k}"] .pr-verdict`).first(); await el.scrollIntoViewIfNeeded(); await el.screenshot({ path: path.join(DIR, `p8-split-${k}-${w}-after.png`) }) } }
      assert.deepStrictEqual(p.errors, []);
    });
  }
  await t('a fitted threshold adds the tag; the v2 flag switches the page models to their v2 versions', async () => {
    const p = await B.page(1280, '#/', { clock: NOW, before: ctx => ctx.addInitScript(() => localStorage.setItem('fl.flag.modelV2', '1')) });
    await p.evaluate(() => flModel.blend.setParams({ stacks: {}, gap: { all: 3 } })); const out = await p.evaluate(CARDS);
    assert.ok(out.every(c => /Model vs market|In line with the market/.test(c.alone)), JSON.stringify(out.map(c => c.alone)));
    assert.deepStrictEqual(out.map(c => c.version), ['soccer-page-2', 'basketball-page-2', 'football-page-2']);
  });
  await t('soccer cup with no table, no form, no market: not enough data with v2 off; the shared league table with v2 on', async () => {
    const p = await B.page(1280, '#/', { clock: NOW, sport: 'soccer' });
    const run = flag => p.evaluate(flag => {
      if (flag) localStorage.setItem('fl.flag.modelV2', '1'); else localStorage.removeItem('fl.flag.modelV2');
      const e = { id: 'p8cup', slug: 'eng.fa', src: 'espn', home: { id: '359', name: 'Arsenal', form: '' }, away: { id: '337', name: 'Brentford', form: '' }, news: null, fm: null };
      S.standCache['eng.fa'] = {}; delete S.standFail?.['eng.fa'];
      S.standCache['eng.1'] = { 359: { gp: 15, w: 10, d: 3, l: 2, gf: 31, ga: 14, pts: 33, rank: 1 }, 337: { gp: 15, w: 5, d: 4, l: 6, gf: 19, ga: 22, pts: 19, rank: 12 }, 1: { gp: 15, w: 4, d: 4, l: 7, gf: 17, ga: 24, pts: 16, rank: 15 } };
      S.odds.delete('p8cup');
      const P = predict(e);
      return { ready: P.ready, reason: P.reason, from: P.tableFrom, name: P.tableName, pick: P.pick, why: P.ready ? reasons(e, P)[0] : '' };
    }, flag);
    const off = await run(false), on = await run(true);
    assert.deepStrictEqual([off.ready, off.reason, off.from], [false, 'no-inputs', null]);
    assert.deepStrictEqual([on.ready, on.reason, on.from, on.pick], [true, null, 'eng.1', 'home']);
    assert.match(on.why, /no table, so the model uses the .+ table, where both teams play/);
    assert.deepStrictEqual(p.errors, []);
    await p.context().close();
  });
  await done(B);
})();
