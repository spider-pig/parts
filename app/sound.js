// 소리. 내 파트와 다른 파트는 진짜 피아노 녹음(piano.js)으로 치고, 음마다 소리 카드의 시계에 맞춰 조금씩 미리 예약한다. 화면은 pos()로 지금 자리를 물어 따라온다.
(function (CH) {
  'use strict';
  const AHEAD = 0.25, HIDDEN = 2.2, LONG = 7, FADE = 2, freq = (p) => 440 * Math.pow(2, (p - 69) / 12);
  // ── 진짜 피아노 소리 ─────────────────────────────────────
  // 세 반음마다 하나씩 있는 녹음을 가까운 음에 나눠 쓴다. 다 열릴 때까지는(또는 못 열면) 아래 wave로 만든 소리가 대신한다.
  // 파트의 음이 쓰는 15개(piano.js)와, 피아노 반주에만 쓰는 더 낮은 음과 높은 음 12개(piano2.js)로 나뉘어 있다.
  let raw = null, opening = null, wider = null; window.PIANO = (L) => { raw = L; };
  /** 녹음 묶음 하나를 받아서 푼다 */
  async function open(src) {
    if (!raw) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { s.remove(); ok(); }; s.onerror = () => { s.remove(); no(new Error(src)); }; document.head.append(s); });
    const L = raw; raw = null; const out = [];
    for (const [p, tune, vol, from, loop, b64] of L) {
      const t = atob(b64), b = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) b[i] = t.charCodeAt(i); const buf = await CH.decode(b.buffer), x = buf.getChannelData(0); let top = 0, i = 0; for (const v of x) { const a = v < 0 ? -v : v; if (a > top) top = a; }
      while (Math.abs(x[i]) < top * 0.05) i++; const at = Math.max(0, i / buf.sampleRate - 0.003); out.push({ p, tune, vol, buf, at, a: at + from, z: at + from + loop });      // 압축을 풀 때 앞에 붙는 빈틈은 기기마다 달라서, 치는 순간을 직접 찾는다. a~z: 긴 음에서 되풀이할 여운
    }
    return out;
  }
  const piano = (CH.piano = {
    ready: false, wide: false, notes: [],      // ready: 파트의 음을 칠 수 있는지, wide: 반주에 쓰는 낮은 음과 높은 음까지 있는지
    load() { return opening || (opening = open('app/piano.js').then((L) => { piano.notes = L; return (piano.ready = true); }).catch(() => { opening = null; return false; })); },
    more() { return wider || (wider = (async () => { if (!(await piano.load())) throw new Error('piano'); const L = await open('app/piano2.js'); piano.notes = [...piano.notes, ...L]; return (piano.wide = true); })().catch(() => { wider = null; return false; })); },
    /** p에 가장 가까운 녹음 */
    near(p) { let r = piano.notes[0]; for (const n of piano.notes) if (Math.abs(n.p - p) < Math.abs(r.p - p)) r = n; return r; },
  });
  /** 피아노 비슷하게 만든 소리 한 음(../web/tone.js와 같음): 높은 배음일수록 작고 빨리 사라진다 */
  function wave(p, sr) {
    const f = freq(p), n = Math.round(LONG * sr), out = new Float32Array(n), long = Math.pow(261.6 / f, 0.45);
    for (let k = 1; k <= 10; k++) {
      const fk = f * k * Math.sqrt(1 + 0.0003 * k * k); if (fk > sr * 0.42) break;
      const a = Math.pow(k, -1.1) * Math.exp((1 - k) * 0.25 * Math.pow(f / 261.6, 0.7)), drop = 1 + 0.35 * (k - 1); if (a < 0.002) break;
      for (const [part, tau, off] of [[0.6, 1.8, 0], [0.4, 7, 0.1]]) { const w = (2 * Math.PI * (fk + off)) / sr, r = Math.exp(-drop / (tau * long * sr)), c = r * Math.cos(w), s = r * Math.sin(w); let x = a * part, y = 0; for (let i = 0; i < n; i++) { out[i] += y; const z = x * c - y * s; y = x * s + y * c; x = z; } }
    }
    const att = Math.round(sr * 0.004), end = Math.round(sr * FADE); let top = 0; for (let i = 0; i < att; i++) out[i] *= 0.5 - 0.5 * Math.cos((Math.PI * i) / att); for (let i = 0; i < end; i++) out[n - 1 - i] *= i / end;
    for (let i = 0; i < n; i++) top = Math.max(top, Math.abs(out[i])); const g = Math.min(1.15, Math.pow(261.6 / f, 0.4)) / top; for (let i = 0; i < n; i++) out[i] *= g; return out;
  }
  // 소리 크기. MINE: 내 파트(혼자 날 때, 다른 파트와 함께 날 때), REST: 다른 파트(내 파트와 함께, 내 파트를 껐을 때), CUE: 피아노 간주, ONE: 첫 음, BAND: 반주 녹음, BACK: 피아노 반주(내 파트와 함께, 내 파트를 껐을 때, 반주만 들을 때)
  // NEAR: 내 파트의 크기가 이보다 작으면 끈 것에 가깝게 본다(막대의 맨 아래 5분의 1)
  const NEAR = 0.09, MINE = [0.62, 0.55], REST = [0.13, 0.4], CUE = 0.3, ONE = 0.55, BAND = 0.6, BACK = [0.2, 0.25, 0.32];
  // 목소리(AI가 부른 노래). VOICE: 피아노와 비슷하게 들리게 곱하는 크기, LOW: 내 파트의 위와 아래를 함께 부를 때 아래, PRE: 첫 음의 숨과 닿소리가 먼저 나올 틈(초)
  const VOICE = 2.4, LOW = 0.84, PRE = 0.6;
  /** 아이폰의 무음 스위치가 켜져 있어도 소리가 나게 하려고 같이 트는 0.1초짜리 빈 소리(audioSession이 없는 예전 아이폰용) */
  function hush() {
    const n = 800, le = (v, b) => { let r = ''; for (let i = 0; i < b; i++) r += String.fromCharCode((v >> (8 * i)) & 255); return r; };
    return 'data:audio/wav;base64,' + btoa('RIFF' + le(36 + n, 4) + 'WAVEfmt ' + le(16, 4) + le(1, 2) + le(1, 2) + le(8000, 4) + le(8000, 4) + le(1, 2) + le(8, 2) + 'data' + le(n, 4) + '\x80'.repeat(n));
  }

  class Player {
    constructor() { this.ctx = null; this.playing = false; this.list = []; this.live = new Set(); this.store = new Map(); this.me = true; this.them = true; this.part = ''; this.mine = new Set();      // me, them: 내 파트와 다른 파트를 켰는지
      this.click = false; this.speed = 1; this.vol = { me: 1, them: 1, band: 1 }; this.tape = null; this.rolls = new Set(); this.real = false;
      this.sung = null; this.voices = new Set();      // sung: 목소리로 들을 때 열어 둔 것 { S, M, A }. 아직 없는 파트는 피아노가 대신한다. 멜로디로 들을 때는 null · voices: 지금 부르는 구절들
      this.acc = null; this.accOn = true; this.keys = new Set(); this.tails = []; this.ticks = new Set();      // ticks: 잡아 둔 박자 소리들 · acc: 이 곡의 피아노 반주(CH.backing), accOn: 반주를 켰는지, keys: 지금 울리는 반주의 음들, tails: 곡이 끝난 뒤 남은 여운
      this.slept = false; this.stuck = null; document.addEventListener('visibilitychange', () => { if (document.hidden) this.slept = true; }); }      // slept: 다른 앱에 갔다 왔는지, stuck: 켜지 못했을 때 소리 시계가 멈춰 있던 자리

    /** 손가락이 닿은 순간에 불러야 휴대폰에서 소리가 난다 */
    async unlock() {
      // 설치한 앱을 오래 뒤에 두었다가 돌아오면 소리가 다시 켜지지 않거나, 켜졌다면서 시계가 멈춰 있는 아이폰이 있다. 한 번 켜지 못했고 그 뒤로도 시계가 그대로면 버리고 새로 만든다(새로 만드는 것은 손가락이 닿은 순간에만 된다)
      const old = this.ctx; if (old && !this.playing && this.stuck === old.currentTime) { this.ctx = null; try { old.close().catch(() => {}); } catch (e) { /* 이미 닫힘 */ } }
      if (!this.ctx) {
        const C = window.AudioContext || window.webkitAudioContext; let kept = false; try { if (navigator.audioSession) { navigator.audioSession.type = 'playback'; kept = true; } } catch (e) { /* 없는 기기 */ }
        if (!kept && /iPhone|iPad|iPod/.test(navigator.userAgent)) try { const a = this.hush || (this.hush = new Audio(hush())); a.loop = true; a.setAttribute('playsinline', ''); a.play().catch(() => {}); } catch (e) { /* 안 되면 그냥 */ }
        const c = (this.ctx = new C({ latencyHint: 'interactive' })), lim = c.createDynamicsCompressor(); for (const [k, v] of [['threshold', -6], ['knee', 6], ['ratio', 12], ['attack', 0.003], ['release', 0.15]]) lim[k].value = v;
        const end = c.createGain(); end.gain.value = 0.9; lim.connect(end); end.connect(c.destination); this.out = c.createGain(); this.out.connect(lim); this.bandOut = c.createGain(); this.bandOut.gain.value = BAND * this.vol.band; this.bandOut.connect(lim); this.accOut = c.createGain(); this.accOut.gain.value = this._back(); this.accOut.connect(lim);
        const h = [0, 1, 0.55, 0.34, 0.2, 0.13, 0.08, 0.05, 0.03]; this.shape = c.createPeriodicWave(new Float32Array(h.length), new Float32Array(h));
      } else if (this.hush && this.hush.paused) this.hush.play().catch(() => {});
      const c = this.ctx, rest = (ms) => new Promise((r) => setTimeout(r, ms)); if (c.state !== 'running') await Promise.race([c.resume().catch(() => {}), rest(1500)]); let on = c.state === 'running';
      if (on && this.slept) { const t = c.currentTime; for (let i = 0; i < 30 && c.currentTime === t; i++) await rest(10); on = c.currentTime !== t; }
      if (on) this.slept = false; this.stuck = on ? null : c.currentTime; return on;
    }
    _buf(p) { const sr = Math.max(22050, Math.round(this.ctx.sampleRate / 2)); let b = this.store.get(p); if (!b) { const d = wave(p, sr); b = this.ctx.createBuffer(1, d.length, sr); b.getChannelData(0).set(d); this.store.set(p, b); } return b; }
    /** 지금 이 높이를 내는 사람들(keys)을 보고 크기를 정한다. 내 파트의 위와 아래가 같은 음이면 그것도 내 음이다. 피아노 간주는 반주가 나올 때는 반주에 맡긴다 */
    _level(keys) {
      const { me, them, vol } = this, own = keys.some((k) => this.mine.has(k)), x = vol.them, gone = me ? Math.max(0, 1 - vol.me / NEAR) : 1, rest = !them ? 0 : REST[0] * x * (1 - gone) + REST[1] * Math.pow(x, x < 1 ? 0.5 : 0.25) * gone; let v = own && me ? MINE[+them] * vol.me : 0;      // gone: 내 파트를 껐으면 1. 끄면 다른 파트가 크게 나오는데, 크기를 내려서 끌 때는 서서히 커지게. 그때는 다른 파트를 작게 해 두었더라도 들리게 덜 줄인다
      for (const k of keys) { if (k === 'cue') v = Math.max(v, !this.tape && !this._back() ? CUE : 0); else if (k === 'one') v = Math.max(v, ONE); else if (!this.mine.has(k) && !(own && k[0] === this.part)) v = Math.max(v, rest); }
      return v;
    }

    /** 이 가운데 피아노가 칠 몫. 목소리로 듣는 파트는 치지 않는다 */
    _piano(keys) { const S = this.sung; if (!S) return this._level(keys); const bare = keys.filter((k) => !S[k[0]]); return bare.length ? this._level(bare) : 0; }
    /** 피아노 반주의 크기. 꺼 두었거나 이 곡에 없으면 0 */
    _back() { return this.acc && this.accOn ? BACK[this.me ? 0 : this.them ? 1 : 2] * this.vol.band : 0; }
    /** 부르는 구절의 크기 */
    _loud(x) { const both = x.low && this.mine.has(x.keys[0]) && this.mine.size > 1; return VOICE * this._level(x.keys) * (both ? LOW : 1); }

    /** 지금 켜 둔 소리로는 1.4초 넘게 아무 소리도 없는 곳들. 그동안은 박을 작게 세어 들어갈 자리를 알려 준다 */
    _quiet(t) {
      if (this.tape) return false; if (!this.gaps) {
        const on = this._back() ? this.acc.map((e) => [e.t, e.end]) : []; for (const z of this.tl.tones) { const j = z.who.reduce((r, w, k) => (this._level(z.who.slice(k).map((q) => q.key)) > 0 ? k : r), -1); if (j >= 0) on.push([z.t, z.who[j].end]); }
        this.gaps = []; let end = 0; for (const [a, z] of on.sort((x, y) => x[0] - y[0])) { if (a - end > 1.4) this.gaps.push([end, a]); end = Math.max(end, z); }
      }
      return this.gaps.some(([a, z]) => t >= a - 0.01 && t < z - 0.01);
    }

    /** 소리 하나. who의 끝나는 때마다 남은 사람 가운데 가장 큰 크기로 바꾸고, 마지막 사람이 끝나면 멈춘다. */
    _tone(t, e, toCtx) {
      const c = this.ctx, g = c.createGain(), nodes = [], end = toCtx(e.who[e.who.length - 1].end), dur = end - t, F = freq(e.p) * Math.sqrt(1.0003), beat = Math.ceil(t * F) / F; g.gain.value = 0; g.connect(this.out);      // beat: 만든 소리는 떨림의 첫머리를 시계에 맞춰 시작한다(많아야 한 번 떨 만큼, 0.01초도 안 되게 늦음). 그래야 두 파트가 같은 음에 다른 때 들어와도 서로 지우지 않는다
      if (this.real) {      // 진짜 피아노. 긴 음은 여운의 끝을 되풀이해서 끝까지 높이가 들린다
        const r = piano.near(e.p), n = c.createBufferSource(), v = c.createGain(); n.buffer = r.buf; n.playbackRate.value = r.tune * Math.pow(2, (e.p - r.p) / 12); v.gain.value = r.vol; n.loop = true; n.loopStart = r.a; n.loopEnd = r.z; n.connect(v); v.connect(g); n.start(t, r.at); nodes.push(n);
      } else {
        const n = c.createBufferSource(); n.buffer = this._buf(e.p); n.connect(g); n.start(beat); nodes.push(n);
        if (dur > 1.4) {      // 긴 음은 피아노가 사그라든 뒤에도 높이가 들리게 옅은 소리를 깐다. 떨림은 피아노 소리의 오래 남는 부분과 똑같이 맞춘다(어긋나면 서로 지워서 도중에 작아진다)
          const o = c.createOscillator(), v = c.createGain(); o.setPeriodicWave(this.shape); o.frequency.value = F + 0.1; v.gain.setValueAtTime(0, t); v.gain.setTargetAtTime(0.17 * Math.min(1.2, Math.pow(261.6 / freq(e.p), 0.35)), t + 0.5, 0.9); o.connect(v); v.connect(g); o.start(beat); nodes.push(o);
        }
      }
      const x = { end: 0, set: (now, first, map) => {
        g.gain.cancelScheduledValues(now); let at = Math.max(now, t), fresh = first || now < t, stop = at; if (!first) g.gain.setValueAtTime(g.gain.value, now);
        e.who.forEach((w, j) => { const z = map(w.end); if (z <= at + 0.001) return; const v = this._piano(e.who.slice(j).map((q) => q.key)); if (fresh) g.gain.setValueAtTime(v, at); else g.gain.setTargetAtTime(v, at, 0.03); fresh = false; at = stop = z; });
        g.gain.setTargetAtTime(0, Math.max(now, stop), this.real ? 0.06 : 0.045); for (const n of nodes) n.stop(stop + 0.4); x.end = stop; }, off: (tc) => { const now = c.currentTime; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, tc || 0.015); for (const n of nodes) try { n.stop(now + (tc || 0.015) * 8); } catch (err) { /* 이미 끝남 */ } } };
      x.set(Math.min(c.currentTime, t), true, toCtx); this.live.add(x); nodes[nodes.length - 1].onended = () => { this.live.delete(x); g.disconnect(); };
      return x;
    }
    /** 피아노 반주의 음 하나. late: 이미 이만큼(초) 지난 음을 그 자리부터 이어서 들려준다(부르는 도중에 반주를 켰을 때) */
    _strike(t, e, map, s, late) {
      const c = this.ctx, r = piano.near(e.p), n = c.createBufferSource(), g = c.createGain(), rate = r.tune * Math.pow(2, (e.p - r.p) / 12), v = r.vol * e.v, last = () => Math.min(e.end, s.r1), slow = () => (last() > s.r1 - 0.05 ? 0.35 : 0.09); let from = r.at, z = Math.max(map(last()), t + 0.045), tc = slow();      // last: 손을 떼는 때(반복하는 구간이 거기서 끝나면 그때). tc: 손을 떼고 줄이 조용해지는 데 걸리는 만큼. 곡이나 구간의 마지막 음은 더 길게 남는다
      n.buffer = r.buf; n.playbackRate.value = rate; n.loop = true; n.loopStart = r.a; n.loopEnd = r.z; n.connect(g); g.connect(this.accOut); g.gain.value = 0;
      if (late > 0) { from += late * rate; if (from > r.z) from = r.a + ((from - r.a) % (r.z - r.a)); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.04); } else g.gain.setValueAtTime(v, t);
      const fade = () => { g.gain.setTargetAtTime(0, z, tc); n.stop(z + tc * 8); }, x = { e, seg: s,
        set: () => { const now = c.currentTime, w = now > z ? v * Math.exp((z - now) / tc) : v, a = t + 0.045; g.gain.cancelScheduledValues(Math.max(now, a)); if (now > a) g.gain.setValueAtTime(w, now); z = Math.max(map(last()), now, a); tc = slow(); fade(); },
        off: (sec) => { const now = c.currentTime; g.gain.cancelScheduledValues(now); g.gain.setTargetAtTime(0, now, sec); try { n.stop(now + sec * 8); } catch (err) { /* 이미 끝남 */ } } };
      n.start(t, from); fade(); this.keys.add(x); n.onended = () => { this.keys.delete(x); g.disconnect(); };
    }
    /** 부르는 도중에 피아노 반주를 켜고 끈다. 켜면 아직 울리고 있을 음은 그 뒤부터 이어진다 */
    setAcc(on) {
      const was = this.accOn; this.accOn = on; if (!this.ctx || was === on) return; if (!on) { for (const x of this.keys) x.off(0.05); this.keys.clear(); this.refresh(); return; }
      this.refresh(); const now = this.ctx.currentTime; if (this.playing && piano.ready) for (const s of this.list) { if (!s.acc) continue; const map = (z) => s.t0 + (z - s.r0) / s.speed; for (const e of s.acc.slice(0, s.q)) if (map(Math.min(e.end, s.r1)) > now + 0.1) { const at = map(e.t); this._strike(Math.max(now + 0.005, at), e, map, s, now - at); } } if (this.playing) this._tick();
    }
    _click(t, s, soft) { const c = this.ctx, o = c.createOscillator(), g = c.createGain(), x = { t, off: () => { g.disconnect(); this.ticks.delete(x); } }; o.frequency.value = s === 2 ? 1900 : 1300; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime([0.12, 0.22, 0.34][s] * (soft ? 0.4 : 1), t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05); o.connect(g); g.connect(this.out); o.start(t); o.stop(t + 0.07); this.ticks.add(x); o.onended = x.off; }
    /** 잡아 두었지만 아직 나지 않은 박자 소리를 t초부터 무른다 */
    _untick(t) { for (const x of [...this.ticks]) if (x.t > t) x.off(); }

    /** 피아노 녹음이 열려 있으면 그것으로. 부르는 도중에 소리가 바뀌지 않게 시작할 때만 고른다 */
    pick() { this.real = piano.ready; }
    /** 음 하나만 들려주기(내 파트 첫 음) */
    note(ps, sec) { if (!this.playing) this.pick(); const t = this.ctx.currentTime + 0.04; for (const p of ps) this._tone(t, { p, who: [{ key: 'one', end: sec }] }, (z) => t + z); }

    // ── 진행: [예비박][부르기], 구간 반복이면 [예비박][부르기][예비박][부르기]… ─────────
    // i0, i1: 부를 마디의 처음과 끝(안 주면 곡 전체) · loop: 끝까지 가면 박자를 다시 세고 i0부터 또 부를지 · from: 처음에 시작할 마디 · lead: 예비박과 같이 들려줄 첫 음 [{p, …}]
    start({ tl, from, i0 = 0, i1 = tl.bars.length - 1, loop = false, count, lead, tape, sung, acc, onEnd }) {
      this.halt(); for (const x of this.tails) x.off(0.05); this.tails = []; this.pick(); Object.assign(this, { tl, i0, i1, loop, lead, tape: tape || null, sung: (!tape && sung) || null, acc: (!tape && acc) || null, onEnd, gaps: null }); this.accOut.gain.value = this._back(); this.playing = true; this.sync = null; this.seen = performance.now(); this.endAt = 0;
      const z = this._pass(0, from), first = lead ? lead(from) : [], seen = new Set(), soon = z.r0 + (count ? 0 : 1.5 * this.speed);
      this.todo = z.ev.filter((e) => e.e && !seen.has(e.e.p) && seen.add(e.e.p)).map((e) => e.e.p).reverse();      // 쓸 음들: 부르는 동안 하나씩 미리 만든다
      if (!this.real) for (const p of [...first, ...z.ev.filter((e) => e.e && e.t < soon).map((e) => e.e.p)]) this._buf(p);      // 바로 울릴 음은 시작하기 전에
      const t0 = this.ctx.currentTime + (this.sung ? 0.25 : 0.1); this.cur = count ? this._count(t0, from) : this._pass(t0, from); this.list = [this.cur];
      this.timer = setInterval(() => this._tick(), 40); this._tick();
    }
    /** end: 곡이 다 끝나서 멈출 때. 반주의 마지막 여운은 남겨 둔다 */
    halt(end) { clearInterval(this.timer); this.playing = false; if (end) this.tails = [...this.keys]; else for (const x of this.keys) x.off(0.03); this.keys.clear(); this.list = []; this.cur = null; for (const n of [...this.live]) n.off(); this.live.clear(); if (this.ctx) this._untick(this.ctx.currentTime); for (const r of this.rolls) r.off(0.02); this.rolls.clear(); this._hush(0.02); }
    /** 부르던 구절을 모두 멈춘다 */
    _hush(sec) { for (const x of this.voices) x.roll.off(sec); this.voices.clear(); }
    _count(t0, from) { const c = CH.countIn(this.tl.bars[from], this.speed), ev = c.ev.map((e) => ({ t: e.t, s: e.s })), L = this.lead ? this.lead(from) : []; for (const p of L) ev.unshift({ t: 0, e: { t: 0, p, who: [{ key: 'one', end: Math.min(c.dur * 0.6, 1.5 * this.speed) }] } }); return { kind: 'count', from, t0, speed: this.speed, r0: 0, r1: c.dur, c, p: 0, ev }; }
    _pass(t0, from) {
      const B = this.tl.bars, i1 = this.i1, a = B[from].t, z = B[i1].t + B[i1].dur, ev = [];
      for (let i = from; i <= i1; i++) { const b = B[i]; for (const q of CH.beats(b)) ev.push({ t: b.t + b.T[q.k], s: q.s, beat: true }); }
      for (const e of this.tl.tones) { const end = e.who[e.who.length - 1].end; if (e.t >= z - 0.01 || end <= a + 0.06) continue; const who = e.who.filter((w) => w.end > a + 0.06).map((w) => ({ key: w.key, end: Math.min(w.end, z) })); if (who.length) ev.push({ t: Math.max(e.t, a), e: { ...e, who } }); }
      const acc = this.acc ? this.acc.filter((e) => e.end > a + 0.06 && e.t < z - 0.01).map((e) => (e.t < a ? { ...e, t: a } : e)) : null; ev.sort((x, y) => x.t - y.t); return { kind: 'pass', from, i1, t0, speed: this.speed, r0: a, r1: z, p: 0, ev, acc, q: 0 };      // 앞 마디에서 이어지던 음은 시작하는 자리에서 새로 친다
    }
    _end(s) { return s.t0 + (s.r1 - s.r0) / s.speed; }
    _tick() {
      const wall = performance.now(); if (this.playing && wall - this.seen > 6000) { this.halt(); if (this.onEnd) this.onEnd('sleep'); return; } this.seen = wall;
      if (!this.real && this.todo && this.todo.length) this._buf(this.todo.pop());      // 쓸 음을 하나씩 미리 만든다
      const now = this.ctx.currentTime, till = now + (document.hidden ? HIDDEN : AHEAD);
      for (let guard = 0; this.playing && this.cur && guard < 40; guard++) {
        const s = this.cur, map = (z) => s.t0 + (z - s.r0) / s.speed;
        if (s.kind === 'pass' && this.tape && !s.roll) s.roll = this._roll(s, Math.max(s.t0, now + 0.01));
        for (; s.p < s.ev.length; s.p++) {
          const e = s.ev[s.p], at = map(e.t); if (at > till) break;
          if (e.e) { if (map(e.e.who[e.e.who.length - 1].end) > now + 0.05 && !this._sole(e.e)) { const x = this._tone(Math.max(at, now), e.e, map); Object.assign(x, { seg: s, map, e: e.e }); } } else if (at > now - 0.03) { const soft = e.beat && !this.click; if (!soft || this._quiet(e.t)) this._click(Math.max(at, now), e.s, soft); }
        }
        if (s.kind === 'pass' && this.sung) this._sing(s, map, now, till);
        if (s.acc) for (; s.q < s.acc.length; s.q++) { const e = s.acc[s.q], at = map(e.t); if (at > till) break; if (this.accOn && piano.ready && map(e.end) > now + 0.05) this._strike(Math.max(at, now), e, map, s, 0); }
        const end = this._end(s); if (s.p < s.ev.length || end - (s.kind === 'count' && this.sung ? PRE : 0) > till) break;
        if (s.kind === 'count') this.list.push((this.cur = this._pass(end, s.from))); else if (this.loop) this.list.push((this.cur = this._count(end, this.i0))); else { this.cur = null; this.endAt = end; }
      }
      for (const r of [...this.rolls]) { r.fill(till + 0.35); if (now > r.stop) this.rolls.delete(r); } for (const x of [...this.voices]) { x.roll.fill(till + 0.35); if (now > x.roll.stop) this.voices.delete(x); }
      this.list = this.list.filter((s, i, a) => i === a.length - 1 || this._end(s) > now - 1);
      if (this.playing && !this.cur && now > this.endAt + 0.15) { this.halt(true); if (this.onEnd) this.onEnd('end'); }
    }
    /** 목소리만 낼 음이라 피아노는 준비하지 않아도 되는지 */
    _sole(e) { return !!this.sung && e.who.every((w) => this.sung[w.key[0]]); }
    /** 목소리: till까지 시작할 구절들을 튼다. 구절 한가운데의 마디에서 시작하면 그 마디 첫 음의 닿소리부터 나오게 조금 먼저 들어가고, 한가운데서 끝나면 다음 마디의 닿소리가 나기 전에 그친다 */
    _sing(s, map, now, till) {
      const at = s.sung || (s.sung = {}), near = now + 0.01; for (const p in this.sung) {
        const V = this.sung[p]; let k = at[p] || 0; for (; k < V.b.length; k++) {
          const b = V.b[k]; if (b.z <= s.r0 + 0.06) continue; if (b.a >= s.r1 - 0.03) break; const end = b.t + b.len, cut = b.z > s.r1 + 0.03 ? s.r1 - (b.heads.get(s.i1 + 1) || 0) : end; let from = b.a >= s.r0 - 0.03 ? b.t : s.r0 - (b.heads.get(s.from) || 0), t = map(from); if (t > till) break; if (t < near) { t = near; from = s.r0 + (near - s.t0) * s.speed; } if (from > Math.min(end, cut) - 0.05) continue;
          const g = this.ctx.createGain(), x = { g, seg: s, z: end, keys: [b.lane !== 2 && p + 'U', b.lane !== 1 && p + 'L'].filter(Boolean), low: b.lane === 2 }; g.gain.value = this._loud(x); g.connect(this.out);
          x.roll = CH.roll(this.ctx, V, g, { at: t, from: V.zero + b.at + from - b.t, end: map(Math.min(end, cut)), speed: s.speed, tail: cut < end ? 0.05 : 0.02, over: () => g.disconnect() }); x.roll.fill(t + 0.6); this.voices.add(x);
        } at[p] = k;
      }
    }
    /** 소리를 켜고 끄거나 파트를 바꾸면 지금 울리는 음도 바로 따라 바뀐다 */
    refresh() { this.gaps = null; if (!this.ctx) return; const now = this.ctx.currentTime; this.accOut.gain.setTargetAtTime(this._back(), now, 0.03); for (const x of this.live) if (x.map) x.set(now, false, x.map); for (const x of this.voices) x.g.gain.setTargetAtTime(this._loud(x), now, 0.03); }
    /** 부르는 도중에 멜로디(null)와 목소리를 바꾼다. 자리는 그대로 이어지고, 목소리가 부르느라 치지 않고 지나간 피아노 음은 아직 울릴 때면 지금 친다 */
    setSung(sung) {
      if (!this.playing) return; this.sung = (!this.tape && sung) || null; const now = this.ctx.currentTime, on = new Set([...this.live].map((x) => x.e)); if (!this.sung) this._hush(0.04);
      for (const s of this.list) { if (s.kind !== 'pass') continue; if (!this.sung) s.sung = null; const map = (z) => s.t0 + (z - s.r0) / s.speed; for (const { t, e } of s.ev.slice(0, s.p)) if (e && !on.has(e) && map(t) <= now && map(e.who[e.who.length - 1].end) > now + 0.15 && !this._sole(e)) Object.assign(this._tone(now + 0.005, e, map), { seg: s, map, e }); }
      this.refresh(); this._tick();
    }
    /** 부르는 도중에 구간 반복을 켜고 끄기(i0~i1마디, loop: 반복할지). 지금 부르던 데서 끊기지 않고 이어 가고, 이 바퀴가 끝나는 곳과 그다음에 갈 곳만 바꾼다. 곡이 막 끝나는 참이라 못 바꾸면 false */
    range(i0, i1, loop) {
      let s = this.cur; if (!this.playing || !s) return false; Object.assign(this, { i0, i1, loop }); const now = this.ctx.currentTime, gone = (x) => { x.off(0.03); this.live.delete(x); this.keys.delete(x); }, prev = s.kind === 'count' && this.list[this.list.indexOf(s) - 1];
      if (prev && this._end(prev) > now + 0.03) { for (const x of [...this.live]) if (x.seg === s) gone(x); this.list.pop(); s = this.cur = prev; } else if (s.kind === 'count') return true;      // 구간이 끝나기 바로 앞이라 돌아가서 셀 것까지 잡아 두었으면 무른다. 세는 중이면 다음에 부를 때부터
      const was = s.r1, old = this._end(s), n = this._pass(s.t0, s.from), last = s.p ? s.ev[s.p - 1].t : -1; let p = 0; while (p < n.ev.length && n.ev[p].t <= last + 1e-6) p++; Object.assign(s, { ev: n.ev, p, i1, r1: n.r1, acc: n.acc, q: n.acc ? Math.min(s.q, n.acc.length) : 0 }); this._untick(Math.min(old, this._end(s)) - 0.01);
      for (const x of [...this.live]) if (x.seg === s) { const y = n.ev.find((q) => q.e && q.e.p === x.e.p && q.e.t === x.e.t); if (y) x.e.who = y.e.who; else gone(x); }      // 울리고 있는 음의 끝도 새로. 새 끝보다 뒤에서 시작한 음은 그친다
      for (const x of [...this.keys]) if (x.seg === s) { if (x.e.t < s.r1 - 0.01) x.set(); else gone(x); }
      if ([...this.voices].some((x) => x.seg === s && x.z > Math.min(was, s.r1))) { this._hush(0.03); s.sung = null; }      // 부르던 구절이 전의 끝이나 새 끝에 걸리면 지금 자리에서 다시 잇는다
      if (s.roll) { s.roll.off(0.03); this.rolls.delete(s.roll); s.roll = this._end(s) > now + 0.06 ? this._roll(s, Math.max(s.t0, now + 0.03)) : s.roll; } this.refresh(); this._tick(); return true;
    }
    /** 부르는 도중 빠르기 바꾸기: 지금 자리를 붙잡고 앞으로의 시간만 다시 셈한다 */
    setSpeed(v) {
      const old = this.speed; this.speed = v; if (!this.playing || !this.cur || old === v) return; const now = this.ctx.currentTime;
      for (const s of this.list) if (this._end(s) > now) { if (now > s.t0) { const rel = s.r0 + (now - s.t0) * s.speed; s.t0 = now - (rel - s.r0) / v; } else if (s !== this.list[0]) s.t0 = this._end(this.list[this.list.indexOf(s) - 1]); s.speed = v; if (s.roll) { s.roll.off(0.03); this.rolls.delete(s.roll); s.roll = this._end(s) > now + 0.06 ? this._roll(s, Math.max(s.t0, now + 0.03)) : s.roll; } }
      if (this.sung) { this._hush(0.03); for (const s of this.list) s.sung = null; } for (const x of this.keys) x.set(); this.refresh(); this._tick();      // 부르던 구절은 지금 자리에서 새 빠르기로 이어 부른다
    }
    /** 반주 녹음을 지금(s) 빠르기로 at부터 흘려보낸다. 곡이나 구간이 끝나면 여운을 0.35초 남기고 사라진다 */
    _roll(s, at) { const r = CH.roll(this.ctx, this.tape, this.bandOut, { at, from: this.tape.zero + s.r0 + (at - s.t0) * s.speed, end: this._end(s), speed: s.speed }); this.rolls.add(r); r.fill(at + 0.6); return r; }
    setVol(k, v) { this.vol[k] = v; if (!this.ctx) return; if (k === 'band') this.bandOut.gain.setTargetAtTime(BAND * v, this.ctx.currentTime, 0.02); this.refresh(); }

    latency() { const c = this.ctx; return Math.min(0.4, c.outputLatency || c.baseLatency || 0) + 0.006; }
    _clock() { const c = this.ctx.currentTime, p = performance.now() / 1000; if (this.sync == null || Math.abs(this.sync + p - c) > 0.05) this.sync = c - p; else this.sync += (c - p - this.sync) * 0.04; return this.sync + p; }
    /** 지금 자리 { kind, i: 몇 번째 마디, k: 틱, num: 예비박 숫자, sec: 곡의 몇 초 } */
    pos() {
      if (!this.playing || !this.list.length) return null; const t = this._clock() - this.latency(); let s = this.list[0]; for (const x of this.list) if (x.t0 <= t) s = x;
      const rel = Math.min(s.r1, Math.max(s.r0, s.r0 + (t - s.t0) * s.speed));
      if (s.kind === 'count') { let e = s.c.ev[0]; for (const x of s.c.ev) if (x.t <= rel + 1e-6) e = x; return { kind: 'count', num: e.num, i: s.from, k: 0, sec: this.tl.bars[s.from].t }; }
      const p = CH.locate(this.tl, Math.min(rel, s.r1 - 1e-6)); return { kind: 'pass', i: p.i, k: p.k, sec: rel };
    }
  }
  /** 크기 막대의 값(처음이 100)을 소리의 크기로. 반주는 혼자서도 소리가 가득 차서, 처음보다 키울 때는 조금씩만 커지게 한다(더 키우면 마지막 단계에서 눌려 뭉개진다) */
  CH.loud = (k, v) => Math.pow(v / 100, k === 'band' && v > 100 ? 0.68 : 1.5);
  CH.Player = Player; CH.freq = freq; CH.wave = wave;
})(window.CH);
