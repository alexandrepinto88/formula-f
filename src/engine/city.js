// Monaco's scenery kit: a town on a hill by the sea. Buildings with painted windows (one texture, tinted per building,
// all merged into a few meshes), the tunnel, the harbour's quay and yachts, the Casino and its square with parked red
// sports cars, the swimming pool, palm trees, the chapel and the palace on its rock. Called by scenery.js.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { lerp } from '../util.js';
import { std, canvasTex } from './materials.js';

export function makeCityKit(k) {
  const { trk, rnd, root, beside, clearOff, foot, blockers, at, gy, trees, inPoly } = k, { P, Nr, Tg, TL, SS, atS, side, WD, g } = trk;
  const sea = (g.water || []).find(w => w.poly);
  // painted façades: a 4 m by 3.2 m bay per tile; 'win' modern windows, 'shut' windows with shutters and a balcony rail
  const tile = (shut) => canvasTex(64, 64, c => {
    c.fillStyle = '#fff'; c.fillRect(0, 0, 64, 64);
    c.fillStyle = '#3a4a5c'; c.fillRect(14, 14, 36, 34);
    if (shut) { c.fillStyle = '#6f9a78'; c.fillRect(5, 14, 9, 34); c.fillRect(50, 14, 9, 34); c.fillStyle = '#4d6f55'; for (let y = 17; y < 46; y += 4) { c.fillRect(6, y, 7, 1); c.fillRect(51, y, 7, 1); } c.fillStyle = '#f4f1ea'; c.fillRect(10, 46, 44, 4); }
    else { c.fillStyle = '#e4e7ea'; c.fillRect(0, 50, 64, 5); }
  });
  const texWin = tile(false), texShut = tile(true); for (const t of [texWin, texShut]) { t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 4; }
  // the ground floor, 4 m by 3.4 m: a cornice on top, a shop window or a door, a stone base (repeated below the
  // pavement where the street slopes away, so no window is cut by the ground)
  const texShop = canvasTex(64, 64, c => {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, 64, 64); c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, 64, 7); c.fillStyle = '#d6d0c2'; c.fillRect(0, 7, 64, 2);
    c.fillStyle = '#2e3440'; c.fillRect(7, 14, 50, 42); c.fillStyle = '#56657a'; c.fillRect(10, 17, 44, 22); c.fillStyle = '#f2eee6'; c.fillRect(31, 14, 2, 42);
    c.fillStyle = '#b3ab9c'; c.fillRect(0, 57, 64, 7);
  });
  texShop.wrapS = T.RepeatWrapping; texShop.wrapT = T.ClampToEdgeWrapping; texShop.anisotropy = 4;
  const fac = { win: [], shut: [], shop: [] }, roofs = [], plainBits = new Map(), placed = [];
  const TERRA = ['#b4583c', '#c0663f', '#a84f37', '#c4704a'];
  const C = new T.Color();
  // one box of a building: walls with windows, a flat roof; corners from the centre (x, z), heading a, size L x D x H
  // opt.base: false leaves out the ground floor (it starts 3.4 m above the highest ground under the building);
  // opt.tiles: a terracotta hip roof on top
  const box = (x, z, a, L, D, H, y0, colour, look = 'win', roof = '#9a9488', opt = {}) => {
    const ca = Math.cos(a), sa = Math.sin(a), corner = (u, v) => [x + ca * u - sa * v, z - sa * u - ca * v]; // u along a, v across
    const cs = [corner(-L / 2, -D / 2), corner(L / 2, -D / 2), corner(L / 2, D / 2), corner(-L / 2, D / 2)];
    let hi = -1e9; for (const [cx2, cz2] of cs) hi = Math.max(hi, gy(cx2, cz2));
    const gf = opt.base !== false && y0 < hi + .5 && y0 + H > hi + 7 ? hi + 3.4 : null, top = y0 + H; // only for a building standing on the ground
    const walls = (lk, ya, yb, va, vb) => {
      const pos = [], uv = [], col = []; C.set(colour);
      for (let i = 0; i < 4; i++) {
        const [ax, az] = cs[i], [bx, bz] = cs[(i + 1) % 4], w = Math.hypot(bx - ax, bz - az), nu = Math.max(1, Math.round(w / 4));
        // two triangles, facing out (the corners run anticlockwise seen from above)
        const q = [[ax, ya, az, 0, va], [bx, ya, bz, nu, va], [ax, yb, az, 0, vb], [bx, yb, bz, nu, vb]];
        for (const j of [0, 1, 2, 2, 1, 3]) { pos.push(q[j][0], q[j][1], q[j][2]); uv.push(q[j][3], q[j][4]); col.push(C.r, C.g, C.b); }
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); fac[lk].push(geo);
    };
    if (gf === null) walls(look, y0, top, 0, Math.max(1, Math.round((H - 1) / 3.2)));
    else { walls('shop', y0, gf, (y0 - hi) / 3.4, 1); walls(look, gf, top, 0, Math.max(1, Math.round((top - gf - .6) / 3.2))); }
    if (opt.tiles) { // hip roof: a ridge along the longer side, four slopes, every face turned to the sky
      const lng = L >= D, h = Math.min(5, Math.min(L, D) * .3), r0 = lng ? corner(-(L - D) / 2, 0) : corner(0, -(D - L) / 2), r1 = lng ? corner((L - D) / 2, 0) : corner(0, (D - L) / 2);
      const E = cs.map(([px, pz]) => [px, top, pz]), R0 = [r0[0], top + h, r0[1]], R1 = [r1[0], top + h, r1[1]];
      const tris = lng ? [[E[0], E[1], R1], [E[0], R1, R0], [E[2], E[3], R0], [E[2], R0, R1], [E[1], E[2], R1], [E[3], E[0], R0]] : [[E[1], E[2], R1], [E[1], R1, R0], [E[3], E[0], R0], [E[3], R0, R1], [E[0], E[1], R0], [E[2], E[3], R1]];
      const rp = []; for (const [p0, p1, p2] of tris) { const ux = p1[0] - p0[0], uz = p1[2] - p0[2], vx = p2[0] - p0[0], vz = p2[2] - p0[2], up = uz * vx - ux * vz; rp.push(...p0, ...(up > 0 ? p1 : p2), ...(up > 0 ? p2 : p1)); }
      const rg = new T.BufferGeometry(); rg.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); bit(rg, opt.tiles === true ? TERRA[rnd() * TERRA.length | 0] : opt.tiles, [0, 0, 0]);
    }
    const r = new T.BufferGeometry(), rp = [], rc = []; C.set(roof); for (const j of [0, 1, 2, 0, 2, 3]) { rp.push(cs[j][0], y0 + H, cs[j][1]); rc.push(C.r, C.g, C.b); }
    r.setAttribute('position', new T.Float32BufferAttribute(rp, 3)); r.setAttribute('color', new T.Float32BufferAttribute(rc, 3)); r.computeVertexNormals(); roofs.push(r);
  };
  // plain coloured parts (domes, awnings, decks): merged per colour at the end
  const bit = (geo, colour, p, ry = 0, rx = 0) => { geo.rotateX(rx); geo.rotateY(ry); geo.translate(...p); const k2 = colour; if (!plainBits.has(k2)) plainBits.set(k2, []); plainBits.get(k2).push(geo.index ? geo.toNonIndexed() : geo); };
  // the ground under a footprint, lowest and highest corner: a building starts below the lowest and is as tall as it
  // should be above the highest, so on a slope it is neither buried nor floating
  const span = (x, z, a, L, D) => { let lo = 1e9, hi = -1e9; const ca = Math.cos(a), sa = Math.sin(a); for (const u of [-.5, .5]) for (const v of [-.5, .5]) { const y = gy(x + ca * u * L - sa * v * D, z - sa * u * L - ca * v * D); lo = Math.min(lo, y); hi = Math.max(hi, y); } return [lo - .6, hi]; };
  const heading = i => Math.atan2(-Tg[i].z, Tg[i].x);
  // where a building beside the road goes: its near face `edge` metres from the road edge (moved back if it would
  // reach a barrier), or its middle `off` metres from the centre line; returns centre, heading, ground
  const site = (o, L, D, what) => {
    const q = o.side, i = atS((o.s + TL) % TL), near0 = o.off != null ? o.off - D / 2 : WD[q][i] + (o.edge ?? 6), near = clearOff(o.s, q, near0, L, D, what); if (near === null) return null;
    const n = side[q].nsign, mid = near + D / 2, x = P[i].x + Nr[i].x * n * mid, z = P[i].z + Nr[i].z * n * mid, a = heading(i);
    foot(o.s, L, q, near - 2, near + D + 2); blockers.push([x, z, Math.hypot(L, D) / 2 + 2]); placed.push([x, z, Math.hypot(L, D) / 2]);
    const tx = Math.cos(a), tz = -Math.sin(a), ox = Nr[i].x * n, oz = Nr[i].z * n;
    const [y0, top] = span(x, z, a, L, D);
    return { x, z, a, y0, top, up: top - y0, q, i, n, at: (u, v) => [x + tx * u + ox * v, z + tz * u + oz * v] }; // up: from y0 to the highest ground
  };
  const PASTEL = ['#f0d090', '#f0bc98', '#e8a888', '#f5e0a8', '#ecc690', '#d5e0c0', '#f2cfc0', '#f1e6cc', '#e6b878', '#f4e8d0'];

  const kit = {
    // a building: look plain (shutters), tower (balconies), grand (rich hotel with a mansard roof), cafe (low, awnings,
    // terrace), stepped (terraced block), ship (stacked white decks), bar (low, with a terrace crowd)
    facade(o) {
      const L = o.len || 30, D = o.depth || 16, H = o.h || 20, s0 = site(o, L, D, 'facade:' + (o.look || 'plain')); if (!s0) return;
      const { x, z, a, y0, top, up } = s0, colour = o.colour || PASTEL[rnd() * PASTEL.length | 0], look = o.look || 'plain';
      // terraces: lower at the front, each one set back and taller, no two faces in one plane
      if (look === 'stepped') { for (let k2 = 0; k2 < 3; k2++) { const [bx, bz] = s0.at(0, k2 * 3.2); box(bx, bz, a, L - k2 * 6, D - k2 * 7, up + H * (.5 + k2 * .25), y0, '#f5f3ee', 'win'); } }
      else if (look === 'ship') { for (let k2 = 0; k2 < 4; k2++) { const h = 3.6, w = L - k2 * 14, d = D - k2 * 4, b0 = k2 ? top + k2 * h : y0; box(x, z, a, w, d, top + (k2 + 1) * h - b0, b0, '#f7f7f5', 'win', '#e9ecef'); bit(new T.BoxGeometry(w + .6, .3, d + .6), '#ffffff', [x, top + (k2 + 1) * h + .15, z], a); } }
      else if (look === 'cafe') {
        box(x, z, a, L, D, up + H, y0, '#efe3c8', 'shut', '#b9b2a4', { tiles: true });
        let k2 = 0; for (let u = -L / 2 + 4; u <= L / 2 - 4; u += 7) { const [ax, az] = s0.at(u, -D / 2 - 1.6); bit(new T.BoxGeometry(6, .25, 3.2), k2++ & 1 ? '#c8102e' : '#f4f4f2', [ax, gy(ax, az) + 3.6, az], a); } // awnings over the terrace
      }
      else if (look === 'bar') { box(x, z, a, L, D, up + H, y0, '#e8d7b8', 'shut', '#8f8574', { tiles: true }); if (k.crowdM) { const grp = beside(o.s, o.side, (o.off ?? 14) - D / 2 - 1.5), m = new T.Mesh(new T.PlaneGeometry(L - 2, 1.3), k.crowdM); m.position.set(0, 1.2, 0); m.rotation.y = Math.PI; grp.add(m); } }
      else if (look === 'grand') {
        box(x, z, a, L, D, up + H, y0, '#f7f4ec', 'shut', '#9aa0a6');
        const m = new T.CylinderGeometry(0, 1, 1, 4, 1); m.rotateY(Math.PI / 4); m.scale(L * .72, 5, D * .72); bit(m, '#8c939a', [x, top + H + 2.5, z], a); // mansard
        const [rx, rz] = s0.at(L / 2 + 2.5, 0); bit(new T.CylinderGeometry(5, 5, up + H + 3, 16), '#f7f4ec', [rx, y0 + (up + H + 3) / 2, rz]); // round corner, clear of the end wall
      }
      else box(x, z, a, L, D, up + H, y0, look === 'tower' ? '#f4f2ec' : colour, look === 'tower' ? 'win' : 'shut', '#a59e92', { tiles: look !== 'tower' });
    },
    casino(o) {
      const L = o.len || 60, D = o.depth || 45, H = o.h || 18, s0 = site(o, L, D, 'casino'); if (!s0) return;
      const { x, z, a, y0, top, up } = s0;
      box(x, z, a, L, D, up + H, y0, '#f3e7cf', 'shut', '#7f9c86', { base: false });
      // two slim towers at the corners facing the road with small green domes, a dome, a pediment and a clock over the door
      for (const u of [-L / 2 + 3, L / 2 - 3]) { const [wx, wz] = s0.at(u, -D / 2 + 2.3), th = up + H + 12; bit(new T.BoxGeometry(5, th, 5), '#f3e7cf', [wx, y0 + th / 2, wz], a); bit(new T.SphereGeometry(3, 12, 6, 0, 6.283, 0, Math.PI / 2), '#5e9b79', [wx, top + H + 12, wz]); } // 0.2 m proud of the front
      bit(new T.SphereGeometry(6, 14, 7, 0, 6.283, 0, Math.PI / 2), '#5e9b79', [x, top + H, z]);
      const [cx, cz] = s0.at(0, -D / 2 - .2);
      const tri = new T.CylinderGeometry(9, 9, 1, 3, 1); tri.rotateX(Math.PI / 2); tri.rotateZ(Math.PI / 2); tri.scale(1, .45, 1); bit(tri, '#f3e7cf', [cx, top + H + 1.8, cz], a);
      const clock = new T.CylinderGeometry(1.4, 1.4, .3, 20); clock.rotateZ(Math.PI / 2); bit(clock, '#f6f1e0', [cx, top + H - 2.5, cz], a + Math.PI / 2);
    },
    // the square in front of the Casino: paving, a round pool in the middle, a ring of flowers
    square(o) {
      const i = atS(o.s), n = side[o.side].nsign, off = o.off || 24, x = P[i].x + Nr[i].x * n * off, z = P[i].z + Nr[i].z * n * off, y = gy(x, z), r = Math.min(o.len || 24, o.depth || 20) / 2;
      bit(new T.CircleGeometry(r, 32), '#d8d2c4', [x, y + .05, z], 0, -Math.PI / 2);
      bit(new T.TorusGeometry(r * .55, .55, 6, 32), '#3f8f3a', [x, y + .3, z], 0, Math.PI / 2); bit(new T.TorusGeometry(r * .55, .25, 5, 32), '#e0457a', [x, y + .75, z], 0, Math.PI / 2); // a low hedge, flowers on top
      bit(new T.CircleGeometry(r * .35, 24), '#6aa9c9', [x, y + .12, z], 0, -Math.PI / 2);
      bit(new T.CylinderGeometry(r * .36, r * .38, .35, 24, 1, true), '#e8e3d8', [x, y + .1, z]);
      blockers.push([x, z, r + 2]);
    },
    // red sports cars parked on the square, doors open, no badges
    sportscars(o) {
      const i = atS(o.s), n = side[o.side].nsign, N = o.n || 4, off = o.off || 24, cx = P[i].x + Nr[i].x * n * off, cz = P[i].z + Nr[i].z * n * off, R = .85 * Math.min(o.len || 24, o.depth || 20) / 2;
      const toRoad = Math.atan2(-(-Nr[i].z * n), -Nr[i].x * n); // the direction from the square's middle towards the road
      const prof = new T.Shape([[-2.2, .2], [2.25, .2], [2.3, .55], [1.6, .72], [.5, 1.12], [-.9, 1.15], [-2.15, .8], [-2.25, .45]].map(p => new T.Vector2(...p)));
      for (let k2 = 0; k2 < N; k2++) {
        const t = toRoad + (k2 - (N - 1) / 2) * .62, x = cx + Math.cos(t) * R, z = cz - Math.sin(t) * R, y = gy(x, z), h = t + Math.PI / 2; // round the ring, the side nearer the road
        const L2 = (lu, lv) => [x + Math.cos(h) * lu + Math.sin(h) * lv, z - Math.sin(h) * lu + Math.cos(h) * lv]; // a point of the car: lu forward, lv to its right
        const body = new T.ExtrudeGeometry(prof, { depth: 1.9, bevelEnabled: false }); body.translate(0, 0, -.95); bit(body, '#d00414', [x, y, z], h);
        const [gx, gz] = L2(-.1, 0); bit(new T.BoxGeometry(1.3, .34, 1.6), '#141820', [gx, y + .95, gz], h);
        for (const [wu, wv] of [[1.45, .9], [1.45, -.9], [-1.4, .9], [-1.4, -.9]]) { const w = new T.CylinderGeometry(.34, .34, .26, 12); w.rotateX(Math.PI / 2); const [wx, wz] = L2(wu, wv); bit(w, '#16171a', [wx, y + .34, wz], h); }
        for (const s2 of [-1, 1]) { const d = new T.BoxGeometry(1.3, .62, .08); d.translate(-.65, 0, 0); d.rotateY(s2 * 1.0); const [dx, dz] = L2(.6, s2 * .98); bit(d, '#d00414', [dx, y + .62, dz], h); } // doors swung open from their front edge
      }
    },
    lawn(o) {
      const i = atS(o.s), n = side[o.side].nsign, off = o.off || 40, x = P[i].x + Nr[i].x * n * off, z = P[i].z + Nr[i].z * n * off;
      bit(new T.PlaneGeometry(o.len || 50, o.depth || 30), '#5b9a45', [x, gy(x, z) + .08, z], heading(i), -Math.PI / 2);
    },
    // palm trees in a row beside the road, every `every` metres
    palms(o) {
      const qs = o.side === 'both' ? [0, 1] : [o.side];
      for (const q of qs) for (let s = o.from; s <= o.to; s += o.every || 15) {
        const i = atS((s + TL) % TL), n = side[q].nsign, off = Math.max(o.off || 12, side[q].B[i] + 1.5), x = P[i].x + Nr[i].x * n * off, z = P[i].z + Nr[i].z * n * off;
        if (!k.okTree(x, z, 1)) continue; // not on the road, in the sea, in the pool or in a building
        palms.push([x, gy(x, z), z, .85 + rnd() * .35, rnd() * 6]);
      }
    },
    chapel(o) {
      const D = o.depth || 18, s0 = site(o, o.len || 10, D, 'chapel'); if (!s0) return; const { x, z, a, y0, top, up } = s0, H = (o.h || 14) * .55;
      box(x, z, a, (o.len || 10), D, up + H, y0, '#efe7d6', 'shut', '#b8b0a0', { base: false });
      const r = new T.CylinderGeometry(0, 1, 1, 4, 1); r.rotateY(Math.PI / 4); r.scale((o.len || 10) * .75, 4, D * .75); bit(r, '#9c6b4e', [x, top + H + 2, z], a);
      const [bx, bz] = s0.at(0, D / 2 - 2.2); bit(new T.BoxGeometry(3, 6, 3), '#efe7d6', [bx, top + H + 3, bz], a); const sp = new T.ConeGeometry(2.2, 4, 4); sp.rotateY(Math.PI / 4); bit(sp, '#9c6b4e', [bx, top + H + 8, bz], a); // the bell tower at the back
    },
    // white yachts moored stern-first to the quay, pointing out into the water
    yachts(o) {
      const n0 = o.n || 12, step = (o.to - o.from) / Math.max(1, n0 - 1), Lh = o.len || 38, Wh = o.width || 9, wy = sea ? sea.y : 0;
      const hull = new T.Shape([[0, -Wh / 2], [Lh * .78, -Wh / 2], [Lh, 0], [Lh * .78, Wh / 2], [0, Wh / 2]].map(p => new T.Vector2(...p)));
      const berths = []; // in the inside corner of the harbour the berths would cross: a yacht that would lie across another is left out
      for (let k2 = 0; k2 < n0; k2++) {
        const s = o.from + k2 * step, i = atS(s), n = side[o.side].nsign, stern = WD[o.side][i] + 7.5, L = Lh * (.7 + rnd() * .35), sc = L / Lh;
        const out = { x: Nr[i].x * n, z: Nr[i].z * n }, x0 = P[i].x + out.x * stern, z0 = P[i].z + out.z * stern, a = Math.atan2(-out.z, out.x);
        const mine = []; for (let u = 0; u <= 8; u++) mine.push([x0 + out.x * L * u / 8, z0 + out.z * L * u / 8]);
        if (berths.some(b => mine.some(([x, z]) => b.some(([x2, z2]) => Math.hypot(x - x2, z - z2) < Wh * .95)))) continue; berths.push(mine);
        const hg = new T.ExtrudeGeometry(hull, { depth: 3.2, bevelEnabled: false }); hg.rotateX(Math.PI / 2); hg.scale(sc, 1, sc); hg.translate(0, 2.4, 0); bit(hg, '#f7f8f9', [x0, wy - .4, z0], a);
        bit(new T.BoxGeometry(L * .6, .4, Wh * sc + .12), '#1d2a3a', [x0 + out.x * L * .3, wy + 1.6, z0 + out.z * L * .3], a); // the dark line along the hull, where it is full width
        for (let c2 = 0; c2 < 3 - (k2 % 2); c2++) { const cl = L * (.5 - c2 * .13), cw = Wh * sc * (.78 - c2 * .1), cu = L * (.32 + c2 * .04); const cx = x0 + out.x * cu, cz = z0 + out.z * cu, cy = wy + 2.0 + c2 * 2.2;
          bit(new T.BoxGeometry(cl, 2.2, cw), '#ffffff', [cx, cy + 1.1, cz], a); bit(new T.BoxGeometry(cl * .9, .7, cw + .05), '#1d2a3a', [cx, cy + 1.25, cz], a); }
        bit(new T.CylinderGeometry(.12, .12, 6, 5), '#c9ced4', [x0 + out.x * L * .42, wy + 9, z0 + out.z * L * .42]);
        blockers.push([x0 + out.x * L / 2, z0 + out.z * L / 2, L / 2 + 2]);
      }
    },
    pool(o) {
      const s0 = site(o, o.len || 50, o.depth || 21, 'pool'); if (!s0) return; const { x, z, a, y0 } = s0, L = o.len || 50, D = o.depth || 21;
      const dk = s0.up + .7; bit(new T.BoxGeometry(L + 8, dk, D + 8), '#f2f2ef', [x, y0 + dk / 2, z], a); bit(new T.BoxGeometry(L, .2, D), '#56c1e8', [x, y0 + dk + .02, z], a);
      for (const v of [-1, 1]) { const [wx, wz] = s0.at(0, v * (D / 2 + 4.2)); bit(new T.BoxGeometry(L + 8, 1.2, .4), '#ffffff', [wx, y0 + dk + .6, wz], a); } // low walls just outside the deck
      const [bx2, bz2] = s0.at(L / 2 - 1, 0); bit(new T.BoxGeometry(4, .25, 1), '#ffffff', [bx2, y0 + dk + .9, bz2], a); // diving board
    },
    // the palace on its rock: a long cliff, trees on its edge, a pale palace with towers and a red and white flag
    rock(o) {
      const i = atS(o.s), n = side[o.side].nsign, off = o.off || 200, L = o.len || 400, D = o.depth || 160, H = o.h || 60, a = heading(i);
      const x = P[i].x + Nr[i].x * n * off, z = P[i].z + Nr[i].z * n * off, y0 = gy(x, z) - 4, pts = [];
      for (let k2 = 0; k2 < 14; k2++) { const t = k2 / 14 * 6.283, rr = .82 + rnd() * .18; pts.push(new T.Vector2(Math.cos(t) * L / 2 * rr, Math.sin(t) * D / 2 * rr)); }
      const rg = new T.ExtrudeGeometry(new T.Shape(pts), { depth: H, bevelEnabled: true, bevelThickness: 6, bevelSize: 10, bevelSegments: 1 }); rg.rotateX(-Math.PI / 2); bit(rg, '#b8ad97', [x, y0, z], a);
      const top = y0 + H + 6;
      box(x, z, a, L * .42, D * .28, 14, top - 1, '#f1e8d8', 'shut', '#c8bfae');
      for (const u of [-.21, -.07, .07, .21]) { const tx = x + Math.cos(a) * u * L, tz = z - Math.sin(a) * u * L; bit(new T.BoxGeometry(6, 20, 6), '#efe5d2', [tx, top + 9, tz], a); for (const c2 of [-1.8, 0, 1.8]) bit(new T.BoxGeometry(1.2, 1.2, 1.2), '#efe5d2', [tx + Math.cos(a) * c2, top + 19.6, tz - Math.sin(a) * c2], a); }
      bit(new T.CylinderGeometry(.15, .15, 9, 5), '#e8e8e8', [x, top + 18.5, z]);
      const fl = (c2, y) => bit(new T.PlaneGeometry(4.4, 1.4), c2, [x + Math.cos(a) * 2.3, top + y, z - Math.sin(a) * 2.3], a); fl('#d8102e', 22.3); fl('#ffffff', 20.9);
      for (let k2 = 0; k2 < 60; k2++) { const t = rnd() * 6.283, tx = x + Math.cos(a) * Math.cos(t) * L * .4 + Math.sin(a) * Math.sin(t) * D * .4, tz = z - Math.sin(a) * Math.cos(t) * L * .4 + Math.cos(a) * Math.sin(t) * D * .4; trees.push([tx, top - 1, tz, 1 + rnd() * .5]); }
      blockers.push([x, z, Math.max(L, D) / 2 + 10]);
    },
    // the tunnel: cream walls just behind the rails, a ceiling with lights; open slots on the left near the end
    tunnel(o) {
      const inner = [], outer = [], lights = [], M2 = (s, q, d) => { const n = side[q].nsign, p = trk.ctr(s), x = p.x + p.nx * n * d, z = p.z + p.nz * n * d; return [x, gy(x, z), z]; };
      const Bq = (q, s) => { const u = ((s % TL) + TL) % TL / SS, i = Math.floor(u); return lerp(side[q].B[i % trk.N], side[q].B[(i + 1) % trk.N], u - i) + .9; };
      for (let s = o.from; s < o.to; s += 2) {
        const s2 = Math.min(o.to, s + 2), H = o.h || 6.4;
        const slot = o.slots && s >= o.slots[0] && s < o.slots[1] && (Math.floor(s / 6) % 2 === 0);
        for (const q of [0, 1]) {
          if (q === 1 && slot) continue;
          const a = M2(s, q, Bq(q, s)), b = M2(s2, q, Bq(q, s2)), A = [a[0], a[1] - .5, a[2]], Bb = [b[0], b[1] - .5, b[2]], At = [a[0], a[1] + H, a[2]], Bt = [b[0], b[1] + H, b[2]];
          inner.push(...(q ? [A, Bb, At, At, Bb, Bt] : [A, At, Bb, Bb, At, Bt]));
          const ao = M2(s, q, Bq(q, s) + .8), bo = M2(s2, q, Bq(q, s2) + .8); outer.push(...(q ? [[ao[0], ao[1] - .5, ao[2]], [ao[0], ao[1] + H + .8, ao[2]], [bo[0], bo[1] - .5, bo[2]], [bo[0], bo[1] - .5, bo[2]], [ao[0], ao[1] + H + .8, ao[2]], [bo[0], bo[1] + H + .8, bo[2]]] : [[ao[0], ao[1] - .5, ao[2]], [bo[0], bo[1] - .5, bo[2]], [ao[0], ao[1] + H + .8, ao[2]], [ao[0], ao[1] + H + .8, ao[2]], [bo[0], bo[1] - .5, bo[2]], [bo[0], bo[1] + H + .8, bo[2]]]));
        }
        // ceiling (seen from below) and roof (seen from above)
        const l1 = M2(s, 1, Bq(1, s) + .8), r1 = M2(s, 0, Bq(0, s) + .8), l2 = M2(s2, 1, Bq(1, s2) + .8), r2 = M2(s2, 0, Bq(0, s2) + .8), yc = (u) => u[1] + H;
        inner.push([l1[0], yc(l1), l1[2]], [l2[0], yc(l2), l2[2]], [r1[0], yc(r1), r1[2]], [r1[0], yc(r1), r1[2]], [l2[0], yc(l2), l2[2]], [r2[0], yc(r2), r2[2]]);
        outer.push([l1[0], yc(l1) + .8, l1[2]], [r1[0], yc(r1) + .8, r1[2]], [l2[0], yc(l2) + .8, l2[2]], [l2[0], yc(l2) + .8, l2[2]], [r1[0], yc(r1) + .8, r1[2]], [r2[0], yc(r2) + .8, r2[2]]);
        if (Math.round(s) % 6 === 0) { const c = M2(s, 0, 0); lights.push([c[0], c[1] + H - .12, c[2], Math.atan2(-Tg[atS(s)].z, Tg[atS(s)].x)]); }
      }
      const mk = (list, m) => { const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(list.flat(), 3)); geo.computeVertexNormals(); const o2 = new T.Mesh(geo, m); o2.receiveShadow = true; o2.castShadow = false; root.add(o2); return o2; };
      // one-sided: from inside only the inner faces show, from outside only the shell; casts no shadow, so it is bright inside
      mk(inner, std('#efe9dc', { roughness: .7, side: T.FrontSide, emissive: '#3a3528', emissiveIntensity: .6 })); mk(outer, std('#c9c4ba', { roughness: .9, side: T.FrontSide }));
      const lg = new T.BoxGeometry(2.4, .12, .5), lm = std('#fff8e0', { emissive: '#fff3c4', emissiveIntensity: 2.2, side: T.FrontSide });
      k.inst(lg, lm, lights.map(([x, y, z, r]) => ({ p: [x, y, z], s: [1, 1, 1], r })), root);
    },
    // plain town blocks wherever there is room: not on the road, not in the sea, not on another building
    cityfill(o) {
      let made = 0;
      for (let t = 0; t < (o.n || 200) * 30 && made < (o.n || 200); t++) {
        const s = rnd() * TL, q = rnd() < .5 ? 0 : 1, i = atS(s), L = 14 + rnd() * 26, D = 12 + rnd() * 14, H = 9 + rnd() * rnd() * 34, near = side[q].B[i] + 2.5 + (rnd() < .65 ? rnd() * 14 : rnd() * 90); // most along the street, some in the blocks behind
        if ((o.skip || []).some(([a, b, q2]) => q === q2 && s >= a && s <= b)) continue; // kept empty (inside La Rascasse)
        const n = side[q].nsign, mid = near + D / 2, x = P[i].x + Nr[i].x * n * mid, z = P[i].z + Nr[i].z * n * mid, r = Math.hypot(L, D) / 2;
        if (sea && (inPoly(sea.poly, x, z) || inPoly(sea.poly, x + Nr[i].x * n * D / 2, z + Nr[i].z * n * D / 2))) continue;
        if (placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < (pr + r) * .9) || blockers.some(([bx, bz, br]) => Math.hypot(bx - x, bz - z) < br + r * .6)) continue;
        if (!k.fits(s, q, near, L + 1, D) || ![[0, 0], [-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].every(([u, v]) => k.okTree(x + Math.cos(heading(i)) * u * L + Nr[i].x * n * v * D, z - Math.sin(heading(i)) * u * L + Nr[i].z * n * v * D, 1))) continue;
        made++; placed.push([x, z, r]); blockers.push([x, z, r + 1]); foot(s, L, q, near - 1, near + D + 1);
        const [lo, hi] = span(x, z, heading(i), L, D), old = rnd() < .72; box(x, z, heading(i), L, D, hi - lo + H, lo, old ? PASTEL[rnd() * PASTEL.length | 0] : '#f3f1eb', old ? 'shut' : 'win', '#a59e92', { tiles: old && rnd() < .85 });
      }
      root.userData.cityfill = made; // for the checks
      // trees on the hillside and in the gardens between the blocks
      let tr = 0;
      for (let t = 0; t < (o.trees || 0) * 20 && tr < (o.trees || 0); t++) {
        const s = rnd() * TL, q = rnd() < .5 ? 0 : 1, i = atS(s), d = side[q].B[i] + 8 + rnd() * 100, n = side[q].nsign, x = P[i].x + Nr[i].x * n * d, z = P[i].z + Nr[i].z * n * d;
        if (sea && inPoly(sea.poly, x, z) || !k.okTree(x, z, 5) || placed.some(([px, pz, pr]) => Math.hypot(px - x, pz - z) < pr + 3)) continue;
        trees.push([x, gy(x, z) - .2, z, .8 + rnd() * .7]); tr++;
      }
    },
    // the quay wall along the harbour, from the pavement down into the water
    // The ground's 4 m cells cannot drop exactly at the quay: the cell across it slopes down from the pavement to
    // the carved sea bed, which looked like a sandy cliff. A flat strip of pavement covers the last 6 m before the
    // quay (never nearer the road than 0.4 m past the barrier), at the ground's height where it starts, and the wall
    // drops from the strip's edge.
    quay() {
      if (!sea) return; const pos = [], pave = []; const q = sea.poly.slice(0, sea.quay), w = sea.y - 2.5;
      const inner = q.map(([x, z]) => {
        const a = at(x, z), p = trk.ctr(a.s), n = side[a.side].nsign, d = Math.max(a.d - 6, side[a.side].B[a.k] + .4);
        const ix2 = p.x + p.nx * n * d, iz = p.z + p.nz * n * d; return [ix2, gy(ix2, iz) + .03, iz];
      });
      for (let j = 0; j + 1 < q.length; j++) {
        const [ax, az] = q[j], [bx, bz] = q[j + 1], A = inner[j], B = inner[j + 1], ya = A[1], yb = B[1];
        pos.push(ax, ya, az, ax, w, az, bx, yb, bz, bx, yb, bz, ax, w, az, bx, w, bz);
        pave.push(...A, ax, ya, az, ...B, ...B, ax, ya, az, bx, yb, bz);
      }
      const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.computeVertexNormals(); root.add(new T.Mesh(geo, std('#b7b0a2', { roughness: .95 })));
      const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.Float32BufferAttribute(pave, 3)); pg.computeVertexNormals();
      const pm = new T.Mesh(pg, std('#bab6ae', { roughness: .95, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); pm.receiveShadow = true; root.add(pm);
    },
  };
  const palms = [];
  // everything above, merged: façades (two textures), roofs, and the plain parts by colour; palms instanced
  // no shadows from them: the shadow map is a small box around the car, so a building's shadow was a dark square that travelled with it, even in the tunnel
  kit.finish = () => {
    for (const [look, tex] of [['win', texWin], ['shut', texShut], ['shop', texShop]]) if (fac[look].length) { const m = new T.Mesh(mergeGeometries(fac[look]), new T.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: .85, side: T.FrontSide })); m.receiveShadow = true; m.userData.keep = true; root.add(m);
      if (k.night) m.material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `{ vec2 w = floor(vMapUv); float h = fract(sin(dot(w + floor(vColor.rg * 40.), vec2(12.9898, 78.233))) * 43758.5); // some windows are lit\n if (h > .45 && sampledDiffuseColor.r < .16 && sampledDiffuseColor.b > sampledDiffuseColor.r * 1.2) totalEmissiveRadiance += vec3(1., .74, .36) * (.5 + h * .5); }`); }; }
    if (roofs.length) { const m = new T.Mesh(mergeGeometries(roofs), new T.MeshStandardMaterial({ vertexColors: true, roughness: .9, side: T.FrontSide })); m.receiveShadow = true; m.userData.keep = true; root.add(m); }
    // the plain parts: one mesh, each part's colour in its vertices (one draw call for all of them)
    const geos = []; for (const [c, list] of plainBits) for (const gq of list) { for (const a of Object.keys(gq.attributes)) if (a !== 'position' && a !== 'normal') gq.deleteAttribute(a); if (!gq.attributes.normal) gq.computeVertexNormals(); C.set(c); const n = gq.attributes.position.count, col = new Float32Array(n * 3); for (let j = 0; j < n; j++) col.set([C.r, C.g, C.b], j * 3); gq.setAttribute('color', new T.BufferAttribute(col, 3)); geos.push(gq); }
    if (geos.length) { const m = new T.Mesh(mergeGeometries(geos), std('#fff', { roughness: .7, vertexColors: true })); m.receiveShadow = true; m.userData.keep = true; root.add(m); }
    if (palms.length) {
      const trunk = new T.CylinderGeometry(.18, .3, 9, 5, 1, true); trunk.translate(0, 4.5, 0);
      // fronds that arch: up out of the top, then curving down at the tips (straight drooping ones looked dry)
      const leaves = []; for (let j = 0; j < 8; j++) {
        const up = j & 1 ? .75 : .55, a = new T.PlaneGeometry(2.4, .95), b = new T.PlaneGeometry(2.3, .8);
        a.translate(1.2, 0, 0); a.rotateZ(up); b.translate(1.15, 0, 0); b.rotateZ(-.5); b.translate(2.4 * Math.cos(up), 2.4 * Math.sin(up), 0);
        for (const l of [a, b]) { l.rotateY(j / 8 * 6.283); l.translate(0, 9, 0); leaves.push(l); }
      }
      const crown = mergeGeometries(leaves);
      k.inst(trunk, std('#8a6a48', { roughness: .9 }), palms.map(([x, y, z, sc, r]) => ({ p: [x, y - .2, z], s: [sc, sc, sc], r })), root);
      k.inst(crown, std('#3f8f3a', { roughness: .8 }), palms.map(([x, y, z, sc, r]) => ({ p: [x, y - .2, z], s: [sc, sc, sc], r })), root);
    }
  };
  return kit;
}
