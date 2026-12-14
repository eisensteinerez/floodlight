// Floodlight · the build step (Prompt 4): the page's scripts and stylesheets as a few minified, content-hashed files.
//   node tools/build.mjs          writes dist/ (and checks the size budget)
//   node tools/build.mjs --check  only says whether dist/ is up to date with the source files (exit 1 if not)
//
// What it keeps exactly as it was:
// - Order. The scripts are classic scripts that share globals (S, $, window.fl*), so each bundle is the files
//   concatenated in the order index.html lists them, and the bundles load with `defer` in that same order. Nothing is
//   converted to ES modules, and top-level names are never renamed (esbuild leaves them alone in a plain script).
// - Isolation. A file that declares nothing at its top level (an IIFE, a block) is wrapped in try/catch, so an error in
//   it stops only that file, as a separate <script> did. The error is thrown again on a timer, so it still reaches the
//   console and window.onerror.
// - The stylesheet cascade. fx.js moves theme.css, arena.css, tokens.css and themes.css to the end of <head>; the
//   bundles follow that final order: "base" (heat, pages, base) then "skin" (theme, arena, tokens, themes), and the
//   skin keeps the id fx.js looks for.
// Sports keep their own bundles (football, basketball, baseball, hockey, tennis, fight), as their own files.
//
// Output: dist/<name>.<hash>.js|css with a sourcemap pointing at the original files, dist/index.html (signed in, or
// the open server), dist/landing.html (a signed-out visitor on the members-only site: only the landing bundle),
// dist/sw.js (sw.js with this build's cache name and the files to keep at install) and dist/manifest.json, which lists every source file's hash so server.py can tell when dist/ is out of date and serve
// the unbundled files instead.
import { build } from 'esbuild';
import * as acorn from 'acorn';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import zlib from 'zlib';
import { fileURLToPath } from 'url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const sha = s => crypto.createHash('sha256').update(s).digest('hex');

/* The bundles, in page order. Every classic script in index.html appears exactly once, in its current place. */
const GROUPS = [
  ['boot', ['core.js', 'recordmath.js', 'recordcard.js', 'states.js', 'motion.js', 'auth.js', 'analytics.js', 'landing.js', 'access.js', 'plan.js', 'routes.js', 'kit.js', 'flchart.js', 'statread.js']],   // kit.js: the shared chart, drawn on the landing page too
  ['core', ['overlay.js', 'players.js', 'schedule.js', 'dates.js', 'cards.js', 'soccerrank.js', 'predict.js', 'whatif.js', 'sportfx.js', 'fmt.js', 'admin.js', 'statfx.js', 'morph.js', 'broadcast.js']],
  ['model', ['model/base.js', 'model/blend.js', 'model/soccer.js', 'model/basketball.js', 'model/football.js', 'model/baseball.js', 'model/hockey.js', 'model/tennis.js', 'model/fight.js', 'model/props.js', 'model/calibrate.js']],
  ['soccer', ['soccer.js']],
  ['slate', ['predfilter.js', 'slate.js']],
  ['football', ['football.js']],
  ['basketball', ['basketball.js']],
  ['baseball', ['baseball.js']],
  ['hockey', ['hockey.js']],
  ['tennis', ['tennis.js']],
  ['fight', ['boxing.js', 'ufc.js']],
  ['research', ['forecast.js', 'books.js', 'research.js', 'record.js']],
  ['look', ['fx.js', 'heat.js', 'profile.js', 'linecard.js', 'fighter.js']],
  ['lab', ['grade.js', 'meter.js', 'market.js', 'labcore.js', 'boardcore.js', 'edge.js', 'markets.js', 'marketfeed.js', 'trendcore.js', 'splits.js']],
  // three files, not one: a bundle is evaluated in one go, and as one file these 14 scripts held a phone's main thread
  // for about 140 ms at the start of every load (Home speed work, Dec 9). Same scripts, same order.
  ['pages', ['pages.js', 'pricing.js', 'account.js', 'legal.js', 'shell.js', 'recent.js']],
  ['home', ['home.js']],
  ['pages2', ['live.js', 'linemove.js', 'share.js', 'inbox.js', 'alerts.js', 'matchcentre.js', 'labacts.js']],
  ['labpage', ['labpage.js', 'labtools.js', 'propx.js', 'labhub.js', 'labboard.js', 'labdesk.js', 'labtrends.js']],
  ['picks', ['injuries.js']],
  ['predpage', ['evidence.js', 'predictions.js', 'predboard.js', 'predrecord.js']],
  ['record', ['history.js', 'parlaycore.js', 'parlays.js']],
  ['transfers', ['transfers.js']],
  ['members', ['members.js', 'palette.js', 'settings.js', 'onboard.js', 'me.js', 'guide.js', 'search.js', 'datastatus.js', 'support.js', 'referrals.js', 'owner.js', 'status.js', 'daily.js', 'compete.js', 'pwa.js', 'styleguide.js']],
];
/* A signed-out visitor on the members-only site needs only these: the boot bundle (sign-in, the landing page, the
   address table) plus Plans and the policies, which it can open while signed out, and the installable-app script. */
