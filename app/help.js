// 물음표를 누르면 나오는 "쓰는 법"과, 처음 한 번만 짚어 주는 안내
(function (CH) {
  'use strict';
  const { h, svg, icon, pair, book, sheet, closeSheet, toast, st, save, mouse, TOUR } = CH.ui;
  const WAY = [[true, false, '내 파트만 켜고', '들으면서 음을 익혀요'], [true, true, '다른 파트도 켜고', '함께 맞춰 불러요'], [false, true, '내 파트를 끄고', '혼자 불러 봐요']];

  /** 악보에서 칠해진 한 마디. "악보의 마디"가 무엇인지 글 없이도 알아보게 진짜 악보처럼 그린다 */
  const measure = () => { const note = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="2.300" transform="rotate(-20 ${x} ${y})"/><path d="M${x + 2.7} ${y - 0.8}V${y - 12}"/>`; return svg('0 0 50 40', 'bar1', `<rect x="11" y="6.500" width="28" height="27" rx="1.500"/><path class="s" d="M0 12h50M0 16h50M0 20h50M0 24h50M0 28h50"/><path d="M11 12v16M39 12v16"/>${note(18, 26)}${note(29, 22)}`); };
  /** 연습하는 순서 세 단계 */
  const steps = () => h('ol', { class: 'way' }, WAY.map(([me, them, t, say], i) => h('li', {}, h('b', { class: 'no' }, String(i + 1)), pair(me, them), h('span', {}, h('b', {}, t), say))));

  /** 쓰는 법. again: 처음 안내를 다시 보여 줄 수 있으면 그 함수 */
  function guide({ player, again }) {
    const row = (pic, t, say) => h('li', {}, h('span', { class: 'pic' }, typeof pic === 'string' ? icon(pic) : pic), h('span', {}, h('b', {}, t), say)), test = async () => { if (await player.unlock()) { player.note([69], 1.4); toast('방금 피아노 소리가 났어요. 안 들렸으면 음량을 올려 보세요.', 6000); } else toast('소리를 켜지 못했어요. 한 번 더 눌러 주세요.'); }, has = (x) => CH.accs[x.id] || CH.bands[x.id], open = CH.list.filter((x) => !x.hold), some = open.some(has), every = open.every(has);      // some: 반주가 있는 곡이 있는지, every: 열린 곡에 모두 있는지
    sheet(book('쓰는 법'),
      h('section', {}, h('h3', {}, '이 순서로 연습해 보세요'), steps()),
      h('section', {}, h('h3', {}, '무엇을 누르면'), h('ul', { class: 'does' },
        row(measure(), '악보의 마디', '거기서부터 시작하거나, 첫 음만 들어 볼 수 있어요'),
        row('loop', '구간 반복', '마디를 눌러 "구간 반복 시작"을, 다른 마디를 눌러 "구간 반복 끝"을 고르면 그 사이를 반복해요'),
        row(h('em', {}, '메조'), '오른쪽 위 파트 이름', '파트를 바꿔요. 모든 곡을 다 바꿀 수도, 이 곡만 바꿀 수도 있어요'),
        Object.keys(CH.voices).length > 0 && row('mic', '멜로디, 목소리', '파트를 피아노 멜로디로 들을지, AI가 부른 목소리로 들을지 골라요'),
        row('loud', some ? '내 파트, 다른 파트, 반주' : '내 파트, 다른 파트', (mouse() ? '누르면 켜지거나 꺼져요. 마우스를 올리면 크기를 바꾸는 막대가 나와요' : '누르면 켜지거나 꺼지고, 크기를 바꾸는 막대가 나와요. 꾹 누르면 막대만 나와요') + (some && !every ? '. 반주는 준비된 곡에만 있어요' : '')),
        row('redo', '한 마디 뒤로', '방금 부른 곳을 다시 부르고 싶을 때 눌러요. 한 마디 앞부터 바로 나오고, 두 번 누르면 두 마디 앞이에요'),
        row(h('em', {}, '70%'), '속도', '느리게 해도 음 높이는 그대로예요'))),
      h('section', {}, h('h3', {}, '소리가 안 나요'), h('p', {}, '휴대폰 옆의 무음 스위치와 음량, 블루투스 이어폰을 확인해 보세요.'), h('button', { type: 'button', class: 'btn', onclick: test }, icon('sound'), '소리 시험하기')),
      CH.install && CH.install.part(),
      mouse() && h('section', {}, h('h3', {}, '컴퓨터에서는'), h('p', {}, '스페이스로 시작하고 멈춰요. 왼쪽과 오른쪽 화살표로 한 마디씩, Home으로 처음으로 가요.')),
      again && h('button', { type: 'button', class: 'btn', onclick: () => { closeSheet(); again(); } }, '처음 안내 다시 보기'),
      h('p', { class: 'by' }, '피아노 소리: Salamander Grand Piano, Alexander Holm, ', h('a', { href: 'https://creativecommons.org/licenses/by/3.0/deed.ko', target: '_blank', rel: 'noopener noreferrer' }, 'CC BY 3.0'), ' (연습용으로 다듬음). ', Object.keys(CH.voices).length > 0 && '노래 목소리: CHiAKi (DiffSinger), AI가 부른 노래. ', '글꼴: 고운바탕, 프리텐다드 (SIL OFL).'));
  }

  // ── 처음 안내: 한 곳씩 밝혀서 짚어 준다. 아무 데나 누르면 다음으로 ──
  let now = null;
  /** list: [{ at: () => 짚을 것, title, say }], done: 다 보거나 그만두면 */
  function tour(list, done) {
    endTour(true); const spot = h('i', { class: 'spot' }), bub = h('div', { class: 'bub', role: 'dialog', 'aria-modal': 'true', tabindex: '-1' }), box = h('div', { class: 'tour' }, spot, bub); let i = -1;
    const next = () => { if (++i >= list.length) return endTour(); draw(); bub.focus({ preventScroll: true }); };
    const draw = () => {
      const s = list[i], e = s.at(); if (!e) return next(); const r = e.getBoundingClientRect(), pad = s.pad == null ? 6 : s.pad, W = document.documentElement.clientWidth, H = innerHeight, l = Math.max(4, r.left - pad), t = Math.max(4, r.top - pad), w = Math.min(W - 4, r.right + pad) - l, b = Math.min(H - 4, r.bottom + pad); Object.assign(spot.style, { left: `${l}px`, top: `${t}px`, width: `${w}px`, height: `${b - t}px`, borderRadius: s.round ? '50%' : '' });
      bub.setAttribute('aria-label', s.title); bub.replaceChildren(h('h2', { class: 'bt' }, s.title), h('p', {}, s.say), h('div', { class: 'foot' }, h('span', { class: 'dots', role: 'img', 'aria-label': `${list.length}개 중 ${i + 1}번째` }, list.map((_, k) => h('i', { class: k === i ? 'on' : '' }))), i < list.length - 1 && h('button', { type: 'button', class: 'skip', onclick: (x) => { x.stopPropagation(); endTour(); } }, '그만 보기'), h('button', { type: 'button', class: 'btn main', onclick: (x) => { x.stopPropagation(); next(); } }, i < list.length - 1 ? '다음' : '시작하기')));
      const bw = Math.min(400, W - 28), x = Math.max(14, Math.min(W - bw - 14, l + w / 2 - bw / 2)); bub.style.width = `${bw}px`; bub.style.left = `${x}px`; const bh = bub.offsetHeight, low = H - bh - 26, up = b > low && t - 16 - bh >= 10, end = b > low && !up ? Math.max(t + 48, low) : b; spot.style.height = `${end - t}px`; bub.style.top = `${up ? t - 16 - bh : end + 16}px`;      // 위아래 어디에도 자리가 없으면 밝히는 곳의 아래쪽을 줄여서 말풍선과 겹치지 않게
      bub.classList.toggle('up', up); bub.style.setProperty('--ax', `${Math.max(26, Math.min(bw - 26, l + w / 2 - x))}px`);
    };
    box.onclick = next; now = { box, draw, done }; CH.ui.app.inert = true; document.body.append(box); addEventListener('resize', draw); next();
  }
  function endTour(quiet) { if (!now) return; removeEventListener('resize', now.draw); now.box.remove(); const { done } = now; now = null; CH.ui.app.inert = false; if (!quiet) { st.tour = TOUR; save(); if (done) done(); } }
  addEventListener('keydown', (e) => { if (now && e.key === 'Escape') { e.stopImmediatePropagation(); endTour(); } }, true);

  CH.help = { guide, tour, endTour, steps, get on() { return !!now; } };
})(window.CH);
