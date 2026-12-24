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

// Monster Truck sound. The engine is synthesised: a low V8 diesel rumble (firing pulses with an uneven lope). It had a
// turbo whistle too, removed: the owner heard it as a shrill beep. The only free engine recordings found were small two-cylinder
// tractors, so the recorded engine (a tractor loop, CC BY 4.0, see README) is only used with ?motor=gravado, for the
// owner to compare. Air hiss on lift-off and the crunch of old cars are recordings (CC0), with a synthesised thump.
const load = (c, url) => fetch(url).then(r => r.ok ? r.arrayBuffer() : null).then(b => b && c.state !== 'closed' ? c.decodeAudioData(b) : null).catch(() => null);
function makeDiesel(c, out, recorded) {
  const G = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }, O = (t, f, to) => { const n = c.createOscillator(); n.type = t; n.frequency.value = f; n.connect(to); n.start(); return n; };
  const noise = (len, shape) => { const b = c.createBuffer(1, c.sampleRate * len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length); return b; };
  const g = G(0, out), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 380; lp.Q.value = .8; lp.connect(g);
  const sh = c.createWaveShaper(), k = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; k[i] = Math.tanh(2.4 * x); } sh.curve = k; sh.connect(lp);
  const lope = G(1, sh); const lfo = O('sine', 12, G(.28, lope.gain));
  const osc = [[ 'sawtooth', 1, .5], ['square', .5, .32], ['sawtooth', 2.01, .16], ['triangle', .25, .3]].map(([t, m, v]) => [O(t, 50, G(v, lope)), m]);
  const rumble = c.createBufferSource(); rumble.buffer = noise(2, () => 1); rumble.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 160; bp.Q.value = 1.2; const rg = G(.18, lp); rumble.connect(bp).connect(rg); rumble.start();
  const hissBuf = noise(.9, u => (1 - u) ** 2.2), crunchBuf = noise(.5, u => (1 - u) ** 3);
  // recordings: loaded in the background; until they arrive (or if they fail) the synthesised versions play
  const rec = { hiss: [], crash: null, metal: null, glass: null, engine: null };
  Promise.all(['truck-hiss-1', 'truck-hiss-2'].map(n => load(c, `audio/${n}.mp3`))).then(b => { rec.hiss = b.filter(Boolean); });
  for (const n of ['crash', 'metal', 'glass']) load(c, `audio/truck-${n}.mp3`).then(b => { rec[n] = b; });
  // recorded engine: one seamless 3.3 s loop, sped up with the revs, opening up with the throttle
  const eg = G(0, out), elp = c.createBiquadFilter(); elp.type = 'lowpass'; elp.frequency.value = 1400; elp.connect(eg);
  if (recorded) load(c, 'audio/truck-engine-tractor.wav').then(b => { if (!b || c.state === 'closed') return; const n = c.createBufferSource(); n.buffer = b; n.loop = true; n.connect(elp); n.start(); rec.engine = n; });
  const shot = (buf, v, rate = 1, at = c.currentTime) => { const n = c.createBufferSource(); n.buffer = buf; n.playbackRate.value = rate; n.connect(G(v, out)); n.start(at); };
  let boost = 0, gasWas = 0, held = 0, lastHiss = -9;
  return {
    rec, // for the checks: which recordings arrived
    set(S, gas, dt, on) {
      const t = c.currentTime, hz = Math.max(.5, S.rpm) * 66.7; // V8: four firings a turn
      osc.forEach(([n, m]) => n.frequency.setTargetAtTime(hz * m, t, .05)); lfo.frequency.setTargetAtTime(hz / 4, t, .05);
      lp.frequency.setTargetAtTime(gas ? 300 + 900 * S.r : 260, t, .08);
      const mix = rec.engine ? .45 : 1; g.gain.setTargetAtTime(on ? (gas ? .3 : .19) * mix : 0, t, .06); // with the recording, the synth only adds the low end
      if (rec.engine) { const u = clamp(S.r, 0, 1) /* how far up the revs are in this gear */; rec.engine.playbackRate.setTargetAtTime(.78 + .95 * u, t, .05); elp.frequency.setTargetAtTime(gas ? 1400 + 3200 * u : 1100, t, .08); eg.gain.setTargetAtTime(on ? (gas ? .55 : .38) : 0, t, .06); }
      // boost: how hard the engine has been working lately; a hard lift lets the air out with a hiss
      boost += ((gas ? .25 + .75 * S.r : 0) - boost) * (1 - Math.exp(-(gas ? 1.6 : 3.5) * dt));
      // a hiss when the throttle is let go after being held a while, at most one every 1.5 s (the autopilot flicks the pedal)
      if (on && gasWas && !gas && held > .5 && t - lastHiss > 1.5 && boost > .35 && Math.abs(S.v) > 6) { this.hiss(boost); lastHiss = t; }
      held = gas ? held + dt : 0; gasWas = gas;
    },
    hiss(v = 1) {
      if (rec.hiss.length) return shot(rec.hiss[Math.floor(Math.random() * rec.hiss.length)], 2 * v, .9 + Math.random() * .2);
      const n = c.createBufferSource(), f = c.createBiquadFilter(), q = G(.28 * v, out); n.buffer = hissBuf; f.type = 'bandpass'; f.frequency.value = 3800; f.Q.value = .7; n.connect(f).connect(q); n.start();
    },
    crunch(sp) { // a dull thump, bent metal ringing, glass and plastic cracking
      const t = c.currentTime, v = Math.min(1, .45 + sp * .03);
      const env = (at, peak, len) => { const e = c.createGain(); e.gain.setValueAtTime(0, at); e.gain.linearRampToValueAtTime(peak, at + .005); e.gain.exponentialRampToValueAtTime(.0008, at + len); e.connect(out); return e; };
      const n = c.createBufferSource(), f = c.createBiquadFilter(); n.buffer = crunchBuf; f.type = 'lowpass'; f.frequency.value = 1700; n.connect(f).connect(env(t, .55 * v, .45)); n.start(t);
      const th = c.createOscillator(); th.frequency.setValueAtTime(85, t); th.frequency.exponentialRampToValueAtTime(36, t + .3); th.connect(env(t, .6 * v, .35)); th.start(t); th.stop(t + .4);
      if (rec.crash && rec.metal) { // recorded: a crash, bent metal, a little glass; a slightly different pitch each time
        const r = () => .85 + Math.random() * .25;
        shot(rec.crash, 1.2 * v, r()); shot(rec.metal, .8 * v, r() * .8, t + .02); if (rec.glass) shot(rec.glass, .5 * v, r(), t + .06 + Math.random() * .08);
        return;
      }
      for (const [fr, d] of [[310, .3], [523, .22], [790, .16], [1180, .12]]) { const o = c.createOscillator(), at = t + Math.random() * .05; o.type = 'triangle'; o.frequency.value = fr * (.95 + Math.random() * .1); o.connect(env(at, .08 * v, d)); o.start(at); o.stop(at + d + .05); }
      for (let i = 0; i < 6; i++) { const b = c.createBufferSource(), hp = c.createBiquadFilter(), at = t + .03 + Math.random() * .3; hp.type = 'highpass'; hp.frequency.value = 2200; b.buffer = crunchBuf; b.connect(hp).connect(env(at, .22 * v, .05)); b.start(at, Math.random() * .3, .05); }
    },
  };
}

