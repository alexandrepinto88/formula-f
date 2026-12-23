// Bakes what the game reads for each track: centre line, widths, run-off and barriers, ground heights,
// pit lane, corner names and scenery. Heavy work happens here, once, instead of on the player's phone.
//   node --import ./tools/three-loader.mjs tools/bake_tracks.mjs [interlagos-v1] [monza]
// Inputs: data/tracks/<id>.json (geometry), docs/research/<id>.json (corners, run-off, pit, scenery).
// Interlagos keeps version 1's own geometry and hand-made relief, read from legacy/v1-interlagos/index.html.
import * as T from 'three';
import fs from 'node:fs';
import { centreLine, buildField, pitLane } from '../src/engine/track.js';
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
      wd: WD.map(a => a.map(r3)), road: road.map(r3), kerb, grav: sides.map(s => s.grav.map(r3)), B: sides.map(s => s.B.map(r3)), bar: sides.map(s => s.bar),
      field, heights, pit, corners, mapInside: [1, 7, 10, 11, 13],
      grid: { finish: 0, start: 0, slots: 10 }, practice: { s: TL - 8.5, off: 3.2 },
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
function measured(id, opts) {
  const G = rd(`data/tracks/${id}.json`), R = rd(`docs/research/${id}.json`);
  const TL = G.length_m, pts = G.points, xz = pts.flatMap(p => [r3(p[0]), r3(-p[1])]);
  const c = centreLine(xz, TL), { P, N, SS, ix, blur, grow, curv } = c;
  if (Math.abs(SS - G.step_m) > .01) throw new Error('unexpected spacing ' + SS);
  const WD = [pts.map(p => p[3]), pts.map(p => p[4])];
  const road = blur(pts.map(p => p[2]), 2), rl = pts.map(p => p[5]);
  const xs = P.map(p => p.x), zs = P.map(p => p.z), CAP = 60, FC = opts.fieldCell;
  const bb = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  const field = { ox: Math.floor(bb[0] - CAP - 4), oz: Math.floor(bb[2] - CAP - 4), cell: FC, cap: CAP, shift: opts.shift };
  field.gw = Math.ceil((bb[1] + CAP + 4 - field.ox) / FC); field.gh = Math.ceil((bb[3] + CAP + 4 - field.oz) / FC);
  const { at } = buildField(c, field);
  // pit lane from the research file. Lane and garage offsets follow version 1, which fit a real pit lane well.
  const rp = { ...R.pit }; rp.entry_s ??= rp.entry?.s; rp.exit_s ??= rp.exit?.s; // newer research files nest these
  if (opts.pitLimits) [rp.speed_limit_start_s, rp.speed_limit_end_s] = opts.pitLimits; // when the research gives no limit lines
  if (opts.pitExit != null) rp.exit_s = opts.pitExit; // where the game's lane must rejoin earlier than the real road
  const q0 = rp.side === 'right' ? 0 : 1, rel = s => (s - rp.entry_s + TL) % TL;
  const boxS = opts.boxS;
  const pit = { ...(opts.pitExtra || {}), q: q0, in: rp.entry_s, l1: rel(rp.speed_limit_start_s), box: rel(boxS), out: rel(rp.speed_limit_end_s), end: rel(rp.exit_s), off: 15, half: 2.9, wall: 11.5, bay: 19.3, limKmh: opts.pitKmh ?? rp.speed_limit_kmh, garages: [rp.garages.from, rp.garages.to] };
  const { pu, laneD, inPit, walled, garage, within, PIT } = pitLane(c, pit);
  const kerb = grow(curv.map(k => Math.abs(k) > .0055 ? 1 : 0), 3, 3);
  // run-off per side from the research ranges (later ranges win)
  const kind = [0, 1].map(() => new Array(N).fill('grass'));
  const extra = [0, 1].map(() => new Array(N).fill(null));
  // newer research files give the run-off width and the barrier for each range; older ones only the type
  const wide = [0, 1].map(() => new Array(N).fill(null)), bk = [0, 1].map(() => new Array(N).fill(null));
  const BK = b => !b ? null : /tyre/.test(b) ? 2 : /wall/.test(b) ? 3 : /rail/.test(b) ? 1 : /none/.test(b) ? 0 : null;
  for (const e of R.edges) {
    const qs = e.side === 'both' ? [0, 1] : e.side === 'right' ? [0] : [1];
    for (let i = 0; i < N; i++) if (within(i * SS, e.from, e.to)) for (const q of qs) {
      if (e.type === 'tyre_barrier') extra[q][i] = 'tyre_barrier'; else kind[q][i] = e.type;
      if (e.width_m != null) wide[q][i] = e.width_m; if (e.barrier) bk[q][i] = BK(e.barrier);
    }
  }
  const sides = [0, 1].map(q => {
    const code = kind[q].map((k, i) => q === PIT.q && walled(i) ? -1 : (TYPE[k] || TYPE.grass)[0]);
    const want = kind[q].map((k, i) => WD[q][i] + (wide[q][i] ?? (extra[q][i] ? TYPE.tyre_barrier[1] : (TYPE[k] || TYPE.grass)[1])));
    let B = limitBarrier(c, at, q, want);
    if (q === PIT.q) B = B.map((b, i) => inPit(i) ? Math.max(b, laneD(pu(i * SS)) + PIT.half + 3.6) : b);
    B = smoothB(c, B);
    const bar = kind[q].map((k, i) => {
      if (q === PIT.q && garage(i)) return 0;
      if (B[i] < WD[q][i] + 1.8) return 0; // another part of the track is right there
      if (bk[q][i] != null) return bk[q][i];
      if (extra[q][i]) return 2;
      return (TYPE[k] || TYPE.grass)[2];
    });
    return { grav: blur(code, 1), B, bar };
  });
  // ground heights: the road from telemetry, the land around it leaning on the road
  const lean = leanFn(P, road), HC = opts.heightCell, M = 70;
  const X0 = Math.floor(bb[0] - M), Z0 = Math.floor(bb[2] - M), CX = Math.ceil((bb[1] + M - X0) / HC), CZ = Math.ceil((bb[3] + M - Z0) / HC);
  const heights = bakeHeights(lean, lean, X0, Z0, HC, CX, CZ, [90, 220, 420, 750, 1300, 2200]);
  const names = {}; for (const t of R.turns) names[t.n] = opts.names?.[t.n] ?? t.name;
  const corners = cornersFromTurns(c, R.turns.map(t => ({ n: t.n, s: t.s, dir: t.dir })), names);
  const scen = opts.scenery(R, { TL, SS, P, at });
  return {
    file: `${id}.json`, P, merge: true,
    game: {
      id, name: opts.name, banner: opts.banner, length: TL, n: N, dir: R.direction, xz,
      wd: WD.map(a => a.map(r3)), road: road.map(r3), rl: rl.map(r2), kerb, grav: sides.map(s => s.grav.map(r3)), B: sides.map(s => s.B.map(r3)), bar: sides.map(s => s.bar),
      field, heights, pit, corners, mapInside: opts.mapInside || [],
      grid: opts.grid, practice: { s: TL - 8.5, off: opts.practiceOff ?? 3.2 },
      water: [], pitSigns: { lim: [rp.speed_limit_start_s, rp.speed_limit_end_s], box: [(rp.entry_s - 30 + TL) % TL, (rp.entry_s - 100 + TL) % TL], off: [19.2, 15.5] },
      scenery: scen, horizon: opts.horizon,
    },
  };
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

const RECIPES = {
  'interlagos-v1': interlagosV1,
  monza: () => measured('monza', {
    name: 'Monza', banner: 'MONZA', fieldCell: 2, heightCell: 8, shift: 2400, boxS: 200,
    names: { 11: 'Parabolica' }, grid: { finish: 0, start: 320, slots: 22 }, mapInside: [],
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
    pitExtra: { ramp: 55, grab: [45, 140] },
    names: {}, grid: { finish: 0, start: 100, slots: 22 }, mapInside: [],
    scenery: spaScenery,
    horizon: { hills: { n: 26, r: 2300, h: [90, 190] }, city: { n: 50, r: 1500, w: 500, h: 18 }, clouds: 16 },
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