const LANDING = ['boot', 'public'];
/* Loaded on first use, not with the page (pages.js flLazy): the Lab, Prop Explorer, the Lab tools and boards, and the
   Predictions page (its Games board and evidence). Each bundle is fetched when one of those pages opens, or once the
   browser is idle after the first screen. */
const LAZY = ['labpage', 'predpage', 'transfers'];   // transfers: Dec 13 (v3), first load had passed the budget
const PUBLIC = ['pricing.js', 'legal.js', 'pwa.js'];
const CSS = [['base', ['heat.css', 'pages.css', 'matchday.css', 'base.css']], ['skin', ['theme.css', 'arena.css', 'tokens.css', 'themes.css', 'mobile.css', 'rd-base.css', 'flchart.css', 'rd-shell.css', 'rd-home.css', 'rd-board.css', 'rd-live.css', 'rd-lab.css', 'rd-plans.css', 'rd-landing.css', 'rd-mobile.css', 'rd-labws.css', 'rd-trust.css', 'rd-scout.css']]];
/* After the boot bundle: the theme sheet has the last word, as fx.js arranges on the full app. Here it matters for
   the signed-out page, which doesn't load fx.js. */
const SKIN_LAST = "(function(){var n=document.getElementById('flTheme');if(n)document.head.appendChild(n)})();";
/* Before the boot bundle: deferred scripts run once the page is parsed, when document.readyState is already
   "interactive". The page's scripts were written as plain <script> tags that always saw "loading" and waited for
   DOMContentLoaded (states.js puts the "Some data delayed" button in the header only after shell.js has rearranged
   it, for example). So readyState answers "loading" until DOMContentLoaded, exactly as it did. */
const STILL_LOADING = "(function(){var d=document;if(d.readyState==='loading')return;Object.defineProperty(d,'readyState',{configurable:true,get:function(){return 'loading'}});d.addEventListener('DOMContentLoaded',function(){delete d.readyState},{capture:true,once:true})})();";
/* appFirstJsGz: what a member's browser loads before the first screen (everything but LAZY). 783 KB on Dec 9 after the
   Predictions page moved to first use; the budget leaves room for about a week of work, then something must move to LAZY.
   Dec 13 2026 (premium v3): the Transfer window moved to LAZY (-17.8 KB), then the Live/Match Centre rebuild, the chart engine,
   search and the formatter brought the first load to 850.2 KB; the budget moved to 860 KB. Next step if it grows: Match Centre
   and share.js on first use (they are only needed after a tap). */
const BUDGET = { landingJsGz: 250 * 1024, appFirstJsGz: 860 * 1024 };

