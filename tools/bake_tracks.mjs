// Bakes what the game reads for each track: centre line, widths, run-off and barriers, ground heights,
// pit lane, corner names and scenery. Heavy work happens here, once, instead of on the player's phone.
//   node --import ./tools/three-loader.mjs tools/bake_tracks.mjs [interlagos-v1] [monza]
// Inputs: data/tracks/<id>.json (geometry), docs/research/<id>.json (corners, run-off, pit, scenery).
// Interlagos keeps version 1's own geometry and hand-made relief, read from legacy/v1-interlagos/index.html.
import * as T from 'three';
import fs from 'node:fs';
import { centreLine, buildField, pitLane, heightGrid, claimLane } from '../src/engine/track.js';
import { clamp, lerp, sstep } from '../src/util.js';

const root = new URL('..', import.meta.url).pathname;
const rd = p => JSON.parse(fs.readFileSync(root + p, 'utf8'));
const V = (x, y, z) => new T.Vector3(x, y, z);
const r2 = x => Math.round(x * 100) / 100, r3 = x => Math.round(x * 1000) / 1000, r4 = x => Math.round(x * 1e4) / 1e4;

// inverse-distance blend of the road heights: the ground leans on the road around it (version 1's method)
const leanFn = (P, road) => (x, z) => { let s = 0, w = 0; for (let i = 0; i < P.length; i++) { const dx = P[i].x - x, dz = P[i].z - z, d = dx * dx + dz * dz + 110, k = 1 / (d * d); s += k * road[i]; w += k; } return s / w; };

function bakeHeights(height, lean, X0, Z0, CELL, CX, CZ, far) {
  const ax = (o, n) => [...far.map(f => o - f).reverse(), ...Array.from({ length: n + 1 }, (_, i) => o + i * CELL), ...far.map(f => o + n * CELL + f)];
  const xs = ax(X0, CX), zs = ax(Z0, CZ), nf = far.length, vals = [];
  zs.forEach((z, j) => xs.forEach((x, i) => { const a = i - nf, b = j - nf; vals.push(a >= 0 && a <= CX && b >= 0 && b <= CZ ? Math.fround(height(X0 + a * CELL, Z0 + b * CELL)) : lean(x, z)); }));
  let lo = Infinity, hi = -Infinity; for (const v of vals) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
  const unit = hi - lo < 65 ? .001 : .002, base = r3((lo + hi) / 2), q = new Int16Array(vals.length);
  vals.forEach((v, i) => { q[i] = Math.round((v - base) / unit); });
  return { x0: X0, z0: Z0, cell: CELL, cx: CX, cz: CZ, far, base, unit, h: Buffer.from(q.buffer).toString('base64') };
}

// barrier distance from the centre line, cut short where another part of the track comes close (version 1's method)
function limitBarrier(c, at, q, want) {
  const { P, Nr } = c, nsign = q ? -1 : 1;
  return P.map((p, i) => { let m = 5; for (; m < 64; m += 1) { const a = at(p.x + Nr[i].x * nsign * m, p.z + Nr[i].z * nsign * m); if (a.d < m - .8) break; } return Math.min(want[i], m - 3.5); });
}
const smoothB = (c, B) => { const { ix, blur } = c; return blur(B.map((_, i) => Math.min(...[-3, -2, -1, 0, 1, 2, 3].map(j => B[ix(i + j)]))), 3); };

// corner list entries: [name or null, from, to, direction (+1 left), number]
function cornersFromTurns(c, turns, names) {
  const { SS, N, TL, curv, ix } = c, out = [];
  turns.forEach((t, n) => {
    const k0 = Math.round(t.s / SS), sg = t.dir === 'left' ? 1 : -1;
    const prev = n ? turns[n - 1].s : turns.at(-1).s - TL, next = n < turns.length - 1 ? turns[n + 1].s : turns[0].s + TL;
    let a = k0, b = k0;
    while ((k0 - a) * SS < 260 && (a - 1) * SS > (prev + t.s) / 2 && curv[ix(a - 1)] * sg > .0018) a--;
    while ((b - k0) * SS < 200 && (b + 1) * SS < (next + t.s) / 2 && curv[ix(b + 1)] * sg > .0018) b++;
    let from = Math.max((a - 3) * SS, (prev + t.s) / 2 + 1, t.s - 260), to = Math.min((b + 2) * SS, (next + t.s) / 2 - 1);
    if (to - from < 40) { from = Math.max(from, t.s - 30); to = Math.max(to, t.s + 15); }
    out.push([names[t.n] ?? null, Math.round(from), Math.round(to), sg, t.n]);
  });
  return out;
}

function outline(P, n = 90) { // small outline for the track cards, north up
  const step = P.length / n, pts = [];
  for (let i = 0; i < n; i++) { const p = P[Math.floor(i * step)]; pts.push([p.x, p.z]); }
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), x0 = Math.min(...xs), z0 = Math.min(...zs), s = Math.max(Math.max(...xs) - x0, Math.max(...zs) - z0);
  return pts.map(([x, z]) => [r3((x - x0) / s), r3((z - z0) / s)]);
}

// the home screen's list: one line per track
const writeIndex = idx => fs.writeFileSync(root + 'data/tracks/index.json', ['{', ' "note": ' + JSON.stringify(idx.note) + ',', ' "tracks": [', idx.tracks.map(t => { const { outline, ...rest } = t; return '  ' + JSON.stringify(rest).slice(0, -1) + ', "outline": ' + JSON.stringify(outline) + '}'; }).join(',\n'), ' ]', '}'].join('\n') + '\n');

