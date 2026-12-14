/* Floodlight · the app shell: the top bar, the sport chips, the three-dot menu and the bottom bar on phones.
   It adds no navigation logic of its own. Every button carries the data attributes the page already listens for
   (data-sport, data-f, data-act, data-page), so the existing code does the work and this file only draws and tracks state. */
(() => {
  const el = id => document.getElementById(id);
  const { esc } = flCore;
  const P = {
    home: '<path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    live: '<circle cx="12" cy="12" r="2"/><path d="M7.800 16.200a6 6 0 0 1 0-8.400M16.200 7.800a6 6 0 0 1 0 8.400M4.900 19.100a10 10 0 0 1 0-14.200M19.100 4.900a10 10 0 0 1 0 14.200"/>',
    soccer: '<circle cx="12" cy="12" r="9"/><path d="M12 7.500l4 2.900-1.500 4.700h-5L8 10.400zM12 3v4.500M3.600 9.600 8 10.400M20.400 9.600 16 10.400M6.500 19l3-3.900M17.500 19l-3-3.900"/>',
    football: '<path d="M4 20c-1-6 2-13 9-15 3-1 6-1 7-1 0 1 0 4-1 7-2 7-9 10-15 9zM9 15l6-6M10.500 10.500l3 3M12.500 8.500l3 3M8.500 12.500l3 3"/>',
    basketball: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.600 5.600c3 3 3 9.800 0 12.800M18.400 5.600c-3 3-3 9.800 0 12.800"/>',
    baseball: '<circle cx="12" cy="12" r="9"/><path d="M6.500 5c2.500 4 2.500 10 0 14M17.500 5c-2.500 4-2.500 10 0 14"/>',
    hockey: '<path d="M6 3l7 14h5a2 2 0 0 1 0 4h-7L4 4"/><path d="M3 20.500h3.500"/>',
    tennis: '<circle cx="12" cy="12" r="9"/><path d="M5 6c4 2 6 6 5 13M19 18c-4-2-6-6-5-13"/>',
    ufc: '<path d="M8.5 3h7l5.500 5.500v7L15.500 21h-7L3 15.500v-7z"/><path d="M9 9.500h6M9 12h6M9 14.500h4"/>',
    boxing: '<path d="M7 20h8v-4l3-3V8a3 3 0 0 0-3-3h-.5A2.500 2.500 0 0 0 12 3H9a3 3 0 0 0-3 3v2.500A2.500 2.500 0 0 0 4 11v1a3 3 0 0 0 3 3zM7 16h8M10 9h5"/>',
    cfb: '<path d="M4 20c-1-6 2-13 9-15 3-1 6-1 7-1 0 1 0 4-1 7-2 7-9 10-15 9zM9 15l6-6"/>',
    cbb: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18"/>',
    research: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.300-4.300"/>',
    search: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.300-4.300"/>',
    lab: '<path d="M9 3h6M10 3v6.500L4.700 18.300A1.800 1.800 0 0 0 6.200 21h11.600a1.800 1.800 0 0 0 1.500-2.700L14 9.500V3"/><path d="M7.500 15h9"/>',
    pred: '<path d="M3 17l6-6 4 4 8-8M15 7h6v6"/>',
    transfers: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    swap: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
    fav: '<path d="M12 3l2.800 5.700 6.200.9-4.500 4.400 1.100 6.200L12 17.300l-5.600 2.900 1.100-6.200L3 9.600l6.200-.9z"/>',
    profile: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/>',
    members: '<circle cx="9" cy="8" r="4"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><path d="M17 4a4 4 0 0 1 0 8M22 21c0-3-1.600-5-4-5.700"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.500 6.500l4 4"/>',
    gear: '<path d="M12.2 2h-.4a2 2 0 0 0-2 2v.2a2 2 0 0 1-1 1.7l-.4.3a2 2 0 0 1-2 0l-.2-.1a2 2 0 0 0-2.7.7l-.2.4a2 2 0 0 0 .7 2.7l.2.1a2 2 0 0 1 1 1.7v.5a2 2 0 0 1-1 1.7l-.2.1a2 2 0 0 0-.7 2.7l.2.4a2 2 0 0 0 2.7.7l.2-.1a2 2 0 0 1 2 0l.4.3a2 2 0 0 1 1 1.7v.2a2 2 0 0 0 2 2h.4a2 2 0 0 0 2-2v-.2a2 2 0 0 1 1-1.7l.4-.3a2 2 0 0 1 2 0l.2.1a2 2 0 0 0 2.7-.7l.2-.4a2 2 0 0 0-.7-2.7l-.2-.1a2 2 0 0 1-1-1.7v-.5a2 2 0 0 1 1-1.7l.2-.1a2 2 0 0 0 .7-2.7l-.2-.4a2 2 0 0 0-2.7-.7l-.2.1a2 2 0 0 1-2 0l-.4-.3a2 2 0 0 1-1-1.7V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.400 0 2-1 2-2 0-1.700 1-2.500 2.500-2.500H18a3 3 0 0 0 3-3C21 7.600 17 3 12 3z"/><circle cx="7.500" cy="11.500" r="1"/><circle cx="10.500" cy="7.500" r="1"/><circle cx="15" cy="8" r="1"/>',
    book: '<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h11M9 8h6"/>',
    spark: '<path d="M12 3l1.900 5.600L19.500 10.500 13.900 12.400 12 18l-1.900-5.600L4.500 10.500l5.600-1.900z"/><path d="M19 16.500v4M17 18.500h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.600 2.600 0 1 1 3.700 2.300c-.8.400-1.200 1-1.200 1.900"/><path d="M12 17h.01"/>',
    out: '<path d="M10 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h4"/><path d="M15 8l4 4-4 4M19 12H9"/>',
    dots: '<circle cx="5.500" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="18.500" cy="12" r="1.300"/>',
    more: '<circle cx="5.500" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="18.500" cy="12" r="1.300"/>',
    grid: '<path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z"/>',
    menu: '<path d="M4 7h16M4 12h16M4 17h10"/>',
    left: '<path d="M15 6l-6 6 6 6"/>', right: '<path d="M9 6l6 6-6 6"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
    bolt: '<path d="M13 3 5 13h6l-1 8 8-10h-6z"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.500 20h7M10 17h4"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.500v2.500M12 19v2.500M2.500 12H5M19 12h2.500M5.300 5.300l1.800 1.800M16.900 16.900l1.800 1.800M5.300 18.700l1.800-1.800M16.900 7.100l1.800-1.800"/>',
    week: '<rect x="3.500" y="5" width="17" height="15" rx="2"/><path d="M3.500 10h17M8 3v4M16 3v4M8 14h2M12 14h2M16 14h.01"/>',
    install: '<path d="M12 4v11M7.500 10.500 12 15l4.500-4.500"/><path d="M5 19h14"/>',
    check: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>',
    tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8"/>',
    bell: '<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>',
    trophy: '<path d="M8 4h8v5a4 4 0 0 1-8 0z"/><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.500 20h7M10 17h4"/>',
    star: '<path d="M12 3l2.800 5.700 6.200.9-4.500 4.400 1.100 6.200L12 17.300l-5.600 2.900 1.100-6.200L3 9.600l6.200-.9z"/>',
    save: '<path d="M6 4h12v16l-6-4-6 4z"/>', compare: '<path d="M8 4v16M16 4v16M4 8h4M16 16h4M4 14h4M16 10h4"/>',
    ticket: '<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14.500 6v2M14.500 11v2M14.500 16v2"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', up: '<path d="M12 19V5M6 11l6-6 6 6"/>', down: '<path d="M12 5v14M6 13l6 6 6-6"/>', minus: '<path d="M5 12h14"/>',
    ext: '<path d="M14 4h6v6M20 4l-9 9M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    trend: '<path d="M3 17l6-6 4 4 8-8"/>', bars: '<path d="M5 20V10M10 20V4M15 20v-7M20 20v-11"/>', filter: '<path d="M4 6h16M7 12h10M10 18h4"/>', share: '<path d="M12 4v11M7.5 8.500L12 4l4.500 4.500M5 13v6h14v-6"/>', lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', versus: '<path d="M4 6l4 12 4-12M14 8.500c0-1.400 1.200-2.500 3-2.500s3 1 3 2.300c0 3-6 1.700-6 5 0 1.500 1.300 2.700 3.200 2.700 1.800 0 2.800-1 2.800-2.300"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    news: '<path d="M4 21h15a2 2 0 0 0 2-2V5a1 1 0 0 0-1-1H9a1 1 0 0 0-1 1v14a2 2 0 0 1-2 2zm0 0a2 2 0 0 1-2-2v-8h3"/><path d="M11 8h7M11 12h7M11 16h4"/>',
    shield: '<path d="M12 21s7-3.500 7-9.500V5.500L12 3 5 5.500v6c0 6 7 9.500 7 9.500z"/><path d="m9 12 2 2 4-4"/>',
  };
  const ic = (n, s = 20) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || ''}</svg>`;
  // sport chips: [key, label, sport the page knows, league to choose first]
  const CHIPS = [['soccer', 'Soccer', 'soccer'], ['football', 'Football', 'football', 'nfl'], ['basketball', 'Basketball', 'basketball', 'nba'], ['baseball', 'Baseball', 'baseball'], ['hockey', 'Hockey', 'hockey'],
    ['tennis', 'Tennis', 'tennis'], ['ufc', 'UFC', 'ufc'], ['boxing', 'Boxing', 'boxing'], ['cfb', 'College football', 'football', 'fbs'], ['cbb', 'College basketball', 'basketball', 'cbb']];
  const SPORTS = CHIPS.slice(0, 8).map(c => [c[0], c[1]]);
  const store = { get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* storage blocked (private browsing): carry on without it */ } } };
  const root = document.documentElement;
  root.dataset.sport = S.sport || 'soccer';
  const pages = () => window.flPages;

  /* ---------- top bar ---------- */
  const top = document.querySelector('header.top'), topIn = top.querySelector('.top-in'), search = topIn.querySelector('label.search'), syncEl = el('sync');
  topIn.querySelector('.brand')?.remove(); topIn.querySelector('.sport-sw')?.remove();
  const nav = (k, label, attrs, extra = '') => `<button class="tbn" data-k="${k}" ${attrs}>${label}${extra}</button>`;
  topIn.insertAdjacentHTML('afterbegin', `<button class="tb-brand" data-shell="home" aria-label="Floodlight, home"><i class="tb-glyph" aria-hidden="true"></i><b>Floodlight</b></button>
    <nav class="tb-nav" id="tbNav" aria-label="Sections">${nav('home', 'Home', 'data-shell="home"')}${nav('live', 'Live', 'data-shell="live"', '<b class="tb-live num" id="tbLive" hidden></b>')}${nav('lab', 'Lab', 'data-shell="lab"')}${nav('pred', 'Predictions', 'data-shell="pred"')}${nav('parlays', 'Parlays', 'data-shell="parlays"')}</nav>`);
  topIn.insertAdjacentHTML('beforeend', `<button class="tb-ic tb-search" id="tbSearch" aria-label="Search" aria-expanded="false">${ic('search')}</button>
    <button class="tb-members is-signin" id="tbMembers" data-signin>Sign in</button>
    <button class="tb-ic tb-dots" id="flDots" aria-haspopup="menu" aria-expanded="false" aria-controls="flMenu" aria-label="Account menu: sign in, settings and help">${ic('dots', 22)}</button>
    <div class="flmenu" id="flMenu" role="menu" aria-labelledby="flDots" hidden></div>`);
  /* The sport chips sit in their own row under the bar, outside it, so only the bar itself (about 70px) stays at the top
     while scrolling. One header everywhere (v3 fix round, director's decision): the same bar and the same sports row on
     every page, the Lab and Predictions included. Only an open player profile (a full sheet) leaves the row out
     (data-chrome on <html>: full or bare); the bar above never changes shape. Phones hide the row on Live, which
     has its own sport select (rd-shell.css). */
  const row = document.createElement('div'); row.className = 'tb-row2';
  /* v4 (prototype sportbar): bordered pills with no icons, "All" first (every sport: Home and Live), the chosen one
     gold-tinted. Their own class (.tbs) so the pages' filter chips (.fl-chip, .cx) keep their look. */
  row.innerHTML = `<div class="tb-sports" id="tbSports" role="toolbar" aria-label="Sports"><button class="tbs tbs-all" data-k="all" data-shell="live">All</button>${CHIPS.map(([k, l, sp, lg]) => `<button class="tbs" data-k="${k}" data-sport="${sp}"${lg ? ` data-lg="${lg}"` : ''}><span>${l}</span></button>`).join('')}</div>`;
  top.after(row); if (syncEl) row.appendChild(syncEl);
  // the bar stays at the top while scrolling (wide screens); pages that keep something sticky below it read --top-h
  const topH = () => root.style.setProperty('--top-h', (matchMedia('(min-width:821px)').matches ? top.offsetHeight : 0) + 'px');
  new ResizeObserver(topH).observe(top, { box: 'border-box' }); addEventListener('resize', topH); topH();   // border-box: a theme's padding counts too
  let stuckT = 0; addEventListener('scroll', () => { if (stuckT) return; stuckT = requestAnimationFrame(() => { stuckT = 0; top.classList.toggle('stuck', scrollY > 4) }) }, { passive: true });
  /* The magnifier (tablets and phones): opens the search with the cursor in it; a second press closes it and, when it
     was opened on Home, goes back to Home. Whether it was open is read on pointerdown, because a press outside the
     search closes it before the click arrives. */
  let searchWas = false, searchFromHome = false;
  el('tbSearch').addEventListener('pointerdown', () => { searchWas = top.classList.contains('search-open') }, true);
  el('tbSearch').addEventListener('click', () => {
    if (top.classList.contains('search-open') || searchWas) { searchWas = false; top.classList.remove('search-open'); el('tbSearch').setAttribute('aria-expanded', 'false'); document.getElementById('q')?.blur();
      if (searchFromHome && !pages()?.current() && !root.classList.contains('hub-on')) window.flHub?.show?.();   // back to Home, where the search was opened
      searchFromHome = false; return }
    searchFromHome = root.classList.contains('hub-on'); top.classList.add('search-open'); el('tbSearch').setAttribute('aria-expanded', 'true');
    if (window.flSearch?.open && matchMedia('(max-width:1100px)').matches) window.flSearch.open(); else search?.querySelector('input')?.focus() });

  // College football and College basketball are the Football and Basketball pages with the college league chosen first
  document.addEventListener('click', ev => {
    const t = ev.target.closest?.('button[data-sport][data-lg]'); if (!t) return;
    const sp = t.dataset.sport, lg = t.dataset.lg;
    try { if (sp === 'football' && S.fb) { S.fb.lg = lg; S.fb.view = 'games'; store.set('fl.fbLg', lg) } if (sp === 'basketball' && S.bb) { S.bb.lg = lg; S.bb.view = 'games'; store.set('fl.bbLg', lg) } } catch(e) { /* storage blocked (private browsing): carry on without it */ }
  }, true);

  /* ---------- the competitions list stays where the page put it: the first column of a sport page ---------- */
  const rail = el('rail');
  const railLabel = b => (b.querySelector('span:not(.dot)')?.textContent || b.textContent).trim();
  const tidyRail = () => rail?.querySelectorAll('.lg').forEach(b => b.classList.toggle('dup', /^(Predictions|Live now|All matches|Transfer market)$/.test(railLabel(b))));

  /* ---------- three-dot menu ---------- */
  const menu = el('flMenu'), dots = el('flDots');
  const me = () => { try { return S.me } catch (e) { return null } };
  const initials = n => esc(String(n || '?').trim().split(/\s+/).map(w => w[0]).slice(0, 2).join('').toUpperCase());
  const accessLine = u => u.role === 'admin' || u.role === 'owner' ? 'Owner · all services' : u.role === 'pending' || u.status === 'paused' ? 'Paused' : `${u.role === 'manager' ? 'Admin' : 'Member'} · ${u.off && u.off.length ? 'custom access' : 'all services'}`;
  const mi = (icon, label, attrs, extra = '', cls = '') => `<button class="flm-i${cls}" role="menuitem" tabindex="-1" ${attrs}>${ic(icon, 18)}<span>${label}</span>${extra}</button>`;
  // starred themes, one press away. The one in use is left out: it is already named beside Theme
  const favThemes = () => { const T = window.flTheme, cur = T?.get?.(); return (T?.favs?.() || []).filter(id => id !== cur).map(id => { const t = T.list.find(x => x[0] === id); return t ? mi('star', `Switch to ${esc(t[1])}`, `data-theme-use="${id}"`, '', ' flm-fav') : '' }).join('') };
  /* The menu in four labelled groups, each a role="group" named by its heading, with a hairline between them:
     Account (you and your things), Preferences, Help, About. Pages a member opens from here and nowhere else (Your day,
     Your week, Transfers) sit with Account under "Your pages". Staff tools (flAdmin.menu) and Sign out close the list. */
  const grp = (id, title, body) => body ? `<div class="flm-g" role="group" aria-labelledby="flmG-${id}"><div class="flm-h" id="flmG-${id}" aria-hidden="true">${title}</div>${body}</div>` : '';
  const staff = u => !!u && ['admin', 'owner', 'manager'].includes(u.role);
  function drawMenu() {
    const u = me(), theme = window.flTheme?.name?.() || '';
    const head = u ? `<div class="flm-me"><span class="flm-av${u.prefs?.photo ? ' has-pic' : ''}" style="--av:${esc(u.prefs?.color || 'var(--accent-fill)')}">${initials(u.display)}${u.prefs?.photo ? `<img class="av-pic" src="/api/avatar?u=${encodeURIComponent(u.username)}&amp;v=${+u.prefs.photo}" alt="" decoding="async" onerror="this.remove()">` : ''}</span><span><b>${esc(u.display)}</b><small>${accessLine(u)}</small></span></div>`
      : `<div class="flm-auth">${el('tbMembers')?.getClientRects().length ? '' : mi('profile', 'Sign in', 'data-menu="signin"')}${mi('plus', 'Create account', 'data-menu="signup"')}</div>`;   // the bar's own "Sign in" button is the one way in where it shows (phones and narrow tablets hide it)
    menu.innerHTML = head
      + grp('acc', 'Account', (u ? mi('profile', 'My profile', 'data-page="profile"') + mi('edit', 'Edit profile', 'data-menu="edit"') : '')
        + mi('bell', 'Alerts', 'data-page="inbox"') + mi('ticket', 'My parlays', 'data-shell="parlays"') + mi('trophy', 'Private competitions', 'data-page="groups"')
        + (u ? mi('members', 'Invite friends', 'data-page="invite"') : '') + (staff(u) ? mi('members', 'Members', 'data-shell="members"', '', ' flm-narrow') : ''))
      + grp('pages', 'Your pages', mi('sun', 'Your day', 'data-page="today"') + mi('week', 'Your week', 'data-page="recap"') + mi('transfers', 'Transfers', 'data-shell="transfers"'))
      + grp('pref', 'Preferences', mi('gear', 'Settings', 'data-page="settings"')
        + (window.flTheme?.one ? '' : mi('palette', 'Theme', 'data-page="settings" data-arg="theme"', `<em>${esc(theme)}</em>`) + favThemes())
        + (window.flApp?.canInstall?.() ? mi('install', 'Install Floodlight', 'data-install') : ''))
      + grp('help', 'Help', mi('book', 'How to use Floodlight', 'data-page="guide"') + mi('help', 'Help center', 'data-page="help"'))
      + grp('about', 'About', mi('news', 'What’s new', 'data-page="guide" data-arg="new"') + mi('shield', 'Trust and data', 'data-page="status"'))
      + (window.flAdmin?.menu?.(mi) || '')
      + (u ? `<div class="flm-g flm-end">${mi('out', 'Sign out', 'data-act="logout"', '', ' danger')}</div>` : '');
  }
  const items = () => [...menu.querySelectorAll('[role="menuitem"],[role="menuitemcheckbox"]')];
  function openMenu(focusLast) { drawMenu(); menu.hidden = false; dots.setAttribute('aria-expanded', 'true'); const all = items(); (focusLast ? all[all.length - 1] : all[0])?.focus() }
  function closeMenu(back) { if (menu.hidden) return; menu.hidden = true; dots.setAttribute('aria-expanded', 'false'); if (back) dots.focus() }
  /* v4 (prototype header): the three dots are the "more" button. On wide screens they drop the account menu; on phones
     (where the tab bar holds the five sections) they open the More sheet, with the member, every other page and the
     sports, the way the More tab did before. */
  const phoneDots = matchMedia('(max-width:820px)');
  dots.addEventListener('click', () => { if (phoneDots.matches) { closeMenu(); return sheet.hidden ? openSheetUI() : closeSheetUI(true) } menu.hidden ? openMenu() : closeMenu(true) });
  function dotsRole() { const ph = phoneDots.matches, u = me();
    dots.setAttribute('aria-haspopup', ph ? 'dialog' : 'menu'); dots.setAttribute('aria-controls', ph ? 'flSheet' : 'flMenu');
    dots.setAttribute('aria-label', ph ? `More: ${u ? 'your account' : 'sign in'}, settings, help and every page` : u ? `Account menu for ${u.display || u.username}: profile, settings and help` : 'Account menu: sign in, settings and help') }
  phoneDots.addEventListener?.('change', () => { closeMenu(); dotsRole() });
  /* the menu's button is the account: the member's initials once signed in, a person icon before */
  /* Beside it, one quiet text button: "Sign in" for a guest (the brief's account access), "Members" for the owners and
     admins it serves, nothing for a member (the avatar is their way in). Same press as before: data-shell="members"
     opens the Members page for staff and the sign-in form for everyone else. */
  /* v3 (R3): the guest's button carries its own action (data-signin: the sign-in form), so nothing a visitor presses
     here can route to the admin Members page, even before /api/me has answered. It is not a data-shell press, so the
     page behind (Home included) stays where it is while the form is open. */
  /* v4 (prototype header): the outlined account button. A guest: "Sign in". Staff: "Members" (the Members page). A
     member: their initials and "Profile" (My profile), since the three dots beside it no longer carry the initials. */
  function drawMem() { const u = me(), b = el('tbMembers'); if (!b) return; const s = staff(u);
    b.hidden = false; b.classList.toggle('is-signin', !u); b.classList.toggle('is-me', !!u && !s);
    delete b.dataset.shell; delete b.dataset.signin; delete b.dataset.page; b.removeAttribute('aria-label');
    if (s) { b.textContent = 'Members'; b.dataset.shell = 'members' }
    else if (u) { b.innerHTML = `<span class="tb-av" aria-hidden="true">${initials(u.display)}</span><span>Profile</span>`; b.dataset.page = 'profile'; b.setAttribute('aria-label', `Profile, signed in as ${u.display || u.username}`) }
    else { b.textContent = 'Sign in'; b.dataset.signin = '' } }
  document.addEventListener('click', ev => { if (!ev.target.closest?.('[data-signin]')) return; closeMenu();
    try { if (!me()) S.prof.mode = 'login' } catch (e) { flLog('shell', e) } typeof openProfile === 'function' && openProfile() });
  document.addEventListener('fl:me', drawMem);
  function drawAcct() { drawMem(); dotsRole() }
  document.addEventListener('fl:me', drawAcct); drawAcct();
  dots.addEventListener('keydown', ev => { if (phoneDots.matches) return; if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); openMenu(ev.key === 'ArrowUp') } });
  menu.addEventListener('keydown', ev => {
    const all = items(), i = all.indexOf(document.activeElement);
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return closeMenu(true) }
    if (ev.key === 'Tab') return closeMenu();
    const j = ev.key === 'ArrowDown' ? (i + 1) % all.length : ev.key === 'ArrowUp' ? (i - 1 + all.length) % all.length : ev.key === 'Home' ? 0 : ev.key === 'End' ? all.length - 1 : -1;
    if (j >= 0) { ev.preventDefault(); all[j].focus() }
  });
  document.addEventListener('click', ev => {
    if (menu.hidden) return;
    const it = ev.target.closest?.('#flMenu [role="menuitem"],#flMenu [role="menuitemcheckbox"]');
    if (it) { const a = it.dataset.menu; closeMenu();
      if (a === 'profile' || a === 'signin') { typeof openProfile === 'function' && (a === 'signin' && (S.prof.mode = 'login'), openProfile()) }
      if (a === 'signup') { S.prof.mode = 'signup'; typeof openProfile === 'function' && openProfile() }
      if (a === 'edit') { S.prof.edit = true; typeof openProfile === 'function' && openProfile() }
      return }
    if (!ev.target.closest?.('#flMenu,#flDots')) closeMenu();
  });
  document.addEventListener('fl:theme', () => { if (!menu.hidden) drawMenu() });

  /* ---------- Cmd/Ctrl+K: the Lab from anywhere, cursor in its command bar ---------- */
  document.addEventListener('keydown', ev => {
    if (window.flSearch) return;   // search.js owns Cmd/Ctrl+K: it opens the search
    if ((ev.metaKey || ev.ctrlKey) && !ev.altKey && !ev.shiftKey && ev.key.toLowerCase() === 'k') { ev.preventDefault(); ev.stopImmediatePropagation(); closeSheetUI(); openLab(true) }
  }, true);
  function openLab(focus) { if (!pages()?.show('lab')) return document.querySelector('[data-rs="open"]')?.click(); if (focus) setTimeout(() => document.getElementById('labAsk')?.focus(), 60) }
  // the hint in the search box names the shortcut this keyboard has
  if (!/Mac|iPhone|iPad/.test(navigator.userAgentData?.platform || navigator.platform || '')) document.querySelectorAll('.kbd-k').forEach(k => { k.textContent = 'Ctrl K' });

  /* ---------- a logo or small photo that will not load becomes a monogram in a circle, never a broken picture ----------
     Runs after the pages' own fallbacks (fx.js retries the full-size picture, soccer.js and the sport pages try other
     sources): if one of them gave the picture a new address, that try gets its own chance first. */
  const monoText = s => { const w = String(s || '').replace(/[^\p{L}\p{N} ]+/gu, ' ').trim().split(/\s+/).filter(Boolean); return !w.length ? '' : w.length === 1 ? w[0].slice(0, w[0].length <= 3 ? 1 : 2).toUpperCase() : (w[0][0] + w[1][0]).toUpperCase() };
  document.addEventListener('error', ev => {
    const img = ev.target; if (!(img instanceof HTMLImageElement) || img.dataset.nomono != null) return;
    const src = img.getAttribute('src');
    setTimeout(() => {
      if (!img.isConnected || img.getAttribute('src') !== src || (img.complete && img.naturalWidth)) return;
      const r = img.getBoundingClientRect(), size = Math.round(Math.max(r.width, r.height));
      if (!size || size > 72) return;   // hidden pictures stay hidden; big photos have their own fallbacks
      const near = t => t && t.nodeType === 3 ? t.textContent : t?.nodeType === 1 && !t.matches('img,.fl-mono') ? t.textContent : '';
      const name = img.alt || img.dataset.name || img.title || near(img.nextSibling).trim().split(/[\s–-]+/)[0] || near(img.previousSibling).trim().split(/[\s–-]+/).pop();
      const m = document.createElement('span');
      m.className = 'fl-mono ' + img.className; m.textContent = img.dataset.abbr && window.flTeamMark ? window.flTeamMark({ abbr: img.dataset.abbr, name }) : monoText(name);   // a team's own abbreviation first (cards.js flTeamMark)
      m.style.width = m.style.height = size + 'px'; m.style.fontSize = size < 24 ? '0' : Math.max(12, Math.round(size * .4)) + 'px';   // no letters under 12 px: a mark under 24 px keeps its disc, its name is beside it
      if (img.alt) { m.setAttribute('role', 'img'); m.setAttribute('aria-label', img.alt) } else m.setAttribute('aria-hidden', 'true');
      img.replaceWith(m);
    }, 0);
  }, true);

  /* ---------- page transitions: changing sport, day or filter brings the new list in softly ---------- */
  let navT = 0;
  document.addEventListener('click', ev => {
    if (!ev.target.closest?.('[data-sport],[data-iso],[data-days],[data-f],[data-shell="home"],[data-shell="live"],.rail button')) return;
    const main = document.querySelector('.shell'); if (!main) return;
    main.classList.remove('fl-enter'); clearTimeout(navT);
    requestAnimationFrame(() => { main.classList.add('fl-enter'); navT = setTimeout(() => main.classList.remove('fl-enter'), 700) });
  }, true);

  /* ---------- actions the page has no single attribute for ---------- */
  document.addEventListener('click', ev => {
    const t = ev.target.closest('[data-shell]'); if (!t) return;
    const a = t.dataset.shell, soccer = S.sport === 'soccer';
    closeSheetUI();
    if (a === 'profile') return typeof openProfile === 'function' && openProfile();
    if (a === 'members') { const u = me(); if (u && (u.role === 'admin' || u.role === 'owner' || u.role === 'manager') && pages()?.show('members')) return; return typeof openProfile === 'function' && openProfile() }
    if (a === 'lab') return openLab();
    if (a === 'pred') return pages()?.show('predictions');
    if (a === 'transfers') return pages()?.show('transfers');
    if (a === 'parlays') return pages()?.show('parlays');
    if (a === 'home') { if (window.flHub) return window.flHub.show(); if (soccer) { clickAttr('data-f', 'all'); if (typeof goToDate === 'function' && typeof sameDay === 'function' && !sameDay(S.date, new Date())) goToDate(new Date()) } else firstRail(); return scrollTo({ top: 0 }) }
    if (a === 'live') { if (pages()?.show('live')) return; if (soccer) clickAttr('data-f', 'live'); else firstRail(); return scrollTo({ top: 0 }) }
    if (a === 'fav') { if (soccer) clickAttr('data-f', 'fav'); else typeof openProfile === 'function' && openProfile(); return }
    if (a === 'sports') return openSheetUI();
    /* the phone tab bar: Saved is the watchlist's own address (a second press goes back to its top); Props (the Prop
       Board) stays for older links */
    if (a === 'saved') { if (/^#\/lab\/watchlist/.test(location.hash)) return scrollTo({ top: 0 }); location.hash = '#/lab/watchlist'; return }
    if (a === 'props') { if (pages()?.current() === 'lab' && /^#\/lab\/(explorer|props)/.test(location.hash)) return scrollTo({ top: 0 }); location.hash = '#/lab/explorer'; return }   // the Prop Board's own address
    if (a === 'signup') { try { S.prof.mode = 'signup' } catch (e) { flLog('shell', e) } return typeof openProfile === 'function' && openProfile() }
  });
  // run one of the page's own filter clicks without drawing a second button for it
  function clickAttr(attr, v) { const b = document.createElement('button'); b.setAttribute(attr, v); b.setAttribute('data-global', ''); b.hidden = true; document.body.appendChild(b); b.click(); b.remove() }
  function firstRail() { rail?.querySelector('.lg')?.click() }

  /* ---------- bottom bar and the More sheet (phones) ---------- */
  const bar = document.createElement('nav'); bar.id = 'flBar'; bar.className = 'flbar'; bar.setAttribute('aria-label', 'Sections');
  const tab = (k, label, attrs, extra = '') => `<button class="flb" data-k="${k}" ${attrs}><span class="flb-p">${label}${extra}</span></button>`;
  /* Five tabs, the same sections as the top bar (premium brief 13.2): Home, Live, Lab, Saved (the watchlist) and More.
     Live carries the count of live games; More opens the sheet with the member, the rest of the app and the sports.
     Search is the magnifier in the top bar, the way a phone sports app has it. */
  /* v4 (prototype tab bar): the five sections of the top bar, in words, the one in view on a gold pill. Live carries
     its live count, Parlays the legs in the slip. Everything else (the member, the watchlist, Settings, the sports) is
     in the More sheet, opened by the three dots in the top bar. */
  bar.innerHTML = `${tab('home', 'Home', 'data-shell="home"')}${tab('live', 'Live', 'data-shell="live"', '<b class="num" id="flBarLive" hidden></b>')}${tab('lab', 'Lab', 'data-shell="lab"')}${tab('pred', 'Predictions', 'data-shell="pred"')}${tab('parlays', 'Parlays', 'data-shell="parlays"')}`;
  document.body.appendChild(bar);
  /* More: a calm grouped list (premium brief 13.2: the 17 bordered tiles were the heaviest thing on a phone). Research
     first (Parlays, Members for owners and admins, Predictions, the record, Transfers), then the member's own pages,
     then the app, then the sports. Order only: what each opens is unchanged. */
  const MORE = [['Research', [['save', 'Watchlist', 'data-shell="saved"'], ['members', 'Members', 'data-shell="members"', 'members'],
      ['trophy', 'Track record', 'data-page="history"'], ['transfers', 'Transfers', 'data-shell="transfers"']]],
    ['Yours', [['profile', 'My profile', 'data-page="profile"', 'profile'], ['bell', 'Alerts', 'data-page="inbox"', 'inbox'], ['fav', 'Favorites', 'data-shell="fav"'], ['sun', 'Your day', 'data-page="today"'],
      ['week', 'Your week', 'data-page="recap"'], ['members', 'Competitions', 'data-page="groups"']]],
    ['App', [['gear', 'Settings', 'data-page="settings"'], ['book', 'How to use', 'data-page="guide"'], ['help', 'Help center', 'data-page="help"'], ['shield', 'Trust and data', 'data-page="status"']]]];
  const row1 = ([icon, label, attrs, k]) => `<button class="flsheet-i" ${attrs}${k ? ` data-more="${k}"` : ''}>${ic(icon)}<span>${label}</span>${k === 'parlays' || k === 'inbox' ? '<b class="flsheet-n num" hidden></b>' : ''}</button>`;
  const sheet = document.createElement('div'); sheet.id = 'flSheet'; sheet.className = 'flsheet-bg'; sheet.hidden = true;
  sheet.innerHTML = `<div class="flsheet" role="dialog" aria-modal="true" aria-labelledby="flSheetH"><div class="flsheet-hd"><h2 id="flSheetH">More</h2><button type="button" class="flsheet-x" data-sheet-x aria-label="Close">${ic('x', 20)}</button></div>
    <div class="flsheet-me" id="flSheetMe"></div>
    <div id="flSheetMore"><section class="flsheet-grp" id="flSheetOwn" aria-labelledby="flSheetGo" hidden></section>${MORE.map(([h, items], i) => `<section class="flsheet-grp" aria-labelledby="flSheetG${i}"><h3 class="flsheet-gh" id="flSheetG${i}">${h}</h3><div class="flsheet-grid">${items.map(row1).join('')}</div></section>`).join('')}</div>
    <section class="flsheet-grp" aria-labelledby="flSheetGs"><h3 class="flsheet-gh" id="flSheetGs">Sports</h3><div class="flsheet-sports">${CHIPS.map(([k, l, sp, lg]) => `<button class="flsheet-i flsheet-sp" data-k="${k}" data-sport="${sp}"${lg ? ` data-lg="${lg}"` : ''}>${ic(k, 18)}<span>${l}</span></button>`).join('')}</div></section></div>`;
  document.body.appendChild(sheet);
  /* the sheet's first row is the member: who is signed in and the way to their profile, or the two ways in */
  function drawSheetMe() {
    const u = me(), box = el('flSheetMe'); if (!box) return;
    box.innerHTML = u ? `<button class="flsheet-who" data-page="profile"><span class="flm-av${u.prefs?.photo ? ' has-pic' : ''}" style="--av:${esc(u.prefs?.color || 'var(--accent-fill)')}">${initials(u.display)}${u.prefs?.photo ? `<img class="av-pic" src="/api/avatar?u=${encodeURIComponent(u.username)}&amp;v=${+u.prefs.photo}" alt="" decoding="async" onerror="this.remove()">` : ''}</span><span class="flsheet-id"><b>${esc(u.display)}</b><small>${accessLine(u)}</small></span>${ic('right', 18)}</button>
        <div class="flsheet-acts"><button class="flsheet-i" data-page="account">${ic('ticket')}<span>Account and plan</span></button><button class="flsheet-i danger" data-act="logout">${ic('out')}<span>Sign out</span></button></div>`
      : `<div class="flsheet-guest"><b>You're browsing as a guest</b><small>Sign in to keep your picks, parlays and favorites on every device.</small></div>
        <div class="flsheet-acts"><button class="flsheet-i primary" data-shell="profile">${ic('profile')}<span>Sign in</span></button><button class="flsheet-i" data-shell="signup">${ic('plus')}<span>Create account</span></button></div>`;
    const mp = sheet.querySelector('[data-more="profile"]'); if (mp) mp.hidden = !u;   // a guest's profile is the Sign in above it
  }
  /* On a phone the sheet is the account menu (the dots open it), so an owner's Admin mode lives here too: a switch,
     then the owner tools for the screen while it is on, the same items the wide-screen menu lists (admin.js). Members
     never see the group. Nothing owner-only floats over the page. */
  function drawSheetOwn() {
    const box = el('flSheetOwn'), A = window.flAdmin; if (!box) return;
    if (!A?.owner?.()) { box.hidden = true; box.innerHTML = ''; return }
    const on = !!A.on?.(), tools = [];
    A.menu?.((icon, label, attrs) => { tools.push(row1(['edit', label, attrs])); return '' });
    box.hidden = false;
    box.innerHTML = `<h3 class="flsheet-gh" id="flSheetGo">Owner</h3><div class="flsheet-grid"><button class="flsheet-i flsheet-own" role="switch" aria-checked="${on}" data-own="mode">${ic('edit')}<span>Admin mode</span><em aria-hidden="true">${on ? 'On' : 'Off'}</em></button>${tools.join('')}${on && !tools.length ? '<p class="flsheet-note">No owner tools on this screen</p>' : ''}</div>`;
  }
  document.addEventListener('fl:me', () => { if (!sheet.hidden) { drawSheetMe(); drawSheetOwn() } });
  /* The page behind an open sheet stays where it was: no scrolling through the scrim (iOS included, where overflow on
     <html> alone is not enough), and focus stays inside the sheet until it closes, then goes back to More. */
  let lockY = 0, sheetFrom = null;
  const lock = on => { const b = document.body; if (on === root.classList.contains('fl-locked')) return;
    if (on) { lockY = scrollY; root.classList.add('fl-locked'); b.style.top = `-${lockY}px` } else { root.classList.remove('fl-locked'); b.style.top = ''; scrollTo({ top: lockY, behavior: 'instant' }) } };
  function openSheetUI() { drawSheetMe(); drawSheetOwn(); sheetFrom = document.activeElement; sheet.hidden = false; lock(true);
    (sheet.querySelector('.flsheet-who,.flsheet-acts .flsheet-i') || sheet.querySelector('.flsheet-x'))?.focus({ preventScroll: true }); sync() }
  function closeSheetUI(back) { if (sheet.hidden) return; sheet.hidden = true; lock(false); if (back && sheetFrom?.isConnected) sheetFrom.focus({ preventScroll: true }); sheetFrom = null; sync() }
  sheet.addEventListener('click', ev => { if (ev.target === sheet || ev.target.closest('[data-sheet-x]')) return closeSheetUI(true);
    // the Admin mode switch flips in place (admin.js handles the press) and the sheet stays open on it
    if (ev.target.closest('[data-own="mode"]')) return setTimeout(() => { drawSheetOwn(); el('flSheetOwn')?.querySelector('[data-own="mode"]')?.focus({ preventScroll: true }) }, 0);
    if (ev.target.closest('.flsheet-i,.flsheet-who')) setTimeout(() => closeSheetUI(), 0) });
  /* Tab and Shift+Tab stay inside; the arrow keys (and Home, End) walk the sheet's items one by one, the way they walk
     the account menu on a wide screen */
  sheet.addEventListener('keydown', ev => { if (!/^(Tab|ArrowDown|ArrowUp|Home|End)$/.test(ev.key)) return; const f = [...sheet.querySelectorAll('button:not([hidden]):not([disabled])')].filter(b => b.getClientRects().length); if (!f.length) return;
    const i = f.indexOf(document.activeElement);
    if (ev.key !== 'Tab') { ev.preventDefault(); const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? f.length - 1 : ev.key === 'ArrowDown' ? (i + 1) % f.length : (i - 1 + f.length) % f.length; f[j].focus(); f[j].scrollIntoView?.({ block: 'nearest' }); return }
    if (ev.shiftKey && i <= 0) { ev.preventDefault(); f[f.length - 1].focus() } else if (!ev.shiftKey && i === f.length - 1) { ev.preventDefault(); f[0].focus() } });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && !sheet.hidden) closeSheetUI(true) });
  addEventListener('hashchange', () => closeSheetUI());

  /* ---------- keep the highlight on what is showing ---------- */
  /* the section each page belongs to: Track record and Injuries sit under Predictions, the Lab's boards under the Lab, and
     every page reached from the account menu (Settings, Plans, Account, Alerts, Your day and week, Transfers, Help…)
     under the account button */
  const PAGE_KEY = { lab: 'lab', board: 'lab', boards: 'lab', predictions: 'pred', history: 'pred', injuries: 'pred', live: 'live', members: 'members', parlays: 'parlays' };
  const ACCOUNT = new Set(['account', 'settings', 'pricing', 'profile', 'inbox', 'groups', 'invite', 'today', 'recap', 'guide', 'help', 'status', 'legal', 'owner', 'transfers', 'auth']);
  function chipKey() { try { if (S.sport === 'football' && S.fb?.lg === 'fbs') return 'cfb'; if (S.sport === 'basketball' && S.bb?.lg === 'cbb') return 'cbb' } catch (e) { flLog('shell', e) } return S.sport || 'soccer' }
  function current() {
    const pg = pages()?.current(); if (pg) return PAGE_KEY[pg] || (ACCOUNT.has(pg) ? 'account' : pg);
    if (root.classList.contains('hub-on')) return 'home';
    if (S.sport === 'soccer' && !S.scope && S.page !== 'transfers') { if (S.filter === 'live') return 'live'; if (S.filter === 'fav') return 'fav' }
    return chipKey();
  }
  let hubLive = 0; document.addEventListener('fl:hub', e => { hubLive = e.detail.live; sync() });
  function liveCount() {
    if (hubLive) return hubLive;
    if (S.sport === 'soccer') return [...S.events.values()].filter(e => e.state === 'in').length;
    return [...(rail?.querySelectorAll('.lg:not(.dup) b.live') || [])].reduce((n, b) => n + (+b.textContent || 0), 0);
  }
  const mark = (list, on) => list.forEach(b => { const hit = b === on; b.classList.toggle('on', hit); if (hit) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current') });
  function sync() {
    if (root.dataset.sport !== S.sport) root.dataset.sport = S.sport;
    tidyRail();
    const k = current(), n = liveCount(), onSport = !pages()?.current() && !root.classList.contains('hub-on');
    root.classList.toggle('sport-on', onSport);
    const pg = pages()?.current(), v = (() => { try { return S.stack?.[S.stack.length - 1] } catch (e) { return null } })();
    // a player profile counts only while it is on screen: one left behind Home or a page must not keep the sports row away
    const shEl = document.getElementById('sheet');
    const profile = !!v && /player$/.test(v.type || '') && !!shEl?.classList.contains('open') && shEl.getClientRects().length > 0 && !root.classList.contains('hub-on');
    // one header everywhere (premium v3, F3-2): the sports row shows on every page, the Lab and Predictions included;
    // only an open player profile (a full sheet) leaves it out, and phones hide it on Live (themes.css)
    const chrome = profile ? 'bare' : 'full';
    if (root.dataset.chrome !== chrome) root.dataset.chrome = chrome;
    mark([...el('tbNav').querySelectorAll('.tbn')], el('tbNav').querySelector(`.tbn[data-k="${k}"]`));
    // the account pages (Settings, Plans, Account, Alerts, the guide…) light the account button, the way a section lights its link
    dots.classList.toggle('is-here', k === 'account');
    const chip = onSport ? el('tbSports').querySelector(`.tbs[data-k="${chipKey()}"]`) : k === 'home' || k === 'live' ? el('tbSports').querySelector('.tbs[data-k="all"]') : null;   // "All": Home and Live, every sport
    mark([...el('tbSports').querySelectorAll('.tbs')], chip);
    el('tbMembers').classList.toggle('on', k === 'members');
    const lv = el('tbLive'); lv.hidden = !n; lv.textContent = n; lv.setAttribute('aria-label', `${n} live`);
    // the tab that is lit: More while its sheet is open, then Home, Saved for the watchlist, Lab for the rest of the Lab,
    // Live for Live, a sport or a match, and More for every other page (they are all reached from its sheet)
    el('tbSearch').setAttribute('aria-expanded', top.classList.contains('search-open'));
    const which = k === 'home' ? 'home' : k === 'lab' ? 'lab' : onSport || k === 'live' ? 'live' : k === 'pred' ? 'pred' : k === 'parlays' ? 'parlays' : '';
    mark([...bar.querySelectorAll('.flb')], which ? bar.querySelector(`.flb[data-k="${which}"]`) : null);
    if (phoneDots.matches) dots.setAttribute('aria-expanded', !sheet.hidden);
    const lb = bar.querySelector('.flb[data-k="live"]'), bl = el('flBarLive'); bl.hidden = !n; bl.textContent = n; lb.setAttribute('aria-label', n ? `Live, ${n} live now` : 'Live');
    moreMarks(); placeWarn();
    sheet.querySelectorAll('[data-sport]').forEach(b => b.classList.toggle('on', onSport && b.dataset.k === chipKey()));
    document.dispatchEvent(new CustomEvent('fl:shell', { detail: { view: k, live: n } }));
  }
  /* The header's "Some data delayed" notice (states.js puts it beside the clock in the sports row). Where that row is
     not shown (phones, where the row is a scrolling strip it would crowd, and the pages without the row: the Lab,
     Predictions, every other page) it moves into the top bar beside the bell, compact; it goes back on a wide Home,
     Live or sport page. The button and its panel are states.js's own; only its place changes. */
  const phoneQ = matchMedia('(max-width:820px)');
  function placeWarn() {
    const w = el('syncWarn'); if (!w) return;
    const inTop = phoneQ.matches || root.dataset.chrome !== 'full';
    if (inTop && w.parentElement !== topIn) { (el('tbBell') || el('tbSearch')).before(w); w.classList.add('is-top') }
    else if (!inTop && w.parentElement === topIn) { (el('sync') ? el('sync').before(w) : row.appendChild(w)); w.classList.remove('is-top') }
  }
  phoneQ.addEventListener?.('change', placeWarn);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(placeWarn, 0)); else setTimeout(placeWarn, 0);
  /* More's marks: the parlay slip's legs as a count on Parlays and on More, an unread alert as a dot on More; the
     Members item only for owners and admins */
  document.addEventListener('fl:slip', () => moreMarks()); document.addEventListener('fl:inbox', () => moreMarks()); document.addEventListener('fl:me', () => moreMarks());
  function moreMarks() {
    const legs = (() => { try { return window.flParlays?.state?.draft?.legs?.length || 0 } catch (e) { return 0 } })(), unread = (() => { try { return window.flInbox?.unread?.() || 0 } catch (e) { return 0 } })();
    const pn = sheet.querySelector('[data-more="parlays"] .flsheet-n'); if (pn) { pn.hidden = !legs; pn.textContent = legs || ''; pn.setAttribute('aria-label', `${legs} in your slip`) }
    const mem = sheet.querySelector('[data-more="members"]'); if (mem) mem.hidden = (() => { try { return S.me?.role !== 'admin' } catch (e) { return true } })();
    const ib = sheet.querySelector('[data-more="inbox"] .flsheet-n'); if (ib) { ib.hidden = !unread; ib.textContent = unread || ''; ib.setAttribute('aria-label', `${unread} unread`) }
    // the slip's legs ride on the Parlays tab
    const mb = bar.querySelector('.flb[data-k="parlays"]'); if (!mb) return;
    let tag = mb.querySelector('.flb-mark'); if (!tag) { tag = document.createElement('i'); tag.className = 'flb-mark num'; (mb.querySelector('.flb-p') || mb).appendChild(tag) }
    tag.hidden = !legs; tag.textContent = legs || '';
    mb.setAttribute('aria-label', `Parlays${legs ? `, ${legs} in your slip` : ''}`);
  }
  /* The bar steps out of the way while you scroll down and comes back when you scroll up. Never while the More sheet,
     a text field or the keyboard is in use, and not at all with reduced motion. */
  { let lastY = scrollY, acc = 0; const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches || root.dataset.motion === 'reduce';
    const typing = () => { const a = document.activeElement; return !!a && (a.matches?.('input:not([type="checkbox"]):not([type="radio"]):not([type="button"]),textarea,select,[contenteditable="true"]')) };
    addEventListener('scroll', () => { const y = scrollY, d = y - lastY; lastY = y;
      if (still() || !sheet.hidden || typing() || y < 80) { acc = 0; root.classList.remove('bar-hide'); return }
      acc = Math.sign(d) === Math.sign(acc) ? acc + d : d;
      if (acc > 24) root.classList.add('bar-hide'); else if (acc < -12) root.classList.remove('bar-hide') }, { passive: true });
    document.addEventListener('focusin', () => { if (typing()) root.classList.remove('bar-hide') }) }
  /* Rows of chips that scroll sideways: a fade on the side with more to see, snap to the chips, and the chosen chip
     brought into view (sideways only, the page never jumps). */
  const ROWS = '.tb-sports,.hm-strip-l,.fld-scroll,.quick,.chips,.cx-row.scroll,.hm-days,.tabs,.kit-tabs,.hm-uptabs,.ufc-years,.lt-fc,.hm-cmd';
  function edges(row) { const l = row.scrollLeft > 2, r = row.scrollLeft + row.clientWidth < row.scrollWidth - 2; row.classList.toggle('more-l', l); row.classList.toggle('more-r', r) }
  function wire(row) { if (row.dataset.edges) return; row.dataset.edges = '1'; row.addEventListener('scroll', () => { edges(row); row._sw = row.scrollWidth + 'x' + row.clientWidth }, { passive: true }) }   // the reader is scrolling: a width change noticed now must not pull the row back to the chosen chip
  /* A table too wide for its box scrolls inside it; keyboard users reach it with Tab and scroll it with the arrow keys,
     and a screen reader hears what it is. Only while it actually overflows. */
  function tableScroll(w, known) { const over = known ?? w.scrollWidth > w.clientWidth + 1;
    if (over && !w.dataset.sc) { w.dataset.sc = '1'; w.tabIndex = 0; w.setAttribute('role', 'region'); w.setAttribute('aria-label', `${(w.querySelector('caption')?.textContent || w.querySelector('th')?.textContent || 'Table').trim().replace(/\s+/g, ' ').slice(0, 80)}, scrolls sideways`) }
    else if (!over && w.dataset.sc) { delete w.dataset.sc; w.removeAttribute('tabindex'); w.removeAttribute('role'); w.removeAttribute('aria-label') } }
  /* Only the rows and tables a change touched are looked at again (the whole page on load, a resize or fonts arriving).
     Looking at every row on every change cost a phone a quarter of a second of layout while a page drew (Lighthouse, Dec 9). */
  let rowT = 0, rowAll = true; const rowHit = new Set();
  const near = (n, sel, into) => { if (!n?.isConnected || n.nodeType !== 1) return; const c = n.closest(sel); if (c) into.add(c); n.querySelectorAll(sel).forEach(x => into.add(x)) };
  const rows = () => { rowT = 0; const scope = rowAll ? [document.body] : [...rowHit]; rowAll = false; rowHit.clear();
    const rs = new Set(), ws = new Set(); for (const n of scope) { near(n, ROWS, rs); near(n, '.tbx-wrap', ws) }
    /* measured first, changed after: reading a row's width right after changing the one before made the browser lay the
       page out again for every row (0.2 s on a slow phone while a page drew; Lighthouse, mobile pass msg-21) */
    const live = [...rs].filter(r => r.offsetParent), tabs = [...ws].filter(w => w.offsetParent);
    const m = live.map(r => { const sw = r.scrollWidth, cw = r.clientWidth; let sl = r.scrollLeft, move = false;
      const on = r.querySelector('.on,[aria-current="page"],[aria-checked="true"],[aria-pressed="true"],[aria-selected="true"]'), key = sw + 'x' + cw;
      if (on && !(on === r._on && key === r._sw)) { r._on = on; r._sw = key;
        if (sw > cw) { const a = on.getBoundingClientRect(), b = r.getBoundingClientRect(); if (a.left < b.left + 40 || a.right > b.right - 40) { sl = Math.max(0, Math.min(sw - cw, sl + (a.left + a.width / 2) - (b.left + b.width / 2))); move = true } } }
      return { r, sl, move, l: sl > 2, rt: sl + cw < sw - 2 } });
    const over = tabs.map(w => w.scrollWidth > w.clientWidth + 1);
    m.forEach(x => { wire(x.r); if (x.move) x.r.scrollLeft = x.sl; x.r.classList.toggle('more-l', x.l); x.r.classList.toggle('more-r', x.rt) });
    tabs.forEach((w, i) => tableScroll(w, over[i])); labMore() };
  /* Phones: the Lab's ten tabs never fit, so the strip ends in a "More" button that lists them all (mobile.css shows it
     under 820 px). labpage.js redraws the strip on every Lab page, so the button is put back whenever it is missing. */
  function labMore() { const nav = document.getElementById('labNav'); if (!nav || !nav.firstElementChild || nav.querySelector('.lab-more')) return;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'lab-more'; b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-controls', 'labMorePop');
    b.innerHTML = `<span>More</span><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
    const pop = document.createElement('div'); pop.className = 'lab-more-pop'; pop.id = 'labMorePop'; pop.hidden = true; pop.setAttribute('role', 'group'); pop.setAttribute('aria-label', 'All Lab pages');
    const shut = back => { if (pop.hidden) return; pop.hidden = true; b.setAttribute('aria-expanded', 'false'); if (back) b.focus() };
    b.addEventListener('click', () => { if (!pop.hidden) return shut();
      pop.innerHTML = [...nav.querySelectorAll('ul a')].map(a => `<a href="${a.getAttribute('href')}"${a.hasAttribute('aria-current') ? ' aria-current="page"' : ''}>${a.textContent}</a>`).join('');
      pop.hidden = false; b.setAttribute('aria-expanded', 'true') });
    pop.addEventListener('click', e => { if (e.target.closest('a')) shut() });
    nav.addEventListener('keydown', e => { if (e.key === 'Escape' && !pop.hidden) { e.stopPropagation(); shut(true) } });
    document.addEventListener('pointerdown', e => { if (!pop.hidden && pop.isConnected && !nav.contains(e.target)) shut() });
    nav.append(b, pop) }
  const rowsAll = () => { rowAll = true; rows() };
  new MutationObserver(recs => { if (!rowAll) for (const m of recs) { rowHit.add(m.target); for (const a of m.addedNodes) if (a.nodeType === 1) rowHit.add(a) } if (!rowT) rowT = requestAnimationFrame(rows) }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'aria-checked', 'aria-pressed', 'aria-selected'] }); addEventListener('resize', rowsAll); rows(); document.fonts?.ready?.then(() => requestAnimationFrame(rowsAll));
  // the page redraws through render(); follow it, and anything else that changes what is showing
  if (typeof window.render === 'function') { const r = window.render; window.render = function () { const out = r.apply(this, arguments); queueMicrotask(sync); return out } }
  document.addEventListener('click', () => setTimeout(sync, 0));
  document.addEventListener('fl:me', () => { if (!menu.hidden) drawMenu() });
  if (rail) new MutationObserver(() => { tidyRail(); queueMicrotask(sync) }).observe(rail, { childList: true });
  { const sh = document.getElementById('sheet'); if (sh) new MutationObserver(() => queueMicrotask(sync)).observe(sh, { attributes: true, attributeFilter: ['class'] }) }
  new MutationObserver(() => queueMicrotask(sync)).observe(top, { attributes: true, attributeFilter: ['class'] });   // the search opening or closing lights or dims its tab
  addEventListener('resize', sync);
  sync();
  /* Drawn icons are decoration: an <svg> with no role, label or <title> is hidden from screen readers, so a reader never
     hears "image" or a blank name between a control's words. Charts that mean something carry role="img" and a label. */
  const quiet = rootEl => { for (const s of (rootEl.querySelectorAll ? rootEl.querySelectorAll('svg:not([aria-hidden]):not([role]):not([aria-label])') : [])) if (!s.querySelector('title')) s.setAttribute('aria-hidden', 'true') };
  // only what was added since the last frame is looked at
  let qT = 0; const qNew = new Set(); new MutationObserver(recs => { for (const m of recs) for (const a of m.addedNodes) if (a.nodeType === 1) qNew.add(a); if (qT || !qNew.size) return; qT = requestAnimationFrame(() => { qT = 0; const ns = [...qNew]; qNew.clear(); for (const n of ns) if (n.isConnected) { if (n.matches('svg:not([aria-hidden]):not([role]):not([aria-label])') && !n.querySelector('title')) n.setAttribute('aria-hidden', 'true'); quiet(n) } }) }).observe(document.body, { childList: true, subtree: true });
  quiet(document.body);
  /* A new screen (a link, Back or Forward, or a typed address): once it has drawn, focus moves to its heading and a
     polite line names it, so a screen reader hears where it landed and Tab starts from the top of the new content.
     Left alone when the screen has already put focus inside itself (the Lab's search box), or a dialog is open. */
  { const say = document.createElement('div'); say.className = 'sr-only'; say.id = 'routeSay'; say.setAttribute('role', 'status'); say.setAttribute('aria-live', 'polite'); document.body.append(say);
    let was = location.hash, t = 0;
    const heading = () => { const scope = document.querySelector('.flpage:not([hidden])') || document.querySelector('main.shell'); if (!scope) return null;
      for (const sel of ['h1', '.pg-title', 'h2']) { const h = [...scope.querySelectorAll(sel)].find(x => x.offsetParent && !x.closest('[hidden],[aria-hidden="true"],.sr-only')); if (h) return h } return null };
    const settle = () => { const a = document.activeElement, main = document.querySelector('main.shell');
      if ([...document.querySelectorAll('[role="dialog"]:not([hidden]), dialog[open]')].some(d => d.offsetParent || d.getClientRects().length)) return;
      const kept = a && a !== document.body && main?.contains(a) && !a.closest('body [data-page],.tb-sports,.flmenu');
      // 'body [data-page]': <html> carries data-page too (the page name), and matching it would never keep any focus
      if (!kept) { const h = heading(); if (h) { if (!h.hasAttribute('tabindex')) { h.setAttribute('tabindex', '-1'); h.dataset.routeFocus = '' } h.focus({ preventScroll: true }) } }
      const name = document.title.replace(/\s*·\s*Floodlight$/, '').trim() || 'Home'; say.textContent = ''; setTimeout(() => { say.textContent = `${name} page` }, 40) };
    const moved = () => { if (location.hash === was) return; was = location.hash; if (/^#\/(go|join|match)\//.test(was)) return; clearTimeout(t); t = setTimeout(settle, 300) };
    addEventListener('hashchange', moved); addEventListener('popstate', moved); document.addEventListener('fl:page', moved) }
  /* Rows of buttons marked as a toolbar, and the day strip: the arrow keys (and Home, End) move along the row. Tab
     still reaches each button too. A row with its own arrow handling (the date pages, tabs) is left to it. */
  document.addEventListener('keydown', ev => {
    if (ev.defaultPrevented || ev.altKey || ev.ctrlKey || ev.metaKey || !/^(ArrowLeft|ArrowRight|Home|End)$/.test(ev.key)) return;
    const row = ev.target.closest?.('[role="toolbar"], .fld-track'); if (!row || ev.target.matches('input,select,textarea')) return;
    const bs = [...row.querySelectorAll('button:not([disabled])')].filter(b => b.offsetParent), i = bs.indexOf(ev.target); if (i < 0) return;
    const j = ev.key === 'Home' ? 0 : ev.key === 'End' ? bs.length - 1 : Math.max(0, Math.min(bs.length - 1, i + (ev.key === 'ArrowRight' ? 1 : -1)));
    ev.preventDefault(); bs[j].focus(); bs[j].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });
  /* ---------- toasts (premium brief 17.3): one call for every page ----------
     flToast('Removed from your watchlist', { action: { label: 'Undo', run: () => watch.toggle(it) } })
     options: action { label, run() | href }, kind 'good' | 'bad' (a coloured dot), key (what counts as "the same"),
     ms (how long; 4 s, 6 s with an action). The same key is never shown twice within 4 s, so a background refresh
     cannot repeat a note; at most two show at once (soccer.js trims the oldest). Hovering or focusing one holds it.
     The host (#toasts) is a polite live region; rd-base.css places it bottom right, above the tab bar on phones. */
  const toastSeen = new Map();
  function flToast(text, o = {}) {
    const host = el('toasts'); if (!host || !text) return null;
    const key = String(o.key || text), now = Date.now(); if (toastSeen.get(key) > now - 4000) return null; toastSeen.set(key, now);
    host.querySelectorAll('.toast[data-key]').forEach(x => { if (x.dataset.key === key) x.remove() });
    const d = document.createElement('div'); d.className = 'toast' + (o.kind ? ' is-' + o.kind : ''); d.dataset.key = key;
    const act = o.action ? (o.action.href ? `<a class="toast-act" href="${esc(o.action.href)}">${esc(o.action.label)}</a>` : `<button type="button" class="toast-act">${esc(o.action.label)}</button>`) : '';
    d.innerHTML = `<span>${esc(text)}</span>${act}<button type="button" class="toast-x" aria-label="Dismiss"></button>`;
    const kill = () => { if (!d.isConnected) return; d.classList.add('out'); setTimeout(() => d.remove(), 200) };
    d.querySelector('.toast-x').addEventListener('click', kill);
    d.querySelector('.toast-act')?.addEventListener('click', ev => { if (o.action.run) { ev.preventDefault(); o.action.run() } kill() });
    host.appendChild(d);
    let t = setTimeout(kill, o.ms || (o.action ? 6000 : 4000));
    d.addEventListener('pointerenter', () => clearTimeout(t)); d.addEventListener('focusin', () => clearTimeout(t));
    d.addEventListener('pointerleave', () => { clearTimeout(t); t = setTimeout(kill, 2500) });
    return { close: kill };
  }
  window.flToast = flToast;

  /* ---------- floating menus (premium brief 17.2): flPop.bind(trigger, pop, opts) ----------
     Aligns the pop to its trigger (opts.align 'start' | 'end', opts.match: at least the trigger's width), keeps it
     inside the viewport (opens upward when there is more room above, shortens and scrolls when neither fits), opens
     on click or Arrow Down/Up, moves with the arrow keys, Home and End, closes on Escape (focus back to the trigger),
     Tab, a pick, or a press outside. The pop gets .fl-pop (rd-base.css: elevated surface, 150 ms opacity and rise).
     opts.portal moves it to <body> so no scrolling or clipped container can cut it off or hide it behind a chart. */
  const flPop = (() => {
    function place(pop, trig, o = {}) {
      const r = trig.getBoundingClientRect(), gap = o.gap ?? 6, vw = document.documentElement.clientWidth, vh = innerHeight;
      Object.assign(pop.style, { position: 'fixed', left: '0px', top: '0px', maxHeight: '', minWidth: o.match ? Math.round(r.width) + 'px' : '' });
      const pw = pop.offsetWidth, ph = pop.offsetHeight, below = vh - r.bottom - gap - 8, above = r.top - gap - 8, up = ph > below && above > below;
      const left = Math.max(8, Math.min(o.align === 'end' ? r.right - pw : r.left, vw - pw - 8));
      let top = up ? r.top - gap - ph : r.bottom + gap;
      if (!up && ph > below) pop.style.maxHeight = Math.max(120, below) + 'px';
      if (up && ph > above) { pop.style.maxHeight = Math.max(120, above) + 'px'; top = 8 }
      pop.style.left = Math.round(left) + 'px'; pop.style.top = Math.round(Math.max(8, top)) + 'px'; pop.classList.toggle('is-up', up);
    }
    function bind(trig, pop, o = {}) {
      if (o.portal) document.body.appendChild(pop);
      pop.classList.add('fl-pop'); pop.hidden = true; trig.setAttribute('aria-expanded', 'false'); if (!trig.hasAttribute('aria-haspopup')) trig.setAttribute('aria-haspopup', 'true'); if (pop.id) trig.setAttribute('aria-controls', pop.id);
      const items = () => [...pop.querySelectorAll('[role^="menuitem"],[role="option"],button:not([disabled]),a[href],input')].filter(x => x.getClientRects().length);
      const re = () => { if (!pop.hidden) place(pop, trig, o) };
      function open(which) { pop.hidden = false; trig.setAttribute('aria-expanded', 'true'); place(pop, trig, o);
        const all = items(), sel = pop.querySelector('[aria-checked="true"],[aria-selected="true"]'); (which === 'last' ? all[all.length - 1] : sel || all[0])?.focus({ preventScroll: true });
        addEventListener('resize', re); addEventListener('scroll', re, { passive: true, capture: true }); o.onOpen?.() }
      function close(back) { if (pop.hidden) return; pop.hidden = true; trig.setAttribute('aria-expanded', 'false');
        removeEventListener('resize', re); removeEventListener('scroll', re, { capture: true }); if (back) trig.focus({ preventScroll: true }); o.onClose?.() }
      trig.addEventListener('click', () => pop.hidden ? open() : close(true));
      trig.addEventListener('keydown', ev => { if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); open(ev.key === 'ArrowUp' ? 'last' : null) } });
      pop.addEventListener('keydown', ev => { const all = items(), i = all.indexOf(document.activeElement);
        if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); return close(true) }
        if (ev.key === 'Tab') return close();
        if (document.activeElement?.matches('input') && !/^Arrow(Up|Down)$/.test(ev.key)) return;
        const j = ev.key === 'ArrowDown' ? (i + 1) % all.length : ev.key === 'ArrowUp' ? (i - 1 + all.length) % all.length : ev.key === 'Home' ? 0 : ev.key === 'End' ? all.length - 1 : -1;
        if (j >= 0) { ev.preventDefault(); all[j].focus() } });
      pop.addEventListener('click', ev => { if (o.keepOpen) return; if (ev.target.closest('[role^="menuitem"],[role="option"],a[href],button')) setTimeout(() => close(true), 0) });
      document.addEventListener('pointerdown', ev => { if (!pop.hidden && !pop.contains(ev.target) && !trig.contains(ev.target)) close() }, true);
      return { open, close, place: re };
    }
    return { place, bind };
  })();
  window.flPop = flPop;

  window.flShell = { sync, ic, SPORTS, CHIPS, current, liveCount, closeMenu, lock, toast: flToast, pop: flPop };
})();

