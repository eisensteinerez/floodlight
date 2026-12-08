// Draws the installable-app pictures with the Floodlight theme (near-black #0A0B0D, amber #FFB224, Inter): the app
// icons (any and maskable), the iPhone home-screen icon, a small favicon, and the iPhone launch screens
// (apple-touch-startup-image, one per screen size, portrait). Rendered from one SVG mark in Chromium, so the icon and
// the header logo are the same drawing. Writes into icons/ (served as icons/<name>.png, see server.py).
// Run: node tools/make_pwa_assets.js   (then commit icons/ and bump the service-worker cache key)
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '..'), OUT = process.env.OUT || path.join(ROOT, 'icons');
const BG = '#0A0B0D', INK = '#F3F4F6', AMBER = '#FFB224';
// the header's floodlight: a lamp head with three lamps on a pole (index.html .tb-brand), lamps lit
const MARK = (glow = true) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" overflow="visible" style="overflow:visible">
  <defs><radialGradient id="g" cx="16" cy="9" r="16" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${AMBER}" stop-opacity=".34"/><stop offset=".55" stop-color="${AMBER}" stop-opacity=".08"/><stop offset="1" stop-color="${AMBER}" stop-opacity="0"/></radialGradient>
  <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${AMBER}" stop-opacity=".22"/><stop offset="1" stop-color="${AMBER}" stop-opacity="0"/></linearGradient></defs>
  ${glow ? '<circle cx="16" cy="9" r="16" fill="url(#g)"/><path d="M7 13 1 32h30l-6-19z" fill="url(#b)"/>' : ''}
  <rect x="14.5" y="12" width="3" height="18" rx="1" fill="${INK}"/><rect x="5" y="3" width="22" height="10" rx="2.2" fill="${INK}"/>
  <g fill="${AMBER}"><circle cx="9.5" cy="8" r="2.3"/><circle cx="16" cy="8" r="2.3"/><circle cx="22.5" cy="8" r="2.3"/></g></svg>`;
const font = `@font-face{font-family:Inter;font-weight:100 900;src:url("file://${path.join(ROOT, 'inter-latin.woff2')}") format("woff2")}`;
// pad: the share of the square left empty on each side (maskable icons keep the mark inside the 80% safe circle)
const iconHtml = (size, pad, radius = 0) => `<!doctype html><style>${font}html,body{margin:0;background:${BG}}
  .i{width:${size}px;height:${size}px;display:grid;place-items:center;background:radial-gradient(120% 90% at 50% 0%,#1A1508 0%,${BG} 60%);border-radius:${radius}px;overflow:hidden}
  .i svg{width:${size * (1 - 2 * pad)}px;height:${size * (1 - 2 * pad)}px}</style><div class="i">${MARK()}</div>`;
// launch screen: the mark and the word, centred a little above the middle, as the app itself opens
const splashHtml = (w, h) => { const u = Math.min(w, h) / 390;   // 1 at an iPhone's 390 pt width
  return `<!doctype html><style>${font}html,body{margin:0;background:${BG}}
  .s{width:${w}px;height:${h}px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:${18 * u}px;padding-bottom:${h * .06}px;box-sizing:border-box;background:${BG}}
  .s svg{width:${92 * u}px;height:${92 * u}px}
  .s b{font:700 ${30 * u}px/1 Inter,system-ui,sans-serif;letter-spacing:-.03em;color:${INK}}</style><div class="s">${MARK()}<b>Floodlight</b></div>` };
// iPhone portrait screens in device pixels [width, height, css width, css height, ratio] (Apple's sizes, iPhone 8 to 16 Pro Max)
const SCREENS = [[750, 1334, 375, 667, 2], [1242, 2208, 414, 736, 3], [1125, 2436, 375, 812, 3], [828, 1792, 414, 896, 2], [1242, 2688, 414, 896, 3],
  [1080, 2340, 360, 780, 3], [1170, 2532, 390, 844, 3], [1284, 2778, 428, 926, 3], [1179, 2556, 393, 852, 3], [1290, 2796, 430, 932, 3], [1206, 2622, 402, 874, 3], [1320, 2868, 440, 956, 3]];

(async () => {
  const browser = await chromium.launch(), page = await browser.newPage();
  const shoot = async (html, w, h, name) => { await page.setViewportSize({ width: w, height: h }); await page.setContent(html); await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(OUT, name), clip: { x: 0, y: 0, width: w, height: h } }); console.log('wrote icons/' + name) };
  for (const [name, size, pad] of [['icon-192.png', 192, .16], ['icon-512.png', 512, .16], ['maskable-512.png', 512, .26], ['apple-touch-icon.png', 180, .15], ['favicon-32.png', 32, .04]])
    await shoot(iconHtml(size, pad), size, size, name);
  for (const [w, h] of SCREENS) await shoot(splashHtml(w, h), w, h, `splash-${w}x${h}.png`);
  await browser.close();
  // the <link> tags for index.html, so the list there always matches the files
  console.log('\n' + SCREENS.map(([w, h, cw, ch, r]) => `<link rel="apple-touch-startup-image" media="(device-width:${cw}px) and (device-height:${ch}px) and (-webkit-device-pixel-ratio:${r}) and (orientation:portrait)" href="icons/splash-${w}x${h}.png">`).join('\n'));
})();