// ---------- Interlagos, version 1 geometry
function interlagosV1() {
  const src = fs.readFileSync(root + 'legacy/v1-interlagos/index.html', 'utf8');
  const grab = name => src.match(new RegExp('const ' + name + '=(\\[\\[.*?\\]\\]);'))[1];
  const RAW = JSON.parse(grab('RAW')), ELEV = JSON.parse(grab('ELEV')), CORN = JSON.parse(grab('CORNERS').replace(/'/g, '"'));
  const curve = new T.CatmullRomCurve3(RAW.map(p => V(p[0], 0, -p[1])), true, 'centripetal'); curve.arcLengthDivisions = 6000;
  const TL = curve.getLength(), N0 = Math.round(TL / 5), P0 = curve.getSpacedPoints(N0).slice(0, N0);
  const xz = P0.flatMap(p => [r4(p.x), r4(p.z)]), c = centreLine(xz, TL), { P, N, SS, ix, blur, grow, curv } = c;
  const WD = [2, 3].map(k => blur(P.map((_, i) => RAW[Math.round(i / N * RAW.length) % RAW.length][k]), 3));
  const el = [...ELEV, [TL, 39]], road = blur(blur(P.map((_, i) => { const s = i * SS; let j = 0; while (s > el[j + 1][0]) j++; const t = (s - el[j][0]) / (el[j + 1][0] - el[j][0]); return lerp(el[j][1], el[j + 1][1], t); }), 9), 9);
  const field = { ox: -150, oz: -790, gw: 820, gh: 1180, cell: 1, cap: 60, shift: 1000 };
  const { at } = buildField(c, field);
  const pit = { q: 1, in: 3880, l1: 105, box: TL - 43 - 3880, out: TL - 3880 + 215, end: TL - 3880 + 760, off: 15, half: 2.9, wall: 11.5, bay: 19.3, limKmh: 80, garages: [TL - 190, 190] };
  const { pu, laneD, inPit, PIT } = pitLane(c, pit);
  const kerb = grow(curv.map(k => Math.abs(k) > .0055 ? 1 : 0), 3, 3);
  const pitSide = i => { const s = i * SS; return s < 235 || s > TL - 325; };
  const sides = [0, 1].map(q => {
    const outer = grow(curv.map(k => k * (q ? -1 : 1) > .0055 ? 1 : 0), 6, 14);
    const grav = blur(outer, 3).map((g, i) => q && pitSide(i) ? -1 : g);
    let B = limitBarrier(c, at, q, P.map((_, i) => WD[q][i] + (outer[i] ? 27 : 12)));
    if (q) B = B.map((b, i) => inPit(i) ? Math.max(b, laneD(pu(i * SS)) + PIT.half + 3.6) : b);
    B = smoothB(c, B);
    const has = B.map((b, i) => b > WD[q][i] + 4.5 ? 1 : 0);
    return { grav, B, bar: has.map(h => h ? 2 : 0) }; // 2: rail with tyres in front (version 1 had tyres everywhere)
  });
  const LAKE = { x: 478, z: -322, a: 58, b: 40 }, lean = leanFn(P, road);
  LAKE.y = lean(LAKE.x, LAKE.z) - 1;
  const lakeR = (x, z) => Math.hypot((x - LAKE.x) / LAKE.a, (z - LAKE.z) / LAKE.b);
  const height = (x, z) => { let h = lean(x, z); const r = lakeR(x, z); if (r < 1.5) { h = lerp(LAKE.y + .5, h, sstep(r, 1, 1.5)); if (r < 1) h -= 2.5 * (1 - sstep(r, .8, 1)); } return h; };
  const heights = bakeHeights(height, lean, -190, -850, 4, 232, 328, [90, 220, 420, 750, 1300, 2200]);
  const corners = CORN.map((k, i) => [k[0] === 'Curva 8' ? null : k[0], k[1], k[2], k[3], i + 1]);
  const stands = [[-190, 0], [-112, 0], [-34, 0], [44, 0], [122, 0], [640, 0], [1010, 0], [1090, 0], [3800, 0]].map(([s, q]) => ({ type: 'stand', s, side: q, len: 74, rows: 8, auto: true }));
  return {
    file: 'interlagos-v1.json', P,
    meta: { id: 'interlagos', name: 'Interlagos', length_m: r2(TL), note: 'Version 1 geometry and hand-made relief, kept so lap times stay comparable. The measured version is interlagos.json.' },
    game: {
      id: 'interlagos', name: 'Interlagos', banner: 'INTERLAGOS', length: TL, n: N, dir: 'anticlockwise', xz,
      sun: [9, 17, -11], // southern hemisphere: the sun is to the north (north-east), not the south-east of the other four
      wd: WD.map(a => a.map(r3)), road: road.map(r3), kerb, grav: sides.map(s => s.grav.map(r3)), B: sides.map(s => s.B.map(r3)), bar: sides.map(s => s.bar),
      field, heights, pit, corners, mapInside: [1, 7, 10, 11, 13],
      rl: rd('data/tracks/interlagos.json').points.map(p => r2(p[5])), // the measured racing line: same timing line, same curvature, point for point
      boards: 'street', grid: { finish: 0, start: 0, slots: 22 }, practice: { s: TL - 8.5, off: 3.2 },
      water: [{ x: LAKE.x, z: LAKE.z, a: LAKE.a, b: LAKE.b, y: LAKE.y }],
      pitSigns: { lim: [3985, 215], box: [3850, 3780], off: [19.2, 15.5] },
      scenery: [
        { type: 'banner', s: 1.2, text: 'INTERLAGOS' },
        ...stands,
        ...[-150, -75, 0, 75, 150].map(s => ({ type: 'pitblock', s, side: 1, off: 23.2 })),
        { type: 'scatterTrees', n: 520, box: [-185, 730, -845, 455], clearRoad: 17, clearSpots: [[-270, 250, 72], [950, 1150, 72], [580, 700, 72], [3740, 3860, 72]], avoidWater: true, style: 'v1' },
      ],
      horizon: { mid: [270, -200], hills: { n: 26, r: 1450, h: [90, 160] }, city: { n: 330, r: 880, w: 380, h: 120 }, clouds: 16 },
    },
  };
}

// ---------- tracks measured from public data (Monza first)
const TYPE = { // run-off type -> ground code (1 gravel, -1 paved, 0 grass), barrier distance past the edge, barrier kind (1 rail, 2 rail and tyres, 3 wall)
  grass: [0, 9, 1], gravel: [1, 24, 2], asphalt: [-1, 26, 2], wall: [0, 2.4, 3], tyre_barrier: [null, 42, 2],
};
// a run-off type the kit has no entry for: the track's own table first (opts.edgeTypes), then types joined with "+"
// (Suzuka: "grass+gravel+tyre_barrier"): the ground is gravel, else paved, else grass; a tyre wall adds 6 m in front
// of the barrier; a wall right behind grass or paving stands close. null: nothing to build for that range.
function edgeSpec(type, table) {
  if (table && type in table) return table[type];
  if (type === 'pit_wall') return [0, 2.4, 3];
  const p = type.split('+'); if (p.length < 2) return null;
  const gravel = p.includes('gravel'), paved = p.includes('asphalt'), grass = p.includes('grass'), tyre = p.includes('tyre_barrier'), wall = p.includes('wall'), rail = p.includes('guardrail');
  let d = gravel ? 24 : paved ? (grass ? 12 : 26) : 9; if (wall && !gravel) d = paved ? 6 : 4; if (tyre) d += 6;
  return [gravel ? 1 : paved ? -1 : 0, d, tyre ? 2 : wall ? 3 : rail ? 1 : gravel || paved ? 2 : 1];
}
function measured(id, opts) {
  const G = rd(`data/tracks/${id}.json`), R = rd(`docs/research/${id}.json`);
  const TL = G.length_m, pts = G.points, xz = pts.flatMap(p => [r3(p[0]), r3(-p[1])]);
  const c = centreLine(xz, TL), { P, N, SS, ix, blur, grow, curv } = c;
  if (Math.abs(SS - G.step_m) > .01) throw new Error('unexpected spacing ' + SS);
  const WD = [pts.map(p => p[3]), pts.map(p => p[4])];
  // a crossover (one road on a bridge over the other): where exactly the centre lines cross. The lower road's
  // heights there still carry a telemetry bump: replaced by a straight line.
  const X = opts.cross && crossing(c, opts.cross), hts = pts.map(p => p[2]);
  if (X) { const [a, b] = opts.cross.fixLow.map(k => Math.round(X.sL / SS) + k); for (let i = a + 1; i < b; i++) hts[ix(i)] = lerp(hts[ix(a)], hts[ix(b)], (i - a) / (b - a)); }
  // a hairpin on a steep slope (Monaco's Grand Hotel): its two legs run side by side a few metres apart, and the
  // telemetry's steady descent puts one up to 12 m above the other. The drop inside [a, b] is cut to f of itself and
  // made up before and after (within [from, to]), so the legs sit at nearly one height and the lap ends unchanged.
  if (opts.level) {
    const { from, to, a, b, f } = opts.level, i0 = Math.round(from / SS), n = Math.round(to / SS) - i0, dh = [], u = [], w = [];
    for (let k = 0; k < n; k++) { const s = (i0 + k + .5) * SS; dh.push(hts[ix(i0 + k + 1)] - hts[ix(i0 + k)]); u.push(sstep(s, from, from + 40) * (1 - sstep(s, to - 40, to))); w.push(sstep(s, a - 20, a + 20) * (1 - sstep(s, b - 20, b + 20))); }
    let D = 0, A = 0, Bc = 0; for (let k = 0; k < n; k++) { D += dh[k]; A += dh[k] * (1 - u[k] + u[k] * f * w[k]); Bc += dh[k] * u[k] * (1 - w[k]); }
    const M = (D - A) / Bc; let h = hts[ix(i0)];
    for (let k = 0; k < n; k++) { h += dh[k] * (1 - u[k] + u[k] * (f * w[k] + M * (1 - w[k]))); hts[ix(i0 + k + 1)] = h; }
  }
  const inDeck = i => X && i * SS >= X.span[0] - 1e-6 && (i + 1) * SS <= X.span[1] + 1e-6;
  const road = blur(hts, 2), rl = pts.map(p => p[5]);
  const xs = P.map(p => p.x), zs = P.map(p => p.z), CAP = 60, FC = opts.fieldCell;
  const bb = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  // ground heights: the road from telemetry, the land around it leaning on the road
  let lean = leanFn(P, road); const HC = opts.heightCell, M = 70;
  const X0 = Math.floor(bb[0] - M), Z0 = Math.floor(bb[2] - M), CX = Math.ceil((bb[1] + M - X0) / HC), CZ = Math.ceil((bb[3] + M - Z0) / HC);
  let height = lean;
  if (X) {
    // at a crossover the ground drops to the lower road in a band around it (wide enough that no ground cell across
    // that road is pulled up by the road above); the upper road keeps its own ground until it is on its deck
    // (each road's own lean leaves the other road's nearby points out, so neither sags towards the other)
    const iL = Math.round(X.sL / SS), iU = Math.round(X.sU / SS), near = (i, j) => Math.abs(((i - j) % N + N + N / 2) % N - N / 2) * SS < 60;
    const without = j => { const keep = P.map((_, i) => !near(i, j)); return leanFn(P.filter((_, i) => keep[i]), road.filter((_, i) => keep[i])); };
    const leanLow = without(iU), leanUp = without(iL);
    const lowB = Math.max(WD[0][iL], WD[1][iL]) + 2.4, R2 = 125 ** 2;
    const dLow = (x, z) => { let b = 1e9; for (let k = iL - 16; k < iL + 16; k++) { const a = P[ix(k)], q = P[ix(k + 1)], dx = q.x - a.x, dz = q.z - a.z, t = clamp(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0, 1); b = Math.min(b, Math.hypot(x - a.x - t * dx, z - a.z - t * dz)); } return b; };
    height = (x, z) => {
      const r2 = (x - X.x) ** 2 + (z - X.z) ** 2; if (r2 > R2) return lean(x, z);
      const w = sstep(dLow(x, z), lowB + 13, lowB + 21), h = lerp(leanLow(x, z), leanUp(x, z), w);
      return lerp(h, lean(x, z), sstep(Math.sqrt(r2), 100, 125));
    };
  }
  // sea (Monaco): the harbour and the open sea beyond it, a polygon from the quay (an offset line beside the road)
  // out to far points; the ground inside is carved under the water, out to the horizon
  let sea = null;
  if (opts.sea) {
    const o = opts.sea, quay = [], offAt = s => { let v = o.off[0][1]; for (const [a, d] of o.off) if (s >= a) v = d; return v; };
    for (let s0 = o.from; s0 <= o.to; s0 += 2) {
      const p = c.ctr(s0), d = -offAt(s0), q = [p.x + p.nx * d, p.z + p.nz * d], l = quay.at(-1), b = c.ctr(s0 - 2); // left of the road
      if (l && (q[0] - l[0]) * (p.x - b.x) + (q[1] - l[1]) * (p.z - b.z) <= 0) continue; // no folds on tight bends
      quay.push(q);
    }
    const poly = [...quay, ...o.far], inside = (x, z) => { let k = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) k = !k; } return k; };
    // only ground points clear of the road are lowered, so no ground cell under the road leans down to the water
    const dRoad = (x, z) => { let m = 1e9; for (const p of P) m = Math.min(m, (p.x - x) ** 2 + (p.z - z) ** 2); return Math.sqrt(m); };
    const deep = (x, z, h) => inside(x, z) && dRoad(x, z) > o.keep ? Math.min(h, o.y - 3) : h;
    const base = height, baseFar = lean; height = (x, z) => deep(x, z, base(x, z)); lean = (x, z) => deep(x, z, baseFar(x, z));
    sea = { poly: poly.map(([x, z]) => [r2(x), r2(z)]), quay: quay.length, y: o.y };
  }
  // flat street (Monaco's hairpin and the Mirabeaus): where stretches of road on a steep slope run side by side, the
  // leaning ground tilts each one towards the others. There, across the road and a few metres beyond, the ground is
  // the road's own height (level from edge to edge); further out it blends back, like a bank between two streets.
  if (opts.flat) {
    const fl = buildField(c, { ox: Math.floor(bb[0] - CAP - 4), oz: Math.floor(bb[2] - CAP - 4), cell: FC, cap: CAP, shift: opts.shift, gw: Math.ceil((bb[1] - bb[0] + 2 * CAP + 8) / FC) + 1, gh: Math.ceil((bb[3] - bb[2] + 2 * CAP + 8) / FC) + 1 });
    const rs = s => { const a = s / SS, i = Math.floor(a); return lerp(road[ix(i)], road[ix(i + 1)], a - i); };
    const wS = s => Math.max(0, ...opts.flat.map(([a, b]) => sstep(s, a - 40, a) * (1 - sstep(s, b, b + 40))));
    const base = height; height = (x, z) => {
      const h = base(x, z), a = fl.at(x, z); if (a.d >= CAP - 1) return h;
      const w = wS(a.s); if (w <= 0) return h;
      const half = WD[a.side][a.k]; return lerp(h, rs(a.s), w * (1 - sstep(a.d, half + 5, half + 10)));
    };
  }
  const heights = bakeHeights(height, lean, X0, Z0, HC, CX, CZ, [90, 220, 420, 750, 1300, 2200]);
  if (X) {
    // the upper road's deck: wherever the ground under it (as drawn, cell by cell) has dropped below the road
    const gy = heightGrid(heights).gy, rs = s => { const a = s / SS, i = Math.floor(a); return lerp(road[ix(i)], road[ix(i + 1)], a - i); };
    const low = s => { const p = c.ctr(s); for (let v = -6; v <= 6; v += 1) if (gy(p.x + p.nx * v, p.z + p.nz * v) < rs(s) - .05) return true; return false; };
    let a = X.sU, b = X.sU; while ((low(a - .5) || low(a - 3)) && X.sU - a < 300) a -= .5; while ((low(b + .5) || low(b + 3)) && b - X.sU < 300) b += .5;
    if (a - 50 < 0 || b + 50 > TL) throw new Error('crossover deck too close to the timing line: the lookups do not wrap there');
    X.span = [r2(a - 1.5), r2(b + 1.5)]; X.r = r2(Math.max(X.sU - X.span[0], X.span[1] - X.sU) + 35);
  }
  const field = { ox: Math.floor(bb[0] - CAP - 4), oz: Math.floor(bb[2] - CAP - 4), cell: FC, cap: CAP, shift: opts.shift, ...(X ? { skip: X.span } : {}) };
  field.gw = Math.ceil((bb[1] + CAP + 4 - field.ox) / FC); field.gh = Math.ceil((bb[3] + CAP + 4 - field.oz) / FC);
  const fo = buildField(c, field), { at } = fo;
  // pit lane from the research file. Lane and garage offsets follow version 1, which fit a real pit lane well.
  const rp = { ...R.pit }; rp.entry_s ??= rp.entry?.s; rp.exit_s ??= rp.exit?.s; // newer research files nest these
  rp.garages = { from: rp.garages.from ?? rp.garages.from_s, to: rp.garages.to ?? rp.garages.to_s };
  if (opts.pitEntry != null) rp.entry_s = opts.pitEntry; // where the game's lane must leave later than the real road
  if (opts.pitLimits) [rp.speed_limit_start_s, rp.speed_limit_end_s] = opts.pitLimits; // when the research gives no limit lines
  if (opts.pitExit != null) rp.exit_s = opts.pitExit; // where the game's lane must rejoin earlier than the real road
  const q0 = rp.side === 'right' ? 0 : 1, rel = s => (s - rp.entry_s + TL) % TL;
  const boxS = opts.boxS;
  const px = opts.pitExtra || {}; // a track's own lane, wall and box offsets (Monaco), version 1's otherwise
  const pit = { ...px, q: q0, in: rp.entry_s, l1: rel(rp.speed_limit_start_s), box: rel(boxS), out: rel(rp.speed_limit_end_s), end: rel(rp.exit_s), off: px.off ?? 15, half: 2.9, wall: px.wall ?? 11.5, bay: px.bay ?? 19.3, limKmh: opts.pitKmh ?? rp.speed_limit_kmh, garages: [rp.garages.from, rp.garages.to] };
  const pl = pitLane(c, pit), { pu, laneD, inPit, walled, garage, within, PIT } = pl;
  if (pit.claim) claimLane(c, fo, pl); // the lane is nearer another road than its own: its cells go to the pit stretch
  const kerb = grow(curv.map(k => Math.abs(k) > .0055 ? 1 : 0), 3, 3);
  // run-off per side from the research ranges (later ranges win)
  const kind = [0, 1].map(() => new Array(N).fill('grass'));
  const extra = [0, 1].map(() => new Array(N).fill(null));
  // newer research files give the run-off width and the barrier for each range; older ones only the type
  const wide = [0, 1].map(() => new Array(N).fill(null)), bk = [0, 1].map(() => new Array(N).fill(null));
  const BK = b => !b ? null : /tyre/.test(b) ? 2 : /wall/.test(b) ? 3 : /rail/.test(b) ? 1 : /none/.test(b) ? 0 : null;
  // types the kit does not know ("grass+gravel+tyre_barrier", Monaco's "guard rail") get their own entry, in the same
  // shape as TYPE; ranges whose type gives nothing to build ("totals") are left out
  const spec = k => TYPE[k] || custom[k] || TYPE.grass, custom = {};
  for (const e of R.edges) {
    if (!TYPE[e.type] && e.type !== 'tyre_barrier' && !(e.type in custom)) custom[e.type] = edgeSpec(e.type, opts.edgeTypes);
    if (custom[e.type] === null) continue;
    const qs = e.side === 'both' ? [0, 1] : e.side === 'right' ? [0] : [1];
    for (let i = 0; i < N; i++) if (within(i * SS, e.from, e.to)) for (const q of qs) {
      if (e.type === 'tyre_barrier') extra[q][i] = 'tyre_barrier'; else kind[q][i] = e.type;
      if (e.width_m != null) wide[q][i] = e.width_m; if (e.barrier) bk[q][i] = BK(e.barrier);
    }
  }
  const sides = [0, 1].map(q => {
    const code = kind[q].map((k, i) => q === PIT.q && walled(i) || inDeck(i) ? -1 : spec(k)[0]);
    const want = kind[q].map((k, i) => WD[q][i] + (wide[q][i] ?? (extra[q][i] ? TYPE.tyre_barrier[1] : spec(k)[1])));
    // on the deck: a wall each side, paved up to it; nothing else on the track counts there (the road below is lower)
    for (let i = 0; i < N; i++) if (inDeck(i)) { kind[q][i] = 'deck'; want[i] = WD[q][i] + 2.4; }
    const lim = limitBarrier(c, at, q, want);
    let B = lim.map((b, i) => inDeck(i) ? want[i] : b);
    // rails right at the edge (Monaco): where another part of the track is close the rail still stands, at the edge,
    // never on the road (the inside of a hairpin, where the road comes back on itself, cut it short)
    if (opts.railsAtEdge) B = B.map((b, i) => Math.max(b, WD[q][i] + .15));
    if (q === PIT.q) B = B.map((b, i) => inPit(i) ? Math.max(b, laneD(pu(i * SS)) + PIT.half + 3.6) : b);
    B = smoothB(c, B);
    if (opts.railsAtEdge) B = B.map((b, i) => Math.max(b, WD[q][i] + .15)); // (smoothing can pull it back in)
    // nor may smoothing pull the pit side's barrier into the lane where it leaves or rejoins (Monaco's short ramps)
    if (q === PIT.q) B = B.map((b, i) => inPit(i) && laneD(pu(i * SS)) > 1 ? Math.max(b, laneD(pu(i * SS)) + PIT.half + .6) : b);
    const bar = kind[q].map((k, i) => {
      if (q === PIT.q && garage(i)) return 0;
      if (opts.noBar && q === opts.noBar[0] && i * SS >= opts.noBar[1] - 1e-6 && i * SS <= opts.noBar[2] + 1e-6) return 0; // its line would fall across the pit lane, on a bend (Spa's Bus Stop)
      if (k === 'deck') return 3;
      if (B[i] < WD[q][i] + 1.8 && want[i] - WD[q][i] >= 1.8 && !opts.railsAtEdge) return 0; // another part of the track is right there (not a rail meant to be at the edge)
      if (bk[q][i] != null) return bk[q][i];
      if (extra[q][i]) return 2;
      return spec(k)[2];
    });
    return { grav: blur(code, 1), B, bar };
  });
  const names = {}; for (const t of R.turns) names[t.n] = opts.names && t.n in opts.names ? opts.names[t.n] || null : t.name;
  const corners = cornersFromTurns(c, R.turns.map(t => ({ n: t.n, s: t.s, dir: t.dir })), names);
  const scen = opts.scenery(R, { TL, SS, P, at });
  return {
    file: `${id}.json`, P, merge: true,
    game: {
      id, name: opts.name, banner: opts.banner, length: TL, n: N, dir: R.direction, xz,
      wd: WD.map(a => a.map(r3)), road: road.map(r3), rl: rl.map(r2), kerb, grav: sides.map(s => s.grav.map(r3)), B: sides.map(s => s.B.map(r3)), bar: sides.map(s => s.bar),
      field, heights, pit, corners, mapInside: opts.mapInside || [],
      grid: opts.grid, practice: { s: TL - 8.5, off: opts.practiceOff ?? 3.2 },
      water: sea ? [{ poly: sea.poly, quay: sea.quay, y: sea.y }] : [], ...(opts.ground ? { ground: opts.ground } : {}), ...(opts.walls ? { walls: opts.walls } : {}), ...(opts.boards ? { boards: opts.boards } : {}), pitSigns: { lim: [rp.speed_limit_start_s, rp.speed_limit_end_s], box: opts.pitBoards || [(rp.entry_s - 30 + TL) % TL, (rp.entry_s - 100 + TL) % TL], off: [19.2, 15.5] },
      ...(X ? { cross: { span: X.span, x: r3(X.x), z: r3(X.z), r: X.r, sL: r2(X.sL), sU: r2(X.sU), angle: r2(X.angle) } } : {}),
      scenery: scen, horizon: opts.horizon,
    },
  };
}

