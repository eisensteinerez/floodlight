/* Floodlight model package · combat sports (window.flModel.fight): UFC and boxing. ufc.js ufcPredict() and boxing.js
   bxPredict() are the adapters; they read the records and pass numbers in.
   ufc({ ra, rb, ageA, ageB, reachA, reachB, koA, subA, koB, subB, rounds }):
     ra, rb   records { w, l }, ages in years, reaches in inches, ko/sub: wins by KO and by submission
   -> { pA, mix: { ko, sub, dec }, rp (chance of a finish in each round), parts: { wrA, wrB, age, reach }, version }
   box(A, B): A, B { wins, losses, draws, ko, reach (cm) } -> { pH, pick, top, conf, version } or null without both records.
   Neither reads the betting market, form or injuries; the pages say so. */
(function (root) {
  'use strict';
  const M0 = root.flModel || (root.flModel = {});
  const VERSION = 'fight-page-1';
  const C = {
    UFC: { WR_PTS: 3.2, EXP_FIGHTS: 25, EXP_PTS: .5, AGE_PTS: .045, REACH_PTS: .03, ROUND_DECAY: .62, ROUND_FIRST: .38 },
    BOX: { PRIOR_W: 2, PRIOR_N: 4, KO_LIFT: .18, KO_DEFAULT: .5, EXP_CAP: 30, EXP_DIV: 150, POWER: 3, REACH_CM: .003, REACH_CAP: .03, P_MIN: .08, P_MAX: .92, STRONG: .7, LEAN: .58 }
  };
  function ufc(x) {
    const U = C.UFC, { ra, rb } = x;
    const wr = r => (r.w + 1) / (r.w + r.l + 2), exp = r => Math.min(1, (r.w + r.l) / U.EXP_FIGHTS);
    let v = (wr(ra) - wr(rb)) * U.WR_PTS + (exp(ra) - exp(rb)) * U.EXP_PTS;
    const age = (x.ageA && x.ageB) ? (x.ageB - x.ageA) * U.AGE_PTS : 0; v += age;
    const reach = (x.reachA && x.reachB) ? (x.reachA - x.reachB) * U.REACH_PTS : 0; v += reach;
    const pA = 1 / (1 + Math.exp(-v));
    const share = (k, s, r) => { const w = r.w || 1; k = k || 0; s = s || 0; return { ko: k / w, sub: s / w, dec: Math.max(0, 1 - (k + s) / w) } };
    const ma = share(x.koA, x.subA, ra), mb = share(x.koB, x.subB, rb), mix = { ko: pA * ma.ko + (1 - pA) * mb.ko, sub: pA * ma.sub + (1 - pA) * mb.sub, dec: pA * ma.dec + (1 - pA) * mb.dec };
    const t = mix.ko + mix.sub + mix.dec || 1; mix.ko /= t; mix.sub /= t; mix.dec /= t;
    const fin = 1 - mix.dec, rounds = x.rounds || 3;
    const rp = Array.from({ length: rounds }, (_, i) => fin * Math.pow(U.ROUND_DECAY, i) * U.ROUND_FIRST / (1 - Math.pow(U.ROUND_DECAY, rounds))).map(p => p);
    return { pA, mix, rp, parts: { wrA: wr(ra), wrB: wr(rb), age, reach }, version: VERSION };
  }
  // a plain reading of the two records: win rate, stoppage power and experience. No market, no form.
  function box(A, B) {
    const X = C.BOX;
    if (A.wins == null || B.wins == null) return null;
    const s = f => { const n = f.wins + (f.losses || 0) + (f.draws || 0), wr = (f.wins + X.PRIOR_W) / (n + X.PRIOR_N), kr = f.ko != null && f.wins ? f.ko / f.wins : X.KO_DEFAULT; return wr * (1 + X.KO_LIFT * kr) * (1 + Math.min(n, X.EXP_CAP) / X.EXP_DIV) };
    let p = s(A) ** X.POWER / (s(A) ** X.POWER + s(B) ** X.POWER);
    if (A.reach && B.reach) p += Math.max(-X.REACH_CAP, Math.min(X.REACH_CAP, (A.reach - B.reach) * X.REACH_CM));
    p = Math.max(X.P_MIN, Math.min(X.P_MAX, p)); const top = Math.max(p, 1 - p);
    return { pH: p, pick: p >= .5 ? 'home' : 'away', top, conf: top >= X.STRONG ? 'Strong' : top >= X.LEAN ? 'Lean' : 'Toss-up', version: VERSION };
  }
  const api = { VERSION, C, ufc, box };
  M0.fight = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
