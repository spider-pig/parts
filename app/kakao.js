// 카톡 안에서 열렸을 때만 하는 일: 보통 브라우저로 한 번 넘기고, 안 넘어가면 눌러서 갈 수 있게 맨 위에 단추를 둔다. 둘 다 안 돼도 이 화면에서 그대로 쓸 수 있다.
// 넘기는 것은 지금 주소뿐이다(# 뒤의 곡까지). 비밀번호 열쇠는 이 브라우저 안에만 두고 주소에 싣지 않는다. 그래서 넘어간 브라우저에서는 비밀번호를 한 번 더 묻는다.
(function () {
  const ua = navigator.userAgent; if (!/KAKAOTALK/i.test(ua) || /kakaotalk-scrap/i.test(ua)) return;      // kakaotalk-scrap은 미리보기를 읽어 가는 카카오의 프로그램
  const KEEP = 'choir-parts-out', app = document.getElementById('app'), to = () => 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text; return e; };
  const go = el('a', 'btn', '브라우저로 열기'), bar = el('div', 'talk', ''); go.href = to(); go.onclick = () => { go.href = to(); dispatchEvent(new Event('choir-out')); };      // 곡을 옮겨 다녔어도, 누를 때 보던 곳으로
  bar.append(el('p', '', '카톡 안에서 보고 있어요'), go); app.before(bar);

  // 저절로 넘기는 것은 열 때 한 번만. 기억할 수 없는 기기에서는 되풀이될 수 있으니 넘기지 않고 단추만 둔다
  const once = () => { try { if (sessionStorage.getItem(KEEP)) return; sessionStorage.setItem(KEEP, '1'); if (!sessionStorage.getItem(KEEP)) return; } catch (e) { return; } location.href = to(); };
  // 첫 화면이 그려진 다음에 넘긴다: 안 넘어가도 쓸 수 있는 화면이 이미 남아 있게. 화면이 늦으면 3초까지만 기다린다
  let gone = false; const soon = () => { if (gone) return; gone = true; eye.disconnect(); requestAnimationFrame(() => requestAnimationFrame(once)); }, eye = new MutationObserver(soon); eye.observe(app, { childList: true }); setTimeout(soon, 3000);
})();