// where two stretches of the centre line cross (search near the given lap positions); the upper one's deck stretch
function crossing(c, o) {
  const { P, SS, ix, Tg } = c; let best = null;
  for (let i = Math.round(o.lo / SS) - 20; i < Math.round(o.lo / SS) + 20; i++) for (let j = Math.round(o.up / SS) - 20; j < Math.round(o.up / SS) + 20; j++) {
    const a = P[ix(i)], b = P[ix(i + 1)], p = P[ix(j)], q = P[ix(j + 1)], den = (b.x - a.x) * (q.z - p.z) - (b.z - a.z) * (q.x - p.x); if (Math.abs(den) < 1e-9) continue;
    const t = ((p.x - a.x) * (q.z - p.z) - (p.z - a.z) * (q.x - p.x)) / den, u = ((p.x - a.x) * (b.z - a.z) - (p.z - a.z) * (b.x - a.x)) / den;
    if (t >= 0 && t <= 1 && u >= 0 && u <= 1) best = { sL: (i + t) * SS, sU: (j + u) * SS, x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), i, j };
  }
  if (!best) throw new Error('no crossing found');
  const cs = Tg[ix(best.i)].dot(Tg[ix(best.j)]);
  return { ...best, angle: Math.acos(Math.abs(cs)) * 180 / Math.PI };
}

