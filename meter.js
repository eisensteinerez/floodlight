/* Floodlight · the props meter (window.flMeter): the page's thin adapter over the props model in model/props.js
   (window.flModel.props), where the math and its constants live. Every page calls it the same way as before: the
   Lab (lab.html, through meterOf), Home, Predictions, Prop Explorer and the player pages.
   flMeter.judge(games, opts) -> { p, emp, model, mu, base, sd, n, neff, conf, fair, notes } or null under 3 games.
   flMeter.heat(games, opts) -> the chance as a whole percent. flMeter.VERSION names the model saved with each pick. */
(() => {
  const P = (window.flModel && window.flModel.props) || (typeof require === 'function' ? require('./model/props.js') : null);
  window.flMeter = { judge: P.judge, heat: P.heat, VERSION: P.VERSION };
})();
