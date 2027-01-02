// 화면: 파트 고르기 → 곡 목록 → 곡(악보, 듣기, 구간 반복, 속도). 넓은 화면에서는 목록과 곡이 나란히 보인다.
(function (CH) {
  'use strict';
  // 사이트를 새로 올린 바로 뒤에는 기기에 남은 옛 시작 파일과 새 파일이 섞일 수 있다. 그러면 한 번 새로 받는다
  if (!CH.ui || !CH.help) { let again = true; try { again = !sessionStorage.getItem('choir-again'); sessionStorage.setItem('choir-again', '1'); } catch (e) { again = false; } if (again) location.reload(); else document.getElementById('app').textContent = '사이트가 새로 바뀌었어요. 잠시 뒤에 다시 열어 주세요.'; return; }
  try { sessionStorage.removeItem('choir-again'); } catch (e) { /* 저장이 막힌 기기 */ }
  const { PART, SHORT, HOW, HALF, TOUR, FULL, app, h, book, icon, st, save, toast, hideToast, beside, sheet, closeSheet, calm, lines, seg, toggle, fader, mouse } = CH.ui;
  const player = new CH.Player(), side = h('aside', { class: 'side' }), main = h('div', { class: 'main' }), wideQ = matchMedia('(min-width: 760px) and (min-height: 560px)'), wide = () => wideQ.matches;
  let page = null, raf = 0, follow = true, touched = 0, wake = null, want = null;      // want: 이어서 부르기를 눌렀을 때 곡이 열린 다음 갈 자리

  // ── 곡마다 다르게 정한 것 ───────────────────────────────────
  const own = (id) => (st.songs[id] && typeof st.songs[id] === 'object' ? st.songs[id] : (st.songs[id] = {}));
  // 파트는 모든 곡에 하나(st.part)이고, "이 곡만 바꾸기"를 누른 곡만 따로 둔다(songs[곡].part). 둘로 갈라지는 곳에서 위와 아래 가운데 무엇을 부를지는 늘 곡마다 따로
  const partOf = (id) => { const o = st.songs[id]; return (o && PART[o.part] && o.part) || st.part; }, shut = (s) => !!s.hold && !/[?&]all\b/.test(location.search), apart = () => CH.list.filter((s) => !shut(s) && partOf(s.id) !== st.part).length;      // shut: 닫아 둔 곡(notes/닫아 둔 곡.txt). 맥에서 살펴볼 때는 주소 끝에 ?all을 붙이면 열린다
  const halfOf = (id, song) => { const p = partOf(id), o = st.songs[id]; return (song.split.includes(p) && o && o.half && HALF[o.half[p]] && o.half[p]) || 'both'; };
  const speedOf = (id) => { const v = st.songs[id] && st.songs[id].speed; return v >= 0.4 && v <= 1.3 ? v : 1; };
  const NAME = document.title;      // 탭에 보이는 이름은 index.html에만 적는다(카톡 미리보기 제목과 같게)
  const tint = (p) => { if (p) document.documentElement.dataset.part = p; else delete document.documentElement.dataset.part; };      // 파트 색은 창과 알림까지 화면 전체에

  // ── 불러 본 만큼: 파트마다 어느 마디를 불러 봤는지(연주 차례로 센 마디). 목록에서 제목을 그만큼 칠한다 ──
  const bits = (s) => { const r = new Set(); [...String(s || '')].forEach((c, k) => { const v = parseInt(c, 16) || 0; for (let j = 0; j < 4; j++) if (v & (1 << j)) r.add(k * 4 + j); }); return r; };
  const pack = (set, n) => { let s = ''; for (let k = 0; k < n; k += 4) { let v = 0; for (let j = 0; j < 4; j++) if (set.has(k + j)) v |= 1 << j; s += v.toString(16); } return s.replace(/0+$/, ''); };
  const doneOf = (id, part) => { const o = st.songs[id], z = o && o.done && o.done[part]; return Array.isArray(z) && z[0] > 0 ? { n: z[0], set: bits(z[1]) } : { n: 0, set: new Set() }; };
  const share = (id) => { const d = doneOf(id, partOf(id)); return d.n ? Math.min(100, Math.round((d.set.size / d.n) * 100)) : 0; };
  function sang(i) { const P = page; if (P.done.has(i)) return; P.done.add(i); const o = own(P.id), n = P.tl.bars.length; o.done = { ...(o.done || {}), [P.part]: [n, pack(P.done, n)] }; save(); }

  // ── 파트 고르기 ────────────────────────────────────────────
  const strokes = (now, on) => h('div', { class: 'parts' }, Object.keys(PART).map((p) => h('button', { type: 'button', class: 'big bt', 'data-part': p, 'aria-pressed': now === undefined ? null : String(p === now), onclick: () => on(p) }, h('span', {}, PART[p]))));
  function choose() {
    leave(); document.title = NAME; tint(); app.dataset.view = 'choose';
    app.replaceChildren(h('main', { class: 'choose' }, h('h1', { class: 'bt' }, book('어느 파트를 부르세요?')), strokes(undefined, (p) => { st.part = p; save(); route(); }), h('p', {}, '이 기기에 기억해 둘게요. 언제든 바꿀 수 있어요.')));
  }
  /** 내 파트. 목록에서 고르면 모든 곡이 바뀐다. 곡 안에서는 파트를 고른 다음 "모든 곡 다"와 "이 곡만" 가운데 하나를 눌러야 바뀐다. 고르는 동안 이름과 단추의 자리가 움직이지 않게 칠과 글만 바꾼다 */
  function partSheet() {
    const P = page && page.keys ? page : null, cur = () => (P ? partOf(P.id) : st.part), now = cur(), far = P ? 0 : apart(); let pick = now;
    const redo = () => { save(); if (P) setPart(); else tint(st.part); drawSide(); }, act = (say, on, main) => h('button', { type: 'button', class: main ? 'btn main' : 'btn', onclick: on }, say);
    const halves = () => (P && P.song.split.includes(cur()) ? [h('section', {}, h('h3', {}, `이 곡에서 ${SHORT[cur()]}가 둘로 갈라지면`), seg(halfOf(P.id, P.song), Object.entries(HALF), (v) => { const o = own(P.id); o.half = { ...(o.half || {}), [cur()]: v }; redo(); })), act('됐어요', () => closeSheet(), true)] : []);
    /** every: 모든 곡을(따로 바꿔 둔 곡까지 다), 아니면 이 곡만. 바꾼 파트가 이 곡에서 둘로 갈라지면 위아래도 묻는다 */
    const change = (every) => {
      if (every) { st.part = pick; for (const k in st.songs) delete own(k).part; } else if (pick === st.part) delete own(P.id).part; else own(P.id).part = pick;
      redo(); const say = `${every ? '모든 곡을' : '이 곡만'} ${SHORT[pick]}로 바꿨어요.`, more = halves(); if (more.length) { sheet(book('내 파트'), h('p', {}, say), more); calm(); } else { closeSheet(); toast(say, 3500); }
    };
    const rest = halves(), turn = h('section', { 'aria-live': 'polite' }), parts = strokes(now, (p) => { if (!P && !far && p !== now) { pick = p; change(true); } else if (p !== pick) { pick = p; show(); turn.scrollIntoView({ block: 'nearest' }); } else if (p === now) closeSheet(); });
    const show = () => {
      const moved = pick !== now, both = [act('모든 곡 다 바꾸기', () => change(true), true), act('이 곡만 바꾸기', () => change(false))]; for (const b of parts.children) b.setAttribute('aria-pressed', String(b.dataset.part === pick)); for (const e of rest) e.style.visibility = moved ? 'hidden' : ''; for (const b of both) b.disabled = !moved;
      const say = far ? `따로 바꿔 둔 곡이 ${far}곡 있어요` : moved ? `${SHORT[pick]}로 바꿀까요?` : now === st.part ? '바꿀 파트를 먼저 누르세요' : `이 곡만 ${SHORT[now]}로 바꿔 두었어요`;
      turn.replaceChildren(h('h3', {}, say), h('div', { class: 'two' }, far || (!moved && now !== st.part) ? act(`모든 곡 다 ${SHORT[pick]}로 바꾸기`, () => change(true), !!far) : both));
    };
    if (P || far) show(); sheet(book('내 파트'), h('section', {}, parts), (P || far > 0) && turn, rest);
  }
  const chip = (on) => h('button', { type: 'button', class: 'chip', onclick: on }), guide = () => CH.help.guide({ player, again: page && page.keys ? tour : null }), ask = () => h('button', { type: 'button', class: 'q', 'aria-label': '쓰는 법', onclick: guide }, h('i', {}, '?'));

  // ── 곡 목록 ────────────────────────────────────────────────
  const crest = (name) => { const k = /다시봄/.test(name) ? 'word' : /판교여성/.test(name) && 'mark'; return k && h('i', { class: `lg ${k}`, 'aria-hidden': 'true' }); };      // 합창단 이름 앞에 놓는 로고(logo.css)
  const shown = {};      // 목록에 마지막으로 칠해 보인 만큼. 늘어났으면 그만큼 더 칠하는 모습을 보여 준다
  function drawSide() {
    const y = side.scrollTop, note = (s) => { const o = st.songs[s.id], p = partOf(s.id), z = o && o.half && o.half[p]; return [p !== st.part && `이 곡만 ${SHORT[p]}`, HALF[z] && z !== 'both' && `갈라지는 곳은 ${HALF[z]}`].filter(Boolean).join(', '); }, C = chip(partSheet); C.append(SHORT[st.part], icon('down')); C.setAttribute('aria-label', `내 파트 ${PART[st.part]}, 바꾸기`); let told = false, grow = [];
    const row = (s) => { if (shut(s)) return h('li', {}, h('div', { class: 'off' }, h('b', { class: 'bt' }, s.title), h('i', { class: 'tag' }, '보류'))); const v = share(s.id), sub = note(s), was = shown[s.id] || 0, b = h('b', { class: 'bt', style: `--w:${was}` }, s.title); b.dataset.w = was ? 'on' : ''; if (v !== was) grow.push([b, v]); shown[s.id] = v; return h('li', {}, h('a', { href: '#/' + s.id, 'data-part': partOf(s.id), 'aria-current': page && page.id === s.id ? 'page' : null }, h('span', {}, b, v > 0 && h('span', { class: 'only' }, `${v}% 불러 봄`), sub && h('small', {}, sub)), CH.bands[s.id] && h('i', { class: 'tag' }, '반주'), h('time', {}, CH.mmss(s.sec)))); };
    const sets = []; for (const s of CH.list) { const name = s.choir || '모든 곡', e = sets.find((x) => x[0] === name); if (e) e[1].push(s); else sets.push([name, [s]]); }      // 합창단별로(notes/합창단.txt의 차례)
    const lists = sets.map(([name, songs], i) => { const say = !told && songs.some((s) => share(s.id)); told = told || say; return h('section', { class: 'set', 'aria-labelledby': `set${i}` }, h('div', { class: 'lh' }, h('h2', { id: `set${i}` }, crest(name), name), say && h('span', {}, '불러 본 만큼 제목이 칠해져요')), h('ul', { class: 'songs' }, songs.map(row))); });
    side.replaceChildren(h('header', { class: 'top' }, h('h1', { class: 'bt' }, book('파트 연습')), C, ask()), h('div', { class: 'home' }, resume(), CH.install && CH.install.card(), lists, CH.src.foot && CH.src.foot())); side.scrollTop = y;
    if (grow.length) { void side.offsetWidth; for (const [b, v] of grow) { b.style.setProperty('--w', v); b.dataset.w = v ? 'on' : ''; } }
  }
  /** 이어서 부르기: 마지막에 부르던 곡과 자리 */
  function resume() {
    const L = st.last, s = L && CH.list.find((x) => x.id === L.id); if (!s || shut(s) || page) return null; const go = (sing) => { want = { id: s.id, i: +L.i || 0, sing }; };
    return h('section', { class: 'res', 'data-part': partOf(s.id) }, h('small', {}, '이어서 부르기'), h('h2', { class: 'bt' }, s.title), h('p', {}, L.i > 0 ? `${L.n}마디부터` : '처음부터'), L.part === partOf(s.id) && staff(L.sp), h('a', { class: 'cover', href: '#/' + s.id, 'aria-label': `${s.title} 이어서 열기`, onclick: () => go(false) }), h('button', { type: 'button', class: 'go', 'aria-label': `${s.title} 이어서 부르기`, onclick: () => { player.unlock(); go(true); location.hash = '#/' + s.id; } }, icon('play')));
  }
  /** 이어서 부를 내 음 몇 개를 작은 오선에 */
  function staff(sp) { sp = Array.isArray(sp) ? sp.filter(Array.isArray) : []; if (!sp.length) return null; const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), y = (v) => 50 - v * 4.5; e.setAttribute('viewBox', '0 0 210 72'); e.setAttribute('class', 'mini'); e.setAttribute('aria-hidden', 'true'); e.innerHTML = [0, 1, 2, 3, 4].map((i) => `<path d="M0 ${14 + i * 9}H210"/>`).join('') + sp.slice(0, 8).map(([v, open], i) => { v = Math.max(-4, Math.min(11, +v || 0)); const x = 16 + i * 25, l = []; for (let k = -2; k >= v; k -= 2) l.push(k); for (let k = 10; k <= v; k += 2) l.push(k); return l.map((k) => `<path d="M${x - 10} ${y(k)}h20"/>`).join('') + `<ellipse class="${open ? 'o' : ''}" cx="${x}" cy="${y(v)}" rx="6.300" ry="4.700" transform="rotate(-20 ${x} ${y(v)})"/>`; }).join(''); return e; }
  function home() {
    leave(); document.title = NAME; tint(st.part); const was = app.dataset.view; app.dataset.view = 'home'; drawSide(); main.replaceChildren(h('div', { class: 'blank' }, h('h2', { class: 'bt' }, book('왼쪽에서 곡을 고르세요')), h('div', {}, h('p', {}, '곡마다 이 순서로 연습하면 쉬워요'), CH.help.steps()))); mount(); scrollTo(0, was === 'song' ? home.y || 0 : 0);
  }
  const mount = () => { if (side.parentNode !== app) app.replaceChildren(side, main); };

  // ── 곡 화면 ────────────────────────────────────────────────
  async function openSong(id) {
    if (app.dataset.view === 'home') home.y = wide() ? 0 : scrollY; leave(); const meta = CH.list.find((s) => s.id === id), go0 = want && want.id === id ? want : null; want = null; document.title = `${meta.title} · 파트 연습`; tint(partOf(id)); app.dataset.view = 'song'; const P = (page = { id, meta, at: 0, rep: null, mark: null, info: CH.bands[id] || null, sung: {}, sing: {} });      // rep: 반복하는 구간 { a, b: 마디 번호, i0, i1: 연주 차례 }, mark: 시작과 끝 가운데 하나만 고른 것 { a 또는 b, i }
    main.replaceChildren(h('div', { class: 'wait' }, h('p', {}, '악보를 여는 중이에요.'))); drawSide(); mount(); scrollTo(0, 0); let song; try { song = await CH.src.song(id); } catch (e) { if (page === P) main.replaceChildren(h('div', { class: 'wait' }, h('p', {}, navigator.onLine === false ? '인터넷이 안 돼서 이 곡을 열지 못했어요.' : '이 곡을 열지 못했어요.'), h('a', { href: '#', class: 'btn' }, '곡 목록으로'))); return; } if (page !== P) return;
    { const was = (st.songs[id] || {}).half, gone = Object.keys(was || {}).filter((k) => !song.split.includes(k)); if (gone.length) { for (const k of gone) delete was[k]; save(); drawSide(); } }      // 악보를 고쳐서 이제 안 갈라지는 파트면, 전에 고른 위/아래가 목록에 남지 않게 지운다
    P.song = song; plan(P); const E = (P.el = {});
    E.chip = chip(partSheet); E.tips = h('button', { type: 'button', class: 'tips', 'aria-expanded': 'false', onclick: () => { E.tips.setAttribute('aria-expanded', String(E.tips.getAttribute('aria-expanded') !== 'true')); } }); E.how = CH.voices[id] ? h('div', { class: 'hear' }, hows()) : null; E.score = h('div', { class: 'score' }); E.count = h('div', { class: 'count bt', hidden: true, 'aria-hidden': 'true' }); E.here = h('button', { type: 'button', class: 'here', hidden: true, onclick: () => { track(true); E.here.hidden = true; P.step = -1; if (P.row) reveal(P.row, true); } }, '연주 위치로 돌아가기');
    const btn = (key, ic, on) => { const t = h('span', {}), b = (E[key] = h('button', { type: 'button', class: 'ctl', 'data-k': key, onclick: on }, ic && icon(ic), t)); b.say = (x) => { t.textContent = x; }; return b; };
    E.play = h('button', { type: 'button', class: 'play', onclick: () => (player.playing ? stop() : play(P.at)) }); E.loop = h('div', { class: 'loop', hidden: true }, icon('loop'), h('span', { role: 'status' }), h('button', { type: 'button', onclick: repOff }));
    main.replaceChildren(
      h('header', { class: 'top' }, h('button', { type: 'button', class: 'fold', 'aria-label': '곡 목록 보이기와 감추기', onclick: () => { st.side = !st.side; save(); app.dataset.side = st.side ? 'on' : 'off'; } }, icon('side')), h('a', { href: '#', class: 'backlink', 'aria-label': '곡 목록' }, icon('back')), (E.title = h('h1', { class: 'bt' }, meta.title)), E.how, E.chip),
      h('main', { class: 'song' }, E.tips, E.score), E.count, E.here,
      (E.panel = h('footer', { class: 'panel' }, E.loop, seekBar(P), h('div', { class: 'keys' },
        (E.snd = h('div', { class: 'snd', role: 'group', 'aria-label': '들을 소리' }, ear(btn, 'me', '내 파트'), ear(btn, 'them', '다른 파트'), (P.info || song.acc) && ear(btn, 'band', '반주'))), E.play,
        h('div', { class: 'acts' }, btn('speed', '', speedSheet), btn('set', 'more', setSheet))))));
    if (E.band) E.panel.classList.add('has-band'); E.set.say('더 보기'); E.speed.prepend((E.pct = h('b', {})));
    P.score = new CH.Score(E.score, { onBar, onAsk: (t) => toast(t, 9000) }); P.score.size = st.zoom; E.score.onclick = (e) => { const b = e.target.closest('.bar'); if (!b) return; if (e.detail) b.blur(); onBar(+b.dataset.n); };
    Object.assign(player, { click: st.click, speed: speedOf(id), tape: null, acc: P.acc }); for (const k in FULL) setVol(k, st[`${k}Vol`]); if (!st.me && !st.them && !backed(P)) { st.me = st.them = true; save(); } P.score.load(P.tl); apply(); setPart(); ui(); fit(); go(go0 ? Math.min(go0.i, P.tl.bars.length - 1) : 0, !!go0); if (watch) watch.observe(E.score); if (useBand(P)) openTape(P); if (P.acc && st.band) CH.piano.more(); else CH.piano.load(); ready(P);
    if (go0 && go0.sing) play(P.at); else if (st.tour < TOUR) setTimeout(() => { if (page === P && !player.playing && !CH.ui.open) tour(); }, 350);
  }
  /** 위아래 줄의 높이를 재서 자리를 맞춘다. 제목이 길면 작게 */
  function fit() {
    const P = page, E = P && P.el; if (!E || !E.panel) return; const s = document.documentElement.style, W = E.panel.clientWidth; E.panel.dataset.w = W >= 960 || (innerHeight <= 480 && W >= 560) ? 'l' : W >= 480 ? 'm' : 's'; E.title.classList.remove('long', 'longer'); if (E.title.scrollHeight > 34) E.title.classList.add('long'); if (E.title.scrollHeight > 46 && !wide()) E.title.classList.add('longer'); E.redo.classList.remove('less', 'bare'); for (const k of ['less', 'bare']) if (E.line.clientWidth < 104) E.redo.classList.add(k);      // 막대가 너무 짧아지면 "한 마디 뒤로"를 less: "한 마디"로, bare: 그림만으로
    s.setProperty('--panel', E.panel.offsetHeight + 'px'); s.setProperty('--top', main.querySelector('.top').offsetHeight + 'px'); P.span = E.line.clientWidth; put(P.at, 0);
  }

  // ── 처음 안내 ─────────────────────────────────────────────
  function tour() {
    const P = page; if (!P || !P.keys) return; if (player.playing) stop(); closePop(true); const bar = P.tl.lines[P.keys[0]][0], at = bar && P.score.bars.get(P.tl.bars[bar.i].n); if (at) reveal(at.row, true, true);
    CH.help.tour([
      { at: () => P.el.play, round: true, title: book('여기를 누르면 시작해요'), say: '박자를 먼저 세어 준 다음 내 파트를 들려줘요. 형광펜으로 칠한 줄을 따라 부르세요.' },
      { at: () => at && at.el, pad: 2, title: book('마디를 누르면 거기서부터 시작해요'), say: '첫 음만 들어 보거나, 반복할 구간의 시작과 끝을 고를 수도 있어요.' },
      { at: () => P.el.snd, pad: 2, title: book('여기서 소리를 켜고 꺼요'), say: `${mouse() ? '마우스를 올리면' : '누르면'} 크기를 바꾸는 막대도 나와요. 음을 익혔으면 "내 파트"를 끄고 혼자 불러 보세요.` }], () => { const b = page === P && P.score.bars.get(P.tl.bars[P.at].n); if (b) scrollTo({ top: P.at ? scrollY + b.el.getBoundingClientRect().top - area()[0] - 6 : 0, behavior: 'auto' }); });
  }

  // ── 들을 소리: 내 파트, 다른 파트, 반주를 따로 켜고 끈다. 반주는 반주자님 녹음이 있으면 그것, 없으면 악보의 피아노 반주(tools/acc) ──
  /** 이 곡에서 지금 녹음을 쓰는가 */
  const useBand = (P) => !!P.info && st.band && !P.bad;
  /** 곡의 시간표. 녹음을 쓰면 마디 길이가 녹음을 따르고, 안 쓰면 피아노 반주를 거기에 맞춰 편다 */
  function plan(P) { player.accOn = st.band; P.tl = CH.timeline(P.song, useBand(P) ? P.info.marks : null); P.acc = P.song.acc && !useBand(P) ? CH.backing(P.tl, P.song.acc) : null; }
  /** 지금 반주가 들리는가 */
  const backed = (P) => st.band && (useBand(P) || !!P.acc);
  function apply() { Object.assign(player, { me: st.me, them: st.them }); player.refresh(); }
  /** 지금 들리는 크기(꺼져 있으면 0). 막대의 자리이기도 하다: 맨 위가 FULL */
  const volOf = (k) => ((k === 'band' ? backed(page) : st[k]) ? st[`${k}Vol`] : 0);
  function setVol(k, v) { st[`${k}Vol`] = v; player.setVol(k, CH.loud(k, v)); }
  /** 소리 하나(me 내 파트, them 다른 파트, band 반주)를 켜거나 끈다 */
  function turn(k, on) {
    const P = page; if (k !== 'band') { st[k] = on; save(); apply(); ui(); ready(P); return; }
    const tape = useBand(P); st.band = on; if (on) P.bad = false; save(); if (tape || useBand(P)) retime(); else { player.setAcc(on); ui(); if (on) CH.piano.more(); }
  }
  const flip = (k) => { turn(k, !volOf(k)); tell(k); };

  // ── 소리 크기 ── 소리 단추 바로 위에 막대가 나온다. 마우스는 단추에 올려 두는 동안, 손가락은 누르고 나서 잠깐(꾹 누르면 켜고 끄지 않고 막대만 나오고, 떼지 않은 채 밀어 올려도 된다). 끝까지 내리면 꺼지고, 꺼진 것을 올리면 켜진다
  let vol = null, aim = null, soon = 0;      // vol: 나와 있는 막대 { k: 어느 소리, b: 단추, box, how: 무엇으로 열었는지(mouse, touch, keys), held: 미는 중, was: 밀기 전의 크기 } · aim, soon: 마우스가 막 올라온 단추와 그 기다림(지나가기만 할 때는 안 나오게)
  /** 미는 동안 */
  function level(k, v) { const off = !(k === 'band' ? backed(page) : st[k]); setVol(k, v); if (v && off) turn(k, true); else ears(); }
  /** 놓으면. 끝까지 내렸으면 끄고, 다음에 켤 때 나올 크기는 내리기 전으로 되돌려 둔다 */
  function settle(k, was) { if (!st[`${k}Vol`]) { turn(k, false); setVol(k, was >= FULL[k] / 10 ? was : 100); } save(); }
  function openVol(k, how) {
    const P = page, E = P.el, b = E[k]; clearTimeout(soon); aim = null;
    if (!vol || vol.k !== k) {
      closeVol(); const my = (vol = { k, b, w: innerWidth }), box = (my.box = fader(b.textContent, 100 / FULL[k], { grab: (e) => { my.held = true; my.how = e.pointerType === 'mouse' ? 'mouse' : 'touch'; my.was = st[`${k}Vol`]; hideToast(); rest(); }, move: (f) => level(k, Math.round(f * FULL[k])), drop: (e) => { my.held = false; settle(k, my.was); rest(); hover(e); } })); box.put(volOf(k) / FULL[k]); E.panel.append(box);
      const p = E.panel.getBoundingClientRect(), r = b.getBoundingClientRect(), w = box.offsetWidth, x = r.left + r.width / 2 - p.left, l = Math.max(8, Math.min(p.width - w - 8, x - w / 2)); box.style.left = `${l}px`; box.style.setProperty('--x', `${x - l}px`); beside(box);
    }
    vol.how = how; vol.box.classList.toggle('keys', how === 'keys'); ears(); rest();
  }
  function closeVol() { clearTimeout(soon); aim = null; if (!vol) return; const { k, t, box, held, was } = vol; clearTimeout(t); vol = null; box.remove(); beside(null); if (held && page) settle(k, was); }
  /** 손가락으로 열었으면 3초 동안 아무것도 안 할 때 닫는다 */
  function rest() { if (!vol) return; clearTimeout(vol.t); vol.t = vol.how === 'touch' && !vol.held ? setTimeout(closeVol, 3000) : 0; }
  function hover(e) {
    if (e.pointerType !== 'mouse' || !page || !page.keys || (vol && vol.held)) return; const b = e.target.closest && e.target.closest('.snd .ctl'), k = b && b.dataset.k;
    if (k && (!vol || vol.k !== k)) { if (vol) openVol(k, 'mouse'); else if (aim !== k) { aim = k; clearTimeout(soon); soon = setTimeout(() => { if (page && page.el && page.el[k] === b) openVol(k, 'mouse'); }, 90); } return; } if (!k) { aim = null; clearTimeout(soon); }
    if (!vol || (vol.how !== 'mouse' && !k)) return; const a = vol.b.getBoundingClientRect(), z = vol.box.getBoundingClientRect(), x = e.clientX, y = e.clientY;      // 단추와 막대 사이를 지나는 동안에도 닫히지 않는다
    if (k || (x > Math.min(a.left, z.left) - 6 && x < Math.max(a.right, z.right) + 6 && y > z.top - 6 && y < a.bottom + 6)) { vol.how = 'mouse'; rest(); } else if (!vol.t) vol.t = setTimeout(closeVol, 250);
  }
  document.addEventListener('pointermove', hover, { passive: true }); document.documentElement.addEventListener('pointerleave', (e) => { aim = null; clearTimeout(soon); if (e.pointerType === 'mouse' && vol && vol.how === 'mouse' && !vol.held && !vol.t) vol.t = setTimeout(closeVol, 250); });
  document.addEventListener('pointerdown', (e) => { if (vol && !vol.box.contains(e.target) && !(e.target.closest && e.target.closest('.snd'))) closeVol(); }, true); CH.ui.opening.push(closeVol);
  /** 세 단추와 막대에 지금 크기를 보인다. 그림은 꺼짐, 작게, 크게 */
  function ears() {
    const E = page.el; for (const k in FULL) if (E[k]) { const b = E[k], v = volOf(k), f = v / FULL[k], pic = !v ? 'mute' : f > 0.6 ? 'loud' : 'soft'; b.setAttribute('aria-pressed', String(!!v)); if (b.pic !== pic) { b.pic = pic; b.firstChild.replaceWith(icon(pic)); } b.num.value = v; b.num.setAttribute('aria-valuetext', v ? `${Math.round(f * 100)}%` : '꺼짐'); if (vol && vol.k === k) vol.box.put(f); }
  }
  /** 소리 단추 하나. 키보드와 화면 읽기로는 단추 옆의 안 보이는 막대로 크기를 바꾼다 */
  function ear(btn, k, name) {
    let hold = 0, held = false, finger = false; const b = btn(k, 'loud', (e) => { if (held) { held = false; return; } flip(k); if (finger && e.detail) openVol(k, 'touch'); }), i = (b.num = h('input', { type: 'range', min: 0, max: FULL[k], step: FULL[k] / 20, 'aria-label': `${name} 크기` })); b.say(name);
    b.onpointerdown = (e) => { finger = e.pointerType !== 'mouse'; held = false; clearTimeout(hold); if (finger) hold = setTimeout(() => { held = true; openVol(k, 'touch'); }, 450); }; b.onpointermove = (e) => { if (held && e.buttons && vol && vol.k === k) vol.box.slide(e); }; b.onpointerup = b.onpointercancel = (e) => { clearTimeout(hold); if (!held) return; if (vol) vol.box.leave(e); rest(); }; b.oncontextmenu = (e) => { if (finger) e.preventDefault(); };
    i.onfocus = () => openVol(k, 'keys'); i.onblur = () => { if (vol && vol.how === 'keys') closeVol(); }; i.oninput = () => level(k, +i.value); i.onchange = () => settle(k, 0); return [b, i];
  }
  /** 멈춰 있을 때는 바뀐 것이 귀로 들리지 않으니 말로 알려 준다. 부르는 동안에는 가사를 가리지 않게 가만히 있는다 */
  function tell(k) { if (player.playing) return; const n = SHORT[page.part], { me, them } = st, on = backed(page); toast(!me && !them ? (on ? '반주만 들려요.' : MUTED) : k === 'band' ? (on ? '반주도 함께 들려요.' : '반주 없이 들려요.') : !them ? (on ? `${n}와 반주만 들려요.` : `${n}만 들려요. 음을 익힐 때 좋아요.`) : me ? (st.meVol / FULL.me > st.themVol / FULL.them ? `${n}는 크게, 다른 파트는 작게 들려요.` : `${n}와 다른 파트가 함께 들려요.`) : `${n} 없이 들려요. 혼자 불러 보세요.`, 3500); }
  const MUTED = '소리를 모두 꺼 두었어요. "내 파트"를 누르면 다시 들려요.';
  /** 녹음을 열어 둔다. 못 열면 만든 소리로 돌아간다 */
  function openTape(P) { if (!P.tape && !P.opening) P.opening = CH.src.band(P.id).then((b) => CH.openBand(b, P.info)).then((t) => { P.tape = t; }).catch((e) => { P.opening = null; P.bad = String(e); if (page === P) { retime(); toast(P.acc ? '반주 녹음을 열지 못해서 피아노 반주로 들려드려요.' : '반주 녹음을 열지 못해서 피아노로 들려드려요.'); } }); return P.opening; }
  // ── 목소리: AI가 부른 노래(tools/voice). 파트마다 따로 받아서, 들을 파트만 연다 ──
  /** 이 곡을 지금 무엇으로 듣는지. 목소리가 없는 곡과 반주 녹음을 쓰는 동안에는 멜로디 */
  const howOf = (P) => (CH.voices[P.id] && !useBand(P) ? st.how : 'piano'), heard = (P) => (howOf(P) === 'piano' ? [] : [P.part, ...['S', 'M', 'A'].filter((p) => p !== P.part)].filter((p) => (p === P.part ? st.me : st.them)));
  function openVoice(P, p) { return P.sing[p] || (P.sing[p] = CH.src.voice(P.id, p).then(CH.openVoice).then((v) => { P.sung[p] = v; if (page === P) player.refresh(); }).catch((e) => { delete P.sing[p]; throw e; })); }
  /** 들을 목소리를 미리 하나씩 열어 둔다(내 파트부터). 부르는 도중에 열리면 거기서부터 피아노 대신 목소리로 바뀐다 */
  async function ready(P) { try { for (const p of heard(P)) { await openVoice(P, p); if (P !== page) return; } } catch (e) { /* 시작을 누르면 다시 해 보고 알려 준다 */ } }
  /** 시작하기 전에 들을 목소리가 다 열리기를 기다린다. 못 열면 그 파트는 피아노로 들려준다 */
  async function sing(P) { const need = heard(P).filter((p) => !P.sung[p]); if (!need.length) return true; const t = setTimeout(() => toast('목소리를 여는 중이에요.', 60000), 400), ok = (await Promise.allSettled(need.map((p) => openVoice(P, p)))).every((r) => r.status === 'fulfilled'); clearTimeout(t); if (P === page) { hideToast(); if (!ok) toast('목소리를 받지 못해서 피아노로 들려드려요. 인터넷을 확인해 주세요.', 5000); } return ok; }
  /** 멜로디와 목소리 가운데 고르기. 파트 단추 왼쪽과 더 보기에 있다 */
  const hows = () => seg(st.how, Object.entries(HOW), setHow), SUNG = [['목소리는 AI가 부른 노래예요.'], ['음과 박자는 악보와 같고,', '발음은 조금 어색할 수 있어요.']]; let told = false;
  function setHow(v) { const P = page; st.how = v; save(); for (const b of document.querySelectorAll('.hear .seg')) b.put(v); if (player.playing) { player.setSung(howOf(P) === 'voice' ? P.sung : null); sing(P); return; } ready(P); if (v === 'piano' || told) hideToast(); else { told = true; toast(lines(SUNG), 5000); } }
  /** 녹음을 켜고 끄면 마디 길이가 달라진다. 부르던 중이면 그 마디부터 바로 이어 간다 */
  function retime() { const P = page, was = player.playing; if (was) stop(true); plan(P); P.score.tl = P.tl; if (useBand(P)) openTape(P); ui(); fit(); if (was) play(P.at, { quick: true }); }
  // 너비가 바뀌면(기기 돌리기, 창 크기, 스크롤 막대, 목록 감추기) 줄을 다시 나눈다
  let rz = 0; const refit = () => { clearTimeout(rz); rz = setTimeout(() => { fit(); if (pop && innerWidth !== pop.w) closePop(true); if (vol && innerWidth !== vol.w) closeVol(); if (page && page.score && page.score.resize()) { page.row = null; page.score.at(page.at, 0); const at = page.score.bars.get(page.tl.bars[page.at].n); if (at) reveal(at.row, true); } }, 120); }, watch = window.ResizeObserver ? new ResizeObserver(refit) : null;
  function leave() { CH.help.endTour(true); if (page && page.keys) remember(); stop(true); player.sung = player.acc = null; closePop(true); closeVol(); closeSheet(); hideToast(); if (watch) watch.disconnect(); page = null; }
  /** 다음에 이어서 부를 자리를 적어 둔다(구경만 한 곡은 빼고). sp: 거기서부터 그 파트의 음 몇 개의 오선 자리 */
  function remember() { const P = page; if (!P.used) return; const b = P.tl.bars[P.at], sp = []; for (const e of P.tl.lines[P.keys[0]]) { if (e.end <= b.t + 0.06) continue; sp.push([e.heads[0].sp, e.heads[0].w >= 24 ? 1 : 0]); if (sp.length === 8) break; } st.last = { id: P.id, i: P.at, n: b.n, part: P.part, sp }; save(); }

  /** 고른 파트를 소리와 악보에 */
  function setPart() {
    const P = page, part = partOf(P.id), half = halfOf(P.id, P.song), more = half === 'both' ? '' : ' ' + HALF[half]; P.part = part; P.keys = half === 'both' ? [part + 'U', part + 'L'] : [part + half]; tint(part); P.done = doneOf(P.id, part).set; player.part = part; player.mine = new Set(P.keys); player.refresh(); P.score.show({ part, keys: P.keys }); ready(P); if (!player.playing) P.score.at(P.at, 0);
    P.el.chip.replaceChildren(SHORT[part] + more, icon('down')); P.el.chip.setAttribute('aria-label', `내 파트 ${PART[part]}${more}, 바꾸기`);
    const tips = P.song.tips[part] || []; P.el.tips.replaceChildren(h('b', {}, '알아 두기'), h('span', {}, tips.map((t) => h('span', {}, t))), icon('down')); P.el.tips.hidden = !tips.length; if (P.el.play.firstChild) fit();
  }
  // ── 부르기 ─────────────────────────────────────────────────
  /** 내 파트가 from번째 마디부터 처음 내는 음 */
  function firstNote(from) {
    const P = page, t0 = P.tl.bars[from].t; let t = Infinity, ev = [];
    for (const k of P.keys) for (const e of P.tl.lines[k]) if (e.end > t0 + 0.06) { const a = Math.max(e.t, t0); if (a < t - 0.001) { t = a; ev = [e]; } else if (a < t + 0.001 && !ev.some((x) => x.p === e.p)) ev.push(e); break; }
    return { t, ev };
  }
  const lead = (from) => { const f = firstNote(from), B = page.tl.bars, two = B[Math.min(B.length - 1, from + 1)]; return f.ev.length && f.t < two.t + two.dur - 0.01 ? f.ev.map((e) => e.p) : []; };
  /** 피아노 녹음이 열리기를 잠깐 기다린다. 오래 걸리면 만든 소리로 먼저 시작한다. whole: 반주까지 칠 것인지 */
  async function piano(whole) { const back = whole && !!page.acc && st.band, need = back ? !CH.piano.wide : !CH.piano.ready; if (!need) return; const t = setTimeout(() => toast('피아노를 준비하고 있어요.', 60000), 500); await Promise.race([back ? CH.piano.more() : CH.piano.load(), new Promise((r) => setTimeout(r, 6000))]); clearTimeout(t); hideToast(); }
  /** 지금 부를 수 있는 범위(연주 차례): 구간 반복이면 그 구간, 아니면 곡 전체 */
  const limits = () => (page.rep ? [page.rep.i0, page.rep.i1] : [0, page.tl.bars.length - 1]);
  /** from번째 마디부터 곡의 끝까지(구간 반복이면 구간만 되풀이해서). quick: 세지 않고, round: 구간을 한 바퀴 돈 다음인지(뒤로 가서 다시 시작할 때 이어 준다) */
  async function play(from, { quick, round = false } = {}) {
    const P = page, my = (P.turn = {}); P.goal = null; closePop(true); hideToast(); if (!(await player.unlock())) { if (P.turn === my) P.turn = null; toast('소리를 켜지 못했어요. 시작 단추를 한 번 더 눌러 주세요.'); return; } if (P !== page || P.turn !== my) return;
    await piano(true); if (P !== page || P.turn !== my) return; if (useBand(P) && !P.tape) { toast('반주를 여는 중이에요.', 60000); await openTape(P); if (P !== page || P.turn !== my) return; if (P.tape) hideToast(); }
    await sing(P); if (P !== page || P.turn !== my) return;
    const [i0, i1] = limits(); if (from < i0 || from > i1) from = i0; P.used = true; P.row = null; P.was = null; P.round = round; P.over = null; P.el.here.hidden = true;      // was: 이번에 시작한 뒤로 마지막에 부른 마디, round: 구간을 한 바퀴 돌았는지
    player.start({ tl: P.tl, i0, i1, loop: !!P.rep, from, count: !quick, lead, tape: useBand(P) ? P.tape : null, sung: howOf(P) === 'voice' ? P.sung : null, acc: P.acc, onEnd: (why) => { stop(); if (why === 'end') { go(0, true); P.over = P.tl.bars.length - 1; remember(); } } }); track(true); keepOn(); ui(); cancelAnimationFrame(raf); frame(); if (!st.me && !st.them && !backed(P)) toast(MUTED);
  }
  function stop(quiet) { const was = player.playing, P = page; if (P) P.turn = null; if (player.ctx) player.halt(); follow = false; cancelAnimationFrame(raf); letOff(); if (P && P.keys && !quiet) { P.el.count.hidden = true; P.el.here.hidden = true; ui(); if (was) { P.score.at(P.at, 0); put(P.at, 0); remember(); if (wide()) drawSide(); } } }
  const jump = (i) => play(i), busy = () => player.playing || !!page.turn;      // busy: 부르는 중이거나, 시작을 누르고 피아노가 열리기를 기다리는 중
  function frame() { if (!player.playing || !page) return; const p = player.pos(); if (p) draw(p); raf = requestAnimationFrame(frame); }
  function draw(p) {
    const P = page, E = P.el, go = p.kind === 'pass', row = P.score.at(p.i, p.k, go ? p.sec : null, { next: go && p.i < player.i1 ? p.i + 1 : -1, speed: player.speed }), num = go ? '' : String(p.num), full = P.tl.bars[p.i].ticks; if (E.count.textContent !== num) { E.count.textContent = num; E.count.hidden = !num; }
    if (p.i !== P.at || !P.row) { P.at = p.i; if (!P.drag) { E.seek.value = p.i; label(p.i); } } if (!P.drag) put(p.i, p.k / full); if (go) { if (P.was > p.i) P.round = true; P.was = p.i; if (p.k > full * 0.6) sang(p.i); }
    if (!follow) { const ok = seen(zone(row, p.i, visit(p.i).b)); E.here.hidden = ok; if (ok && performance.now() - touched > 1500) { track(true); P.step = -1; } }
    const came = row !== P.row; if (follow && !pop) chase(p, row); else { P.row = row; P.step = -1; } if (came && num) E.count.style.top = `${roomy(row)}px`;
  }
  /** 지금 줄의 위와 아래 가운데 넓은 쪽의 한가운데 */
  const roomy = (row) => { const [a, z] = area(), [r0, r1] = box(row), y = spot(), t = Math.max(a, r0 - y), u = Math.min(z, r1 - y), half = page.el.count.offsetHeight / 2 + 6; return z - u >= t - a ? Math.min(z - half, (u + z) / 2) : Math.max(a + half, (a + t) / 2); };
  /** 멈춰 있을 때 시작할 마디 옮기기 */
  function go(i, look) { const P = page; P.goal = P.over = null; P.at = i; P.el.seek.value = i; label(i); put(i, 0); const row = P.score.at(i, 0); if (look && row) reveal(row); }

  // ── 지금 자리 막대 ─────────────────────────────────────────
  function seekBar(P) {
    const E = P.el, N = P.tl.bars.length;
    E.seek = h('input', { type: 'range', min: 0, max: N - 1, step: 1, value: 0, 'aria-label': '곡에서 시작할 마디' }); E.seek.oninput = () => { const [lo, hi] = limits(), v = Math.max(lo, Math.min(hi, +E.seek.value)); E.seek.value = v; P.drag = true; label(v); put(v, 0); if (!player.playing) go(v, true); }; E.seek.onchange = () => { P.drag = false; if (busy()) jump(+E.seek.value); };
    E.fill = h('i', { class: 'fill' }); E.off0 = h('i', { class: 'off' }); E.off1 = h('i', { class: 'off' }); E.knob = h('i', { class: 'knob' }); E.line = h('div', { class: 'track' }, E.fill, E.off0, E.off1); E.pos = h('output', {}); E.tip = h('i', { class: 'tip' });
    const box = h('div', { class: 'slot' }, E.seek, E.line, E.knob, E.tip), at = (e) => { const r = E.line.getBoundingClientRect(); E.seek.value = Math.max(0, Math.min(N - 1, Math.floor(((e.clientX - r.left) / r.width) * N))); E.seek.dispatchEvent(new Event('input')); }, end = () => { if (P.held == null) return; P.held = null; box.classList.remove('held'); E.seek.dispatchEvent(new Event('change')); };
    box.onpointerdown = (e) => { if (e.button) return; e.preventDefault(); P.held = e.pointerId; box.classList.add('held'); try { box.setPointerCapture(e.pointerId); } catch (x) { /* 없어도 됨 */ } at(e); }; box.onpointermove = (e) => { if (P.held === e.pointerId) at(e); }; box.onpointerup = box.onpointercancel = end;
    return h('div', { class: 'seek' }, h('button', { type: 'button', class: 'first', 'aria-label': '처음으로', onclick: top }, icon('first')), (E.redo = h('button', { type: 'button', class: 'redo', 'aria-label': '한 마디 뒤로', onclick: back }, icon('redo'), h('span', {}, '한 마디', h('i', {}, ' 뒤로')))), box, E.pos);
  }
  /** 한 마디 뒤로. 부르는 중이면 멈추거나 세지 않고 바로 앞 마디부터 다시 나오고(시작하려고 세던 중이면 그 마디부터 다시 센다), 멈춰 있으면 시작할 자리만 옮긴다. 잇달아 누르면 그만큼 더 뒤로 간다.
   *  구간 반복 중에는 구간 안에서만 움직인다. 한 바퀴 돌아 처음 마디에 와 있으면, 방금 부른 것은 구간의 마지막 마디다. 끝까지 부르고 저절로 멈춘 다음에도 마지막 마디로 간다(over) */
  function back() {
    const P = page, [lo, hi] = limits(), on = player.playing, p = on && player.pos(), counting = p && p.kind === 'count', begun = P.was != null, now = performance.now();
    let i = (P.goal != null && now - P.backed < 1200 ? P.goal : counting && begun ? P.was + 1 : !on && P.over != null ? P.over + 1 : P.at) - 1; if (i < lo || i > hi) i = on && P.round ? hi : lo;
    if (!busy()) return go(i, true); P.at = i; play(i, { quick: on && (!counting || begun), round: on && P.round }); P.goal = i; P.backed = now;      // goal: 방금 이 단추로 간 마디. 짧은 마디에서 잇달아 눌러도 거기서부터 더 뒤로 가게 잠깐 기억한다
  }
  /** 처음으로(구간 반복이면 구간의 처음으로) */
  const top = () => { const i = limits()[0]; if (busy()) jump(i); else go(i, true); };
  function put(i, part) { const P = page, E = P.el, f = (i + part) / P.tl.bars.length; E.fill.style.transform = `scaleX(${f.toFixed(5)})`; E.knob.style.transform = `translateX(${(f * (P.span || 0)).toFixed(1)}px)`; }
  function label(i) { const P = page, b = P.tl.bars[i], many = P.tl.bars.some((x) => x.n === b.n && x.pass !== b.pass), say = `${b.n}마디${many ? (b.pass ? ' ②' : ' ①') : ''}`; P.el.pos.textContent = say; P.el.seek.setAttribute('aria-valuetext', say); if (P.held != null) { P.el.tip.textContent = say; const w = P.el.tip.offsetWidth / 2, W = P.span; P.el.tip.style.transform = `translateX(${Math.max(-40, Math.min(W + 60 - 2 * w, ((i + 0.5) / P.tl.bars.length) * W - w)).toFixed(1)}px)`; } }

  // ── 화면 따라가기 ──────────────────────────────────────────
  // 작대기가 줄의 가운데쯤 오면, 지금 부르는 내 오선과 가사는 남긴 채 다음 줄의 내 오선과 가사가 보이게 미리 내려간다. 둘이 한 화면에 안 들어가면 줄이 끝나기 바로 앞에 넘긴다.
  // 손으로 넘기면(브라우저가 넘기기를 시작하면 pointercancel이 온다) 멈추고 "연주 위치로 돌아가기" 단추를 보여 준다
  const LATE = 0.6, SOON = 3, TURN = 1.3;      // 줄이 이만큼(그 줄의 시간에서 차지하는 몫) 남으면, 짧은 줄은 이만큼(초) 남으면 내려간다 · 둘 다 보일 수 없을 때 넘기는 때(끝나기 몇 초 전)
  let goal = null;                    // 부드럽게 옮겨 가는 중이면 { y: 다 갔을 때의 자리, end }. 가는 중에도 다 간 뒤의 화면으로 셈한다
  const track = (on) => { follow = on; };      // 따라가기 켜고 끄기
  const area = () => { const e = main.querySelector('.top'); return [getComputedStyle(e).position === 'sticky' ? e.offsetHeight : 0, innerHeight - page.el.panel.offsetHeight]; };
  const spot = () => (goal && performance.now() < goal.end ? goal.y : scrollY), base = () => page.el.score.getBoundingClientRect().top + scrollY;
  const box = (row) => { const t = base() + row.el.offsetTop; return [t, t + row.el.offsetHeight]; };
  /** 부르는 차례로 i~j번째 마디(같은 줄)의 내 오선과 가사의 높이 [위, 아래] */
  const zone = (row, i, j) => { const from = new Map(); let a = Infinity, b = -Infinity; for (let k = i; k <= j; k++) { const q = page.tl.bars[k]; a = Math.min(a, q.n); b = Math.max(b, q.n); from.set(q.n, q.from[page.part]); } const y = base(); return page.score.zone(row, a, b, from).map((v) => v + y); };
  const seen = ([a, b]) => { const [t, z] = area(), y = spot(); return a >= y + t - 2 && b <= y + z + 2; }, EDGE = 6;      // EDGE: 위아래 끝에 남기는 틈
  function glide(y, now) {
    y = Math.max(0, Math.min(document.documentElement.scrollHeight - innerHeight, Math.round(y))); if (y < EDGE) y = 0;      // 맨 위의 줄을 보여 줄 때 화면이 1, 2점만 밀리지 않게
    if (Math.abs(y - spot()) < 2) return;
    const calm = now || matchMedia('(prefers-reduced-motion: reduce)').matches; goal = calm ? null : { y, end: performance.now() + 900 }; scrollTo({ top: y, behavior: calm ? 'auto' : 'smooth' });
  }
  /** 이 줄을 보여 준다. 다음 줄까지 다 보이면 그대로 두고, 아니면 줄을 맨 위로(그래도 내 오선과 가사가 안 보이면 보이는 데까지 더). force: 다 보이더라도 맨 위로 */
  function reveal(row, force, now) {
    const [t, z] = area(), [r0, r1] = box(row), R = page.score.rows, nx = R[R.indexOf(row) + 1], y = spot(); if (!force && r0 >= y + t - 2 && (nx ? Math.min(box(nx)[1], r1 + nx.h) : r1) <= y + z + 2) return;
    const [m0, m1] = page.score.zone(row).map((v) => v + base()); glide(Math.max(r0 - t - EDGE, Math.min(m1 - z + EDGE, m0 - t - EDGE)), now);
  }
  /** i번째 마디가 든 줄을 언제 들어와 언제 떠나고(곡의 초), 그다음 어느 줄의 몇 번째부터 몇 번째 마디로 가는지. 곡이나 반복하는 구간의 마지막 줄이면 to는 null */
  function visit(i) {
    const P = page, S = P.score, B = P.tl.bars, [i0, i1] = limits(), V = P.visit; if (V && V.tl === P.tl && V.rows === S.rows && i >= V.a && i <= V.b && V.i0 === i0 && V.i1 === i1) return V;
    const at = (k) => S.bars.get(B[k].n).row, row = at(i), end = (k) => { const r = at(k); while (k < i1 && at(k + 1) === r) k++; return k; }; let a = i; while (a > i0 && at(a - 1) === row) a--; const b = end(i);
    return (P.visit = { tl: P.tl, rows: S.rows, i0, i1, a, b, t0: B[a].t, t1: B[b].t + B[b].dur, to: b < i1 ? { row: at(b + 1), a: b + 1, b: end(b + 1) } : null });
  }
  /** 부르는 동안 화면이 바뀔 때마다. P.step: 0 줄에 막 들어옴, 1 다음 줄이 아직 덜 보임, 2 다 보임, -1 처음부터 다시 봄(창을 닫거나 구간 반복을 바꾼 뒤) */
  function chase(p, row) {
    const P = page, V = visit(p.i); if (row !== P.row || P.step < 0) { const first = !P.row; P.row = row; P.step = 0; if (first || !seen(zone(row, p.i, V.b))) reveal(row); }
    if (p.kind !== 'pass' || !V.to || P.step === 2) return; const all = (V.t1 - V.t0) / player.speed, left = (V.t1 - p.sec) / player.speed, last = left <= Math.min(TURN, all * 0.4); if (P.step ? !last && p.i === P.by : left > Math.max(all * LATE, Math.min(SOON, all * 0.8))) return; P.by = p.i;
    const R = P.score.rows, [t, z] = area(), [m0, m1] = zone(row, p.i, V.b), [q0, q1] = zone(V.to.row, V.to.a, V.to.b), [r0] = box(row), [n0, n1] = box(V.to.row), near = R.indexOf(V.to.row) === R.indexOf(row) + 1, top = (y) => y - t - EDGE, foot = (y) => y - z + EDGE;
    if (seen([q0, q1])) { P.step = 2; return; } const lo = foot(Math.max(m1, q1)), hi = top(Math.min(m0, q0));
    if (lo <= hi) { P.step = 2; glide(Math.max(lo, Math.min(hi, n0 > r0 ? Math.max(top(r0), foot(n1)) : top(n0)))); } else if (last) { P.step = 2; const show = Math.min(foot(q1), top(q0)); glide(near ? show : Math.max(top(n0), show)); }
    else if (!P.step) { P.step = 1; if (near) glide(Math.max(spot(), top(m0))); }      // 둘 다는 안 들어간다: 지금 줄이 가려지지 않는 데까지만 내려가 두고, 끝나기 바로 앞에 넘긴다
  }
  for (const ev of ['wheel', 'touchmove', 'pointercancel']) addEventListener(ev, (e) => { if (page && player.playing && !(e.target.closest && e.target.closest('.panel, .back, .side'))) { if (follow) track(false); goal = null; touched = performance.now(); } }, { passive: true });

  /** 마디 번호 → 연주 차례의 몇 번째. 되풀이 첫 번에 다른 줄을 부르는 곳은 파트로 나뉘는 두 번째를 고른다 */
  function indexOf(n) {
    const P = page, L = P.tl.bars.filter((b) => b.n === n); if (!L.length) return 0; const cur = P.tl.bars[P.at], twice = player.playing && P.tl.bars.some((b) => b.n === cur.n && b !== cur);
    return ((twice && L.find((b) => b.pass === cur.pass)) || (L[0].from[P.part] !== P.part ? L[L.length - 1] : L[0])).i;
  }
  /** 마디를 누르면 나오는 작은 창 */
  let pop = null; function closePop(quiet) { if (!pop) return; const { el, at } = pop, inside = el.contains(document.activeElement); pop = null; el.remove(); at.classList.remove('at'); if (quiet) return; if (inside && at.isConnected) at.focus({ preventScroll: true }); if (page) page.step = -1; }
  CH.ui.opening.push(() => closePop(true));
  function onBar(n) {
    const P = page, at = P.score.bars.get(n).el, same = pop && pop.at === at; closePop(true); if (same) return; hideToast();
    const R = P.rep, M = P.mark, inn = R && n >= R.a && n <= R.b, need = M && (M.a == null ? 'a' : 'b'); let i = indexOf(n); if (inn) { const k = P.tl.bars.findIndex((b, j) => b.n === n && j >= R.i0 && j <= R.i1); if (k >= 0) i = k; }      // need: 시작과 끝 가운데 아직 안 고른 것
    const b = P.tl.bars[i], many = P.tl.bars.some((x) => x.n === n && x.pass !== b.pass), key = (say, on, cls, ic, now) => h('button', { type: 'button', class: cls, 'aria-pressed': now ? 'true' : null, onclick: on }, icon(ic), h('span', {}, say)), edge = (k, say, ic) => key(say, () => mark(k, i), (k === 'a' ? 'from' : 'upto') + (need === k ? ' main' : ''), ic, (R || M || {})[k] === n);
    const start = () => { const out = R && !inn; if (out) setRep(null); play(i); if (out) toast('누른 마디가 구간 밖이라 구간 반복을 껐어요.'); };
    const el = h('div', { class: 'pop', role: 'dialog', 'aria-label': `${n}마디에서 할 일`, tabindex: '-1' }, h('header', {}, h('b', { class: 'bt' }, book(`${n}마디`) + (many ? (b.pass ? ' ②' : ' ①') : '')), key('첫 음 듣기', () => pitch(i), 'one', 'one'), h('button', { type: 'button', class: 'x', 'aria-label': '닫기', onclick: () => closePop() }, icon('close'))),
      h('div', { class: 'go' }, key('여기서부터 시작', start, need ? 'play1' : 'play1 main', 'play'), edge('a', '구간 반복 시작', 'from'), edge('b', '구간 반복 끝', 'upto'), (inn || (M && M.i === i)) && key('구간 반복 끄기', repOff, 'quit', 'close')));
    at.classList.add('at'); pop = { el, at, w: innerWidth }; main.append(el);
    const B = at.getBoundingClientRect(), Q = main.getBoundingClientRect(), W = el.offsetWidth, H = el.offsetHeight, [t0, t1] = area(), below = B.bottom + 10 + H <= t1 - 4, above = B.top - 10 - H >= t0 + 4, y = below ? B.bottom + 10 : above ? B.top - 10 - H : Math.max(t0 + 4, t1 - 4 - H), mid = B.left + B.width / 2, x = Math.max(Q.left + 8, Math.min(Q.right - W - 8, mid - W / 2));
    el.style.left = `${x - Q.left}px`; el.style.top = `${y - Q.top}px`; el.style.setProperty('--ax', `${Math.max(24, Math.min(W - 24, mid - x))}px`); if (below || above) el.classList.add(below ? 'below' : 'above'); el.focus({ preventScroll: true });
  }
  document.addEventListener('click', (e) => { if (pop && !pop.el.contains(e.target) && !(e.target.closest && e.target.closest('.bar'))) closePop(true); }, true);
  /** i번째 마디부터 내 파트가 처음 내는 음. 시작할 자리도 그리로 옮겨 둔다 */
  async function pitch(i) {
    const P = page; closePop(true); if (player.playing) stop(); go(i); if (!(await player.unlock()) || P !== page) return; await piano(); if (P !== page || player.playing) return; const f = firstNote(i); if (!f.ev.length) { toast('여기부터 끝까지는 내 파트가 쉬어요.'); return; }
    const e = f.ev[0], b = P.tl.bars[e.t < P.tl.bars[i].t ? i : e.i], at = P.score.bars.get(b.n); player.note(f.ev.map((x) => x.p), 1.8); P.score.light(f.ev.flatMap((x) => x.heads)); if (at) reveal(at.row); toast(`${b.n}마디 첫 음: ${f.ev.map(name).join(', ')}`);
  }
  /** 음 이름: 도레미파솔라시와 올림, 내림 */
  function name(e) { const sp = e.heads[0].sp, L = (((sp + 2) % 7) + 7) % 7, oct = Math.floor((sp + 2) / 7), nat = 60 + 12 * oct + [0, 2, 4, 5, 7, 9, 11][L], d = e.p - nat; return '도레미파솔라시'[L] + ({ 1: '♯', '-1': '♭', 2: ' 겹올림', '-2': ' 겹내림' }[d] || ''); }

  // ── 구간 반복: 마디를 눌러 시작과 끝을 고르면, 그 사이를 되풀이한다(돌아갈 때마다 박자를 다시 센다). 곡을 나가면 풀린다 ──
  /** a~b마디를 반복한다(비우면 푼다). 두 번 부르는 마디면 at(연주 차례)이 든 쪽, 그런 쪽이 없으면 짧은 쪽, 길이도 같으면 파트로 나뉘는 뒤쪽 */
  function setRep(a, b, at = -1) {
    const P = page; let best = null; if (a != null) P.tl.bars.forEach((x, i) => { if (x.n !== a) return; const j = P.tl.bars.findIndex((y, k) => k >= i && y.n === b); if (j < 0) return; const has = at >= i && at <= j, d = best ? j - i - (best.i1 - best.i0) : 0, later = best && x.from[P.part] === P.part && P.tl.bars[best.i0].from[P.part] !== P.part; if (!best || (has && !best.has) || (has === best.has && (d < 0 || (!d && later)))) best = { a, b, i0: i, i1: j, has }; });
    P.rep = best; P.mark = null; drawRep();
  }
  /** 고른 구간을 악보, 막대, 아래 줄에 보여 준다 */
  function drawRep() {
    const P = page, E = P.el, R = P.rep, M = P.mark, N = P.tl.bars.length, [say, quit] = E.loop.querySelectorAll('span, button'), was = E.loop.hidden; P.score.setRange(R ? [R.a, R.b] : M && [M.a, M.b]);
    E.off0.style.width = R ? `${(R.i0 / N) * 100}%` : '0'; E.off1.style.left = R ? `${((R.i1 + 1) / N) * 100}%` : '100%'; E.loop.hidden = !R && !M; E.loop.classList.toggle('half', !!M); if (R || M) { say.textContent = R ? `${R.a === R.b ? R.a : `${R.a}–${R.b}`}마디 반복` : M.a != null ? `${M.a}마디부터 · 끝 마디를 고르세요` : `${M.b}마디까지 · 시작 마디를 고르세요`; quit.textContent = R ? '끄기' : '취소'; }
    P.step = -1; if (was !== E.loop.hidden) fit();
  }
  /** 마디 창에서 구간의 시작(a)이나 끝(b)으로 i번째 마디를 고른다. 둘 다 정해지면 반복이 켜진다. 거꾸로 골라도 두 마디 사이가 구간이 된다 */
  function mark(k, i) {
    const P = page, n = P.tl.bars[i].n, o = k === 'a' ? 'b' : 'a', R = P.rep, M = P.mark, other = R ? (k === 'a' ? n <= R.b : n >= R.a) && R[o] : M && M[o], on = player.playing; closePop(true);      // 켜져 있던 구간을 벗어나게 고르면, 새 구간을 고르기 시작한 것으로 본다
    if (other == null || other === false) { P.rep = null; P.mark = { [k]: n, i }; if (on) { if (R) player.range(0, P.tl.bars.length - 1, false); } else if (k === 'a') go(i); drawRep(); const at = P.score.bars.get(n); if (!on && at) { const [, z] = box(at.row), y = spot() + area()[1]; if (z > y) glide(spot() + z - y + EDGE); } return; }      // 아래에 새로 나온 줄이 방금 누른 마디를 가리면 그만큼만 올린다
    setRep(Math.min(n, other), Math.max(n, other), M ? M.i : i); const { i0, i1 } = P.rep; if (!on) { if (P.turn) play(i0); else go(i0, true); return; } const p = player.pos(), at = p ? p.i : P.at; if (at < i0 || at > i1 || !player.range(i0, i1, true)) play(i0);
  }
  /** 구간 반복을 끄거나 고르던 것을 그만둔다. 자리도 소리도 그대로 이어 간다 */
  function repOff() { const P = page, was = P.rep; closePop(true); P.rep = P.mark = null; drawRep(); if (was && player.playing && !player.range(0, P.tl.bars.length - 1, false)) play(P.at, { quick: true }); }

  // ── 속도와 더 보기 ────────────────────────────────────────
  function speedSheet() {
    const P = page, o = h('output', { class: 'pct bt' }), L = [50, 60, 70, 80, 90, 100], chips = h('div', { class: 'chips even' }, L.map((v) => h('button', { type: 'button', onclick: () => set(v) }, h('b', {}, `${v}%`))));
    const set = (v) => { v = Math.max(40, Math.min(130, v)); player.setSpeed(v / 100); const k = own(P.id); if (v === 100) delete k.speed; else k.speed = v / 100; save(); show(); ui(); }, now = () => Math.round(player.speed * 100), show = () => { o.textContent = `${now()}%`; [...chips.children].forEach((c, i) => c.setAttribute('aria-pressed', String(L[i] === now()))); };
    sheet(book('속도'), h('div', { class: 'step wide' }, h('button', { type: 'button', 'aria-label': '5% 느리게', onclick: () => set(now() - 5) }, icon('minus')), o, h('button', { type: 'button', 'aria-label': '5% 빠르게', onclick: () => set(now() + 5) }, icon('plus'))), chips, h('p', { class: 'dim' }, '느리게 해도 음 높이는 그대로예요. 곡마다 따로 기억해요.')); show();
  }
  function setSheet() {
    const P = page, part = (t, ...x) => h('section', {}, h('h3', {}, t), x);
    sheet(book('더 보기'),
      h('button', { type: 'button', class: 'howto', onclick: guide }, h('i', {}, '?'), h('span', {}, '쓰는 법'), icon('next')),
      CH.voices[P.id] && part('들을 소리', h('div', { class: 'hear' }, hows()), h('p', { class: 'dim' }, lines([...SUNG, ['노래: CHiAKi (DiffSinger)']]))),
      part('악보 크기', seg(st.zoom, [['s', '작게'], ['m', '보통'], ['l', '크게']], (v) => { st.zoom = v; save(); P.score.size = v; P.score.layout(); P.row = null; P.score.at(P.at, 0); const at = P.score.bars.get(P.tl.bars[P.at].n); if (at) reveal(at.row, true); })),
      h('div', { class: 'togs' }, toggle('click', '메트로놈', () => { player.click = st.click; })));
  }
  function ui() {
    const P = page, E = P && P.el; if (!E || !E.play) return; const on = player.playing; E.play.replaceChildren(icon(on ? 'pause' : 'play')); E.play.setAttribute('aria-label', on ? '멈추기' : '시작하기'); if (E.how) E.how.hidden = useBand(P); E.pct.textContent = `${Math.round(player.speed * 100)}%`; E.speed.say('속도'); E.speed.classList.toggle('changed', Math.round(player.speed * 100) !== 100);
    ears();
  }

  // 부르는 동안 휴대폰 화면이 꺼지지 않게(되는 기기에서만)
  async function keepOn() { try { if (navigator.wakeLock && !wake) { wake = await navigator.wakeLock.request('screen'); wake.onrelease = () => { wake = null; }; if (!player.playing) letOff(); } } catch (e) { wake = null; } }
  function letOff() { if (wake) { try { wake.release(); } catch (e) { /* 이미 풀림 */ } wake = null; } }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && player.playing) keepOn(); if (document.hidden && page && page.keys) remember(); });

  // ── 새로 올린 것 알아채기 ── 설치한 앱은 며칠씩 켜져 있기도 하고 새로 고침 단추도 없다. 다른 데 갔다가 돌아오거나 곡을 옮길 때, 전에 본 지 5분이 넘었으면(인터넷이 안 돼서 못 봤으면 바로) 새로 올린 것이 있는지 본다.
  // 있으면 소리가 나지 않고 창도 닫혀 있을 때 새로 열고, 보던 곡의 보던 마디로 돌아간다. 맥에서 파일로 열었을 때는 하지 않는다(CH.src.newer가 없음)
  const BACK = 'choir-back', DONE = 'choir-renewed', LONG = 3e5; let looked = Date.now(), newer = false;
  /** 방금 새로 열었는지. 인터넷이 아주 느리면 새로 열어도 받아 둔 옛것이 또 나올 수 있는데, 그때 자꾸 다시 열지 않게 5분에 한 번만 */
  const just = () => { try { if (Date.now() - (+sessionStorage.getItem(DONE) || 0) < LONG) return true; sessionStorage.setItem(DONE, Date.now()); return false; } catch (e) { return !!CH.src.old; } };
  const renew = () => { if (!newer || player.playing || document.hidden || CH.ui.open || CH.help.on || just()) return false; newer = false; try { if (page && page.keys) { remember(); sessionStorage.setItem(BACK, JSON.stringify({ id: page.id, i: page.at })); } } catch (e) { /* 처음 자리로 */ } location.reload(); return true; };
  const look = async (now) => { if (renew() || !CH.src.newer || document.hidden || (now !== true && Date.now() - looked < LONG)) return; looked = Date.now(); const v = await CH.src.newer(); if (v === null) looked = 0; else if (v) { newer = true; renew(); } };
  document.addEventListener('visibilitychange', look); addEventListener('online', look);

  // ── 길 찾기와 단추 ─────────────────────────────────────────
  function route() { if (!st.part) return choose(); const id = decodeURIComponent(location.hash.replace(/^#\/?/, '')); if (!CH.list.some((s) => s.id === id && !shut(s))) home(); else if (!page || page.id !== id) openSong(id); if (CH.src.newer) look(); }
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; app.dataset.side = st.side ? 'on' : 'off';
  let open = false; addEventListener('hashchange', () => { if (open) route(); }); addEventListener('resize', refit); wideQ.addEventListener && wideQ.addEventListener('change', () => { if (st.part && open) { drawSide(); refit(); if (page && page.keys) ui(); } });
  addEventListener('choir-out', () => { if (player.playing) stop(); });      // 카톡에서 브라우저로 넘어갈 때(kakao.js) 소리가 두 군데서 나지 않게
  addEventListener('click', (e) => { const b = e.detail && e.composedPath().find((x) => x.matches && x.matches('.panel button')); if (b) b.blur(); });      // 눌러 둔 단추가 스페이스를 가로채지 않게(누르는 사이에 단추 안의 그림이 바뀌므로 지나온 길에서 찾는다)
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { closeVol(); if (CH.ui.open) closeSheet(); else closePop(); return; } if (!page || !page.keys || CH.ui.open || CH.help.on || e.metaKey || e.ctrlKey || e.altKey) return; const inp = e.target.closest && e.target.closest('input, button, a, summary');
    if (e.key === ' ' && (!inp || inp.matches('.bar, input'))) { e.preventDefault(); if (player.playing) stop(); else play(page.at); } else if (e.key === 'Home' && !(inp && inp.matches('input'))) { e.preventDefault(); top(); } else if ((e.key === 'ArrowLeft' || e.key === 'ArrowRight') && !(inp && inp.matches('input'))) { e.preventDefault(); if (e.key === 'ArrowLeft') return back(); const i = Math.min(limits()[1], page.at + 1); if (player.playing) play(i, { quick: true }); else go(i, true); }
  });
  CH.debug = { player, draw, track, look, rep: setRep, get page() { return page; }, st };
  CH.src.list().then(() => { open = true; if (CH.src.old) looked = 0; try { const b = JSON.parse(sessionStorage.getItem(BACK)); sessionStorage.removeItem(BACK); if (b) want = { id: b.id, i: +b.i || 0 }; } catch (e) { /* 저장이 막힌 기기 */ } route(); }, () => app.replaceChildren(h('main', { class: 'wait' }, h('p', {}, CH.src.sorry || '곡 목록을 열지 못했어요. site 폴더가 통째로 있는지 확인해 주세요.'))));
})(window.CH);
