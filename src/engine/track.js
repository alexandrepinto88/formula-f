// Track geometry and ground lookups, built from a baked track file (data/tracks/*.json, "game" block).
// Pure maths on three.js vectors: the bake tool imports this in Node too, so both see the same numbers.
// Axes: x east, z south (north is -z), y up. Lap position s in metres from the timing line.
import * as T from 'three';
import { clamp, lerp, sstep, b64ToI16 } from '../util.js';

const V = (x, y, z) => new T.Vector3(x, y, z);

// Centre line: points every SS metres, tangents, right-hand normals, curvature (+ is a left turn).
export function centreLine(xz, TL) {
  const N = xz.length / 2, SS = TL / N, P = [];
  for (let i = 0; i < N; i++) P.push(V(xz[2 * i], 0, xz[2 * i + 1]));
  const ix = i => (i % N + N) % N, atS = s => ix(Math.round(s / SS));
  const Tg = P.map((p, i) => P[ix(i + 1)].clone().sub(P[ix(i - 1)]).normalize()), Nr = Tg.map(d => V(-d.z, 0, d.x));
  const blur = (a, r) => a.map((_, i) => { let s = 0; for (let j = -r; j <= r; j++) s += a[ix(i + j)]; return s / (2 * r + 1); });
  const grow = (a, b, c) => a.map((_, i) => { let m = 0; for (let j = -c; j <= b; j++) m = Math.max(m, a[ix(i + j)]); return m; });
  const curv = blur(P.map((_, i) => Tg[ix(i - 1)].clone().cross(Tg[ix(i + 1)]).y / (2 * SS)), 2);
  const headOf = k => Math.atan2(-Tg[k].z, Tg[k].x);
  // point on the centre line at any lap position, with its normal
  const ctr = s => { const a = ((s % TL) + TL) % TL / SS, i = Math.floor(a) % N, j = ix(i + 1), t = a - Math.floor(a); return { x: lerp(P[i].x, P[j].x, t), z: lerp(P[i].z, P[j].z, t), nx: lerp(Nr[i].x, Nr[j].x, t), nz: lerp(Nr[i].z, Nr[j].z, t) }; };
  return { P, N, SS, TL, ix, atS, Tg, Nr, blur, grow, curv, headOf, ctr };
}

// Distance field on a grid: distance to the centre line, lap position and side of every cell.
// Two floats per cell: d, and s (stored as -1-s on the left side, so the side travels with it).
// The stored s is shifted by SHIFT so its jump sits away from the start line.
export function buildField(c, f) {
  const { P, N, SS, TL, ix, atS } = c, { ox: OX, oz: OZ, gw: GW, gh: GH, cell: C, cap: CAP, shift: SHIFT } = f;
  const F = new Float32Array(GW * GH * 2);
  for (let i = 0; i < GW * GH; i++) F[i * 2] = CAP;
  // a stretch can be left out (the upper road of a crossover: the ground and this field belong to the road below it)
  const skip = f.skip ? i => i * SS >= f.skip[0] - 1e-6 && (i + 1) * SS <= f.skip[1] + 1e-6 : () => false;
  for (let i = 0; i < N; i++) {
    if (skip(i)) continue;
    const a = P[i], b = P[ix(i + 1)], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - CAP - OX) / C)), x1 = Math.min(GW - 1, Math.ceil((Math.max(a.x, b.x) + CAP - OX) / C));
    const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - CAP - OZ) / C)), z1 = Math.min(GH - 1, Math.ceil((Math.max(a.z, b.z) + CAP - OZ) / C));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const px = (x + .5) * C + OX - a.x, pz = (z + .5) * C + OZ - a.z, t = clamp((px * dx + pz * dz) / l2, 0, 1), ex = px - t * dx, ez = pz - t * dz, d = Math.sqrt(ex * ex + ez * ez), o = (z * GW + x) * 2;
      if (d < F[o]) { F[o] = d; const s = ((i + t) * SS - SHIFT + TL) % TL; F[o + 1] = dx * pz - dz * px > 0 ? s : -1 - s; } // right side keeps s, left side -1-s
    }
  }
  const at = (x, z) => {
    const u = (x - OX) / C - .5, v = (z - OZ) / C - .5, i = clamp(Math.floor(u), 0, GW - 2), j = clamp(Math.floor(v), 0, GH - 2), fx = clamp(u - i, 0, 1), fz = clamp(v - j, 0, 1);
    const o = (j * GW + i) * 2, q = ((j + (fz > .5 ? 1 : 0)) * GW + i + (fx > .5 ? 1 : 0)) * 2, g = F[q + 1], side = g < 0 ? 1 : 0, s = ((side ? -1 - g : g) + SHIFT) % TL;
    return { d: lerp(lerp(F[o], F[o + 2], fx), lerp(F[o + GW * 2], F[o + GW * 2 + 2], fx), fz), s, k: atS(s), side }; // side 0 right, 1 left
  };
  return { F, at, OX, OZ, GW, GH, C, CAP, SHIFT };
}