// Monza: research items mapped to the scenery kit
function monzaScenery(R) {
  const out = [{ type: 'banner', s: 1.2, text: 'MONZA' }];
  for (const e of R.scenery) {
    const sd = e.side === 'right' ? 0 : e.side === 'left' ? 1 : e.side, z = e.size_m || {};
    if (/^stand|^main_grandstand/.test(e.id)) out.push({ type: 'stand', s: e.s, side: sd, edge: e.offset_m, len: z.l, depth: z.w, h: z.h, roof: e.id === 'main_grandstand' });
    else if (e.id === 'pit_building') out.push({ type: 'pitbuilding', s: e.s, side: sd, edge: e.offset_m, len: z.l, depth: z.w, h: z.h });
    else if (e.id === 'banking_bridge') out.push({ type: 'bridge', s: e.s, span: z.w, deck: z.l, h: 6.5 });
    else if (/^banking_/.test(e.id)) { // next to the bridge the oval is drawn by the bridge itself, running away from the road
      const br = R.scenery.find(x => x.id === 'banking_bridge');
      if (!br || Math.abs(e.s - br.s) > 150) out.push({ type: 'banking', s: e.s, side: sd, edge: e.offset_m, len: z.l, depth: z.w, h: z.h });
    }
    else if (e.id === 'start_gantry') out.push({ type: 'lights', s: e.s });
    else if (e.id === 'sponsor_bridge') out.push({ type: 'footbridge', s: e.s, span: z.w });
    else if (/^trees_/.test(e.id)) out.push({ type: 'woods', s: e.s, side: e.side === 'both' ? 'both' : sd, edge: e.offset_m, len: z.l, depth: z.w, h: z.h });
  }
  out.push({ type: 'scatterTrees', n: 900, clearRoad: 30, style: 'park' });
  return out;
}

