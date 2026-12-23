// Rivals' pace: the line they drive (centre of the road, or the real racing line) and how fast they may go at every
// point of it, found so that a flying lap takes a chosen time. Pure maths, no drawing: the checks run it in Node too.
import { clamp } from '../util.js';

// Lateral position of the racing line at every centre-line point, metres to the right of the centre.
// The track file has it from telemetry (metres to the left); hw: the vehicle's half width, so its wheels stay on the road.
export function lineOf(trk, hw, kind) {
  const { N, WD, g, blur } = trk;
  if (kind !== 'racing' || !g.rl) return new Array(N).fill(0);
  return blur(Array.from({ length: N }, (_, i) => clamp(-g.rl[i], -(WD[1][i] - hw - .3), WD[0][i] - hw - .3)), 1);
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

// skill 1: the vehicle's full grip, brakes and engine on this line. Less skill: less of the grip, of the brakes and,
// more gently, of the engine (a slow rival is slow on the straights too).
function planFor(path, veh, skill) {
  const { ds, k } = path, N = ds.length, [g0, g1] = veh.grip, [b0, b1] = veh.brake, E = veh.engine, vmax = veh.vmax ?? 90;
  const pw = Math.min(1, .55 + .5 * skill), v = new Float64Array(N), acc = u => Math.min(E.maxAcc, E.power * pw / Math.max(1, u)) - veh.drag * u * u;
  for (let i = 0; i < N; i++) { const q = Math.max(k[i], 1e-5), d = q - skill * g1; v[i] = d <= 1e-6 ? vmax : Math.min(vmax, Math.sqrt(skill * g0 / d)); }
  for (let n = 2 * N; n > 0; n--) { const i = (n - 1) % N, j = n % N; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * skill * .92 * (b0 + b1 * v[j] ** 2) * ds[i])); }
  for (let n = 0; n < 2 * N; n++) { const i = n % N, j = (n + 1) % N; v[j] = Math.min(v[j], Math.sqrt(Math.max(1, v[i] ** 2 + 2 * acc(v[i]) * ds[i]))); }
  let t = 0; for (let i = 0; i < N; i++) t += 2 * ds[i] / (v[i] + v[(i + 1) % N]);
  return { v, t, pw };
}

export function makePace(trk, veh, hw, kind) {
  const line = lineOf(trk, hw, kind), path = pathOf(trk, line);
  return {
    line, ds: path.ds,
    at: skill => planFor(path, veh, skill),
    // the plan whose flying lap takes `time` seconds (or the nearest it can get)
    forTime(time) {
      let a = .04, b = 1.3; for (let n = 0; n < 22; n++) { const m = (a + b) / 2; if (planFor(path, veh, m).t > time) a = m; else b = m; }
      return planFor(path, veh, (a + b) / 2);
    },
  };
}

// The autopilot's lap (centre line, its own share of the grip): the yardstick every other pace is scaled from.
export function autopilotTime(trk, veh) {
  const path = pathOf(trk, new Array(trk.N).fill(0)), { ds, k } = path, N = ds.length, [g0, g1] = veh.grip, A = veh.autopilot, E = veh.engine, v = new Float64Array(N);
  for (let i = 0; i < N; i++) { const q = Math.max(k[i], .0005) * 1.04; v[i] = q <= A.gripUse * g1 + .0022 ? A.top : Math.min(A.top, Math.sqrt(A.gripUse * g0 / (q - A.gripUse * g1))); }
  for (let n = 2 * N; n > 0; n--) { const i = (n - 1) % N, j = n % N; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * A.brake * ds[i])); }
  for (let n = 0; n < 2 * N; n++) { const i = n % N, j = (n + 1) % N; v[j] = Math.min(v[j], Math.sqrt(Math.max(1, v[i] ** 2 + 2 * (Math.min(E.maxAcc, E.power / Math.max(1, v[i])) - veh.drag * v[i] ** 2) * ds[i]))); }
  let t = 0; for (let i = 0; i < N; i++) t += 2 * ds[i] / (v[i] + v[(i + 1) % N]);
  return t;
}