const HTML = read('index.html');
const SCRIPT_RE = /<script src="([^"]+)"><\/script>\n/g, LINK_RE = /<link rel="stylesheet" href="([^"]+)"[^>]*>\n/g;
const scripts = [...HTML.matchAll(SCRIPT_RE)].map(m => m[1]);
const sheets = [...HTML.matchAll(LINK_RE)].map(m => m[1]);
const SOURCES = ['index.html', 'sw.js', 'offline.html', 'tools/build.mjs', ...new Set([...scripts, ...sheets])];

function sourceHashes() { return Object.fromEntries(SOURCES.map(f => [f, sha(read(f)).slice(0, 16)])) }

if (process.argv.includes('--check')) {
  let m = null; try { m = JSON.parse(fs.readFileSync(path.join(DIST, 'manifest.json'), 'utf8')) } catch {}
  const now = sourceHashes(), stale = !m ? ['dist/manifest.json is missing'] : SOURCES.filter(f => m.sources?.[f] !== now[f]);
  if (stale.length) { console.log('dist/ is out of date (' + stale.join(', ') + '). Run: node tools/build.mjs'); process.exit(1) }
  console.log('dist/ is up to date'); process.exit(0);
}

/* ---------- checks: the groups cover the page's scripts, in order ---------- */
const flat = GROUPS.flatMap(g => g[1]);
if (flat.join() !== scripts.join()) {
  const i = flat.findIndex((f, k) => f !== scripts[k]);
  throw new Error(`The bundle list and index.html disagree at position ${i}: bundle has ${flat[i]}, index.html has ${scripts[i]}. Update GROUPS in tools/build.mjs.`);
}
const cssFlat = CSS.flatMap(g => g[1]);
if ([...cssFlat].sort().join() !== [...sheets].sort().join()) throw new Error(`Stylesheets in index.html (${sheets}) don't match CSS in tools/build.mjs (${cssFlat}).`);

/* ---------- a sourcemap for a plain concatenation: each output line points at its file and line ---------- */
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const vlq = n => { let v = n < 0 ? (-n << 1) | 1 : n << 1, s = ''; do { let d = v & 31; v >>>= 5; if (v) d |= 32; s += B64[d] } while (v); return s };
function concat(parts) {   // parts: [{ file, code, pre, post }] -> { code, map }
  let out = '', lines = [], lastSrc = 0, lastLine = 0;
  const sources = parts.map(p => path.join(ROOT, p.file)), contents = parts.map(p => p.code);
  parts.forEach((p, si) => {
    const add = (text, mapLines) => {
      const ls = text.split('\n'); if (ls[ls.length - 1] === '') ls.pop();
      ls.forEach((l, k) => {
        out += l + '\n';
        const srcLine = mapLines ? k : 0;
        lines.push(vlq(0) + vlq(si - lastSrc) + vlq(srcLine - lastLine) + vlq(0));
        lastSrc = si; lastLine = srcLine;
      });
    };
    if (p.pre) add(p.pre, false);
    add(p.code.endsWith('\n') ? p.code : p.code + '\n', true);
    add(p.post || ';\n', false);
  });
  return { code: out, map: { version: 3, sources, sourcesContent: contents, names: [], mappings: lines.join(';') } };
}

/* ---------- what a script declares at its top level ---------- */
function topLevel(file, code) {
  const ast = acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', allowHashBang: true });
  const names = [], fns = [], vars = [];
  let strict = false;
  for (const st of ast.body) {
    if (st.directive === 'use strict') strict = true;
    if (st.type === 'FunctionDeclaration') { names.push(st.id.name); fns.push(st.id.name) }
    else if (st.type === 'ClassDeclaration') names.push(st.id.name);
    else if (st.type === 'VariableDeclaration') for (const d of st.declarations) {
      const ids = []; (function walk(n) { if (!n) return; if (n.type === 'Identifier') ids.push(n.name); else if (n.type === 'ObjectPattern') n.properties.forEach(p => walk(p.value || p.argument)); else if (n.type === 'ArrayPattern') n.elements.forEach(walk); else if (n.type === 'AssignmentPattern') walk(n.left); else if (n.type === 'RestElement') walk(n.argument) })(d.id);
      names.push(...ids); if (st.kind === 'var') vars.push(...ids);
    }
  }
  if (strict) throw new Error(`${file} starts with "use strict": concatenating it would change its mode. Wrap it in a function first.`);
  return { names, hoisted: [...fns, ...vars] };
}

function scriptParts(files, extraTail, extraHead) {
  const info = files.map(f => ({ file: f, code: read(f), ...topLevel(f, read(f)) }));
  // A later file's function and var declarations are hoisted to the start of the bundle, where an earlier file's
  // top-level code could now see them. List any name an earlier file mentions, so a person can check it.
  const notes = [];
  info.forEach((b, j) => b.hoisted.forEach(n => info.slice(0, j).forEach(a => { if (new RegExp(`\\b${n}\\b`).test(a.code)) notes.push(`${a.file} mentions ${n} (declared later, in ${b.file})`) })));
  const parts = info.map(x => x.names.length
    ? { file: x.file, code: x.code }
    : { file: x.file, code: x.code, pre: 'try{\n', post: '\n}catch(e){setTimeout(function(){throw e})};\n' });
  if (extraHead) parts.unshift({ file: 'tools/build.mjs', code: extraHead + '\n' });
  if (extraTail) parts.push({ file: 'tools/build.mjs', code: extraTail + '\n' });
  return { parts, notes, wrapped: info.filter(x => !x.names.length).map(x => x.file) };
}

async function minify(name, ext, src) {
  const tmp = path.join(DIST, `.${name}.src.${ext}`);
  fs.writeFileSync(tmp, src.code + (ext === 'js' ? '//' : '/*') + '# sourceMappingURL=data:application/json;base64,' + Buffer.from(JSON.stringify(src.map)).toString('base64') + (ext === 'css' ? ' */' : '') + '\n');
  const r = await build({ entryPoints: [tmp], outfile: path.join(DIST, `${name}.${ext}`), bundle: false, minify: true, sourcemap: 'external', write: false, legalComments: 'none', logLevel: 'warning', logOverride: { 'duplicate-object-key': 'silent' }, charset: 'utf8', ...(ext === 'js' ? { target: 'es2020' } : { loader: { '.css': 'css' } }) });
  fs.rmSync(tmp);
  const code = r.outputFiles.find(o => o.path.endsWith('.' + ext)).text, map = JSON.parse(r.outputFiles.find(o => o.path.endsWith('.map')).text);
  const hash = sha(code).slice(0, 10), file = `${name}.${hash}.${ext}`;
  map.file = file;
  delete map.sourcesContent;   // the original files are served next to the bundles, so the map only points at them
  map.sources = map.sources.map(s => '/' + path.relative(ROOT, path.resolve(DIST, s)).split(path.sep).join('/'));
  const body = code + (ext === 'js' ? `//# sourceMappingURL=${file}.map\n` : `/*# sourceMappingURL=${file}.map */\n`);
  fs.writeFileSync(path.join(DIST, file), body);
  fs.writeFileSync(path.join(DIST, file + '.map'), JSON.stringify(map));
  const br = zlib.brotliCompressSync(body, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11 } });
  fs.writeFileSync(path.join(DIST, file + '.br'), br);   // server.py sends it to browsers that accept brotli
  return { file, raw: Buffer.byteLength(body), gz: zlib.gzipSync(body, { level: 9 }).length, br: br.length };
}

