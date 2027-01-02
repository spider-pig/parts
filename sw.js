// 앱으로 설치한 것이 인터넷 없이도 열리게, 화면을 만드는 파일들을 기기에 받아 둔다. 인터넷에 올린 것에서만 쓴다(NAME과 FILES는 tools/lock.mjs가 채운다).
// 새로 올린 것이 늘 먼저다: 첫 화면은 인터넷에서 받고, 안 되거나 너무 느릴 때만 받아 둔 것을 쓴다. 곡과 악보(d/)는 여기서 다루지 않는다. lock.js가 잠긴 채로 따로 받아 둔다.
// 이것을 없애고 싶을 때는 파일을 지우지 말고(지우면 기기에 옛것이 남는다), 받아 둔 것을 지우고 self.registration.unregister()를 부르는 것으로 바꿔서 올린다.
const NAME = 'choir-parts-app-2d0f1ab80882', FILES = ["./","icon.svg?v=10273bde","icon-180.png?v=31a64331","font.css?v=2e88c691","logo.css?v=1f624bae","style.css?v=97c2b199","app/hello.js?v=798a257a","app/kakao.js?v=8e9f0fa0","app/time.js?v=f6ac6a28","app/band.js?v=0134e04e","app/sound.js?v=ad1779d2","app/engrave.js?v=72b6531a","app/score.js?v=a39429af","app/lock.js?v=4eacad72","app/ui.js?v=447da1f8","app/help.js?v=47485c3e","app/install.js?v=482a2c4e","app/main.js?v=15cf248c","app/piano.js","app/piano2.js","app.webmanifest"], WAIT = 4000, HERE = new URL('./', self.location).pathname;

/** 파일 하나를 받아 둔다. 새로 올린 직후에는 옛 파일이 섞여 올 수 있어서, 주소에 붙은 지문(?v=)과 내용이 맞는지 본다. 하나라도 안 맞으면 이번에는 그만두고 다음에 열 때 다시 받는다 */
async function bring(c, f) {
  const r = await fetch(f, { cache: 'no-cache' }), v = (/\?v=(\w+)$/.exec(f) || [])[1], b = await r.clone().arrayBuffer(); if (!r.ok) throw new Error(f + ' ' + r.status);
  if (v && [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('').slice(0, v.length) !== v) throw new Error(f + ' 옛 파일'); if (f === './') { const page = new TextDecoder().decode(b); if (FILES.some((x) => x.includes('?v=') && !page.includes(x))) throw new Error('옛 첫 화면'); } await c.put(f, r);
}
self.addEventListener('install', (e) => e.waitUntil((async () => { const c = await caches.open(NAME); await Promise.all(FILES.map((f) => bring(c, f))); await self.skipWaiting(); })()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('choir-parts-app-') && k !== NAME) await caches.delete(k); await self.clients.claim(); })()));

/** 지문이 붙은 파일은 내용이 바뀌면 주소도 바뀌므로, 받아 둔 것을 그대로 쓴다 */
const kept = async (q, f) => (await (await caches.open(NAME)).match(f)) || fetch(q);
/** 나머지는 인터넷에서 먼저. 답이 없거나 깃허브가 아플 때, 4초가 넘을 때만 받아 둔 것을 준다. 없는 주소라는 답(404)은 그대로 전한다: 사이트를 내렸으면 앱에서도 열리지 않게 */
async function first(q, f) {
  const old = await (await caches.open(NAME)).match(f), net = fetch(q.url, { cache: 'no-cache', redirect: f === './' ? 'manual' : 'follow' }); if (!old) return net;
  let t; try { return await Promise.race([net.then((r) => (r.ok || r.type === 'opaqueredirect' || r.status === 404 || r.status === 410 ? r : old)), new Promise((ok) => { t = setTimeout(ok, WAIT, old); })]); } catch (e) { return old; } finally { clearTimeout(t); }
}
self.addEventListener('fetch', (e) => {
  const q = e.request, u = new URL(q.url); if (q.method !== 'GET' || u.origin !== self.location.origin || !u.pathname.startsWith(HERE)) return;
  const at = u.pathname.slice(HERE.length), f = q.mode === 'navigate' ? (at === '' || at === 'index.html' ? './' : '') : FILES.includes(at + u.search) ? at + u.search : ''; if (!f) return;      // 새로 올라온 파일, 곡 묶음, 없는 주소는 그대로 인터넷으로
  e.respondWith(f.includes('?v=') ? kept(q, f) : first(q, f));
});
