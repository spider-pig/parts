// 곡 자료를 "몇 초에 누가 무슨 음을 내는지"로 바꾸는 시간표. 소리와 화면이 모두 이것 하나를 따른다.
// 틱: 4분음표 하나가 12. ../web/timeline.js에서 필요한 계산만 가져왔다.
window.CH = { list: [], songs: {}, bands: {}, voices: {}, accs: {} };
window.SONGS = function (l) { window.CH.list = l; };               // data/list.js가 부른다
window.BANDS = function (o) { window.CH.bands = o; };              // data/band.js가 부른다: 반주 녹음이 있는 곡 { 곡: { marks, … } }
window.VOICES = function (o) { window.CH.voices = o; };            // data/voice.js가 부른다: AI가 부른 노래가 있는 곡 { 곡: { S, M, A } }
window.ACCS = function (o) { window.CH.accs = o; };                // data/acc.js가 부른다: 피아노 반주를 옮겨 둔 곡 { 곡: 지문 }
window.SONG = function (s) { window.CH.songs[s.id] = s; };          // data/<곡>.js가 부른다
window.ACC = function (id, o) { window.CH.songs[id].acc = o; };     // acc/<곡>.js가 부른다(곡 자료 다음에)
(function (CH) {
  'use strict';
  const TPQ = 12, UNIT = { q: 12, h: 24, qd: 18 };
  const lastWhere = (l, ok) => { let r = l[0]; for (const x of l) if (ok(x)) r = x; return r; };
  const meterAt = (s, n) => lastWhere(s.meter, (m) => m[0] <= n);
  const fullTicks = (s, n) => { const m = meterAt(s, n); return (m[1] * 48) / m[2]; };
  const barTicks = (s, n) => (s.pickup && s.pickup.n === n ? s.pickup.ticks : (s.short && s.short[n]) || fullTicks(s, n));
  const tempoAt = (s, n, k) => lastWhere(s.tempo, (t) => t.n < n || (t.n === n && t.b * TPQ <= k));

  /** 마디 b의 k틱이 곡의 몇 초인지 */
  const at = (b, k) => { const a = Math.min(b.ticks, Math.floor(k)); return b.t + b.T[a] + (k > a && a < b.ticks ? (b.T[a + 1] - b.T[a]) * (k - a) : 0); };
  /** 줄 하나에서 t초에 울리는 음(없으면 빈 것) */
  const noteAt = (L, t) => { let lo = 0, hi = L.length - 1, r = -1; while (lo <= hi) { const m = (lo + hi) >> 1; if (L[m].t <= t) { r = m; lo = m + 1; } else hi = m - 1; } return r >= 0 && L[r].end > t ? L[r] : {}; };

  /** 연주 순서대로 편 마디, 파트마다 부르는 음, 한꺼번에 울릴 소리(tones. key가 cue면 피아노 간주).
   *  marks: 반주 녹음에서 마디마다 시작하는 때(초, 마디 수 + 1개). 있으면 마디 길이가 녹음을 그대로 따른다. */
  CH.timeline = function (s, marks) {
    const P = new Map(); let sum = 0;
    for (let n = s.first; n <= s.last + 1; n++) { P.set(n, sum); if (n <= s.last) sum += barTicks(s, n); }
    const flex = s.flex.map((f) => ({ a: P.get(f[0]) + f[1] * TPQ, b: P.get(f[2]) + f[3] * TPQ, f0: f[4], f1: f[5] }));
    const factor = (n, k) => { const x = P.get(n) + k; for (const f of flex) if (x >= f.a && x < f.b) return f.f0 + ((f.f1 - f.f0) * (x - f.a)) / (f.b - f.a); return 1; };
    const bars = [], seen = {}; let t = 0, g = 0;
    for (const o of s.order) for (let n = o[0]; n <= o[1]; n++) {
      const ticks = barTicks(s, n), full = fullTicks(s, n), T = new Float64Array(ticks + 1), holds = [], ferm = s.fermata.filter((f) => f[0] === n);
      let x = 0, spq = 60 / (tempoAt(s, n, 0).q * factor(n, 0));
      for (let k = 0; k <= ticks; k++) {
        for (const f of ferm) if (Math.round(f[1] * TPQ) === k) { holds.push({ k, from: x, sec: f[2] * spq, spq }); x += f[2] * spq; }
        T[k] = x; if (k < ticks) { spq = 60 / (tempoAt(s, n, k).q * factor(n, k)); x += spq / TPQ; }
      }
      if (marks) { const r = (marks[bars.length + 1] - marks[bars.length]) / x; for (let k = 0; k <= ticks; k++) T[k] *= r; for (const z of holds) { z.from *= r; z.sec *= r; z.spq *= r; } x *= r; }
      const mark = tempoAt(s, n, 0), pass = (seen[n] = (seen[n] || 0) + 1) - 1;
      bars.push({ i: bars.length, n, pass, ticks, full, lead: s.pickup && s.pickup.n === n ? full - ticks : 0, t, g, T, dur: x, unit: UNIT[mark.u], mark, holds, from: {} }); t += x; g += ticks;
    }

    // 파트마다 두 갈래(U 위, L 아래). 갈라지지 않은 곳은 두 갈래가 같은 음이다. 붙임줄은 하나로 잇는다.
    const lines = {}, open = {}; for (const p of 'SMA') for (const u of 'UL') lines[p + u] = [];
    for (const b of bars) for (const p of 'SMA') {
      let src = p; for (const o of s.once || []) if (b.pass === 0 && b.n >= o[0] && b.n <= o[1] && o[2].includes(p)) src = o[3];
      b.from[p] = src;
      for (const x of ((s.bars[b.n] || {})[src]) || []) for (const u of 'UL') {
        const [k, d, m, tie, lane, st, hx, sp, dy] = x; if (lane && (lane === 1) !== (u === 'U')) continue;
        const key = p + u, o = open[key], g0 = b.g + k, end = at(b, k + d), head = { i: b.i, k, st, x: hx, sp, dy: dy || 0, w: d };
        if (tie && o && o.p === m && Math.abs(o.g1 - g0) < 0.02) { o.end = end; o.g1 = g0 + d; o.heads.push(head); } else lines[key].push((open[key] = { key, p: m, t: at(b, k), end, g0, g1: g0 + d, i: b.i, k, heads: [head] }));
      }
    }
    // 같은 때 시작하는 같은 높이는 소리 하나로 묶는다. who: 누가 언제까지
    const map = new Map(); for (const key of Object.keys(lines)) for (const e of lines[key]) { const id = `${Math.round(e.g0 * 50)}|${e.p}`, z = map.get(id); if (z) z.who.push({ key, end: e.end }); else map.set(id, { t: e.t, p: e.p, who: [{ key, end: e.end }] }); }
    const tones = [...map.values()]; let l = null;
    // 피아노가 치는 가락: 세 파트가 모두 쉬는 자리와, 음을 길게 끄는 동안 피아노가 노래하는 마디
    for (const b of bars) for (const [k, d, p, tie] of ((s.bars[b.n] || {}).cue) || []) { const t0 = at(b, k), end = at(b, k + d); if (tie && l && l.p === p && Math.abs(l.who[0].end - t0) < 0.02) l.who[0].end = end; else tones.push((l = { t: t0, p, who: [{ key: 'cue', end }] })); }
    for (const z of tones) z.who.sort((a, c) => a.end - c.end);
    tones.sort((a, c) => a.t - c.t);
    return { song: s, bars, lines, tones, total: t, taped: !!marks };
  };

  /** 피아노 반주를 연주 차례로 편 것 [{ t, end, p, v }]. A: tools/acc/build.mjs가 만든 것. 마디마다 [시작 틱, 울리는 길이, 높이, 세기(100이 가장 셈), 앞 마디에서 붙임줄로 이어지면 1] */
  CH.backing = function (tl, A) {
    const out = [], open = new Map();
    for (const b of tl.bars) for (const [k, d, p, v, tie] of A.bars[b.n] || []) { const t = at(b, k), end = at(b, k + d), o = tie && open.get(p); if (o && Math.abs(o.end - t) < 0.02) o.end = end; else { const e = { t, end, p, v: (v / 100) * A.g }; out.push(e); open.set(p, e); } }
    return out.sort((x, y) => x.t - y.t);
  };

  /** 초 → 몇 번째 마디의 몇 틱 */
  CH.locate = function (tl, sec) {
    const B = tl.bars; let lo = 0, hi = B.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (B[m].t <= sec) lo = m; else hi = m - 1; }
    const b = B[lo], x = Math.max(0, sec - b.t); let a = 0, c = b.ticks; while (a < c) { const m = (a + c + 1) >> 1; if (b.T[m] <= x) a = m; else c = m - 1; }
    return { i: lo, k: a >= b.ticks ? b.ticks : a + Math.min(1, (x - b.T[a]) / (b.T[a + 1] - b.T[a])) };
  };
  /** 박자 소리가 날 자리. s: 2 마디 첫 박, 1 나머지 박 */
  CH.beats = function (b) { const r = []; for (let p = 0; p < b.full; p += b.unit) { const k = p - b.lead; if (k >= 0 && k < b.ticks) r.push({ k, s: p ? 1 : 2 }); } return r; };
  /** 예비박. 적어도 세 번, 1.6초 넘게 센다. 못갖춘마디면 그 앞 박까지, 아주 느리면 한 박을 쪼개서 센다. */
  CH.countIn = function (b, speed) {
    const spt = b.T[1] - b.T[0], full = b.full, lead = b.lead, sec = (k) => (k * spt) / speed, unit = sec(b.unit) > 1.3 ? { 18: 6, 24: 12 }[b.unit] || b.unit : b.unit;
    let n = lead ? 0 : 1; while ((n * full + lead) / unit < 3 || sec(n * full + lead) < 1.6) n++; if (!n && sec(full + lead) <= 6) n = 1;
    const ticks = n * full + lead, ev = []; for (let k = 0; k < ticks; k += unit) ev.push({ t: k * spt, k, s: k % full === 0 ? 2 : k % b.unit === 0 ? 1 : 0, num: (k % full) / unit + 1 });
    return { ticks, dur: ticks * spt, ev, spt };
  };
  CH.mmss = (sec) => { const s = Math.round(sec); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
})(window.CH);