/* ---------- build ---------- */
fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(DIST);
const out = { js: {}, css: {} }, notes = [], wrapped = [];
for (const [name, files] of [...GROUPS, ['public', PUBLIC]]) {
  const s = scriptParts(files, name === 'boot' ? SKIN_LAST : '', name === 'boot' ? STILL_LOADING : '');
  notes.push(...s.notes); wrapped.push(...s.wrapped.filter(f => name !== 'public'));
  out.js[name] = await minify(name, 'js', concat(s.parts));
}
for (const [name, files] of CSS) out.css[name] = await minify(name, 'css', concat(files.map(f => ({ file: f, code: read(f), post: '\n' }))));

/* ---------- the two pages ---------- */
function page(groups, lazy = []) {
  let h = HTML;
  let firstLink = true;
  h = h.replace(LINK_RE, () => {
    if (!firstLink) return '';
    firstLink = false;
    /* Not render-blocking: the splash in index.html paints at once with its own few lines of CSS, and access.js waits
       for window.flCssReady before it shows anything that needs these. Without scripts the plain links still apply. */
    const base = `/dist/${out.css.base.file}`, skin = `/dist/${out.css.skin.file}`;
    return `<link rel="stylesheet" href="${base}" media="print" onload="this.media='all'" data-fl-css>\n<link rel="stylesheet" href="${skin}" id="flTheme" media="print" onload="this.media='all'" data-fl-css>\n`
      + `<noscript><link rel="stylesheet" href="${base}"><link rel="stylesheet" href="${skin}"></noscript>\n`;
  });
  let firstScript = true;
  h = h.replace(SCRIPT_RE, () => {
    if (!firstScript) return '';
    firstScript = false;
    const later = lazy.length ? `<script>window.FL_LAZY=${JSON.stringify(Object.fromEntries(lazy.map(g => [g, '/dist/' + out.js[g].file])))}</script>\n` : '';
    return later + groups.filter(g => !lazy.includes(g)).map(g => `<script defer src="/dist/${out.js[g].file}"></script>\n`).join('');
  });
  return h.replace('<html lang="en">', '<html lang="en" data-build="' + BUILD + '">');
}
/* The build key names the service worker's cache. It covers the bundles (their names carry their contents) and the files
   served outside them that a release can change on its own: the page, the service worker and the offline page. A
   release that changes only one of those still gets a new sw.js, so a new worker installs and open tabs get "New
   version ready" (tests/test_sw_build_key.py). */
const BUILD = sha(Object.values(out.js).concat(Object.values(out.css)).map(x => x.file).concat(['index.html', 'sw.js', 'offline.html'].map(f => sha(read(f)))).join()).slice(0, 10);
fs.writeFileSync(path.join(DIST, 'index.html'), page(GROUPS.map(g => g[0]), LAZY));
fs.writeFileSync(path.join(DIST, 'landing.html'), page(LANDING));
/* the service worker of this build: its own cache name, and the signed-out files kept at install */
const SW = read('sw.js'), SW_AT = 'const BUILD = null;';
if (SW.split(SW_AT).length !== 2) throw new Error('sw.js: expected one "' + SW_AT + '" line for the build to fill in');
const shell = [...LANDING.map(g => '/dist/' + out.js[g].file), ...CSS.map(c => '/dist/' + out.css[c[0]].file)];
fs.writeFileSync(path.join(DIST, 'sw.js'), SW.replace(SW_AT, `const BUILD = ${JSON.stringify({ build: BUILD, shell })};`));

