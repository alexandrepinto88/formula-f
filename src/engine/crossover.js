// A crossover (Suzuka's figure of eight): the upper road's stretch g.cross.span runs on a deck over the road below.
// The ground keeps the lower road; the deck, a green embankment under it, the concrete slab and the two abutments
// beside the lower road are built here. The deck and the embankment use the ground's own paint (ground.js).
import * as T from 'three';
import { lerp } from '../util.js';
import { std } from './materials.js';

const SLOPE = 1.2, SINK = .3; // embankment sides: 1.2 m out per metre down; its top sits under the deck

function parts(trk) {
  const { g, ctr, side, SS, ix, deckY, gy, field, upAt } = trk, [s0, s1] = g.cross.span;
  const lin = (a, s) => { const u = s / SS, i = Math.floor(u); return lerp(a[ix(i)], a[ix(i + 1)], u - i); };
  const W = (q, s) => lin(side[q].B, s) + .8; // the deck reaches just behind each wall
  // embankment surface at lap position s on the upper road, v metres to the right (negative: left)
  const emb = (s, v) => { const c = ctr(s), x = c.x + c.nx * v, z = c.z + c.nz * v; return { x, z, y: deckY(s, x, z) - SINK - Math.max(0, Math.abs(v) - W(v < 0 ? 1 : 0, s)) / SLOPE, g: gy(x, z) }; };
  // the road below: how far a point is from it, and its barrier there (from the distance field, which only has that road)
  const low = (x, z) => { const a = field.at(x, z); if (Math.abs(a.s - g.cross.sL) > 90) return null; return { d: a.d, s: a.s, q: a.side, B: lin(side[a.side].B, a.s) }; };
  const cut = (x, z) => { const l = low(x, z); return l && l.d < l.B + 1.4; }; // inside the gap through the embankment
  // the abutment top and the embankment at a point (null where there is no embankment there)
  const embAt = (x, z) => { const u = upAt(x, z); if (u.s < s0 || u.s > s1) return null; const c = ctr(u.s), v = (x - c.x) * c.nx + (z - c.z) * c.nz, e = emb(u.s, v); return e.y > e.g + .25 ? e.y : null; };
  return { s0, s1, lin, W, emb, low, cut, embAt, ctr, deckY, gy };
}

// the deck (two halves, so each knows its side) and the embankment, for the ground's deck material
export function deckGeometry(trk) {
  const { s0, s1, W, emb, cut, ctr, deckY } = parts(trk), pos = [], ds = [], idx = [];
  const n = Math.ceil(s1 - s0);
  for (const q of [0, 1]) {
    const base = pos.length / 3, sg = q ? -1 : 1;
    for (let k = 0; k <= n; k++) {
      const s = s0 + (s1 - s0) * k / n, c = ctr(s);
      for (const v of [0, W(q, s)]) { const x = c.x + c.nx * sg * v, z = c.z + c.nz * sg * v; pos.push(x, deckY(s, x, z), z); ds.push(v, s, q); }
      if (k) { const a = base + (k - 1) * 2; if (q) idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); else idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
  }
  // embankment: a grid along the deck, cut where the road below goes through, left out where it is under the deck
  // or buried in the ground
  const VS = [], ns = Math.ceil((s1 - s0) / 1.25); for (let v = -19; v <= 19.01; v += 1) VS.push(v);
  const grid = [];
  for (let k = 0; k <= ns; k++) {
    const s = s0 + (s1 - s0) * k / ns, row = [];
    for (const v of VS) { const e = emb(s, v); row.push({ ...e, s, v, cut: cut(e.x, e.z), deep: e.y < e.g - .3, under: Math.abs(v) < W(v < 0 ? 1 : 0, s) - .5 }); }
    grid.push(row);
  }
  for (let k = 0; k < ns; k++) for (let j = 0; j < VS.length - 1; j++) {
    const q4 = [grid[k][j], grid[k][j + 1], grid[k + 1][j], grid[k + 1][j + 1]];
    if (q4.some(p => p.cut) || q4.every(p => p.deep) || q4.every(p => p.under)) continue;
    const o = pos.length / 3; for (const p of q4) { pos.push(p.x, Math.max(p.y, p.g - .6), p.z); ds.push(99, p.s, 0); }
    idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('aDS', new T.Float32BufferAttribute(ds, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
}

// concrete: the slab under the deck (its sides along the whole stretch, its underside over the road below) and the two
// abutments that hold the embankment back beside the lower road
export function makeCrossover(trk) {
  const { s0, s1, lin, W, low, embAt, ctr, deckY, gy } = parts(trk), { g, side } = trk, grp = new T.Group(), pos = [];
  const quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...c, ...b, ...d); // a b on one edge, c d on the other
  const at = (s, v) => { const c = ctr(s), x = c.x + c.nx * v, z = c.z + c.nz * v; return [x, deckY(s, x, z), z]; };
  const n = Math.ceil((s1 - s0) / 2);
  for (let k = 0; k < n; k++) {
    const sa = s0 + (s1 - s0) * k / n, sb = s0 + (s1 - s0) * (k + 1) / n;
    for (const q of [0, 1]) { const sg = q ? -1 : 1, a = at(sa, sg * W(q, sa)), b = at(sb, sg * W(q, sb)); quad(a, b, [a[0], a[1] - 1, a[2]], [b[0], b[1] - 1, b[2]]); }
    // underside, where the road below is under it
    const m = at((sa + sb) / 2, 0); if (Math.abs((sa + sb) / 2 - g.cross.sU) < 22 || low(m[0], m[2])?.d < 20) {
      const a = at(sa, -W(1, sa)), b = at(sa, W(0, sa)), c = at(sb, -W(1, sb)), d = at(sb, W(0, sb)); for (const p of [a, b, c, d]) p[1] -= 1; quad(a, b, c, d);
    }
  }
  // abutments: a wall 2.5 m thick just behind each of the lower road's walls, as tall as the embankment it holds (thick
  // enough to cover the embankment's cut edge, which ends 1.4 to 3 m behind the wall)
  const sL = g.cross.sL;
  for (const q of [0, 1]) {
    const sg = q ? -1 : 1; let prev = null;
    for (let t = -30; t <= 30.01; t += .5) {
      const s = sL + t, c = ctr(s), B = lin(side[q].B, s);
      const f = [c.x + c.nx * sg * (B + .65), c.z + c.nz * sg * (B + .65)], b = [c.x + c.nx * sg * (B + 3.2), c.z + c.nz * sg * (B + 3.2)];
      // as tall as what it holds back: the embankment, or the ground behind where that is higher
      const top = Math.max(embAt(...f) ?? -1e9, embAt(...b) ?? -1e9, gy(...b)) + .15;
      const cur = top > gy(c.x, c.z) + 1.2 ? { F: [f[0], top, f[1]], Fb: [f[0], gy(...f) - .6, f[1]], Bk: [b[0], top, b[1]], Bb: [b[0], gy(...b) - .6, b[1]] } : null;
      if (cur && prev) { quad(prev.Fb, cur.Fb, prev.F, cur.F); quad(prev.F, cur.F, prev.Bk, cur.Bk); quad(prev.Bk, cur.Bk, prev.Bb, cur.Bb); }
      if (cur && !prev || !cur && prev) { const e = cur || prev; quad(e.Fb, e.Bb, e.F, e.Bk); } // end faces
      prev = cur;
    }
  }
  const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals();
  const m = new T.Mesh(geo, std('#c7c5bf', { roughness: .9 })); m.castShadow = m.receiveShadow = true; grp.add(m);
  return grp;
}
