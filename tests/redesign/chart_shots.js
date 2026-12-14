// The chart's review screenshots (W2, Dec 13 2026): every case of chart-demo.html at the widths asked for, plus the
// states a still picture can't show by itself: the tooltip (hover on desktop, tap-to-pin on a phone), the threshold
// mid-drag, L5 / L10 / L20 / season on the main chart, and the share graphics (square, portrait, landscape).
//   node tests/redesign/chart_shots.js <out dir> [widths…]        (default 1440 390)
//   GOLD=1 draws the threshold in the brand gold (the token change requested from the director) for comparison.
const path = require('path'), fs = require('fs');
const { boot } = require('./chart_harness');

(async () => {
  const [out = '/tmp/chart-shots', ...ws] = process.argv.slice(2), widths = ws.length ? ws.map(Number) : [1440, 390];
  fs.mkdirSync(out, { recursive: true });
  const H = await boot();
  const gold = p => process.env.GOLD ? p.addStyleTag({ content: ':root{--fl-line:var(--accent)!important;--fl-line-tag-bg:var(--accent)!important;--fl-line-tag-fg:var(--bg)!important}' }) : null;
  const shot = (el, name) => el.screenshot({ path: path.join(out, name + '.png') });
  for (const w of widths) {
    const p = await H.page(w); await gold(p); await p.waitForTimeout(200);
    for (const s of await p.$$('section.case')) { const id = await s.evaluate(e => (e.querySelector('[id^=ch-]') || {}).id || 'x'); await shot(s, `${id.replace('ch-', 'case-')}-${w}`) }
    const main = await p.$('#case-main');
    // L5 / L10 / L20 / season on the main chart
    for (const [n, l] of [[5, 'l5'], [10, 'l10'], [20, 'l20'], [30, 'season']]) {
      await p.click(`#c-n button[data-v="${n}"]`); await p.waitForTimeout(450); await main.scrollIntoViewIfNeeded(); await shot(main, `main-${l}-${w}`);
    }
    await p.click('#c-n button[data-v="10"]'); await p.waitForTimeout(450);
    // tooltip: hover (desktop) or tap (phone) on the 7th bar
    await main.scrollIntoViewIfNeeded();
    const b = await p.$eval('#ch-main .flc-c[data-i="6"] .flc-b', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.bottom - 12 } });
    if (w < 600) await p.touchscreen.tap(b.x, b.y); else await p.mouse.move(b.x, b.y);
    await p.waitForTimeout(300);
    const box = await p.evaluate(() => { const a = document.querySelector('#case-main').getBoundingClientRect(), t = document.querySelector('#ch-main .flc-tip').getBoundingClientRect(); const y = Math.max(0, Math.min(a.top, t.top) - 8); return { y, h: Math.min(innerHeight - y, Math.max(a.bottom, t.bottom) - y + 8) } });
    await p.screenshot({ path: path.join(out, `tooltip-${w}.png`), clip: { x: 0, y: box.y, width: w, height: box.h } });
    // drag state: hold the tag mid-drag
    if (w < 600) await p.touchscreen.tap(5, 5); else await p.mouse.move(2, 2);
    await p.waitForTimeout(200);
    const t = await p.$eval('#ch-main .flc-tag', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 } });
    if (w >= 600) { await p.mouse.move(t.x, t.y); await p.mouse.down(); await p.mouse.move(t.x, t.y - 60, { steps: 8 }); await p.waitForTimeout(120); await shot(main, `drag-${w}`); await p.mouse.up() }
    else {
      const cdp = await p.context().newCDPSession(p), touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: t.x, y, id: 1 }] });
      await touch('touchStart', t.y); for (let k = 1; k <= 8; k++) { await touch('touchMove', t.y - k * 7); await p.waitForTimeout(16) }
      await p.waitForTimeout(120); await shot(main, `drag-${w}`); await touch('touchEnd');
    }
    console.log('shot', w, p.errors.length ? 'errors: ' + p.errors.join(' | ') : 'ok');
    await p.context().close();
  }
  // share graphics (real Desmond Bane rebounds L10)
  const p = await H.page(1440, { path: 'tests/redesign/chart_share.html', wait: 1500 });
  await gold(p);
  for (const f of ['square', 'portrait', 'landscape']) {
    const b64 = await p.evaluate(async f => { const blob = await window.makeShare(f); const r = new FileReader(); return await new Promise(res => { r.onload = () => res(r.result.split(',')[1]); r.readAsDataURL(blob) }) }, f);
    fs.writeFileSync(path.join(out, `share-${f}.png`), Buffer.from(b64, 'base64'));
  }
  console.log('share', p.errors.length ? 'errors: ' + p.errors.join(' | ') : 'ok');
  await H.close();
})().catch(e => { console.error(e); process.exit(1) });