// Spa: research items mapped to the scenery kit (sizes there are length, depth, height)
function spaScenery(R) {
  const out = [{ type: 'banner', s: 1.2, text: 'SPA-FRANCORCHAMPS' }];
  for (const e of R.scenery) {
    const sd = e.side === 'right' ? 0 : e.side === 'left' ? 1 : e.side, z = e.size_m || {}, look = e.look || '', id = e.id;
    const at = { s: e.s, side: sd, edge: e.offset_m, len: z.length, depth: z.depth, h: z.height };
    if (id === 'pit_building') out.push({ type: 'pitbuilding', ...at });
    else if (id === 'start_gantry') out.push({ type: 'lights', s: e.s });
    else if (id === 'old_pits') out.push({ type: 'pitblock', ...at });
    else if (id === 'eau_rouge_stream') out.push({ type: 'stream', s: e.s, len: z.length, width: z.depth });
    else if (/^giant_screen/.test(id)) out.push({ type: 'screen', ...at });
    else if (/_ga_/.test(id)) out.push({ type: 'stand', ...at, depth: Math.min(z.depth, 12), grass: true }); // grass banks full of fans
    else if (/^gs_|^fan/.test(id) || id === 'area_17_27') out.push({ type: 'stand', ...at, roof: /^covered|large, tall, covered|covered stand|modern covered/i.test(look) });
    else if (id === 'hotel_de_la_source') out.push({ type: 'block', ...at, look: 'hotel' });
    else if (id === 'champions_club_tower') out.push({ type: 'block', ...at, look: 'glass' });
    else if (id === 'speaker_tower' || id === 'campus_automobile') out.push({ type: 'block', ...at, look: 'low' });
    else if (/^forest_/.test(id)) out.push({ type: 'woods', ...at, kind: 'spruce', dense: /dense/.test(look) });
  }
  out.push({ type: 'scatterTrees', n: 500, clearRoad: 35, style: 'park' });
  return out;
}