// Ground heights, baked offline into a grid (inner grid plus a few far rings for the horizon).
export function heightGrid(h) {
  const { x0: X0, z0: Z0, cell: CELL, cx: CX, cz: CZ, far, base } = h, q = b64ToI16(h.h);
  const ax = (o, n) => [...far.map(f => o - f).reverse(), ...Array.from({ length: n + 1 }, (_, i) => o + i * CELL), ...far.map(f => o + n * CELL + f)];
  const xs = ax(X0, CX), zs = ax(Z0, CZ), W = xs.length, nf = far.length;
  const all = new Float32Array(q.length);
  const per = h.unit === .002 ? 500 : 1000; for (let i = 0; i < q.length; i++) all[i] = q[i] / per + base;
  const HF = new Float32Array((CX + 1) * (CZ + 1));
  for (let j = 0; j <= CZ; j++) for (let i = 0; i <= CX; i++) HF[j * (CX + 1) + i] = all[(j + nf) * W + i + nf];
  const gy = (x, z) => { const u = clamp((x - X0) / CELL, 0, CX - .001), v = clamp((z - Z0) / CELL, 0, CZ - .001), i = u | 0, j = v | 0, a = j * (CX + 1) + i, b = a + CX + 1; return lerp(lerp(HF[a], HF[a + 1], u - i), lerp(HF[b], HF[b + 1], u - i), v - j); };
  return { xs, zs, all, HF, gy, X0, Z0, CELL, CX, CZ };
}

// A pit lane closer to another part of the track than to its own (Monaco: the start straight and the harbour road are
// 47 m apart, the lane runs between them): the cells round the lane are given to the pit stretch, unless they are on or
// next to that other road (under 9 m from it). Then the ground paints the lane, and cars and trees there know where
// they are. The bake does the same, so barriers agree.
export function claimLane(c, fo, pl) {
  const { P, N, SS, TL, ix } = c, { F, OX, OZ, GW, GH, C, SHIFT } = fo, { PIT, pu, laneD, inPit } = pl;
  const best = new Map();
  for (let i = 0; i < N; i++) {
    if (!inPit(i)) continue; const R = laneD(pu(i * SS)) + PIT.half + 6; if (R < 14) continue; // past the paving beside the lane
    const a = P[i], b = P[ix(i + 1)], dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - R - OX) / C)), x1 = Math.min(GW - 1, Math.ceil((Math.max(a.x, b.x) + R - OX) / C));
    const z0 = Math.max(0, Math.floor((Math.min(a.z, b.z) - R - OZ) / C)), z1 = Math.min(GH - 1, Math.ceil((Math.max(a.z, b.z) + R - OZ) / C));
    for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const px = (x + .5) * C + OX - a.x, pz = (z + .5) * C + OZ - a.z, t = clamp((px * dx + pz * dz) / l2, 0, 1), d = Math.hypot(px - t * dx, pz - t * dz);
      if (d > R || (dx * pz - dz * px > 0 ? 0 : 1) !== PIT.q) continue;
      const o = (z * GW + x) * 2, cur = best.get(o); if (!cur || d < cur[0]) best.set(o, [d, ((i + t) * SS - SHIFT + TL) % TL]);
    }
  }
  // only cells another part of the lap owns (more than 100 m away along it), not ones this stretch already has
  for (const [o, [d, s]] of best) { const g = F[o + 1], so = g < 0 ? -1 - g : g, far = Math.abs(((so - s) % TL + TL * 1.5) % TL - TL / 2) > 100; if (F[o] >= 9 && F[o] < d - 1e-6 && far) { F[o] = d; F[o + 1] = PIT.q ? -1 - s : s; } }
}

// Pit lane. u is the distance along the lap from the pit entry; lane offsets are metres from the centre line towards the pit side.
export function pitLane(c, pit) {
  const { TL, SS } = c, PIT = { ...pit, lim: pit.limKmh / 3.6 }, ss = sstep;
  const pu = s => (s - PIT.in + TL) % TL;
  // ramp: how far from the entry the lane is fully out (version 1: 95 m; shorter where the track bends towards the lane)
  const laneD = u => PIT.off * ss(u, 0, PIT.ramp || 95) * (1 - ss(u, PIT.end - 150, PIT.end));
  const pathD = u => laneD(u) + (PIT.bay - PIT.off) * ss(u, PIT.box - 30, PIT.box - 8) * (1 - ss(u, PIT.box + 8, PIT.box + 30));
  const inPit = i => pu(i * SS) < PIT.end, walled = i => inPit(i) && laneD(pu(i * SS)) > PIT.wall + PIT.half + .2;
  const within = (s, a, b) => a <= b ? s >= a && s <= b : s >= a || s <= b;
  const garage = i => within(i * SS, PIT.garages[0], PIT.garages[1]);
  PIT.sign = PIT.q ? -1 : 1; // multiply the right-hand normal by this to point towards the pit side
  return { PIT, pu, laneD, pathD, inPit, walled, garage, within };
}

