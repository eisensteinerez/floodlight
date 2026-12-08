/* Floodlight · the props meter (window.flMeter): the page's thin adapter over the props model in model/props.js
   (window.flModel.props), where the math and its constants live. Every page calls it the same way as before: the
   Lab (lab.html, through meterOf), Home, Predictions, Prop Explorer and the player pages.
   flMeter.judge(games, opts) -> { p, emp, model, mu, base, sd, n, neff, conf, fair, notes } or null under 3 games.
   flMeter.heat(games, opts) -> the chance as a whole percent. flMeter.VERSION names the model saved with each pick.
   Props model v2 (Prompt 7) is off unless fl.flag.propsV2 is set (localStorage 'fl.flag.propsV2' = '1', or ?propsV2=1
   in the address). With it on, judge also returns p_over, p_under, p_push, dist, interval, drivers and calibrated, the
   fitted parameters load from /model/params/props.json, and VERSION is props-meter-2. It stays off by default because
   its parameters were fitted on the synthetic fixture only (reports/props-v2.md). */
(() => {
  const P = (window.flModel && window.flModel.props) || (typeof require === 'function' ? require('./model/props.js') : null);
  const flag = () => { try { return /[?&]propsV2=1\b/.test(window.location?.search || '') || window.localStorage?.getItem('fl.flag.propsV2') === '1' } catch { return false } };
  if (!flag()) { window.flMeter = { judge: P.judge, heat: P.heat, VERSION: P.VERSION, v2: false }; return }
  window.flMeter = { judge: P.judge2, heat: P.heat2, VERSION: P.VERSION2, v2: true, params: null };
  // until the fitted parameters arrive the defaults in model/props.js are used; a page asks once
  if (typeof fetch === 'function' && window.document) fetch('/model/params/props.json').then(r => r.ok ? r.json() : null).then(j => { if (j) { P.setParams(j); window.flMeter.params = j.generated || true } }).catch(() => {});
})();
