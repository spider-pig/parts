// 켤 때 보이는 두 합창단 로고(index.html의 #hello)를 첫 화면이 그려지면 걷는다. 앱으로 켰을 때는 로고를 알아볼 만큼은 보여 주고, 브라우저에서는 여는 동안만 보인다.
(function () {
  'use strict';
  const el = document.getElementById('hello'), app = document.getElementById('app'); if (!el) return;
  const mine = navigator.standalone === true, again = (performance.getEntriesByType('navigation')[0] || {}).type === 'reload', LEAST = !again && (mine || matchMedia('(display-mode: standalone)').matches) ? 1300 : 0;      // 쓰던 중에 새로 열 때(main.js의 renew)는 기다리지 않는다
  // 아이폰은 사이트보다 먼저 화면 전체 한가운데에 같은 그림을 보여 준다(tools/lock/start). 사이트는 위쪽 시계 줄 아래부터라서, 이어질 때 로고가 내려앉지 않게 그만큼 올린다
  const gap = screen.height - innerHeight; if (mine && innerHeight > innerWidth && gap > 0 && gap < 130) el.style.setProperty('--up', `${gap}px`);
  let born = 0, done = false; requestAnimationFrame(() => { born = performance.now(); });
  const clear = () => { el.classList.add('off'); setTimeout(() => el.remove(), 350); }, ready = () => { if (done) return; done = true; eye.disconnect(); const left = LEAST && LEAST - (born ? performance.now() - born : 0); if (left > 0) setTimeout(clear, left); else clear(); };
  const eye = new MutationObserver(ready); eye.observe(app, { childList: true }); setTimeout(ready, 15000);      // 무슨 일이 있어도 로고에 갇히지 않게
})();
