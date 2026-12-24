// Practice ("Treino"): alone, unlimited laps, last and best lap, and the hologram of the best lap.
// Version 1's rules. Best laps and holograms are kept per vehicle, track and weather (key like "f1.monza.seco").
import { clamp, lerp } from '../util.js';

const GS = 5; // hologram sample: x, z, heading, steering, lap position; one every 0.1 s
export const validGhost = g => g && g.t > 30 && Array.isArray(g.p) && g.p.length > GS * 300 && g.p.length % GS === 0 && g.p.every(Number.isFinite);

export function makePractice({ trk, S, key, store, say, party, ghostMesh, calm }) {
  const { TL, gyAt } = trk;
  let rec = [], prevR = null, gi = 0, delta = null, holoOn = store.setting('holo', true);
  let ghost = store.ghost(key); if (!validGhost(ghost)) ghost = null;
  S.best = store.best(key);
  // pedals of the recorded lap, -1 full brake to 1 full throttle. Laps saved without pedals get them worked out from the change of speed.
  let ped = [];
  function readPedals() {
    ped = []; if (!ghost) return; const p = ghost.p, n = p.length / GS;
    if (Array.isArray(ghost.c) && ghost.c.length === n && ghost.c.every(Number.isFinite)) { ped = ghost.c.map(v => clamp(v / 100, -1, 1)); return; }
    const at2 = i => clamp(i, 0, n - 1) * GS, v = [...Array(n)].map((_, i) => { const a = at2(i - 2), b = at2(i + 2), d = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]); return d / Math.max(.1, (b - a) / GS * .1); });
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), o = i * GS, h = p[o + 2], w = Math.max(1, v[i]), slope = (gyAt(p[o] + Math.cos(h) * 2, p[o + 1] - Math.sin(h) * 2, p[o + 4]) - gyAt(p[o] - Math.cos(h) * 2, p[o + 1] + Math.sin(h) * 2, p[o + 4])) / 4, f = (v[b] - v[a]) / ((b - a) * .1) + .00103 * w * w + 9.8 * slope;
      ped.push(f > 0 ? clamp(f / Math.min(13, 700 / w) * 1.15 - .1, 0, 1) : -clamp((-f - 3) / (24 + .003 * w * w) * 1.2, 0, 1));
    }
  }
  readPedals();
  function record(s) {
    const c = [S.lapT, S.x, S.z, S.h, S.steer, s, S.ped]; if (!prevR) { rec = [c.slice(1)]; prevR = c; return; }
    while (rec.length * .1 <= S.lapT) { const u = clamp((rec.length * .1 - prevR[0]) / Math.max(1e-6, c[0] - prevR[0]), 0, 1), q = c.map((v, i) => lerp(prevR[i], v, u)); if (Math.abs(c[5] - prevR[5]) > TL / 2) q[5] = c[5]; rec.push(q.slice(1)); }
    prevR = c;
  }
  function keep(t) {
    if (rec.length < 300 || ghost && t >= ghost.t) return; const first = !ghost, rd = [100, 100, 1000, 1000, 10];
    ghost = { v: 1, t: +t.toFixed(3), p: rec.flatMap(q => q.slice(0, GS)).map((v, i) => Math.round(v * rd[i % GS]) / rd[i % GS]), c: rec.map(q => Math.round(q[GS] * 100)) };
    readPedals(); store.setGhost(key, ghost);
    say(first ? 'Volta gravada. O holograma corre com você: verde acelera, vermelho freia.' : t <= S.best + .0005 ? 'Nova melhor volta. O holograma foi atualizado.' : 'O holograma foi atualizado com esta volta.');
  }
  // after the physics step: lap line, best lap, recording
  function update(dt, now, gas, brk) {
    if (S.lapOn) S.lapT += dt; if (now.s > TL * .4 && now.s < TL * .6 && now.d < trk.CAP - 2) S.half = true;
    S.ped = brk ? -1 : gas ? 1 : 0; if (S.lapOn && dt) record(now.s);
    if (S.s > TL - 60 && now.s < 60 && S.v > 0 && (!S.lapOn || S.half)) {
      const over = Math.min(dt, now.s / Math.max(1, S.v)); // time spent past the line belongs to the new lap
      if (S.lapOn) { const t = S.lapT - over; S.last = t; S.lastBot = S.robot; party(); if (!S.robot) { if (!S.best || t < S.best) { S.best = t; store.setBest(key, t); } keep(t); } }
      S.lapOn = true; S.lapT = over; S.half = false; S.robot = S.auto; rec = []; prevR = null; if (!S.robot || ghost) record(now.s);
    }
    S.s = now.s;
  }
  // time gap to the hologram and where to draw it
  function ghostStep() {
    delta = null; ghostMesh.holo.visible = false; if (!ghost || !S.lapOn) return;
    const p = ghost.p, n = p.length / GS;
    // when was the hologram at the point where the car is now?
    if (S.lapT < 1) gi = 0; while (gi < n - 2 && (p[(gi + 1) * GS + 4] < S.s) && p[(gi + 1) * GS + 4] >= p[gi * GS + 4] - 30) gi++; while (gi > 0 && p[gi * GS + 4] > S.s && p[gi * GS + 4] < TL - 30) gi--;
    { const a = p[gi * GS + 4], b = p[(gi + 1) * GS + 4], u = b > a ? clamp((S.s - a) / (b - a), 0, 1) : 0; delta = S.lapT - (gi + u) * .1; }
    if (!holoOn || S.lapT > ghost.t) return;
    const k = S.lapT * 10, i = Math.min(n - 2, k | 0), u = clamp(k - i, 0, 1), a = i * GS, b = a + GS, jump = Math.hypot(p[b] - p[a], p[b + 1] - p[a + 1]) > 14, L = j => jump ? p[a + j] : lerp(p[a + j], p[b + j], u);
    const x = L(0), z = L(1), h = L(2), st = L(3), run = p[a + 4] + u * (p[b + 4] - p[a + 4]);
    ghostMesh.show(x, z, h, st, run, lerp(ped[i] || 0, ped[i + 1] || 0, u), Math.hypot(x - S.x, z - S.z), S.t, calm);
  }
  return {
    update, ghostStep,
    reset() { rec = []; prevR = null; },
    get ghost() { return ghost; }, get delta() { return delta; }, get holoOn() { return holoOn; }, get ped() { return ped; },
    toggleHolo() { holoOn = !holoOn; store.set('holo', holoOn); return holoOn; },
  };
}
