// 앱으로 설치하기. 인터넷에 올린 것에서만 쓴다. 홈 화면에 아이콘이 생기고, 누르면 주소창 없이 앱처럼 열린다.
// 크롬 같은 브라우저는 설치 창을 단추 하나로 띄울 수 있다(beforeinstallprompt). 아이폰은 사람이 공유 메뉴에서 직접 넣어야 해서 무엇을 누르는지 차례로 보여 준다.
// 아이폰의 단추 자리는 애플 안내서대로다: iOS 27은 줄 세 개, 26은 점 세 개를 누르고 공유, 그전에는 바로 공유. 26부터는 브라우저가 iOS 버전을 숨겨서 사파리 버전(Version/)으로 안다.
(function (CH) {
  'use strict';
  const { h, icon, book, sheet, closeSheet, toast } = CH.ui, ua = navigator.userAgent, KEEP = 'choir-parts-app', talk = /KAKAOTALK/i.test(ua), web = location.protocol !== 'file:';
  if (web && !talk && navigator.serviceWorker) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { /* 안 되는 브라우저에서는 그냥 사이트로 */ }));

  const said = () => { try { return localStorage.getItem(KEEP) || ''; } catch (e) { return ''; } }, say = (v) => { try { if (v) localStorage.setItem(KEEP, v); else localStorage.removeItem(KEEP); } catch (e) { /* 저장이 막힌 기기에서는 이번에만 */ } };      // no: 목록의 줄을 닫음, yes: 설치함
  const phone = /iPhone|iPod/.test(ua), ios = phone || /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), inside = /NAVER\(|DaumApps|Instagram|FBA[NV]|\bLine\/|; wv\)/i.test(ua), ver = +(/Version\/(\d+)/.exec(ua) || [])[1] || 0, plain = !/CriOS|FxiOS|EdgiOS|OPT\/|Whale|Chrome\//.test(ua) && ver > 0;
  const here = () => location.origin + location.pathname, after = (b) => `처음 열 때 비밀번호와 파트를 한 번 더 물어봐요. 앱은 ${b} 따로 기억해요.`, SHARE = ['share', '공유'], HOME = ['add', '홈 화면에 추가', '안 보이면 아래로 내리거나 "더\u00a0보기"를 눌러요'], art = () => h('img', { src: 'icon.svg', alt: '', width: 40, height: 40 });

  /** 이 브라우저에서 설치하는 길 → { steps: [[그림, 누를 것, 덧붙이는 말]], after: 다 하고 알아 둘 것, move: 다른 브라우저로 열어야 함 }. 없으면 null */
  function way() {
    if (!web || talk || CH.installed) return null;
    if (ios) {
      const end = [art, '추가', ver >= 26 ? '"웹 앱으로 열기"는 켜 둔 채로 눌러요' : '홈 화면에 이 아이콘이 생겨요'];
      if (!inside && /CriOS/.test(ua)) return { steps: [['share', '공유 단추', '주소창 오른쪽에 있어요'], HOME, [art, '추가', '홈 화면에 이 아이콘이 생겨요']], after: after('크롬과') };
      if (inside || !plain) return { move: '사파리' };
      if (!phone) return { steps: [['share', '공유 단추', '화면 위쪽에 있어요'], HOME, end], after: after('사파리와') };
      return { steps: ver >= 26 ? [[ver > 26 ? 'lines' : 'dots', ver > 26 ? '줄 세 개 단추' : '점 세 개 단추', '주소창 옆에 있어요. 없으면 바로 공유를 누르세요'], SHARE, HOME, end] : [['share', '공유 단추', '화면 맨 아래 가운데에 있어요'], HOME, end], after: after('사파리와') };
    }
    if (/Android/.test(ua)) {
      if (inside) return { move: '크롬이나 삼성 인터넷' }; const end = [art, '추가', '홈 화면에 이 아이콘이 생겨요'];
      if (/SamsungBrowser/.test(ua)) return { steps: [['burger', '줄 세 개 단추', '화면 오른쪽 아래에 있어요'], ['add', '현재 페이지 추가'], ['home', '홈 화면'], end] };
      if (/Whale|EdgA|OPR\/|Firefox/.test(ua)) return { move: '크롬이나 삼성 인터넷' };
      return { steps: [['menu', '점 세 개 단추', '화면 오른쪽 위에 있어요'], ['add', '설치 및 바로가기 만들기', '"홈 화면에 추가"나 "앱 설치"라고 나오기도 해요'], [art, '설치', '홈 화면에 이 아이콘이 생겨요']] };
    }
    return plain && ver >= 17 && /Macintosh/.test(ua) ? { steps: [['burger', '파일', '화면 맨 위의 메뉴에 있어요'], ['add', 'Dock에 추가'], [art, '추가', 'Dock에 이 아이콘이 생겨요']], after: after('사파리와') } : null;
  }

  // ── 브라우저가 설치 창을 내어 주면 받아 둔다 ──
  let ready = null, open = null, slot = null;
  const can = () => !CH.installed && !!(ready || way());
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); ready = e; if (said() === 'yes') say(''); if (open && open.isConnected) guide(); });      // 설치했다가 지운 기기에서는 다시 온다. 목록의 줄은 다음에 목록을 그릴 때 생긴다: 곡을 누르려는 참에 목록이 밀려 내려가지 않게
  addEventListener('appinstalled', () => { ready = null; say('yes'); draw(); if (open && open.isConnected) closeSheet(); toast('설치했어요. 이제 홈 화면의 파트연습 아이콘을 누르면 열려요.', 7000); });
  async function go() { if (!ready) return guide(); const e = ready; ready = null; try { e.prompt(); const r = await e.userChoice; if (r && r.outcome === 'accepted') say('yes'); draw(); } catch (x) { guide(); } }

  function guide() {
    const w = way(), ask = !!ready; if (!w && !ask) return; const li = ([pic, t, more], i) => h('li', {}, h('b', { class: 'no' }, String(i + 1)), h('span', { class: 'pic' }, typeof pic === 'string' ? icon(pic) : pic()), h('span', {}, h('b', {}, t), more));
    const copy = async () => { let good = false; try { await navigator.clipboard.writeText(here()); good = true; } catch (e) { /* 막힌 곳에서는 눈으로 */ } toast(good ? '주소를 복사했어요. 주소창에 붙여 넣으세요.' : '주소를 길게 눌러 복사하세요.', 5000); };
    open = sheet(book('앱 설치'), ask ? h('section', {}, h('p', {}, '아이콘이 생기고, 누르면 바로 열려요.'), h('button', { type: 'button', class: 'btn main', onclick: () => { closeSheet(); go(); } }, '설치하기'))
      : w.move ? h('section', {}, h('p', {}, `${w.move}에서 하는 게 가장 쉬워요. 주소를 복사해서 거기 주소창에 붙여 넣으세요.`), h('p', { class: 'addr' }, here()), h('button', { type: 'button', class: 'btn main', onclick: copy }, '주소 복사'))
        : [h('section', {}, h('h3', {}, '차례대로 누르세요'), h('ol', { class: 'way how' }, w.steps.map(li))), w.after && h('p', { class: 'dim' }, w.after)]);
  }

  // ── 곡 목록의 한 줄과 쓰는 법의 한 칸 ──
  function draw() {
    if (!slot) return; slot.hidden = !can() || !!said(); if (slot.hidden) return slot.replaceChildren();
    slot.replaceChildren(h('button', { type: 'button', class: 'do', onclick: go }, h('img', { src: document.querySelector('link[rel=icon]').href, alt: '', width: 46, height: 46 }), h('span', {}, h('b', {}, '앱 설치'), h('small', {}, '아이콘으로 바로 열고, 인터넷 없이도 연습해요'))), h('button', { type: 'button', class: 'x', 'aria-label': '이 줄 닫기', onclick: () => { say('no'); draw(); toast('물음표를 누르면 언제든 설치할 수 있어요.', 5000); } }, icon('close')));
  }
  CH.install = {
    card() { slot = h('section', { class: 'inst', 'aria-label': '앱 설치' }); draw(); return slot; },
    part() { return can() ? h('section', {}, h('h3', {}, '앱처럼 쓰기'), h('p', {}, '아이콘이 생겨서 주소를 찾지 않아도 바로 열려요. 곡을 받아 둬서 인터넷 없이도 돼요.'), h('button', { type: 'button', class: 'btn', onclick: go }, icon('add'), '앱 설치')) : null; },
    get way() { return way(); }, get ready() { return !!ready; },
  };
})(window.CH);