// Everything the game needs about a track.
export function buildTrack(g) {
  const c = centreLine(g.xz, g.length);
  const { N, SS } = c, field = buildField(c, g.field), hg = heightGrid(g.heights), pl = pitLane(c, g.pit);
  if (g.pit.claim) claimLane(c, field, pl);
  const WD = g.wd, kerb = g.kerb;
  const side = [0, 1].map(q => {
    const B = g.B[q], grav = g.grav[q], bar = g.bar[q]; // bar: 0 none, 1 rail, 2 rail and tyres, 3 wall
    return { nsign: q ? -1 : 1, grav, B, bar, has: bar.map(b => b > 0) };
  });
  // lateral position towards the pit side
  const latP = a => (a.side === pl.PIT.q ? a.d : -a.d);
  const CORNERS = g.corners; // [name or null, from, to, dir (+1 left), number]
  const cx = crossover(c, g, field.at, hg.gy);
  // tunnels (Monaco): the camera stays under the ceiling while the car is inside
  const tun = (g.scenery || []).filter(o => o.type === 'tunnel'), ceilAt = tun.length ? (x, z, s) => { for (const t of tun) if (s > t.from - 8 && s < t.to + 4) return hg.gy(x, z) + (t.h || 6.4) - .45; return Infinity; } : null;
  return { ...c, ...field, ...pl, ...cx, ceilAt, gy: hg.gy, hg, WD, kerb, side, latP, CORNERS, g, id: g.id, name: g.name, field };
}

// Crossover (Suzuka's figure of eight): one road passes over the other on a bridge. The ground, its painted road and the
// distance field belong to the road below; the upper road's stretch over it (g.cross.span, lap metres) is a deck.
// at(x, z, hint): near the crossing, a car whose lap position (hint) is on the upper stretch gets the upper road,
// found along that stretch only; without a hint the nearer of the two. gyAt(x, z, hint): the ground under a wheel,
// the deck for a car up there. yOf(i, x, z): the ground for things standing at centre-line point i (barriers).
// Without g.cross these are the plain lookups.
export function crossover(c, g, fieldAt, gy) {
  const X = g.cross;
  if (!X) return { at: (x, z) => fieldAt(x, z), gyAt: (x, z) => gy(x, z), yOf: (i, x, z) => gy(x, z), deckY: null };
  const { P, N, SS, ix, atS } = c, [s0, s1] = X.span, R2 = X.r * X.r, i0 = Math.floor((s0 - 45) / SS), i1 = Math.ceil((s1 + 45) / SS);
  const upAt = (x, z) => {
    let bd = 1e9, bs = 0, bq = 0;
    for (let k = i0; k < i1; k++) {
      const a = P[ix(k)], b = P[ix(k + 1)], dx = b.x - a.x, dz = b.z - a.z, px = x - a.x, pz = z - a.z, t = clamp((px * dx + pz * dz) / (dx * dx + dz * dz), 0, 1), ex = px - t * dx, ez = pz - t * dz, d = Math.hypot(ex, ez);
      if (d < bd) { bd = d; bs = (k + t) * SS; bq = dx * pz - dz * px > 0 ? 0 : 1; }
    }
    return { d: bd, s: bs, k: atS(bs), side: bq };
  };
  const near = (x, z) => (x - X.x) ** 2 + (z - X.z) ** 2 < R2, up = h => h > s0 - 30 && h < s1 + 30;
  const at = (x, z, hint) => {
    const f = fieldAt(x, z); if (!near(x, z)) return f;
    if (hint != null && !up(hint)) return f;
    const u = upAt(x, z); return hint != null || u.d < f.d ? u : f;
  };
  // the deck follows the road heights; the bake ends it where the ground under the upper road is back at road height
  const road = s => { const a = s / SS, i = Math.floor(a); return lerp(g.road[ix(i)], g.road[ix(i + 1)], a - i); };
  const deckY = s => road(s);
  const onDeck = s => s >= s0 && s <= s1;
  const gyAt = (x, z, hint) => { if (!(hint >= s0 - 12 && hint <= s1 + 12)) return gy(x, z); const s = upAt(x, z).s; return onDeck(s) ? deckY(s) : gy(x, z); };
  const yOf = (i, x, z) => onDeck(i * SS) ? deckY(i * SS) : gy(x, z);
  return { at, gyAt, yOf, deckY, upAt, onDeck };
}
