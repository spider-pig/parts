// 화면을 그리는 작은 도구들, 이 기기에만 기억하는 것, 아래에서 올라오는 창과 짧은 알림
(function (CH) {
  'use strict';
  /** book: 바탕체로 쓰는 말이라는 표시. tools/font.mjs가 이 안의 글자를 바탕체에 담는다 */
  const book = (s) => s, PART = { S: book('소프라노'), M: book('메조소프라노'), A: book('알토') }, SHORT = { S: '소프라노', M: '메조', A: '알토' }, HOW = { piano: '멜로디', voice: '목소리' }, HALF = { both: '둘 다', U: '위 음', L: '아래 음' }, app = document.getElementById('app');
  const h = (tag, at, ...kids) => { const e = document.createElement(tag); for (const k in at || {}) { const v = at[k]; if (v == null || v === false) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'class') e.className = v; else e.setAttribute(k, v === true ? '' : v); } for (const x of kids.flat(3)) if (x != null && x !== false) e.append(x); return e; };

  // ── 그림 ──────────────────────────────────────────────────
  const head = (x, y) => `<ellipse class="f" cx="${x}" cy="${y}" rx="3.100" ry="2.400" transform="rotate(-18 ${x} ${y})"/>`;
  const ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>', next: '<path d="M9 5l7 7-7 7"/>', down: '<path d="M6 9.500l6 6 6-6"/>', close: '<path d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>', minus: '<path d="M5.500 12h13"/>', plus: '<path d="M5.500 12h13M12 5.500v13"/>',
    play: '<path class="f" d="M7 4.200v15.600c0 .9 1 1.500 1.800 1L20.300 13c.8-.5.8-1.500 0-2L8.800 3.200C8 2.700 7 3.300 7 4.200z"/>', pause: '<rect class="f" x="5.600" y="4.200" width="4.600" height="15.600" rx="1.400"/><rect class="f" x="13.800" y="4.200" width="4.600" height="15.600" rx="1.400"/>',
    first: '<path d="M6 6.200v11.600"/><path class="f" d="M18.500 6.900v10.200c0 .8-.9 1.300-1.600.8l-7.300-5.100a1 1 0 0 1 0-1.600l7.300-5.100c.7-.5 1.600 0 1.600.8z"/>',
    loop: '<path d="M4 11V9.500A3.500 3.500 0 0 1 7.500 6H19M16 3l3 3-3 3M20 13v1.500a3.500 3.500 0 0 1-3.500 3.500H5M8 21l-3-3 3-3"/>', from: '<path d="M5.500 4.500v15"/><path class="f" d="M10 7.200v9.600c0 .8.900 1.300 1.600.8l6.900-4.800a1 1 0 0 0 0-1.600l-6.900-4.800c-.7-.5-1.600 0-1.600.8z"/>', upto: '<path d="M18.500 4.500v15"/><path class="f" d="M5 7.200v9.600c0 .8.900 1.300 1.600.8l6.900-4.800a1 1 0 0 0 0-1.600L6.600 6.400C5.900 5.900 5 6.400 5 7.200z"/>',      // 구간 반복, 시작, 끝
    redo: '<path d="M2.900 5.300v5.300h5.300M5 14.900a7.750 7.750 0 1 0 1.850-8.050L2.900 10.600"/>',
    one: `<path d="M9.200 17.500V4.500c.6 3 5.200 3.200 5.200 7.300"/>${head(6.2, 17.7)}<path d="M17.300 14.500a4.300 4.300 0 0 1 0 5.400M20.200 12.400a8 8 0 0 1 0 9.600"/>`,
    mic: '<rect x="8.600" y="2.800" width="6.800" height="11.400" rx="3.400"/><path d="M5.200 11.200a6.800 6.800 0 0 0 13.600 0M12 18v3.200"/>', band: `<path d="M9.200 17.500V6.200l10-2.200v11.500"/>${head(6.2, 17.7)}${head(16.2, 15.7)}`,
    more: '<path d="M4 7.500h8.500M19 7.500h1M4 16.500h1M11.500 16.500H20"/><circle cx="15.800" cy="7.500" r="2.700"/><circle cx="8.200" cy="16.500" r="2.700"/>', sound: '<path d="M4 9.800v4.400h3.200l4.300 3.800V6L7.200 9.800zM15 9.300a4 4 0 0 1 0 5.400M17.700 6.700a7.800 7.800 0 0 1 0 10.600"/>', side: '<rect x="3" y="5" width="18" height="14" rx="2.800"/><path d="M9.500 5v14"/>',
    share: '<path d="M12 14.500V3.300M8.300 6.800L12 3.100l3.700 3.700M8.300 9.800H6.800A1.800 1.800 0 0 0 5 11.600v7.300a1.800 1.800 0 0 0 1.800 1.800h10.400a1.800 1.800 0 0 0 1.800-1.800v-7.300a1.800 1.800 0 0 0-1.800-1.800h-1.500"/>', add: '<rect x="4" y="4" width="16" height="16" rx="4.200"/><path d="M12 8.300v7.400M8.300 12h7.400"/>', home: '<path d="M4 11.200L12 4.500l8 6.700M6.300 9.800v9.400h11.400V9.800"/>',
    lines: '<path d="M4 7h16M4 12h16M4 17h10.500"/>', burger: '<path d="M4 7h16M4 12h16M4 17h16"/>', dots: [6, 12, 18].map((x) => `<circle class="f" cx="${x}" cy="12" r="1.900"/>`).join(''), menu: [6, 12, 18].map((y) => `<circle class="f" cx="12" cy="${y}" r="1.900"/>`).join(''),      // 앱 설치 안내(tools/lock/install.js)에 쓰는 휴대폰 단추 그림
  };
  const svg = (box, cls, inner) => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', box); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); s.innerHTML = inner; return s; };
  const horn = '<path class="f" d="M3.600 9.500v5c0 .6.5 1.100 1.100 1.100h2.200l3.900 3.300c.7.600 1.800.1 1.800-.8V5.900c0-.9-1.100-1.400-1.800-.8L6.900 8.400H4.700c-.6 0-1.100.5-1.100 1.100z"/>'; Object.assign(ICON, { loud: horn + '<path d="M15.700 9.300a4 4 0 0 1 0 5.400M18.400 6.600a7.900 7.900 0 0 1 0 10.800"/>', soft: horn + '<path d="M15.700 9.300a4 4 0 0 1 0 5.400"/>', mute: horn + '<path d="M16 9.700l4.600 4.600M20.600 9.700L16 14.300"/>' });      // 크게 남, 작게 남, 꺼짐
  const icon = (n) => svg('0 0 24 24', 'ic i-' + n, ICON[n]);
  /** 소리 단추 두 개(내 파트, 다른 파트)를 켜고 끈 모습. 쓰는 법의 연습 순서에 */
  const pair = (me, them) => h('span', { class: 'pair', 'aria-hidden': 'true' }, h('i', { class: me ? 'on' : '' }, icon(me ? 'loud' : 'mute')), h('i', { class: them ? 'on' : '' }, icon(them ? 'soft' : 'mute')));

  // ── 기억하는 것(이 기기에만) ───────────────────────────────
  // how: 파트를 멜로디(piano, 피아노로 치는 것)로 듣는지 AI가 부른 목소리(voice)로 듣는지 · me, them, band: 내 파트, 다른 파트, 반주를 켰는지 · meVol, themVol, bandVol: 그 크기(처음 크기는 모두 100, 막대를 끝까지 올리면 FULL) · zoom: 악보 크기(2027-01-02에 모든 기기를 보통으로 되돌리려고 전의 이름 size를 버렸다) · click: 메트로놈 · tour: 본 처음 안내(TOUR보다 작으면 다시 보여 준다) · last: 이어서 부를 자리 · songs: 곡마다 다르게 정한 것과 불러 본 마디
  const KEY = 'choir-parts', TOUR = 2, BASE = { part: '', me: true, them: true, band: true, meVol: 100, themVol: 100, bandVol: 100, zoom: 'm', how: 'piano', click: false, tour: 0, side: true, last: {}, songs: {} }, FULL = { me: 100, them: 200, band: 200 };
  const st = (() => {
    let o = {}; try { o = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { /* 못 읽으면 처음부터 */ } const r = { ...BASE, last: {}, songs: {} }; for (const k in BASE) if (o[k] != null && typeof o[k] === typeof BASE[k]) r[k] = o[k]; const one = (k, ok, v) => { if (!ok.test(r[k])) r[k] = v; };
    one('part', /^[SMA]$/, ''); one('zoom', /^[sml]$/, 'm'); if (r.how === 'both') r.how = 'voice'; one('how', /^(piano|voice)$/, 'piano');      // both: 2027-01-02까지 있던 "둘 다"
    for (const k in FULL) { const v = Math.min(FULL[k], r[`${k}Vol`]); if (v > 0) r[`${k}Vol`] = v; else { r[k] = false; r[`${k}Vol`] = 100; } }      // 크기 0은 끈 것이다
    for (const k in r.songs) { const o = r.songs[k]; if (o && (!/^[SMA]$/.test(o.part) || o.part === r.part)) delete o.part; } return r;      // songs[곡].part: "이 곡만 바꾸기"로 따로 둔 파트
  })();
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 저장이 막힌 기기에서는 이번에만 */ } };

  /** 마우스를 쓰는 기기인지. 안내하는 말이 달라진다 */
  const mouse = () => matchMedia('(hover: hover)').matches;

  // ── 짧은 알림 ─────────────────────────────────────────────
  /** say: 글, 또는 줄마다 나눈 것(lines) */
  let toastT = 0, near = null; function toast(say, ms) { let t = document.querySelector('.toast'); if (!t) document.body.append((t = h('div', { class: 'toast', role: 'status' }))); t.replaceChildren(...[say].flat()); seat(t); t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 4500); }
  const hideToast = () => { const t = document.querySelector('.toast'); if (t) t.classList.remove('show'); };
  /** 소리 크기 막대가 나와 있으면 알림을 그 위에 띄운다. 넓은 화면에서 서로 떨어져 있으면 제자리에 */
  const seat = (t) => { const a = near && near.getBoundingClientRect(), b = t.getBoundingClientRect(); t.style.setProperty('--lift', a && a.right > b.left - 8 && a.left < b.right + 8 ? `${near.offsetHeight + 10}px` : '0px'); };
  /** 소리 크기 막대가 나오고(box) 들어갈 때(null) 부른다. 나와 있던 알림은 막대가 들어가도 내려오지 않고 그 자리에서 사라진다 */
  const beside = (box) => { near = box; const t = box && document.querySelector('.toast.show'); if (t) seat(t); };

  // ── 아래에서 올라오는 창. 휴대폰의 뒤로 가기로도 닫힌다 ──────
  let back = null, before = null, held = false, letGo = 0; const opening = [], TWICE = 400;
  /** 두 번 잇달아 누르는 사람도 있다. 창이 닫힌 바로 뒤의 누름은 받아서 버려, 창 밑에 있던 단추가 눌리지 않게 한다. 창이 열린 바로 뒤에는 바깥을 눌러도 닫히지 않는다 */
  const calm = () => { const g = h('div', { class: 'calm' }); document.body.append(g); setTimeout(() => g.remove(), TWICE); };
  const hold = () => { if (letGo) { clearTimeout(letGo); letGo = 0; return; } if (held) return; try { history.pushState({ sheet: 1 }, ''); held = true; } catch (e) { /* 안 되는 곳에서는 그냥 */ } };
  const free = () => { if (held && !letGo) letGo = setTimeout(() => { letGo = 0; if (!held) return; held = false; if (history.state && history.state.sheet) history.back(); }, 30); };
  addEventListener('popstate', () => { if (!held) return; held = false; closeSheet(); });
  function sheet(title, ...body) {
    const swap = !!back, born = performance.now(); for (const f of opening) f(); hideToast(); if (swap) back.remove(); else { before = document.activeElement; hold(); }
    const top = h('div', { class: 'sheet-top' }, h('i', { class: 'grip' }), h('h2', { class: 'bt' }, title), h('button', { type: 'button', class: 'x', 'aria-label': '닫기', onclick: () => closeSheet() }, icon('close'))), box = h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title, tabindex: '-1' }, top, h('div', { class: 'sheet-body' }, body));
    back = h('div', { class: swap ? 'back still' : 'back', onclick: (e) => { if (e.target === back && performance.now() - born > TWICE) closeSheet(); } }, box); document.body.append(back); app.inert = true; if (innerWidth <= document.documentElement.clientWidth) document.documentElement.classList.add('locked'); swipe(box, top); box.focus({ preventScroll: true }); return box;
  }
  function closeSheet() { if (!back) return; back.remove(); back = null; app.inert = false; document.documentElement.classList.remove('locked'); free(); if (before && before.isConnected) before.focus({ preventScroll: true }); before = null; calm(); }
  /** 손잡이를 잡고 아래로 내리면 닫힌다 */
  function swipe(box, top) {
    let y0 = null, dy = 0; const end = () => { if (y0 == null) return; y0 = null; box.style.transition = ''; if (dy > 80) closeSheet(); else box.style.transform = ''; };
    top.onpointerdown = (e) => { if (e.pointerType === 'mouse' || e.target.closest('button') || innerWidth >= 700) return; y0 = e.clientY; dy = 0; top.setPointerCapture(e.pointerId); box.style.transition = 'none'; }; top.onpointermove = (e) => { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); box.style.transform = `translateY(${dy}px)`; }; top.onpointerup = top.onpointercancel = end;
  }

  /** 문장마다 한 줄로. 한 줄에 다 안 들어가면 토막 사이에서만 넘어간다. L: [[토막, …], …] */
  const lines = (L) => L.map((s) => h('span', { class: 'ln' }, s.map((x, i) => [i > 0 && ' ', h('span', {}, x)])));

  // ── 창 안에서 쓰는 단추들 ─────────────────────────────────
  const seg = (now, items, on, cls) => { const box = h('div', { class: 'seg ' + (cls || ''), role: 'group' }), put = (v) => { for (const b of box.children) b.setAttribute('aria-pressed', String(b.dataset.v === v)); }; for (const [v, t, pic] of items) box.append(h('button', { type: 'button', 'data-v': v, onclick: () => { put(v); on(v); } }, pic, h('span', {}, t))); put(now); box.put = put; return box; };
  const toggle = (key, title, after) => { const b = h('button', { type: 'button', class: 'tog', role: 'switch', 'aria-checked': String(st[key]), onclick: () => { st[key] = !st[key]; b.setAttribute('aria-checked', String(st[key])); save(); if (after) after(); } }, h('span', {}, h('b', {}, title)), h('i', {})); return b; };
  /** 소리 크기 말풍선: 위아래로 미는 막대. 자리는 0(맨 아래)에서 1(맨 위)까지. mark: 가까이 가면 딱 붙는 자리(처음 크기), grab(e): 잡을 때, move(자리): 미는 동안, drop(e): 놓을 때 */
  const fader = (name, mark, { grab, move, drop }) => {
    const pole = h('span', { class: 'pole' }, h('i', {})), rail = h('div', { class: 'rail' }, pole, h('i', { class: 'grab' })), box = h('div', { class: 'vol', 'aria-hidden': 'true' }, h('b', {}, name), rail); let id = null, now = 0;
    const at = (e) => { const r = pole.getBoundingClientRect(), f = Math.max(0, Math.min(1, (r.bottom - e.clientY) / r.height)), m = [0, mark, 1].find((v) => Math.abs(v - f) < 0.04); move(m == null ? f : m); }, take = (e) => { id = e.pointerId; box.classList.add('held'); grab(e); at(e); };
    /** 단추를 꾹 누른 손가락을 떼지 않고 밀어 올릴 때. 손잡이에 닿으면 그때부터 따라온다 */
    box.slide = (e) => { const r = pole.getBoundingClientRect(); if (e.pointerId === id) at(e); else if (id == null && e.clientY < r.bottom - r.height * now + 14) take(e); };
    box.leave = (e) => { if (e.pointerId !== id) return; if (e.type === 'pointerup') at(e); id = null; box.classList.remove('held'); drop(e); };
    rail.onpointerdown = (e) => { if (e.button || id != null) return; e.preventDefault(); try { rail.setPointerCapture(e.pointerId); } catch (x) { /* 없어도 됨 */ } take(e); }; rail.onpointermove = (e) => { if (e.pointerId === id) at(e); }; rail.onpointerup = rail.onpointercancel = box.leave;
    box.put = (f) => { now = f; box.style.setProperty('--f', f); box.classList.toggle('off', !f); }; return box;
  };

  CH.ui = { PART, SHORT, HOW, HALF, TOUR, FULL, app, h, svg, book, icon, pair, st, save, toast, hideToast, beside, sheet, closeSheet, calm, opening, lines, seg, toggle, fader, mouse, get open() { return !!back; } };
})(window.CH);