// Suzuka: research items mapped to the scenery kit. Sizes are [length, depth, height]; offsets run from the centre
// line to the middle of the object, so the gap from the road edge is the offset less half the depth and the road.
function suzukaScenery(R) {
  const out = [{ type: 'banner', s: 1.2, text: 'SUZUKA' }, { type: 'lights', s: 296 }];
  for (const e of R.scenery) {
    const sd = e.side === 'right' ? 0 : e.side === 'left' ? 1 : e.side, [L, D, H] = e.size_m || [], id = e.id;
    const at = { s: e.s, side: sd, edge: Math.max(3, r2(e.offset_m - D / 2 - 4.3)), len: L, depth: D, h: H };
    if (id === 'pit_building') out.push({ type: 'pitbuilding', s: 141, len: 371 }); // the garages, 5758 to 326
    else if (id === 'main_grandstand') out.push({ type: 'stand', ...at, roof: true });
    else if (id === 'big_screen') out.push({ type: 'screen', ...at });
    else if (/^stand_/.test(id)) out.push({ type: 'stand', ...at });
    else if (/_bank$|^bank_/.test(id)) out.push({ type: 'stand', ...at, depth: Math.min(D, 12), grass: true }); // grass banks full of fans
    else if (id === 'ferris_wheel') out.push({ type: 'wheel', s: e.s, side: sd, off: e.offset_m, d: L, h: H });
    else if (id === 'amusement_park') out.push({ type: 'park', s: e.s, side: sd, off: e.offset_m, len: L, depth: D, h: H });
    else if (id === 'hotel') out.push({ type: 'block', ...at, look: 'hotel' });
    else if (/^trees_/.test(id)) out.push({ type: 'woods', ...at, side: e.side === 'both' ? 'both' : sd, h: H + 4, dense: /dense/i.test(e.look || '') });
    // the crossover bridge is built from the track's own crossover data; kerbs are painted everywhere already
  }
  out.push({ type: 'scatterTrees', n: 650, clearRoad: 30, style: 'park' });
  return out;
}

