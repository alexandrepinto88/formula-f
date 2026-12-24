// Rivals' pace: the line they drive (centre of the road, or the real racing line) and how fast they may go at every
// point of it, found so that a flying lap takes a chosen time. Pure maths, no drawing: the checks run it in Node too.
import { clamp, pull } from '../util.js';

// Lateral position of the racing line at every centre-line point, metres to the right of the centre.
// The track file has a line from telemetry (metres to the left). On its own it has small wiggles, and a wiggle on a fast
// bend reads as a corner: rivals used to lift off after Café, at Interlagos, where the player is flat out. So it is only
// the start: the line is then relaxed, like a stretched elastic band, to the smoothest one the road's width allows.
// hw: the vehicle's half width, so its wheels stay on the road.
export function lineOf(trk, hw, kind, sweeps = 700) {
  const { N, WD, P, Nr, g } = trk; if (kind !== 'racing' || !g.rl) return new Array(N).fill(0);
  const lo = WD[1].map(w => Math.min(0, -(w - hw - .3))), hi = WD[0].map(w => Math.max(0, w - hw - .3)), l = Float64Array.from({ length: N }, (_, i) => clamp(-g.rl[i], lo[i], hi[i]));
  const X = Float64Array.from(l, (v, i) => P[i].x + Nr[i].x * v), Z = Float64Array.from(l, (v, i) => P[i].z + Nr[i].z * v), px = P.map(p => p.x), pz = P.map(p => p.z), nx = Nr.map(n => n.x), nz = Nr.map(n => n.z);
  // each point moves across the road to where its bend matches its neighbours' (step h points apart; wide steps first, they travel faster)
  for (const [h, n] of [[8, sweeps * .3], [4, sweeps * .3], [2, sweeps * .2], [1, sweeps * .2]]) for (let it = 0; it < n; it++) for (let i = 0; i < N; i++) {
    const a = (i - h + N) % N, b = (i + h) % N, aa = (i - 2 * h + 2 * N) % N, bb = (i + 2 * h) % N;
    const dx = (4 * (X[a] + X[b]) - X[aa] - X[bb]) / 6 - X[i], dz = (4 * (Z[a] + Z[b]) - Z[aa] - Z[bb]) / 6 - Z[i];
    const v = l[i] = clamp(l[i] + (dx * nx[i] + dz * nz[i]) * 1.4, lo[i], hi[i]); X[i] = px[i] + nx[i] * v; Z[i] = pz[i] + nz[i] * v;
  }
  return Array.from(l);
}

// The line as a path: length and curvature of every piece.
function pathOf(trk, line) {
  const { P, Nr, N, ix, blur } = trk, X = P.map((p, i) => p.x + Nr[i].x * line[i]), Z = P.map((p, i) => p.z + Nr[i].z * line[i]);
  const ds = X.map((x, i) => Math.hypot(X[ix(i + 1)] - x, Z[ix(i + 1)] - Z[i]));
  const k = blur(X.map((x, i) => {
    const a = ix(i - 1), b = ix(i + 1), h1 = Math.atan2(Z[i] - Z[a], x - X[a]), h2 = Math.atan2(Z[b] - Z[i], X[b] - x);
    return Math.abs(Math.atan2(Math.sin(h2 - h1), Math.cos(h2 - h1))) / ((ds[a] + ds[i]) / 2);
  }), 2);
  return { ds, k };
}

// Speeds from corner limits: brake in time for every one, accelerate out of it, and the lap time that gives.
function drive(ds, lim, veh, brakes, pw) {
  const N = ds.length, [b0, b1] = veh.brake, E = veh.engine, v = Float64Array.from(lim), acc = u => pull(E, u, pw) - veh.drag * u * u;
  for (let n = 2 * N; n > 0; n--) { const i = (n - 1) % N, j = n % N; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * brakes * .92 * (b0 + b1 * v[j] ** 2) * ds[i])); }
  for (let n = 0; n < 2 * N; n++) { const i = n % N, j = (n + 1) % N; v[j] = Math.min(v[j], Math.sqrt(Math.max(1, v[i] ** 2 + 2 * acc(v[i]) * ds[i]))); }
  let t = 0; for (let i = 0; i < N; i++) t += 2 * ds[i] / (v[i] + v[(i + 1) % N]);
  return { v, t, pw };
}
// the speed the full grip allows at every point of a path
const gripLimit = ({ k }, veh) => k.map(q => { const d = Math.max(q, 1e-5) - veh.grip[1], top = veh.vmax ?? 90; return d <= 1e-6 ? top : Math.min(top, Math.sqrt(veh.grip[0] / d)); });