/* ---------- sizes and the budget ---------- */
const sum = (names, k, kind = 'js') => names.reduce((s, n) => s + out[kind][n][k], 0);
const appNames = GROUPS.map(g => g[0]), cssNames = CSS.map(c => c[0]);
const sizes = {
  landing: { jsRaw: sum(LANDING, 'raw'), jsGz: sum(LANDING, 'gz'), jsBr: sum(LANDING, 'br'), files: LANDING.length },
  app: { jsRaw: sum(appNames, 'raw'), jsGz: sum(appNames, 'gz'), jsBr: sum(appNames, 'br'), files: appNames.length },
  appFirst: (n => ({ jsRaw: sum(n, 'raw'), jsGz: sum(n, 'gz'), jsBr: sum(n, 'br'), files: n.length }))(appNames.filter(g => !LAZY.includes(g))),
  lazy: { jsRaw: sum(LAZY, 'raw'), jsGz: sum(LAZY, 'gz'), jsBr: sum(LAZY, 'br'), files: LAZY.length },
  css: { raw: sum(cssNames, 'raw', 'css'), gz: sum(cssNames, 'gz', 'css'), br: sum(cssNames, 'br', 'css'), files: cssNames.length },
};
const files = [...Object.values(out.js), ...Object.values(out.css)].flatMap(x => [x.file, x.file + '.map']);
fs.writeFileSync(path.join(DIST, 'manifest.json'), JSON.stringify({
  build: BUILD, sources: sourceHashes(), files, brotli: [...Object.values(out.js), ...Object.values(out.css)].map(x => x.file + '.br'), sw: 'sw.js', pages: ['index.html', 'landing.html'],
  js: Object.fromEntries(Object.entries(out.js).map(([k, v]) => [k, v.file])), css: Object.fromEntries(Object.entries(out.css).map(([k, v]) => [k, v.file])),
  landing: [...LANDING.map(g => out.js[g].file), ...cssNames.map(c => out.css[c].file)],
  lazy: LAZY.map(g => out.js[g].file),
  sizes, budget: BUDGET,
}, null, 1) + '\n');

const kb = n => (n / 1024).toFixed(1).padStart(7) + ' KB';
console.log('bundle        raw        gzip      brotli');
for (const [k, v] of Object.entries(out.js)) console.log(`${(k + '.js').padEnd(12)}${kb(v.raw)} ${kb(v.gz)} ${kb(v.br)}`);
for (const [k, v] of Object.entries(out.css)) console.log(`${(k + '.css').padEnd(12)}${kb(v.raw)} ${kb(v.gz)} ${kb(v.br)}`);
console.log(`\nsigned out (landing): JS ${kb(sizes.landing.jsGz)} gzip in ${sizes.landing.files} files (budget ${kb(BUDGET.landingJsGz)})`);
console.log(`signed in (app):      JS ${kb(sizes.app.jsGz)} gzip in ${sizes.app.files} files`);
console.log(`  first load (budget ${kb(BUDGET.appFirstJsGz)}):         JS ${kb(sizes.appFirst.jsGz)} gzip (${kb(sizes.appFirst.jsBr)} brotli) in ${sizes.appFirst.files} files`);
console.log(`  on first use (${LAZY.join(', ')}): JS ${kb(sizes.lazy.jsGz)} gzip (${kb(sizes.lazy.jsBr)} brotli)`);
console.log(`CSS:                     ${kb(sizes.css.gz)} gzip in ${sizes.css.files} files (${kb(sizes.css.raw)} raw)`);
console.log(`wrapped in try/catch: ${wrapped.length} of ${flat.length} files`);
if (notes.length) console.log('\nhoisting to check by hand:\n  ' + notes.join('\n  '));
if (sizes.appFirst.jsGz > BUDGET.appFirstJsGz) { console.error(`\nOVER BUDGET: the app's first load is ${kb(sizes.appFirst.jsGz)} gzip, the budget is ${kb(BUDGET.appFirstJsGz)}. Move a page's scripts to LAZY in tools/build.mjs.`); process.exit(1) }
if (sizes.landing.jsGz > BUDGET.landingJsGz) { console.error(`\nOVER BUDGET: the landing bundle is ${kb(sizes.landing.jsGz)} gzip, the budget is ${kb(BUDGET.landingJsGz)}`); process.exit(1) }
