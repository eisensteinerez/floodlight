/* Floodlight · the Floodlight grade (Dec 13, from Erez's FloodLight-Lab prototype).
   A historical-fit score from 0 to 100 for one line and one side. It describes past games only: it is never a
   probability and never replaces the Model estimate (flRead.estimate).
     score = 50% selected window + 30% full history + 20% last five
   The venue filter applies to all three parts; an opponent filter limits only the selected window. Games the player
   did not play (DNP, v:null) never count, and a value exactly on a whole-number line is a push and is left out.
   Letters: A >= 80 · B >= 65 · C >= 50 · D >= 35 · F below 35. Fewer than five games in any part is flagged small.
   Pure functions plus two HTML helpers (dial, chip); colours come from tokens only. */
(function (root) {
  'use strict';
  const W = [0.5, 0.3, 0.2], SMALL = 5;
  const letter = s => s == null ? '–' : s >= 80 ? 'A' : s >= 65 ? 'B' : s >= 50 ? 'C' : s >= 35 ? 'D' : 'F';
  // token for each band: F red, D amber, C gold, B light green, A green
  const tone = s => s == null ? 'var(--fl-grade-none)' : s >= 80 ? 'var(--fl-grade-a)' : s >= 65 ? 'var(--fl-grade-b)'
    : s >= 50 ? 'var(--fl-grade-c)' : s >= 35 ? 'var(--fl-grade-d)' : 'var(--fl-grade-f)';
  const band = s => s == null ? 'none' : letter(s).toLowerCase();

  // one part: values (numbers or null for DNP), the line and the side -> { hit, n, push, rate }
  function part(values, line, side) {
    let hit = 0, n = 0, push = 0;
    for (const v of values || []) {
      if (v == null || !isFinite(v)) continue;
      if (v === line) { push++; continue }
      n++; if (side === 'under' ? v < line : v > line) hit++;
    }
    return { hit, n, push, rate: n ? hit / n : null };
  }

  // parts: [selected, full, lastFive] as value arrays, or already-made parts. Returns null when nothing was played.
  function score(parts, line, side) {
    const ps = parts.map(p => Array.isArray(p) ? part(p, line, side) : p);
    let sum = 0, wsum = 0;
    ps.forEach((p, i) => { if (p && p.n) { sum += p.rate * 100 * W[i]; wsum += W[i] } });
    if (!wsum) return null;
    const s = Math.round(sum / wsum);   // a missing part re-weights the others instead of counting as zero
    return { score: s, letter: letter(s), tone: tone(s), band: band(s), parts: ps, small: ps.some(p => !p || p.n < SMALL) };
  }

  const esc = x => String(x).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // the tick gauge: 80 ticks over a 223-degree arc, lit up to the score in the band's colour
  function dial(s, { label = 'Floodlight grade' } = {}) {
    const a = j => Math.PI * (1.12 - j * 1.24 / 100), xy = (j, r) => [155 + Math.cos(a(j)) * r, 144 - Math.sin(a(j)) * r].map(v => v.toFixed(1));
    const ticks = Array.from({ length: 80 }, (_, i) => {
      const j = i * 1.25, [x1, y1] = xy(j, 112), [x2, y2] = xy(j, 131);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" style="stroke:${s != null && j < s ? tone(j) : 'var(--fl-grade-track)'}"/>`;
    }).join('');
    const [kx, ky] = s == null ? [0, 0] : xy(s, 102);
    const aria = s == null ? `${label}: not enough games` : `${label} ${letter(s)}, ${s} out of 100`;
    return `<svg class="fl-dial" viewBox="0 0 310 204" role="img" aria-label="${esc(aria)}"><g stroke-width="3.6" stroke-linecap="butt">${ticks}</g>`
      + (s == null ? '' : `<circle class="fl-dial-knob" cx="${kx}" cy="${ky}" r="4"/>`)
      + `<g text-anchor="middle"><text class="fl-dial-letter" x="155" y="89" style="fill:${tone(s)}">${letter(s)}</text>`
      + `<text class="fl-dial-num" x="154" y="148">${s == null ? '–' : s}</text>`
      + `<text class="fl-dial-cap" x="155" y="169">OUT OF 100</text><text class="fl-dial-cap" x="47" y="202">0</text><text class="fl-dial-cap" x="263" y="202">100</text></g></svg>`;
  }

  // compact chip for tables: "B 77" with a left rule in the band colour
  const chip = (g, title) => g == null || g.score == null
    ? '<b class="fl-grade-chip" data-band="none">–</b>'
    : `<b class="fl-grade-chip" data-band="${g.band}"${title ? ` title="${esc(title)}"` : ''}><span>${g.letter}</span> <span class="num">${g.score}</span></b>`;

  const help = () => `<p>The Floodlight grade measures how often the selected side cleared this line in past games. It is not a forecast or a probability. The Model estimate is the forecast.</p>
<p>50% selected window + 30% full history + 20% last five. The venue filter applies to all three; an opponent filter limits only the selected window. Windows overlap, so recent games count more.</p>
<p>A 80 or more · B 65 or more · C 50 or more · D 35 or more · F below 35. Games the player missed are left out, and so is a result exactly on the line. Fewer than five games is marked small sample.</p>`;

  root.flGrade = { W, SMALL, letter, tone, band, part, score, dial, chip, help };
})(typeof window !== 'undefined' ? window : globalThis);