// Monaco: research items mapped to the scenery kit (sizes [length, depth, height], offsets to the middle of the item)
function monacoScenery(R) {
  const out = [{ type: 'banner', s: 1.2, text: 'MONACO' }, { type: 'lights', s: 14 }, { type: 'tunnel', from: 1496, to: 1849, h: 6.4, slots: [1750, 1849] }];
  const edge = (e, D) => Math.max(2, r2(e.offset_m - D / 2 - 5));
  for (const e of R.scenery) {
    const sd = e.side === 'right' ? 0 : e.side === 'left' ? 1 : e.side, [L, D, H] = e.size_m || [], id = e.id, at = { s: e.s, side: sd, off: e.offset_m, len: L, depth: D, h: H };
    if (id === 'casino') out.push({ type: 'casino', ...at });
    else if (id === 'casino_square') out.push({ type: 'square', ...at }, { type: 'sportscars', s: e.s, side: sd, off: e.offset_m, n: 4 });
    else if (id === 'casino_gardens') out.push({ type: 'lawn', ...at });
    else if (id === 'hotel_de_paris') out.push({ type: 'facade', ...at, look: 'grand' });
    else if (id === 'cafe_de_paris') out.push({ type: 'facade', ...at, look: 'cafe' });
    else if (id === 'fairmont_hotel') out.push({ type: 'facade', ...at, look: 'stepped' });
    else if (id === 'old_mirabeau_block') out.push({ type: 'facade', ...at, look: 'tower' });
    else if (id === 'sainte_devote_chapel') out.push({ type: 'chapel', ...at });
    else if (id === 'yachts') out.push({ type: 'yachts', from: 2160, to: 2420, n: 12, side: sd, off: e.offset_m, len: D, width: L, h: H });
    else if (id === 'yacht_club') out.push({ type: 'facade', ...at, look: 'ship' });
    else if (id === 'swimming_pool') out.push({ type: 'pool', ...at, off: 22 }); // the research's 36 m reaches the pit lane behind it
    else if (id === 'rascasse_bar') out.push({ type: 'facade', ...at, look: 'bar' });
    else if (id === 'palace_rock') out.push({ type: 'rock', ...at });
    else if (id === 'hillside_towers') for (const [k, s0] of [270, 330, 400, 470, 540, 620].entries()) out.push({ type: 'facade', s: s0, side: sd, off: e.offset_m + (k % 2) * 6, len: L, depth: D, h: 30 + (k * 7) % 31, look: 'tower' });
    else if (id === 'start_straight_buildings') for (const s0 of [3080, 3150, 3220, 3290, 30]) out.push({ type: 'facade', s: s0, side: sd, off: e.offset_m, len: L, depth: D, h: H - 2 + (s0 % 5), look: 'plain' });
    else if (id === 'palm_trees') out.push({ type: 'palms', from: 871, to: 1017, side: 'both', off: e.offset_m, every: 14 }, { type: 'palms', from: 3060, to: 3300, side: 1, off: 13, every: 18 }, { type: 'palms', from: 2560, to: 2700, side: 0, off: 20, every: 16 });
    else if (/^grandstand_/.test(id)) out.push({ type: 'stand', s: e.s, side: sd, edge: edge(e, D), len: L, depth: D, h: H });
  }
  out.push({ type: 'pitbuilding', s: 3211, len: 220, depth: 8, h: 8 }); // the garages, 3101 to 5, backs to the straight
  out.push({ type: 'cityfill', n: 340, trees: 260, skip: [[2815, 2945, 0]] }); // plain blocks wherever there is room, so the streets look like a town
  return out;
}

