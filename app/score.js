// 악보. 한 단짜리 그림을 화면 너비에 맞게 마디에서 잘라 여러 줄로 보여 주고, 내 파트 줄에 형광펜을 칠하고, 내 음과 지금 자리를 덧그린다. 새로 친 악보(곡 자료에 type이 있는 곡)는 그림 대신 engrave.js가 너비에 맞춰 그린 줄을 쓴다.
(function (CH) {
  'use strict';
  const GAP = { s: 5.4, m: 6.5, l: 8.4 };                              // 악보 크기마다 오선 한 칸의 최소 높이(화면 점)
  const RELAY = 1.1, DIM = 0.5;                                       // 줄이 바뀔 때 다음 줄의 세로줄이 미리 들어오는 시간, 지금 줄의 세로줄이 옅어지는 시간(초)
  const el = (cls, css, tag) => { const e = document.createElement(tag || 'i'); e.className = cls; for (const k in css) e.style[k] = css[k]; return e; };
  const px = (v) => v.toFixed(1) + 'px';

  /** 마디 너비들을 앞에서부터 이어 붙여 max를 넘지 않게 가장 적은 줄로, 가장 고르게 나눈다 */
  function split(x, max) {
    const n = x.length - 1; let best = null;
    for (let r = 1; r <= n && !best; r++) {
      const go = (a, left, cuts) => { if (left === 1) { const c = [...cuts, n]; let w = 0, s = 0, p = 0; for (const q of c) { const d = x[q] - x[p]; w = Math.max(w, d); s += d * d; p = q; } if ((w <= max || r === n) && (!best || w < best.w - 1 || (w < best.w + 1 && s < best.s))) best = { w, s, c }; return; } for (let b = a + 1; b <= n - left + 1; b++) go(b, left - 1, [...cuts, b]); };
      go(0, r, []);
    }
    return best.c;
  }

  class Score {
    constructor(root, { onBar, onAsk }) { this.root = root; this.onBar = onBar; this.onAsk = onAsk; this.size = 'm'; this.rows = []; this.bars = new Map(); this.on = []; this.hot = []; this.now = null; }
    load(tl) { this.tl = tl; this.song = tl.song; this.mine = null; this.width = 0; this.layout(); }

    layout() {
      const W = this.root.clientWidth; if (!W || !this.song) return; this.width = W; const s = this.song, g0 = GAP[this.size], E = (this.typed = s.type ? CH.engrave(s, W, this.size) : null);
      this.root.textContent = ''; this.root.classList.toggle('typed', !!E); this.rows = []; this.ink = new Map(); this.bars = new Map(); this.heads = new Map(); this.on = []; this.now = null;
      (E ? E.rows : s.sys).forEach((v, k) => {
        const cuts = E ? [v.x.length - 1] : split(v.x, (W * v.g) / g0); let a = 0;
        for (const b of cuts) {
          const x0 = E ? 0 : a ? v.x[a] - 5 : Math.max(0, v.x[0] - 12), x1 = E ? v.w : Math.min(v.w, v.x[b] + 7), z = E ? W / v.w : Math.min(W / (x1 - x0), (g0 * 1.55) / v.g), row = { k, a, b, x0, z, h: v.h * z, sys: v };
          row.el = el('row' + (a ? '' : ' first'), {}, 'div'); row.nums = el('nums', {}, 'div'); row.pic = el('pic', { width: px((x1 - x0) * z), height: E ? row.h.toFixed(3) + 'px' : px(row.h) }, 'div'); let im;
          if (E) { im = el('ink', {}, 'div'); im.innerHTML = v.svg; for (const e of im.querySelectorAll('.e-head')) this.ink.set(e.getAttribute('data-i'), e); } else { im = el('', { width: px(v.w * z), height: px(row.h), left: px(-x0 * z) }, 'img'); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; im.draggable = false; im.src = CH.src.pic(s.id, v.f); }
          row.under = el('over', {}, 'div'); row.over = el('over', {}, 'div'); row.pic.append(row.under, im, row.over);      // 형광펜은 악보 밑에 깔고(악보가 곱해져 비친다), 음 색은 위에 얹는다
          for (let j = a; j < b; j++) {
            const n = v.n + j; if (n > s.last) break; const l = (v.x[j] - x0) * z, w = (v.x[j + 1] - v.x[j]) * z, num = el('', { left: px(Math.max(2, l + (j ? 3 : 2))) }, 'span'), hit = el('bar', { left: px(j === a ? 0 : l), width: px(j === a ? l + w : w) }, 'button');
            num.textContent = n; hit.type = 'button'; hit.dataset.n = n; hit.setAttribute('aria-label', `${n}마디`); row.nums.append(num); row.pic.append(hit); this.bars.set(n, { n, row, j, el: hit, num });
          }
          row.el.append(row.nums, row.pic); this.root.append(row.el); this.rows.push(row); a = b;
        }
      });
      this.ways = new Map(); this.step = null; this.line = el('line', {}, 'div'); this.next = el('line', {}, 'div'); this.next.hidden = true; this.root.append(this.line, this.next); this.hot = []; this.lit = [];      // hot: 지금 마디의 내 줄을 진하게, lit: 지금 음 뒤의 노란 동그라미
      if (this.mine) this.show(this.mine);
    }
    /** 화면 너비가 바뀌었을 때만 다시 자른다(주소창이 접히는 건 무시) */
    resize() { if (this.root.clientWidth && Math.abs(this.root.clientWidth - this.width) > 1) { this.layout(); return true; } return false; }

    /** 내 파트 줄에 옅은 띠, 내 음에 색. mine: { part, keys: ['SU','SL'] } */
    show(mine) {
      this.mine = mine; this.lanes = new Map(); for (const e of this.hot) e.remove(); this.hot = []; const s = this.song; this.heads = new Map(); this.on = []; this.lit = []; for (const r of this.rows) r.over.textContent = r.under.textContent = ''; for (const e of this.ink.values()) e.classList.remove('mine');
      for (const r of this.rows) {
        const v = r.sys, runs = []; for (let j = r.a; j < r.b && v.n + j <= s.last; j++) for (const [st, a, b] of this._lanes(v.n + j)) { const p = runs.find((q) => q[0] === st && Math.abs(q[2] - a) < 1); if (p) p[2] = b; else runs.push([st, a, b]); }
        for (const [st, a, b] of runs) { const l = Math.max(0, (a - r.x0) * r.z); r.under.append(el('band', { left: px(l), width: px((b - r.x0) * r.z - l), top: px((v.y[st] - v.g * 1.1) * r.z), height: px(v.g * 6.2 * r.z) })); }
      }
      if (this.now) { const b = this.now; this.now = null; b.el.classList.remove('now'); b.num.classList.remove('now'); }      // 다음 at()에서 진한 칠을 새 줄에 다시 놓는다
      for (const key of mine.keys) for (const e of this.tl.lines[key]) for (const q of e.heads) {
        const b = this.tl.bars[q.i], own = b.from[mine.part] === mine.part, id = this._id(b.n, q); let d = this.heads.get(id);
        if (!d) { const at = this.bars.get(b.n); if (!at) continue; const r = at.row, v = r.sys, g = v.g, w = g * (q.w >= 48 ? 1.9 : 1.5), hh = g * 1.12, y = v.y[q.st] + 4 * g - (q.sp * g) / 2 + q.dy; d = el('note ghost', { left: px((this._hx(id, q.x) - r.x0 - w / 2) * r.z), top: px((y - hh / 2) * r.z), width: px(w * r.z), height: px(hh * r.z) }); r.over.append(d); this.heads.set(id, d); }
        if (own) { d.classList.remove('ghost'); const t = this.ink.get(id); if (t) t.classList.add('mine'); }
      }
      if (this.askEls) for (const e of this.askEls) e.remove();
      this.askEls = (s.ask || []).filter((q) => q[1].includes(mine.part)).map(([n, , say]) => { const at = this.bars.get(n), e = el('ask', { left: px((at.row.sys.x[at.j] - at.row.x0) * at.row.z + 30) }, 'button'); e.type = 'button'; e.textContent = '확인 중'; e.onclick = () => this.onAsk(`${n}마디: ${say}`); at.row.nums.append(e); return e; }); this.setRange(this.range);
    }
    /** 반복하는 구간 [시작 마디, 끝 마디]을 보여 준다. 시작과 끝에 작은 표를 달고 밖은 흐리게. 하나만 고른 동안에는 다른 하나가 비어 있고, 없으면 null */
    setRange(r) {
      this.range = r; for (const e of this.marks || []) e.remove(); const [a, b] = r || [], M = (this.marks = []), put = (e, to) => { to.append(e); M.push(e); return e; }, X = (row, j) => (row.sys.x[j] - row.x0) * row.z;
      if (a != null && b != null) for (const q of this.rows) { const f = q.sys.n, fade = (css) => put(el('fade', css), q.pic); if (a > f + q.b - 1 || b < f + q.a) fade({ left: 0, right: 0 }); else { if (a > f + q.a) fade({ left: 0, width: px(X(q, a - f)) }); if (b < f + q.b - 1) fade({ left: px(X(q, b + 1 - f)), right: 0 }); } }
      for (const [n, x] of this.bars) x.num.classList.toggle('out', a != null && b != null && (n < a || n > b));
      const tag = (n, cls, say) => { const x = this.bars.get(n); if (!x) return; const e = put(el('edge ' + cls, {}, 'span'), x.row.nums); e.textContent = say; e.style.left = px(cls === 'a' ? x.num.offsetLeft + x.num.offsetWidth : X(x.row, x.j + 1) - e.offsetWidth - 2); return e; }, T = [a != null && tag(a, 'a', '시작'), b != null && tag(b, 'b', '끝')].filter(Boolean);
      for (const e of this.askEls || []) { e.style.marginLeft = ''; for (const t of T) if (t.parentNode === e.parentNode && t.offsetLeft < e.offsetLeft + e.offsetWidth && t.offsetLeft + t.offsetWidth > e.offsetLeft) e.style.marginLeft = px(t.offsetLeft + t.offsetWidth + 3 - e.offsetLeft); }      // '확인 중' 표가 있으면 그 옆으로 비킨다
    }
    _id(n, q) { return `${n}|${q.st}|${q.x}|${q.sp}`; }
    /** 음의 가로 자리(그림 점)와, n마디에서 음이 놓인 칸들 [[틱, 가로]]. 새로 친 악보에서는 그때그때 그린 자리 */
    _hx(id, x) { return this.typed ? this.typed.x(id) : x; }
    _at(n) { return this.typed ? this.typed.at[n] : (this.song.bars[n] || {}).at; }
    /** n마디에서 내가 볼 줄들 [[오선, 왼쪽, 오른쪽](그림 점)]. 위 음과 아래 음이 다른 오선에 있으면 둘 다, 마디 안에서 다른 오선으로 옮겨 가면 거기서 나눈다. 내 줄이 없으면 빈 목록. part: 되풀이 첫 번에 다른 파트를 따라 부르는 마디면 그 파트 */
    _lanes(n, part = this.mine.part) {
      const id = part + n, had = this.lanes.get(id); if (had) return had; const { keys } = this.mine, at = this.bars.get(n), v = at.row.sys, l = v.x[at.j], r = v.x[at.j + 1], L = (this.song.lines.find((q) => n >= q[0] && n <= q[1]) || [])[2] || {}, N = (this.song.bars[n] || {})[part] || [], R = [];
      for (const key of keys) {
        const low = key[1] === 'L', S = []; for (const q of N) { if (q[4] && (q[4] === 2) !== low) continue; const p = S[S.length - 1]; if (!p) S.push([q[5], l, r]); else if (p[0] !== q[5]) { p[2] = this._hx(`${n}|${q[5]}|${q[6]}|${q[7]}`, q[6]) - v.g * 1.5; S.push([q[5], p[2], r]); } }
        if (!S.length) { const st = low && L[part + '+'] != null ? L[part + '+'] : L[part]; if (st != null) S.push([st, l, r]); }
        const hop = (this.song.hop || []).find((q) => q[0] === n && q[1] === part), to = hop && (this._at(n) || []).find((q) => q[0] > hop[2] - 0.01), p = S[S.length - 1]; if (to && p && p[0] !== hop[3]) { p[2] = to[1] - v.g * 1.5; S.push([hop[3], p[2], r]); }      // 나머지를 쉬면서 다른 줄로 옮겨 가는 마디
        for (const q of S) if (!R.some((p) => p[0] === q[0] && p[1] <= q[1] && p[2] >= q[2])) R.push(q);
      }
      this.lanes.set(id, R); return R;
    }

    // 세로줄이 가는 길. 음마다 잰 자리를 지나면서, 같은 줄에서는 마디선에 멈추지 않고 다음 마디의 첫 자리까지 한 번에 이어 간다
    /** 마디 b에서 꼭 지날 자리들 [틱, 가로 자리(그림 점)] */
    _stops(b) {
      const at = this.bars.get(b.n), v = at.row.sys, l = v.x[at.j], r = v.x[at.j + 1], A = this._at(b.n); if (!A || !A.length) return [[0, at.j ? l + 10 : l + Math.min(150, (r - l) * 0.3)]];
      const K = [A[0][0] > 0 ? [0, Math.max(l + 8, A[0][1] - (A[0][1] - l) * 0.75)] : A[0]]; for (const q of A) { const p = K[K.length - 1]; if (q[0] > p[0] && q[1] > p[1] && q[1] < r) K.push(q); } return K;
    }
    /** i번째 다음에 j번째 마디가 같은 줄에서 바로 이어지는지 */
    _joined(i, j) { const b = this.tl.bars[i], c = this.tl.bars[j], p = b && this.bars.get(b.n), q = c && this.bars.get(c.n); return !!p && !!q && c.n === b.n + 1 && p.row === q.row; }
    /** i번째 마디의 길. 끝은 다음(j번째) 마디의 첫 자리, 이어지지 않으면 마디선 */
    _road(i, j) { const b = this.tl.bars[i], at = this.bars.get(b.n), K = this._stops(b); return [...K, [b.ticks, this._joined(i, j) ? this._stops(this.tl.bars[j])[0][1] : at.row.sys.x[at.j + 1]]]; }
    /** 길에 기울기를 붙인다. 음을 지날 때 빠르기가 갑자기 바뀌지 않게 앞뒤 기울기를 섞는다(되돌아가지는 않는다) */
    _way(i, j) {
      const key = i + '|' + j, had = this.ways.get(key); if (had) return had;
      const K = this._road(i, j), seg = (L, k) => [(L[k + 1][1] - L[k][1]) / (L[k + 1][0] - L[k][0]), L[k + 1][0] - L[k][0]], mix = ([a, h], [c, g]) => (a * c <= 0 ? 0 : (3 * h + 3 * g) / ((2 * g + h) / a + (g + 2 * h) / c)), n = K.length - 1;
      const pre = this._joined(i - 1, i) && this._road(i - 1, i), post = this._joined(i, j) && this._road(j, j + 1), W = K.map(([k, x], q) => [k, x, !q ? (pre ? mix(seg(pre, pre.length - 2), seg(K, 0)) : seg(K, 0)[0]) : q === n ? (post ? mix(seg(K, n - 1), seg(post, 0)) : seg(K, n - 1)[0]) : mix(seg(K, q - 1), seg(K, q))]);
      this.ways.set(key, W); return W;
    }
    /** i번째 마디 k틱의 가로 자리(그림 점). j: 다음에 갈 마디 */
    x(i, k, j = i + 1) {
      const W = this._way(i, j); let q = 0; while (q < W.length - 2 && W[q + 1][0] <= k) q++;
      const [a, x, m] = W[q], [b, y, n] = W[q + 1], h = b - a, t = Math.max(0, Math.min(1, (k - a) / h)), u = 1 - t; return u * u * (1 + 2 * t) * x + t * u * u * h * m + t * t * (3 - 2 * t) * y - t * t * u * h * n;
    }
    _put(e, row, x) { e.hidden = false; if (e.row !== row) { e.row = row; e.style.height = px(row.h); e.top = row.pic.offsetTop + row.el.offsetTop; } e.style.transform = `translate(${px((x - row.x0) * row.z)}, ${px(e.top)})`; }
    /** 줄이 바뀔 때(도돌이로 돌아갈 때도): 끝나기 조금 전부터 다음 줄의 왼쪽 끝에 세로줄 하나가 서서히 나타나 다음에 볼 곳을 알려 주고, 때맞춰 움직이기 시작해 첫 음에 닿는 순간 이어받는다 */
    _relay(i, k, j, speed) {
      const b = this.tl.bars[i], c = this.tl.bars[j], to = c && !this._joined(i, j) && this.bars.get(c.n), a = Math.min(b.ticks - 1, Math.floor(k)), left = (b.dur - b.T[a] - (b.T[a + 1] - b.T[a]) * (k - a)) / speed;
      if (to && left < RELAY) {
        const [, x, m] = this._way(j, j + 1)[0], v = (m * speed) / (c.T[1] - c.T[0]), from = to.j === to.row.a ? to.row.x0 : to.row.sys.x[to.j], f = 1 - left / RELAY;
        if (f > 0) { this.next.classList.remove('gone'); this.next.style.opacity = f.toFixed(3); this._put(this.next, to.row, Math.max(from, x - v * left)); this.line.style.opacity = (1 - Math.max(0, 1 - left / DIM) * 0.6).toFixed(3); return; }
      }
      this.line.style.opacity = ''; if (!this.next.classList.contains('gone')) this.next.hidden = true;
    }
    /** 이 줄의 a~b마디에서 화면에 있어야 할 높이 [위, 아래](악보 맨 위에서 잰 화면 점): 내 오선, 음표, 가사(build.mjs가 재 둔 sys[].z). 내 오선이 없는 마디(피아노만)뿐이면 줄의 가운데. from: 마디 → 그때 따라 부르는 파트 */
    zone(row, a = row.sys.n + row.a, b = row.sys.n + row.b - 1, from = new Map()) {
      const v = row.sys, y = row.el.offsetTop + row.pic.offsetTop; let t = Infinity, u = -Infinity;
      for (let n = a; n <= b; n++) for (const [st] of this._lanes(n, from.get(n))) { const j = (n - v.n) * 2; t = Math.min(t, v.z[st][j]); u = Math.max(u, v.z[st][j + 1]); }
      if (t > u) { t = v.h * 0.3; u = v.h * 0.7; } return [y + t * row.z, y + u * row.z];
    }
    /** 지금 자리: i번째 마디의 k틱. sec이 있으면 내가 지금 부르는 음도 밝힌다. play: 부르는 중이면 { next: 다음에 갈 마디(없으면 -1), speed } */
    at(i, k, sec, play) {
      const b = this.tl.bars[i], at = b && this.bars.get(b.n); if (!at) return null; const r = at.row, as = b.from[this.mine.part];
      if (this.now !== at || this.as !== as) { if (this.now) { this.now.el.classList.remove('now'); this.now.num.classList.remove('now'); } this.now = at; this.as = as; at.el.classList.add('now'); at.num.classList.add('now'); this._hot(at, as); }
      const w = this.step; if (play && w && (i !== w.i ? i !== w.next || !this._joined(w.i, i) : k < w.k - 1)) { const e = this.line; this.line = this.next; this.next = e; e.classList.add('gone'); this.line.classList.remove('gone'); }      // 다른 줄로 넘어갔다: 들어오던 세로줄이 이어받고, 앞의 것은 사라진다
      this._put(this.line, r, this.x(i, k, play ? play.next : i + 1)); if (play) { this._relay(i, k, play.next, play.speed); this.step = { i, k, next: play.next }; } else this._still();
      const on = []; if (sec != null) for (const key of this.mine.keys) { const e = CH.noteAt(this.tl.lines[key], sec); if (e) for (const q of e.heads) { const d = this.heads.get(this._id(this.tl.bars[q.i].n, q)); if (d && !on.includes(d)) on.push(d); } }
      if (on.length !== this.on.length || on.some((d, j) => d !== this.on[j])) this._lit(on);
      return r;
    }
    /** 지금 마디의 내 줄. 내 줄이 없는 마디(전주)에서는 감춘다 */
    _hot(at, as) {
      const r = at.row, v = r.sys; for (const e of this.hot) e.remove();
      this.hot = this._lanes(at.n, as).map(([st, a, b]) => { const l = Math.max(0, (a - r.x0) * r.z), e = el('hot', { left: px(l + 1), width: px((b - r.x0) * r.z - l - 2), top: px((v.y[st] - v.g * 1.35) * r.z), height: px(v.g * 6.7 * r.z) }, 'div'); r.under.append(e); return e; });
    }
    /** 지금 음들. 음표 뒤에 노란 동그라미를 깐다 */
    _lit(on) {
      for (const d of this.on) d.classList.remove('on'); for (const e of this.lit) e.remove(); this.on = on;
      this.lit = on.map((d) => { d.classList.add('on'); const w = parseFloat(d.style.width), hh = parseFloat(d.style.height), D = Math.max(24, w * 1.75), e = el('lit', { width: px(D), height: px(D), left: px(parseFloat(d.style.left) + w / 2 - D / 2), top: px(parseFloat(d.style.top) + hh / 2 - D / 2) }); d.parentNode.previousSibling.previousSibling.append(e); return e; });
    }
    light(heads) { this._lit(heads.map((q) => this.heads.get(this._id(this.tl.bars[q.i].n, q))).filter(Boolean)); }
    _still() { this.step = null; this.next.hidden = true; for (const e of [this.line, this.next]) { e.style.opacity = ''; e.classList.remove('gone'); } }
    clear() { if (this.now) { this.now.el.classList.remove('now'); this.now.num.classList.remove('now'); } this.now = null; this._lit([]); if (this.line) { this._still(); this.line.hidden = true; } }
  }
  /** sec에 울리고 있는 음(없으면 null) */
  CH.noteAt = function (line, sec) { let lo = 0, hi = line.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (line[m].t <= sec + 1e-6) { r = m; lo = m + 1; } else hi = m - 1; } return r >= 0 && line[r].end > sec + 1e-6 ? line[r] : null; };
  CH.Score = Score; CH.split = split;
})(window.CH);
