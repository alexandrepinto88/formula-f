// Sound: synthesised engine and bumps, a recorded crowd (version 1's, CC0). Claude cannot hear: the owner judges it.
import { clamp } from '../util.js';

function makeAudio(c) {
  const out = c.createDynamicsCompressor(); out.threshold.value = -14; out.ratio.value = 6; out.connect(c.destination);
  const G = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }, O = (t, f, to) => { const n = c.createOscillator(); n.type = t; n.frequency.value = f; n.connect(to); n.start(); return n; };
  const g = G(0, out), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.connect(g);
  const o = [1, .5, 1.505].map((m, i) => [O(i == 1 ? 'square' : 'sawtooth', 100, G([.5, .28, .2][i], f)), m]);
  const nb = c.createBuffer(1, c.sampleRate * .4, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 3;
  // crowd: "Crowd Cheer" by FoolBoyMedia (freesound.org/s/397434, CC0). Far away it is muffled, close it opens up.
  const pan = c.createStereoPanner(); pan.connect(out); const cg = G(0, pan), far = c.createBiquadFilter(); far.type = 'lowpass'; far.frequency.value = 900; far.Q.value = .3; far.connect(cg);
  const A = { c, g, f, o, nb, out, cg, pan, far, near: 0, joy: 0, clip: null, burst(v) { if (!A.clip) return; const n = c.createBufferSource(), q = G(v, far), t = c.currentTime; n.buffer = A.clip; n.playbackRate.value = .96 + Math.random() * .1; q.gain.setValueAtTime(0, t); q.gain.linearRampToValueAtTime(v, t + .35); q.gain.setValueAtTime(v, t + 4.5); q.gain.linearRampToValueAtTime(0, t + 8); n.connect(q); n.start(t, .8, 8.5); } };
  // steady middle part, its end folded over its start so the loop has no seam; two copies at different speeds make a bigger crowd
  A.load = buf => {
    A.clip = buf; const R = buf.sampleRate, p = Math.floor(5 * R), x = Math.floor(1.5 * R), n = Math.floor(11 * R), L = c.createBuffer(buf.numberOfChannels, n, R);
    for (let k = 0; k < buf.numberOfChannels; k++) { const i = buf.getChannelData(k), u = L.getChannelData(k); for (let j = 0; j < n; j++) u[j] = j < x ? i[p + j] * Math.sin(j / x * Math.PI / 2) + i[p + n + j] * Math.cos(j / x * Math.PI / 2) : i[p + j]; }
    for (const [r, at, v] of [[1, 0, .85], [.91, 5.3, .75]]) { const b = c.createBufferSource(); b.buffer = L; b.loop = true; b.playbackRate.value = r; b.connect(G(v, far)); b.start(0, at); }
  };
  return A;
}

export function makeSound() {
  let au = null;
  const ears = { eng: false, fan: false };
  const api = {
    ears,
    get au() { return au; },
    toggle(k) {
      if (!au) try { const a = au = makeAudio(new (window.AudioContext || window.webkitAudioContext)()); fetch('audio/torcida.mp3').then(r => r.arrayBuffer()).then(b => a.c.state === 'closed' ? null : a.c.decodeAudioData(b)).then(buf => { if (buf && a.c.state !== 'closed') a.load(buf); }).catch(() => { }); } catch { return false; }
      ears[k] = !ears[k]; au.c.resume(); return ears[k];
    },
    // n: how close the nearest stand is (0..1); p: its position; cam: the camera
    crowd(dt, n, p, cam) {
      if (!au) return;
      if (ears.fan && n > .45 && au.near <= .45) au.burst(1.1); au.near = n; au.joy = Math.max(0, au.joy - dt / 3);
      const dx = p.x - cam.position.x, dz = p.z - cam.position.z, l = Math.hypot(dx, dz) || 1, e = cam.matrixWorld.elements, t = au.c.currentTime;
      au.pan.pan.setTargetAtTime(clamp((dx * e[0] + dz * e[2]) / l, -1, 1) * .75, t, .1); au.cg.gain.setTargetAtTime(ears.fan ? n * (ears.eng ? .65 : .9) * (1 + .4 * au.joy) : 0, t, .12); au.far.frequency.setTargetAtTime(700 + 13000 * n * n, t, .12);
    },
    party() { if (ears.fan && au && au.near > .1) { au.joy = 1; au.burst(1.3); } },
    thud(sp) { if (!au || !ears.eng) return; const n = au.c.createBufferSource(), g = au.c.createGain(), f = au.c.createBiquadFilter(); n.buffer = au.nb; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = Math.min(.7, .15 + sp * .02); n.connect(f).connect(g).connect(au.out); n.start(); },
    engine(S, gas) { if (!au) return; const hz = 90 + S.r * 330, t = au.c.currentTime; au.o.forEach(([n, m]) => n.frequency.setTargetAtTime(hz * m, t, .035)); au.f.frequency.setTargetAtTime(gas ? 2600 : 1000, t, .08); au.g.gain.setTargetAtTime(ears.eng ? (gas ? .21 : .12) : 0, t, .05); },
    gun() {
      if (!au || !ears.eng) return;
      for (let i = 0; i < 2; i++) { const c = au.c, t = c.currentTime + i * .05, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(150 + i * 30, t); o.frequency.linearRampToValueAtTime(520 + i * 60, t + .12); o.frequency.setValueAtTime(500 + i * 60, t + .3); o.frequency.linearRampToValueAtTime(190, t + .42); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .8; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .03); g.gain.setValueAtTime(.3, t + .32); g.gain.linearRampToValueAtTime(0, t + .44); o.connect(f).connect(g).connect(au.out); o.start(t); o.stop(t + .5); }
    },
    suspend() { au?.c.suspend(); },
    resume() { if (au && (ears.eng || ears.fan)) au.c.resume(); },
    close() { try { au?.c.close(); } catch { } au = null; },
  };
  return api;
}