const RECIPES = {
  'interlagos-v1': interlagosV1,
  monza: () => measured('monza', {
    name: 'Monza', banner: 'MONZA', fieldCell: 2, heightCell: 8, shift: 2400, boxS: 200,
    names: { 11: 'Parabolica' }, grid: { finish: 0, start: 320, slots: 22 }, mapInside: [], boards: 'street',
    scenery: monzaScenery,
    horizon: { hills: { n: 20, r: 2400, h: [40, 90] }, city: { n: 160, r: 1700, w: 500, h: 40 }, clouds: 14 },
  }),
  // grid: pole about 100 m after the timing line (the geometry's pole_s, and 271 m from the grid to La Source in the
  // published circuit facts); pit limit lines are estimates: after the split at the Bus Stop, before La Source.
  // The real exit road goes round the inside of La Source, but the hairpin is tighter (8 to 17 m) than the game's lane
  // offset (15 m), so the lane rejoins on the way into La Source instead.
  spa: () => measured('spa', {
    name: 'Spa', banner: 'SPA-FRANCORCHAMPS', fieldCell: 2, heightCell: 8, shift: 3500, boxS: 60, pitLimits: [6830, 260], pitExit: 400,
    // the Bus Stop bends towards the pit entry: the lane splits away faster, and only a car really in the lane is taken in
    pitExtra: { ramp: 55, grab: [45, 140] }, noBar: [0, 6710, 6735],
    names: {}, grid: { finish: 0, start: 100, slots: 22 }, mapInside: [], boards: 'street',
    scenery: spaScenery,
    horizon: { hills: { n: 26, r: 2300, h: [90, 190] }, city: { n: 50, r: 1500, w: 500, h: 18 }, clouds: 16 },
  }),
  // grid: the start line is about 300 m after the timing line (research file). Figure of eight: the back straight
  // crosses over the road after Degner 2 on a bridge. The real pit road leaves before the chicane, but the game's
  // lane runs beside the track, and the chicane's right-hander is tighter than its offset: it leaves after the chicane.
  suzuka: () => measured('suzuka', {
    name: 'Suzuka', banner: 'SUZUKA', fieldCell: 2, heightCell: 8, shift: 2900, boxS: 80, pitEntry: 5480, pitLimits: [5700, 400], pitExit: 642, pitExtra: { grab: [45, 140] },
    pitBoards: [5452, 5412], cross: { lo: 2531, up: 4908, fixLow: [-7, 7] },
    // no brands: two corners carry sponsors' names, so turn 7 keeps only its number and the chicane is just that
    names: { 7: '', 16: 'Chicane', 17: 'Chicane' }, grid: { finish: 0, start: 296, slots: 22 }, mapInside: [], boards: 'street',
    scenery: suzukaScenery,
    horizon: { hills: { n: 24, r: 2200, h: [60, 150] }, city: { n: 80, r: 1600, w: 600, h: 22 }, clouds: 14 },
  }),
  // Monaco: rails right at the edge, a few tyre and paved run-offs. The pit is the other way round: from the straight,
  // a wall, the garages with their backs to the road, the box in front of their doors, then the lane (offsets from the
  // research file). The lane leaves after Antony Noghes (the research's entry is in that tight right-hander, tighter
  // than the lane's offset) and rejoins before Sainte Devote. 60 km/h. The harbour and the sea are carved from the ground.
  monaco: () => measured('monaco', {
    name: 'Mônaco', banner: 'MONACO', fieldCell: 2, heightCell: 4 /* steep streets, and a quay 11 m from the road: finer ground */, shift: 1650, boxS: 3200, pitEntry: 2995, pitLimits: [3080, 15], pitExit: 150,
    pitExtra: { ramp: 60, off: 27, bay: 21.5, wall: 6.7, back: true, claim: true, grab: [35, 105] }, pitBoards: [2948, 2922],
    edgeTypes: {
      'guard rail': [-1, .2, 1], 'tunnel wall behind guard rail': [-1, .2, 1], 'guard rail on the pavement': [-1, 2.5, 1], 'pit exit road': [-1, .2, 1],
      'tyre barrier': [-1, 3, 2], 'TecPro barrier': [-1, 2.5, 2], 'TecPro barrier with short escape area': [-1, 8, 2], 'small paved run-off with TecPro barrier': [-1, 5, 2],
      'escape road': [-1, 12, 2], totals: null,
    },
    names: { 6: 'Grand Hotel Hairpin' }, // the hairpin's current name is a hotel chain's
    grid: { finish: 0, start: 0, slots: 22 }, mapInside: [], ground: 'city', walls: 'slide', boards: 'street', railsAtEdge: true, level: { from: 900, to: 1500, a: 1105, b: 1345, f: .2 },
    sea: { from: 1500, to: 2880, off: [[1500, 26], [1880, 50], [2050, 11]], y: -.4, keep: 10.5, far: [[240, 360], [440, 415], [480, 650], [700, 2600], [2600, 2600], [2600, -1500], [1100, -1500], [850, -640]] }, // past Rascasse: round the rock (palace), then out to sea
    scenery: monacoScenery,
    horizon: { hills: { n: 22, r: 1900, h: [120, 260], arc: [Math.PI * .55, Math.PI * 1.45] }, city: { n: 140, r: 900, w: 700, h: 30 }, clouds: 12 },
  }),
};

const want = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(RECIPES);
for (const id of want) {
  const t0 = Date.now(), r = RECIPES[id]();
  const path = root + 'data/tracks/' + r.file;
  const doc = r.merge ? { ...rd('data/tracks/' + r.file), game: r.game } : { ...r.meta, game: r.game };
  fs.writeFileSync(path, JSON.stringify(doc));
  console.log(id, 'baked in', Date.now() - t0, 'ms', (fs.statSync(path).size / 1024).toFixed(0), 'KB');
  // outline for the home screen
  const idx = rd('data/tracks/index.json');
  const e = idx.tracks.find(t => t.id === r.game.id);
  if (e) { e.outline = outline(r.P); e.length_m = Math.round(r.game.length); }
  writeIndex(idx);
}

// tracks not baked yet still get an outline and length on the home screen, from their geometry file
{
  const idx = rd('data/tracks/index.json');
  for (const t of idx.tracks) if (!t.outline) {
    const G = rd('data/tracks/' + t.geometry);
    t.outline = outline(G.points.map(p => ({ x: p[0], z: -p[1] })));
    t.length_m = Math.round(G.length_m);
  }
  writeIndex(idx);
}