export function makePace(trk, veh, hw, kind) {
  const { N, SS } = trk, line = lineOf(trk, hw, kind), path = pathOf(trk, line), full = gripLimit(path, veh);
  // The best lap: all the grip, on the racing line. It tells real corners from bends: need is how much a good driver must
  // slow down there, against what the car would reach accelerating for the last 150 m. 0: flat out, 1: a real corner.
  // On the way out of a corner (clearly faster than at its slowest point) it counts from that point on: the bend after a
  // hairpin is not one more corner when the car can simply keep accelerating through it.
  const top = kind === 'racing' ? path : pathOf(trk, lineOf(trk, hw, 'racing')), best = drive(top.ds, gripLimit(top, veh), veh, 1, 1), E = veh.engine, back = Math.round(150 / SS);
  const need = Array.from(best.v, (v, i) => {
    let from = back; for (let n = back - 1; n > 0; n--) if (best.v[(i - n + N) % N] < best.v[(i - from + N) % N]) from = n;
    if (v < best.v[(i - from + N) % N] * 1.05) from = back;
    let u = best.v[(i - from + N) % N]; for (let n = from; n > 0; n--) u = Math.sqrt(u * u + 2 * Math.max(0, pull(E, u) - veh.drag * u * u) * top.ds[(i - n + N) % N]);
    return clamp((1 - v / Math.min(u, veh.vmax ?? 90) - .02) / .2, 0, 1);
  });
  // skill 1: the full grip, brakes and engine on this line. Less skill: slower through the corners (the share of speed is the
  // square root of the share of grip), a little earlier on the brakes and hardly less engine, since the cars are alike.
  // Where the best lap is flat out no rival lifts off, however little skill it has.
  const at = skill => { const r = Math.sqrt(skill); return drive(path.ds, Array.from(full, (f, i) => { const w = need[i], b = best.v[i] * 1.02; return (b + (f - b) * w) * (1 - (1 - r) * w); }), veh, .4 + .6 * skill, Math.min(1, .8 + .25 * skill)); };
  return {
    line, ds: path.ds, at, best, need,
    // the plan whose flying lap takes `time` seconds (or the nearest it can get)
    forTime(time) { let a = .01, b = 1.4; for (let n = 0; n < 22; n++) { const m = (a + b) / 2; if (at(m).t > time) a = m; else b = m; } return at((a + b) / 2); },
  };
}

// The autopilot's lap (centre line, its own share of the grip): the yardstick every other pace is scaled from.
export function autopilotTime(trk, veh) {
  const path = pathOf(trk, new Array(trk.N).fill(0)), { ds, k } = path, N = ds.length, [g0, g1] = veh.grip, A = veh.autopilot, E = veh.engine, v = new Float64Array(N);
  for (let i = 0; i < N; i++) { const q = Math.max(k[i], .0005) * 1.04; v[i] = q <= A.gripUse * g1 + .0022 ? A.top : Math.min(A.top, Math.sqrt(A.gripUse * g0 / (q - A.gripUse * g1))); }
  for (let n = 2 * N; n > 0; n--) { const i = (n - 1) % N, j = n % N; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * A.brake * ds[i])); }
  for (let n = 0; n < 2 * N; n++) { const i = n % N, j = (n + 1) % N; v[j] = Math.min(v[j], Math.sqrt(Math.max(1, v[i] ** 2 + 2 * (pull(E, v[i]) - veh.drag * v[i] ** 2) * ds[i]))); }
  let t = 0; for (let i = 0; i < N; i++) t += 2 * ds[i] / (v[i] + v[(i + 1) % N]);
  return t;
}