// kind: 'f1' (version 1's engine) or 'diesel' (Monster Truck)
// opts.recorded: Monster Truck with the recorded (tractor) engine, for comparison
export function makeSound(kind = 'f1', opts = {}) {
  let au = null;
  const ears = { eng: false, fan: false };
  const build = () => { try { const a = au = makeAudio(new (window.AudioContext || window.webkitAudioContext)()); if (kind === 'diesel') a.diesel = makeDiesel(a.c, a.out, !!opts.recorded); fetch('audio/torcida.mp3').then(r => r.arrayBuffer()).then(b => a.c.state === 'closed' ? null : a.c.decodeAudioData(b)).then(buf => { if (buf && a.c.state !== 'closed') a.load(buf); }).catch(() => { }); return true; } catch { au = null; return false; } };
  const wake = () => { au.c.resume().catch(() => { }); }; // closed before it could start: nothing to say
  const api = {
    ears,
    get au() { return au; },
    toggle(k) {
      if (!au && !build()) return false;
      ears[k] = !ears[k]; wake(); return ears[k];
    },
    // After the page comes back from the background, a phone (iOS above all) can leave the old audio silent for good,
    // even when it says it is running. Called on the first touch or key after coming back: start again from scratch.
    revive() { if (!au) return; try { au.c.close(); } catch { } au = null; if ((ears.eng || ears.fan) && build()) wake(); },
    // n: how close the nearest stand is (0..1); p: its position; cam: the camera
    crowd(dt, n, p, cam) {
      if (!au) return;
      if (ears.fan && n > .45 && au.near <= .45) au.burst(1.1); au.near = n; au.joy = Math.max(0, au.joy - dt / 3);
      const dx = p.x - cam.position.x, dz = p.z - cam.position.z, l = Math.hypot(dx, dz) || 1, e = cam.matrixWorld.elements, t = au.c.currentTime;
      au.pan.pan.setTargetAtTime(clamp((dx * e[0] + dz * e[2]) / l, -1, 1) * .75, t, .1); au.cg.gain.setTargetAtTime(ears.fan ? n * (ears.eng ? .65 : .9) * (1 + .4 * au.joy) : 0, t, .12); au.far.frequency.setTargetAtTime(700 + 13000 * n * n, t, .12);
    },
    party() { if (ears.fan && au && au.near > .1) { au.joy = 1; au.burst(1.3); } },
    thud(sp) { if (!au || !ears.eng) return; const n = au.c.createBufferSource(), g = au.c.createGain(), f = au.c.createBiquadFilter(); n.buffer = au.nb; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = Math.min(.7, .15 + sp * .02); n.connect(f).connect(g).connect(au.out); n.start(); },
    engine(S, gas, dt = 0) {
      if (!au) return; const t = au.c.currentTime;
      if (au.diesel) { au.g.gain.setTargetAtTime(0, t, .05); au.diesel.set(S, gas, dt, ears.eng); return; }
      const hz = 90 + S.r * 330; au.o.forEach(([n, m]) => n.frequency.setTargetAtTime(hz * m, t, .035)); au.f.frequency.setTargetAtTime(gas ? 2600 : 1000, t, .08); au.g.gain.setTargetAtTime(ears.eng ? (gas ? .21 : .12) : 0, t, .05);
    },
    crunch(sp) { if (au?.diesel && ears.eng) au.diesel.crunch(sp); },
    // the start: a short, low horn for each red light, a longer and higher one when they go out
    light(go) {
      if (!au || !ears.eng && !ears.fan) return; const c = au.c, t = c.currentTime, len = go ? .75 : .24, hz = go ? 784 : 392;
      const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = go ? 3200 : 2000; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.34, t + .012); g.gain.setValueAtTime(.34, t + len * .7); g.gain.exponentialRampToValueAtTime(.001, t + len); f.connect(g).connect(au.out);
      for (const [type, m, v] of [['square', 1, .4], ['sawtooth', 1.004, .3], ['sine', .5, .5]]) { const o = c.createOscillator(), q = c.createGain(); o.type = type; o.frequency.value = hz * m; q.gain.value = v; o.connect(q).connect(f); o.start(t); o.stop(t + len + .05); }
    },
    // the podium: the crowd close by, no engine, and a short fanfare
    fanfare(calm) {
      if (!au) return; const c = au.c, t0 = c.currentTime + .15; au.g.gain.setTargetAtTime(0, t0, .05); if (au.diesel) au.diesel.set({ rpm: 1, r: 0, v: 0 }, false, 0, false);
      if (ears.fan) { au.pan.pan.value = 0; au.near = 1; au.far.frequency.setTargetAtTime(12000, t0, .1); au.cg.gain.setTargetAtTime(.85, t0, .2); au.burst(1.4); }
      if (!ears.fan && !ears.eng) return; const all = au.notes = c.createGain(); all.connect(au.out);
      for (const [at, hz, len] of [[0, 392, .14], [.17, 392, .14], [.34, 523.3, .3], [.7, 659.3, .3], [1.06, 784, .95]]) for (const [m, v] of [[1, .16], [1.5, .06]]) {
        const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(), t = t0 + at; o.type = 'sawtooth'; o.frequency.value = hz * m; f.type = 'lowpass'; f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(3000, t + .06);
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .03); g.gain.setValueAtTime(v, t + len * .75); g.gain.exponentialRampToValueAtTime(.001, t + len); o.connect(f).connect(g).connect(all); o.start(t); o.stop(t + len + .05);
      }
    },
    // every frame of the podium: the switches keep working there, where the race itself stands still
    podium() { if (!au) return; const t = au.c.currentTime; au.cg.gain.setTargetAtTime(ears.fan ? .85 : 0, t, .1); au.notes?.gain.setTargetAtTime(ears.fan || ears.eng ? 1 : 0, t, .03); },
    gun() {
      if (!au || !ears.eng) return;
      for (let i = 0; i < 2; i++) { const c = au.c, t = c.currentTime + i * .05, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.setValueAtTime(150 + i * 30, t); o.frequency.linearRampToValueAtTime(520 + i * 60, t + .12); o.frequency.setValueAtTime(500 + i * 60, t + .3); o.frequency.linearRampToValueAtTime(190, t + .42); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = .8; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.3, t + .03); g.gain.setValueAtTime(.3, t + .32); g.gain.linearRampToValueAtTime(0, t + .44); o.connect(f).connect(g).connect(au.out); o.start(t); o.stop(t + .5); }
    },
    suspend() { au?.c.suspend(); },
    resume() { if (au && (ears.eng || ears.fan)) wake(); },
    close() { try { au?.c.close(); } catch { } au = null; },
  };
  return api;
}
