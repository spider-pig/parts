// 인터넷에 올린 것에서만 쓰는 자료 창고. 곡 목록, 음, 악보 그림, 반주, 목소리가 모두 잠겨 있어서 비밀번호로 열쇠를 꺼내 이 기기 안에서 푼다.
// 만드는 쪽은 tools/lock.mjs. 비밀번호는 어디에도 보내지 않고, 이 기기에는 풀고 난 열쇠만 기억한다.
(function (CH) {
  'use strict';
  const KEEP = 'choir-parts-key', app = document.getElementById('app'), text = new TextEncoder(), raw = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const el = (tag, at, ...kids) => { const e = document.createElement(tag); for (const k in at || {}) if (k.startsWith('on')) e[k] = at[k]; else e.setAttribute(k, at[k]); e.append(...kids); return e; };
  const book = (s) => s;      // 바탕체로 쓰는 말(tools/font.mjs가 찾는다)
  const norm = (s) => s.normalize('NFKC').toLowerCase().replace(/[\s\u200b-\u200d\ufeff]+/g, '');      // 띄어쓰기와 대소문자는 따지지 않는다(tools/lock.mjs와 같아야 한다)
  let key = null, index = null, lockId = '', now = ''; const pics = {}, opening = {}, putting = {};
  CH.installed = navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;      // 홈 화면에 설치한 앱으로 열었는지

  const get = async (file, how) => { const r = await fetch('d/' + file, how || {}); if (!r.ok) throw Object.assign(new Error('없음 ' + r.status), { status: r.status }); return r; };
  const unlock = async (k, name, bytes) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.subarray(0, 12), additionalData: text.encode(name) }, k, bytes.subarray(12));
  const aes = (b) => crypto.subtle.importKey('raw', b, 'AES-GCM', false, ['decrypt']);

  // ── 받아 둔 것: 한 번 받은 묶음은 잠긴 그대로 이 기기에 둔다. 다시 열 때 또 받지 않고, 인터넷이 없어도 열린다 ──
  // 묶음의 이름은 내용에서 나온 것이라 고친 곡은 이름이 달라진다. 그래서 받아 둔 것이 새것을 가리지 않는다. 카톡 안이나 저장이 막힌 기기에서는 두지 않고 늘 인터넷에서 받는다
  const talk = /KAKAOTALK/i.test(navigator.userAgent), tail = (q) => q.url.split('/').pop(); let box = null;
  const shelf = () => { try { return talk || !window.caches ? null : box || (box = caches.open('choir-parts-data').catch(() => null)); } catch (e) { return null; } };
  const kept = (f) => Promise.race([(async () => { try { const b = await shelf(), r = b && (await b.match('d/' + f)); return r ? new Uint8Array(await r.arrayBuffer()) : null; } catch (e) { return null; } })(), new Promise((ok) => setTimeout(ok, 3000, null))]);      // 기기의 창고가 대답이 없어도 멈춰 있지 않게
  const keep = async (f, x) => { try { const b = await shelf(); if (!b) return false; await b.put('d/' + f, new Response(x)); return true; } catch (e) { return false; } };      // 자리가 모자라면 못 둔다
  /** 잠긴 묶음 하나를 푼다. 받아 둔 것으로 풀고, 없거나 깨졌으면 새로 받아서 풀리는 것만 둔다 */
  const sealed = async (name, file) => {
    const old = await kept(file); if (old) try { return await unlock(key, name, old); } catch (e) { /* 깨진 것은 새로 받는다 */ }
    const x = new Uint8Array(await (await get(file)).arrayBuffer()), out = await unlock(key, name, x); putting[file] = keep(file, x); return out;
  };
  /** 무엇이 올라가 있는지 적힌 파일은 늘 새로 받는다. 인터넷이 안 되거나 4초가 넘게 걸릴 때만 받아 둔 것으로 연다 → [내용, 새로 받았는지] */
  async function latest() {
    const net = get('lock.json', { cache: 'no-cache' }).then((r) => r.json()); net.catch(() => {}); const old = await kept('lock.json'); if (!old) return [await net, true]; let t;
    try { return [await Promise.race([net, new Promise((_, no) => { t = setTimeout(() => no(new TypeError('느림')), 4000); })]), true]; } catch (e) { if (e.status === 404 || e.status === 410) throw e; return [JSON.parse(new TextDecoder().decode(old)), false]; } finally { clearTimeout(t); }
  }
  /** 곡의 묶음 이름: 새로 친 악보(t:)가 있으면 그것, 없으면 스캔한 악보(s:) */
  const nameOf = (id) => (index.files['t:' + id] ? 't:' : 's:') + id;
  /** 이 화면이 쓰는 묶음들. 새로 친 악보가 있는 곡의 스캔한 악보는 새로 올리기 전부터 열려 있던 옛 화면이 찾는 것이라 뺀다 */
  const using = () => Object.keys(index.files).filter((n) => /^[bv]/.test(n) || n === nameOf(n.slice(2)));
  /** 새 목록을 받았으면 그것도 두고, 이제 안 쓰는 묶음은 치운다. 목록이 가리키는 묶음이 먼저 있어야 인터넷 없이 열린다 */
  async function tidy(lock) {
    const use = new Set(['lock.json', lock.index, ...using().map((n) => index.files[n][0])]);
    try { const b = await shelf(); if (!b) return; await putting[lock.index]; if (!(await b.match('d/' + lock.index))) return; await b.put('d/lock.json', new Response(JSON.stringify(lock))); for (const q of await b.keys()) if (!use.has(tail(q))) await b.delete(q); } catch (e) { /* 다음에 열 때 다시 */ }
  }
  // 설치한 앱에서는 안 열어 본 곡까지 하나씩 모두 받아 둔다. 목록 맨 아래에 어디까지 받았는지 보인다
  let all = 0, left = -1, busy = false, full = false, line = null;
  const tell = () => { if (line) line.textContent = left < 0 ? '' : !left ? `${all}곡을 모두 받아 뒀어요. 인터넷 없이도 열려요.` : busy ? `인터넷 없이도 열리게 곡을 받는 중이에요. ${all}곡 중 ${all - left}곡` : full ? `기기에 자리가 모자라서 ${all}곡 중 ${all - left}곡만 받아 뒀어요.` : `${all}곡 중 ${all - left}곡을 받아 뒀어요. 인터넷이 되면 이어서 받아요.`; };
  async function rest() {
    if (!CH.installed || busy || !index || document.hidden || (navigator.connection && navigator.connection.saveData)) return; busy = true; full = false; const files = index.files;
    try {
      const b = await shelf(), songs = using().filter((n) => !/^[bv]/.test(n)); if (!b) return; if (navigator.storage && navigator.storage.persist && !/Firefox/.test(navigator.userAgent)) navigator.storage.persist().catch(() => {});      // 기기가 마음대로 치우지 않게(파이어폭스는 이걸 사람에게 물어서 뺀다)
      const have = new Set((await b.keys()).map(tail)), need = songs.filter((n) => !have.has(files[n][0])); all = songs.length; left = need.length; tell();
      for (const n of need) { const f = files[n][0]; if (!(await b.match('d/' + f))) { const x = new Uint8Array(await (await get(f)).arrayBuffer()); await unlock(key, n, x); if (!(await keep(f, x))) { full = true; return; } } left--; tell(); }
    } catch (e) { /* 인터넷이 끊겼거나 그새 새로 올렸다. 다음에 이어서 */ } finally { busy = false; tell(); } if (index.files !== files) rest();      // 받는 사이에 새 목록으로 바뀌었으면 그 목록으로
  }
  addEventListener('online', rest); document.addEventListener('visibilitychange', rest);

  /** 비밀번호 → 열쇠(틀리면 null) */
  async function turn(lock, pw) {
    const base = await crypto.subtle.importKey('raw', text.encode(norm(pw)), 'PBKDF2', false, ['deriveBits']), bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: raw(lock.salt), iterations: lock.iter }, base, 256);
    try { return new Uint8Array(await unlock(await aes(bits), 'key:' + lock.id, raw(lock.key))); } catch (e) { return null; }
  }
  const recall = (lock) => { try { const o = JSON.parse(localStorage.getItem(KEEP)); return o && o.id === lock.id ? raw(o.key) : o ? 'old' : null; } catch (e) { return null; } };
  const remember = (lock, b) => { try { localStorage.setItem(KEEP, JSON.stringify({ id: lock.id, key: btoa(String.fromCharCode(...b)) })); } catch (e) { /* 저장이 막힌 기기에서는 열 때마다 묻는다 */ } };

  /** 비밀번호를 묻는 화면. 맞을 때까지 기다린다. 쓰던 도중에 비밀번호가 바뀌어서 다시 물을 때는, 맞으면 보던 화면을 도로 내놓는다 */
  const ask = (lock, note) => new Promise((ok) => {
    const was = [...app.childNodes], view = app.dataset.view;
    const input = el('input', { type: 'text', id: 'pw', autocomplete: 'off', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', enterkeyhint: 'go', 'aria-describedby': 'pwsay' }), say = el('p', { id: 'pwsay', role: 'status' }, note || (CH.installed ? '앱에서도 한 번만 넣으면 돼요.' : '한 번 넣으면 이 기기가 기억해요.')), go = el('button', { type: 'submit', class: 'btn main' }, '열기'); let busy = false;
    const form = el('form', { class: 'choose lock', onsubmit: async (e) => {
      e.preventDefault(); if (busy) return; if (!norm(input.value)) { say.textContent = '비밀번호를 적어 주세요.'; input.focus(); return; } busy = true; go.textContent = '여는 중이에요'; say.textContent = '몇 초 걸릴 수 있어요.'; await new Promise((r) => setTimeout(r, 30));
      let b = null, broke = false; try { b = await turn(lock, input.value); } catch (x) { broke = true; } busy = false; go.textContent = '열기'; if (b) { input.blur(); remember(lock, b); if (view) { app.dataset.view = view; app.replaceChildren(...was); } ok(b); return; } say.className = 'no'; say.textContent = broke ? '이 기기에서는 열 수 없어요. 휴대폰이나 브라우저를 새 버전으로 바꾸고 다시 해 주세요.' : '비밀번호가 맞지 않아요. 띄어쓰기와 대문자는 상관없어요.'; input.focus(); input.select();
    } }, el('div', { class: 'both', 'aria-hidden': 'true' }, el('i', { class: 'lg full' }), el('i', { class: 'lg bom' })), el('h1', { class: 'bt' }, el('span', {}, book('파트 연습'))), el('label', { for: 'pw' }, '합창단 비밀번호'), input, go, say); delete app.dataset.view; app.replaceChildren(form); if (matchMedia('(hover: hover) and (pointer: fine)').matches) input.focus({ preventScroll: true });      // 컴퓨터에서는 바로 칠 수 있게. 휴대폰에서는 자판이 저절로 올라와 화면을 가리니 누를 때까지 둔다
  });

  /** 곡 목록과 파일 이름들 */
  async function load() {
    const [lock, live] = await latest(); if (!key || lock.id !== lockId) { let b = recall(lock); if (!(b instanceof Uint8Array)) b = await ask(lock, b === 'old' ? '비밀번호가 바뀌었어요. 새 비밀번호를 넣어 주세요.' : ''); key = await aes(b); lockId = lock.id; }
    index = JSON.parse(new TextDecoder().decode(await sealed('index', lock.index))); now = lock.index; CH.list = index.list; CH.bands = index.bands; CH.voices = index.voices || {}; CH.accs = index.accs || {}; CH.src.old = !live; if (live) tidy(lock); setTimeout(rest, 2500);
  }
  /** 잠긴 파일 하나. 그새 새로 올려서 파일이 바뀌었으면 목록부터 다시 받는다(pick: 목록을 보고 이름을 고르는 것. 그새 새로 친 악보로 바뀌었을 수도 있다) */
  async function open(pick) { const go = () => { const n = pick(); return sealed(n, index.files[n][0]); }; try { return await go(); } catch (e) { if (e.status !== 404) throw e; await load(); return go(); } }

  CH.src = {
    sorry: '열지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.',
    async list() {
      if (location.protocol === 'file:') { CH.src.sorry = '이 폴더는 인터넷에 올려서 쓰는 거예요. 이 맥에서는 "파트 연습 열기.html"을 여세요.'; throw new Error('file'); } if (!window.crypto || !crypto.subtle) { CH.src.sorry = '주소가 https로 시작하는지 확인해 주세요. 그래도 안 되면 브라우저를 새 버전으로 바꿔 주세요.'; throw new Error('subtle'); }
      try { await load(); } catch (e) { if (e.status || e instanceof TypeError) throw e; try { localStorage.removeItem(KEEP); } catch (x) { /* 없어도 됨 */ } key = null; await load(); } return CH.list;      // 기억해 둔 열쇠가 맞지 않으면 한 번 더 묻는다
    },
    old: false,      // 인터넷이 안 되거나 느려서 받아 둔 목록으로 열었는지
    /** 열어 둔 사이에 새로 올린 것이 있는지(인터넷이 안 돼서 모르면 null). 있으면 main.js가 새로 연다 */
    async newer() { try { return (await (await get('lock.json', { cache: 'no-store' })).json()).index !== now; } catch (e) { return null; } },
    song(id) {
      if (CH.songs[id]) return Promise.resolve(CH.songs[id]);
      return opening[id] || (opening[id] = open(() => nameOf(id)).then((buf) => { const n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let p = 4 + n; pics[id] = {}; for (const [f, len] of head.pics) { pics[id][f] = URL.createObjectURL(new Blob([new Uint8Array(buf, p, len)], { type: 'image/png' })); p += len; } CH.songs[id] = head.song; return head.song; }).finally(() => { delete opening[id]; }));
    },
    pic(id, f) { return pics[id][f]; },
    band(id) { return open(() => 'b:' + id); },
    /** AI가 부른 노래 한 파트. 크기가 커서 듣는 것만 받고, 한 번 받은 것은 기기에 둔다 */
    voice(id, p) { return open(() => `v:${id}:${p}`); },
    foot() { line = CH.installed ? el('span', { class: 'kept' }) : null; tell(); return el('p', { class: 'foot-note' }, line || '', el('span', {}, '합창단 연습용이에요.'), el('span', {}, '주소와 비밀번호를 다른\u00a0곳에 올리지 말아 주세요.'), el('button', { type: 'button', onclick: () => { try { localStorage.removeItem(KEEP); } catch (e) { /* 없어도 됨 */ } location.reload(); } }, '이 기기에서 잠그기')); },
  };
})(window.CH);
