/* Floodlight model package · baseball (window.flModel.baseball). baseball.js bsPredict() is the adapter; it also turns
   the starters' lines into runs allowed (bsSpRA9) and the books into a chance and a total before calling model().
   model({ H, A, lg, spH, spA, playoffs, ml, books, kxT, booksT }):
     H, A     table rows { gp, rs, ra }, lg: league runs a game, spH/spA: each starter's runs allowed a nine (or null)
     ml       Kalshi's moneyline, books: the bookmakers' no-vig chance, kxT / booksT: Kalshi's / the books' main total
   -> { lg, rH, rA, spH, spA, model, market, books, pH, pick, top, conf, total, score, hfa, base, version }
   Runs: offence and prevention shrunk K games toward the league; the starter is 58% of prevention when known; home
   field 3% (2% in the playoffs); win chance by the Pythagorean exponent 1.83; 60/40 market/model. */
(function (root) {
  'use strict';
  const M0 = root.flModel || (root.flModel = {});
  const VERSION = 'baseball-page-1';
  const blend = M0.blend || (typeof require === 'function' ? require('./blend.js') : null);
  const C = { K: 20, SP_W: .58, TEAM_W: .42, HFA: 1.03, HFA_PLAYOFF: 1.02, RUNS_MIN: 1.5, RUNS_MAX: 12, PYTH: 1.83, MARKET_W: .6, MODEL_W: .4, SHARE: .55,
    STRONG: .64, LEAN: .555 };
  function model(x) {
    const { H, A, lg, spH, spA } = x, K = C.K;
    const off = r => r && r.gp ? (r.rs + lg * K) / (r.gp + K) : lg, def = r => r && r.gp ? (r.ra + lg * K) / (r.gp + K) : lg;
    const prevH = spH != null ? C.TEAM_W * def(H) + C.SP_W * spH : def(H), prevA = spA != null ? C.TEAM_W * def(A) + C.SP_W * spA : def(A);
    const hfa = x.playoffs ? C.HFA_PLAYOFF : C.HFA;
    let rH = off(H) * prevA / lg * hfa, rA = off(A) * prevH / lg / hfa;
    rH = Math.min(C.RUNS_MAX, Math.max(C.RUNS_MIN, rH)); rA = Math.min(C.RUNS_MAX, Math.max(C.RUNS_MIN, rA));
    const mdl = rH ** C.PYTH / (rH ** C.PYTH + rA ** C.PYTH);
    const ml = x.ml, market = ml?.home && ml?.away ? ml.home.p / (ml.home.p + ml.away.p) : null;
    const books = x.books ?? null, mk = market ?? books;
    // the combination step (model/blend.js): a fitted stack if one won on held-out games, else 60/40 as before
    const st = mk != null ? blend.stack('mlb', { model: mdl, market: mk }, () => C.MARKET_W * mk + C.MODEL_W * mdl) : { p: mdl, blend: 'model' }, pH = st.p;
    const pick = pH >= .5 ? 'home' : 'away', top = Math.max(pH, 1 - pH), conf = top >= C.STRONG ? 'Strong' : top >= C.LEAN ? 'Lean' : 'Toss-up';
    const mkT = x.kxT ?? x.booksT ?? null, T = mkT != null ? C.MARKET_W * mkT + C.MODEL_W * (rH + rA) : rH + rA;
    // split the projected total by the win chance, so the projected score always agrees with the pick
    const share = .5 + (pH - .5) * C.SHARE; let hs = Math.round(T * share), as = Math.round(T * (1 - share));
    if (hs === as) pick === 'home' ? hs++ : as++;
    if ((hs > as) !== (pick === 'home')) [hs, as] = [as, hs];
    const side = v => v == null ? null : pick === 'home' ? v : 1 - v;
    return { H, A, lg, rH, rA, spH, spA, model: mdl, market, books, blend: st.blend, split: blend.split(side(mdl), side(mk), top), pH, pick, top, conf, total: T, score: [hs, as], hfa, base: H && A ? 'table' : 'none', version: VERSION };
  }
  const api = { VERSION, C, model };
  M0.baseball = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
