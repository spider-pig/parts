// 반주 녹음. 음 높이는 그대로 두고 빠르기만 바꿔서, 소리 카드의 시계에 맞춰 조금씩 이어 붙인다.
(function (CH) {
  'use strict';
  const RATE = 32000, TAIL = 0.35, decode = (rate, bytes) => new Promise((ok, no) => { const C = window.OfflineAudioContext || window.webkitOfflineAudioContext, r = new C(1, 1, rate).decodeAudioData(bytes, ok, no); if (r && r.then) r.then(ok, no); });

  CH.decode = async (bytes) => { try { return await decode(RATE, bytes.slice(0)); } catch (e) { return decode(44100, bytes); } };      // 압축된 소리를 푼다(32000을 못 하는 기기에서는 44100으로)

  /** 녹음을 푼다. 기기마다 압축을 풀 때 앞에 붙는 빈틈이 달라서, 파일 첫머리에 넣어 둔 짧은 신호(info.pulse초)가 실제로 어디 있는지 찾아 그만큼 바로잡는다. */
  CH.openBand = async function (bytes, info) {
    const buf = await CH.decode(bytes);
    const x = buf.getChannelData(0), n = Math.min(x.length, Math.round(info.pulse * 2 * buf.sampleRate)); let top = 0, at = 0; for (let i = 0; i < n; i++) { const v = Math.abs(x[i]); if (v > top) { top = v; at = i; } }
    const late = top > 0.05 ? at / buf.sampleRate - info.pulse : 0; return { buf, x, rate: buf.sampleRate, late, zero: info.marks[0] + late };
  };

  /** AI가 부른 노래 한 파트(tools/voice/pack.py). 앞의 4바이트는 머리의 길이, 머리에는 구절마다 곡의 몇 초에 나고 파일의 어디에 있는지가 있다 */
  CH.openVoice = async function (bytes) {
    const n = new DataView(bytes).getUint32(0, true), { pulse, b } = JSON.parse(new TextDecoder().decode(new Uint8Array(bytes, 4, n))), tape = await CH.openBand(bytes.slice(4 + n), { pulse, marks: [0] });
    return { ...tape, b: b.map(([t, len, a, z, lane, at, heads]) => ({ t: t / 1000, len: len / 1000, a: a / 1000, z: z / 1000, lane, at: at / 1000, heads: new Map(heads.map(([i, v]) => [i, v / 1000])) })) };
  };

  /** 빠르기 바꾸기: 0.06초 조각을 반씩 겹쳐 붙이되, 앞 조각과 물결이 가장 잘 이어지는 자리를 찾는다(../web/stretch.js와 같은 방식). from: 첫 소리가 원래의 몇 번째 값인지 */
  class Stretch {
    constructor(x, rate, speed, from) { const H = Math.round(rate * 0.03); Object.assign(this, { x, speed, from, H, D: Math.round(rate * 0.01), Q: Math.max(1, Math.round(rate / 8000)), k: 0, prev: 0, rest: new Float32Array(H), left: new Float32Array(0) }); this.w = new Float32Array(H * 2); for (let i = 0; i < H * 2; i++) this.w[i] = 0.5 - 0.5 * Math.cos((Math.PI * i) / H); this._frame(); }
    _like(a, b, step) { const { x, H } = this, L = x.length; let s = 0, e = 1e-9; for (let i = 0; i < H; i += step) { const p = a + i, q = b + i, v = q >= 0 && q < L ? x[q] : 0; if (p >= 0 && p < L) s += x[p] * v; e += v * v; } return s / Math.sqrt(e); }
    /** 조각 하나를 더 얹고, 다 된 H개를 돌려준다 */
    _frame() {
      const { x, H, D, Q, w, k } = this, aim = Math.round(this.from + k * H * this.speed) - H, next = this.prev + H; let at = aim;
      if (k) { let top = -Infinity; for (let d = -D; d <= D; d += Q) { const s = this._like(next, aim + d, Q * 2); if (s > top) { top = s; at = aim + d; } } const mid = at; top = -Infinity; for (let d = -Q; d <= Q; d++) { const s = this._like(next, mid + d, 2); if (s > top) { top = s; at = mid + d; } } }
      const out = this.rest, keep = new Float32Array(H), L = x.length; for (let i = 0; i < H; i++) { const a = at + i, b = a + H; if (a >= 0 && a < L) out[i] += x[a] * w[i]; if (b >= 0 && b < L) keep[i] = x[b] * w[H + i]; }
      this.prev = at; this.rest = keep; this.k++; return out;
    }
    /** 다음 n개 */
    take(n) { const out = new Float32Array(n); let o = Math.min(n, this.left.length); out.set(this.left.subarray(0, o)); this.left = this.left.subarray(o); while (o < n) { const f = this._frame(), m = Math.min(n - o, f.length); out.set(f.subarray(0, m), o); o += m; if (m < f.length) this.left = f.subarray(m); } return out; }
  }

  /** 녹음을 at(소리 카드의 시각)부터 end까지 speed로 흘려보낸다. from: 녹음의 몇 초부터, tail: 끝난 뒤의 여운(초), over: 다 끝나면 부를 것. fill(t)는 t까지 쓸 것을 만들어 둔다. stop: 여운까지 다 끝나는 때 */
  CH.roll = function (c, tape, to, { at, from, end, speed, tail = TAIL, over }) {
    const g = c.createGain(), nodes = new Set(), stop = end + tail; let next = at, st = null, ahead = null, done = false; g.connect(to);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(1, at + 0.01); g.gain.setValueAtTime(1, Math.max(at + 0.011, end)); g.gain.linearRampToValueAtTime(0, Math.max(at + 0.02, stop));
    const add = (buf, t, off, len) => { const n = c.createBufferSource(); n.buffer = buf; n.connect(g); if (len) n.start(t, off, len); else n.start(t); nodes.add(n); n.onended = () => { nodes.delete(n); if (done && !nodes.size) { g.disconnect(); if (over) over(); } }; };
    return {
      stop,
      fill(till) {
        if (done) return;
        if (Math.abs(speed - 1) < 1e-3) { add(tape.buf, at, Math.max(0, from), stop - at); done = true; return; }
        const R = tape.rate, L = Math.round(R * 0.48), F = Math.round(R * 0.008); if (!st) st = new Stretch(tape.x, R, speed, from * R);
        while (next < Math.min(till, stop)) {      // 조각마다 0.008초씩 겹쳐서 이음매가 들리지 않게
          const a = new Float32Array(L + F); if (ahead) a.set(ahead); a.set(st.take(ahead ? L : L + F), ahead ? F : 0); ahead = a.slice(L); const b = c.createBuffer(1, L + F, R), d = b.getChannelData(0); d.set(a);
          if (next > at) for (let i = 0; i < F; i++) d[i] *= i / F; for (let i = 0; i < F; i++) d[L + i] *= 1 - i / F; add(b, next, 0, 0); next += L / R;
        }
        if (next >= stop) { done = true; st = ahead = null; }
      },
      off(sec) { const now = c.currentTime; done = true; st = ahead = null; try { g.gain.cancelScheduledValues(now); g.gain.setValueAtTime(now < at ? 0 : now < end ? 1 : Math.max(0, 1 - (now - end) / tail), now); g.gain.linearRampToValueAtTime(0, now + sec); } catch (e) { /* 이미 끝남 */ } for (const n of nodes) try { n.stop(now + sec + 0.01); } catch (e) { /* 이미 끝남 */ } },
    };
  };
  CH.Stretch = Stretch;
})(window.CH);