/* Phone sheets close on a downward swipe (mobile pass, msg-19). The drag starts on the sheet's header, or anywhere
   in the sheet while it is scrolled to its top; a sideways drag (a chip row, a table) is left alone. Past 96px, or
   on a quick flick, the sheet's own Close button is pressed, so the page that owns the sheet closes it its own way. */
(function sheetSwipe() {
  const SEL = '.pb-insp.is-sheet'; let s = null;
  const end = (el, shut) => { el.classList.remove('is-drag'); el.classList.add('is-settle'); el.style.transform = shut ? 'translateY(100%)' : '';
    setTimeout(() => { el.classList.remove('is-settle'); el.style.transform = ''; if (shut) el.querySelector('[data-pb="closesheet"],[data-close]')?.click() }, shut ? 180 : 200) };
  addEventListener('touchstart', ev => { const el = ev.target.closest?.(SEL); s = null; if (!el || ev.touches.length !== 1) return;
    const head = !!ev.target.closest('.pb-ih'); if (!head && el.scrollTop > 0) return; if (ev.target.closest('button,a,input,select') && !head) return;
    const t = ev.touches[0]; s = { el, x: t.clientX, y: t.clientY, t: Date.now(), on: false, dy: 0 } }, { passive: true });
  addEventListener('touchmove', ev => { if (!s) return; const t = ev.touches[0], dx = t.clientX - s.x, dy = t.clientY - s.y;
    if (!s.on) { if (Math.abs(dx) > Math.abs(dy) || dy < 0) { if (Math.abs(dx) > 8 || dy < -8) s = null; return } if (dy < 8) return; s.on = true; s.el.classList.add('is-drag') }
    if (ev.cancelable) ev.preventDefault(); s.dy = Math.max(0, dy); s.el.style.transform = 'translateY(' + s.dy + 'px)' }, { passive: false });
  const up = () => { if (!s) return; const c = s; s = null; if (!c.on) return; end(c.el, c.dy > 96 || (c.dy > 32 && c.dy / Math.max(1, Date.now() - c.t) > .5)) };
  addEventListener('touchend', up); addEventListener('touchcancel', up);
})();
