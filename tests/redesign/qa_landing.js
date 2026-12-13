// Agent 9 QA (Dec 12 2026): landing at every width, onboarding for a new account (390, 1440), the mobile account sheet.
//   node tests/redesign/qa_landing.js <out dir>
const path = require('path'), fs = require('fs');
const { boot } = require('./landing_boot');
(async () => {
  const out = process.argv[2]; fs.mkdirSync(out, { recursive: true }); const B = await boot();
  for (const w of [320, 375, 768, 1280, 1920]) { const p = await B.landing(w, { wait: 1500 }); const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); await p.screenshot({ path: path.join(out, `landing-${w}.png`) }); console.log('landing', w, 'overflow', ov, p.errors.join('|')); await p.context().close() }
  for (const w of [390, 1440]) {
    const p = await B.app(w, { fresh: true, wait: 3000 }); await p.screenshot({ path: path.join(out, `onboard-${w}-1.png`) });
    for (let i = 2; i <= 5; i++) { const b = await p.$('.ob-next, [data-ob="next"], .onb [data-act="next"], button:has-text("Continue"), button:has-text("Next")'); if (!b) break; await b.click().catch(() => {}); await p.waitForTimeout(700); await p.screenshot({ path: path.join(out, `onboard-${w}-${i}.png`) }) }
    console.log('onboard', w, p.errors.join('|')); await p.context().close();
  }
  const p = await B.app(390, { wait: 2500 }); await p.click('.flb[data-k="account"]').catch(e => console.log('acct', e.message)); await p.waitForTimeout(600); await p.screenshot({ path: path.join(out, 'account-sheet-390.png') });
  await p.click('.flb[data-k="search"]').catch(() => {}); await p.waitForTimeout(400); await p.keyboard.type('Desmond'); await p.waitForTimeout(1200); await p.screenshot({ path: path.join(out, 'search-390.png') }); await p.context().close();
  await B.close();
})();
