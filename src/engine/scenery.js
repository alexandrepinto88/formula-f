// Scenery kit. Each track file lists what stands where; this module knows how to build each kind, cheaply.
// Long things (stands, buildings, woods) are cut into pieces that follow the bend of the road.
import * as T from 'three';
import { clamp, lerp } from '../util.js';
import { makeCrossover } from './crossover.js';
import { makeCityKit } from './city.js';
import { std, canvasTex } from './materials.js';
import { mesh } from './vehicle.js';
import { mergeStatic } from './batch.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const D = new T.Object3D(), C = new T.Color();
export function inst(geo, mat, list, parent) {
  const m = new T.InstancedMesh(geo, mat, list.length);
  list.forEach((o, i) => { D.position.set(...o.p); D.scale.set(...o.s); D.rotation.set(o.rx || 0, o.r || 0, o.rz || 0); D.updateMatrix(); m.setMatrixAt(i, D.matrix); if (o.c) m.setColorAt(i, C.set(o.c)); });
  m.computeBoundingSphere(); parent.add(m); return m;
}

export const inPoly = (poly, x, z) => { let k = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) k = !k; } return k; };

export function makeScenery(trk, M, rnd, night = false) {
  const { P, Tg, Nr, N, SS, TL, atS, ix, side, WD, gy, at, PIT, g, CAP } = trk;
  const root = new T.Group(), stands = [], footprints = [];
  // frame standing beside the track: local +x along the lap, +z away from the road, on the chosen side
  const beside = (s, q, off) => {
    const i = atS((s + TL) % TL), grp = new T.Group(), n = side[q].nsign, x = P[i].x + Nr[i].x * n * off, z = P[i].z + Nr[i].z * n * off;
    grp.position.set(x, gy(x, z), z); grp.rotation.y = Math.atan2(-Tg[i].z, Tg[i].x) + (q ? Math.PI : 0); root.add(grp); return grp;
  };
  const maxOver = (s, len, f) => { let m = -1e9; for (let d = -len / 2; d <= len / 2; d += 5) m = Math.max(m, f(atS((s + d + TL) % TL))); return m; };
  const outB = (s, q, len) => maxOver(s, len, i => side[q].B[i]) + 5;
  // pieces of at most `piece` metres along [s-len/2, s+len/2]
  const pieces = (s, len, piece) => { const n = Math.max(1, Math.ceil(len / piece)), l = len / n; return Array.from({ length: n }, (_, k) => ({ s: s - len / 2 + l * (k + .5), l })); };
  const foot = (s, len, q, o0, o1) => footprints.push({ s0: s - len / 2, s1: s + len / 2, q, o0, o1 });
  // a straight box beside a bend can reach the road, or another part of the track: check its whole footprint
  // (L long, D deep, starting at the road side) against every barrier on the track
  const fits = (s, q, off, L, D) => {
    const i = atS((s + TL) % TL), n = side[q].nsign, ax = Tg[i].x * (q ? -1 : 1), az = Tg[i].z * (q ? -1 : 1), ox = Nr[i].x * n, oz = Nr[i].z * n, cx = P[i].x + ox * off, cz = P[i].z + oz * off;
    for (let u = -1; u <= 1; u += .25) for (const w of [0, .5, 1]) {
      const x = cx + ax * u * L / 2 + ox * w * D, z = cz + az * u * L / 2 + oz * w * D, a = at(x, z);
      if (a.d < CAP - 1 && a.d < side[a.side].B[a.k] + 1.5) return false;
    }
    return true;
  };
  const placed = []; // what had to be moved or left out, for the checks
  // posts a car cannot drive through (gantries, bridge ends, screens): circles on the ground, x, z, radius
  const solids = [], solid = (grp, x, z, r) => { grp.updateMatrixWorld(true); const p = grp.localToWorld(new T.Vector3(x, 0, z)); solids.push([p.x, p.z, r]); };
  // what stands where, as boxes on the ground (corner frame: x, z of the road-side middle, along ax az, out ox oz, half length, depth)
  const boxes = [], boxAt = (s, q, off, L, D, what) => { const i = atS((s + TL) % TL), n = side[q].nsign; return { what, s: Math.round(s), q, x: P[i].x + Nr[i].x * n * off, z: P[i].z + Nr[i].z * n * off, ax: Tg[i].x, az: Tg[i].z, ox: Nr[i].x * n, oz: Nr[i].z * n, h: L / 2, D }; };
  const inBox = (b, x, z, m) => { const dx = x - b.x, dz = z - b.z, v = dx * b.ox + dz * b.oz; return Math.abs(dx * b.ax + dz * b.az) < b.h + m && v > -m && v < b.D + m; };
  // how much of a box already stands on boxes of the same kind (in the crook of a tight bend neighbours run into each other)
  const covered = b => { let n = 0; for (let u = -10; u <= 10; u++) for (let v = 0; v <= 5; v++) { const x = b.x + b.ax * b.h * u / 10 + b.ox * b.D * v / 5, z = b.z + b.az * b.h * u / 10 + b.oz * b.D * v / 5; if (boxes.some(o => o !== b && o.what === b.what && inBox(o, x, z, -.5))) n++; } return n / 126; };
  const clearOff = (s, q, off, L, D, what) => { for (let k = 0; k <= 12; k++) if (fits(s, q, off + 3 * k, L, D)) { if (k) placed.push([what, Math.round(s), q, 'moved', 3 * k]); boxes.push(boxAt(s, q, off + 3 * k, L, D, what)); return off + 3 * k; } placed.push([what, Math.round(s), q, 'dropped']); return null; };

  // crowd painted on a strip: cheap, and it bobs when the car is near
  const crowdTex = canvasTex(512, 64, c => {
    const cs = ['#e01525', '#e01525', '#ffd21a', '#1747d1', '#ffffff', '#19a35b', '#ff7a1a', '#e01525'], sk = ['#f1c7a3', '#c98d62', '#8a5a3a', '#e6b088'];
    for (let i = 0; i < 26; i++) { const x = i * 19.7 + rnd() * 6; if (rnd() < .12) continue; c.fillStyle = cs[rnd() * cs.length | 0]; c.fillRect(x, 30, 13, 34); c.fillStyle = sk[rnd() * 4 | 0]; c.beginPath(); c.arc(x + 6.5, 22, 6.5, 0, 7); c.fill(); }
  });
  crowdTex.wrapS = T.RepeatWrapping;
  const crowdM = new T.MeshStandardMaterial({ map: crowdTex, alphaTest: .5, side: T.DoubleSide, roughness: .9 });
  // the crowd jumps when the car is near; done on the graphics card so all stands can be one merged mesh
  const cheer = { uCar: { value: new T.Vector2(0, 0) }, uT: { value: 0 } };
  crowdM.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, cheer);
    sh.vertexShader = 'uniform vec2 uCar;uniform float uT;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec4 cw = modelMatrix * vec4(transformed, 1.); float cn = pow(clamp(1.12 - distance(cw.xz, uCar) / 170., 0., 1.), 1.4);
      transformed.y += cn > 0. ? abs(sin(uT * 7.)) * (.06 + .3 * cn) : 0.;`);
  };
  const tierM = [std('#eef1f4', { roughness: .8 }), std('#d6dbe2', { roughness: .8 })], box1 = new T.BoxGeometry(1, 1, 1);
  const bankM = [std('#5f9440', { roughness: 1 }), std('#568a3a', { roughness: 1 })];

  function stand(o) {
    const q = o.side, rows = clamp(Math.round((o.depth || 12) / 1.5), 4, 14), len = o.len || 74;
    // shorter pieces where the road bends hard, so the stand follows the bend instead of cutting across it
    const bend = maxOver(o.s, len + 40, i => Math.abs(trk.curv[i])), piece = clamp(Math.sqrt(8 / Math.max(bend, 1e-4)), 12, 40);
    for (const p of pieces(o.s, len, o.auto ? 1e9 : piece)) {
      const L = p.l - (o.auto ? 2 : 1.5), off = clearOff(p.s, q, o.auto ? outB(p.s, q, p.l + 2) : Math.max(maxOver(p.s, p.l, i => WD[q][i]) + (o.edge ?? 15), outB(p.s, q, p.l) - 1), L + 2, rows * 1.5 + 1.5, 'stand');
      if (off === null) continue;
      if (covered(boxes.at(-1)) > .28) { boxes.pop(); placed.push(['stand', Math.round(p.s), q, 'dropped, stood in another']); continue; }
      const grp = beside(p.s, q, off);
      stands.push(grp.position); foot(p.s, p.l, q, off - 4, off + rows * 1.5 + 6);
      for (let r = 0; r < rows; r++) { const t = mesh(box1, (o.grass ? bankM : tierM)[r & 1], [0, -2.5 + r * .45, 1 + r * 1.5], grp, false); t.scale.set(L, 7 + r * .9, 1.5); } // grass: a bank of fans on a slope
      const crowd = new T.Group(); grp.add(crowd);
      for (let r = 0; r < rows; r++) {
        const pl = new T.PlaneGeometry(L - 1, 1.3), uv = pl.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, uv.getX(k) * (L - 1) / 10 + r * .37);
        const m = new T.Mesh(pl, crowdM); m.position.set(0, 1.62 + r * .9, 1 + r * 1.5 - .3); crowd.add(m);
      }
      const top = rows * .9 + 4.2;
      if (o.roof || o.auto) { mesh(new T.BoxGeometry(L + 2, .4, rows * 1.5 + 2), o.roof ? M.white : (stands.length % 4 ? M.red : M.white), [0, top, rows * .75 + .5], grp, false); for (let i = 0; i <= L / 12; i++) mesh(new T.CylinderGeometry(.18, .18, top + 4, 8), M.white, [-L / 2 + i * 12, top / 2 - 2, rows * 1.5 + .5], grp, false); }
    }
  }

  // version 1's pit building block: 73 m, garage doors, glass band, roof cones
  // The player's own garage (behind the box) has its doors open and an inside, so the camera can go in and still see
  // the car: the building's faces only show from outside, the inside walls only from inside.
  const door = PIT.back ? PIT.bay - 3.9 : PIT.bay + 3.9; // the garage doors' line (garages backing onto the track: between it and the box)
  const boxS = (PIT.in + PIT.box) % TL, bi = atS(boxS), boxW = new T.Vector3(P[bi].x + Nr[bi].x * PIT.sign * door, 0, P[bi].z + Nr[bi].z * PIT.sign * door);
  // one-sided on purpose (the kit's materials are two-sided by default): from inside the garage the building's walls
  // and the dark doorways disappear, and the inside walls only show from inside
  const one = { side: T.FrontSide }, darkM = std('#1c1d21', { roughness: 1, ...one }), roomM = std('#d9dce1', { roughness: .9, ...one }), floorM = std('#8d9198', { roughness: .8, ...one });
  const blockM = std('#f4f4f2', { roughness: .35, ...one }), glassBandM = std('#5d8fb5', { roughness: .15, metalness: .5, ...one });
  let opened = false;
  // D deep, H tall; back: the block stands on the track side of `off` with its doors facing away from the track
  function pitBlock(s, q, off, len = 73, { D = 14, H = 8, back = false } = {}) {
    const grp = beside(s, q, off); if (back) grp.rotation.y += Math.PI;
    const body = mesh(new T.BoxGeometry(len, H + 4, D), M.white, [0, H / 2 - 2, D / 2], grp, false);
    grp.updateMatrixWorld(true); const open = [];
    const n = Math.round(len / 8); for (let i = 0; i < n; i++) {
      const x = -len / 2 + 4 + i * 8, w = grp.localToWorld(new T.Vector3(x, 0, 0)).setY(0);
      if (q === PIT.q && !opened && w.distanceTo(boxW) < 12.5) { open.push(x); continue; }
      mesh(new T.BoxGeometry(6.4, 3.6, .3), M.rim, [x, 2, -.1], grp, false);
    }
    const glass = mesh(new T.PlaneGeometry(len, 2), glassBandM, [0, 6, -.26], grp, false); glass.rotation.y = Math.PI; // faces the lane
    if (open.length) {
      opened = true; body.material = blockM; const a = Math.min(...open) - 3.6, b = Math.max(...open) + 3.6, W = b - a, c = (a + b) / 2, face = (g, m, p, ry, rx = 0) => { const o = mesh(g, m, p, grp, false); o.rotation.set(rx, ry, 0); };
      for (const x of open) { face(new T.PlaneGeometry(6.4, 3.6), darkM, [x, 2, -.05], Math.PI); mesh(new T.BoxGeometry(6.4, .45, .35), M.rim, [x, 4.05, -.12], grp, false); } // the dark way in, the door rolled up
      face(new T.PlaneGeometry(W, H + 4), roomM, [c, H / 2 - 2, D - .2], Math.PI); // back wall
      for (const [x, ry] of [[a + .2, Math.PI / 2], [b - .2, -Math.PI / 2]]) face(new T.PlaneGeometry(D - .4, 5.6), roomM, [x, 2.6, D / 2], ry); // side walls
      face(new T.PlaneGeometry(W, D - .4), roomM, [c, 5.3, D / 2], 0, Math.PI / 2); // ceiling
      face(new T.PlaneGeometry(W, D - .4), floorM, [c, .03, D / 2], 0, -Math.PI / 2); // floor
    }
    return grp;
  }

  function banner(o) { // gantry over the timing line with the track name
    const grp = beside(o.s, 0, 0), w = maxOver(o.s, 4, i => Math.max(WD[0][i], WD[1][i])) * 2 + 9;
    for (const s of [-1, 1]) { mesh(new T.BoxGeometry(.6, 9, .6), M.white, [0, 3.5, s * w / 2], grp); solid(grp, 0, s * w / 2, .4); }
    const b = canvasTex(1024, 80, c => { c.fillStyle = '#d90d1e'; c.fillRect(0, 0, 1024, 80); for (const X of [0, 904]) for (let y = 0; y < 4; y++) for (let x = 0; x < 6; x++) { c.fillStyle = (x + y) & 1 ? '#111' : '#fff'; c.fillRect(X + x * 20, y * 20, 20, 20); } c.fillStyle = '#fff'; c.font = 'italic 900 60px "Arial Black",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.text, 512, 44); });
    for (const s of [-1, 1]) { const p = mesh(new T.PlaneGeometry(w + .1, 2), new T.MeshStandardMaterial({ map: b, roughness: .7 }), [s * .32, 7.2, 0], grp); p.rotation.y = s * Math.PI / 2; }
    mesh(new T.BoxGeometry(.6, 2, w + .1), M.red, [0, 7.2, 0], grp);
  }

  function lights(o) { // start gantry: posts, beam, five pairs of red lights (off until a race)
    const grp = beside(o.s, 0, 0), w = maxOver(o.s, 4, i => Math.max(WD[0][i], WD[1][i])) * 2 + 7, dark = std('#2a0507', { emissive: '#ff1626', emissiveIntensity: 0 });
    for (const s of [-1, 1]) { mesh(new T.BoxGeometry(.5, 8, .5), M.carbon, [0, 3, s * w / 2], grp); solid(grp, 0, s * w / 2, .35); }
    mesh(new T.BoxGeometry(.5, .6, w), M.carbon, [0, 6.6, 0], grp);
    const lamps = [];
    for (let i = 0; i < 5; i++) { const z = (i - 2) * 1.1; mesh(new T.BoxGeometry(.4, 1.6, .9), M.black, [0, 6, z], grp); for (const y of [6.3, 5.8]) { const m = dark.clone(); lamps.push(m); const b = mesh(new T.SphereGeometry(.2, 12, 8), m, [-.25, y, z], grp, false); } }
    root.userData.startLights = lamps;
  }

  function footbridge(o) {
    const grp = beside(o.s, 0, 0), w = (o.span || 16) + 2, t = canvasTex(512, 64, c => { c.fillStyle = '#f4f4f2'; c.fillRect(0, 0, 512, 64); c.fillStyle = '#d90d1e'; c.fillRect(0, 0, 512, 12); c.fillRect(0, 52, 512, 12); c.fillStyle = '#15171c'; c.font = 'italic 900 34px "Arial Black",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(g.banner || g.name.toUpperCase(), 256, 33); });
    for (const s of [-1, 1]) { mesh(new T.BoxGeometry(1.2, 8, 1.2), M.white, [0, 3.5, s * w / 2], grp); solid(grp, 0, s * w / 2, .75); }
    mesh(new T.BoxGeometry(2.4, 1.6, w + 1.2), M.white, [0, 7.3, 0], grp);
    for (const s of [-1, 1]) { const p = mesh(new T.PlaneGeometry(w, 1.5), new T.MeshStandardMaterial({ map: t, roughness: .7 }), [s * 1.25, 7.3, 0], grp, false); p.rotation.y = s * Math.PI / 2; }
  }

  const concrete = std('#b9b4aa', { roughness: .95 }), grassM = std('#5e8f3c', { roughness: 1 });
  const glassM = std('#7fa8c4', { roughness: .1, metalness: .6 }), windowM = std('#3d4f60', { roughness: .2, metalness: .4 });
  // A green embankment that fills the space under a tilted slab without ever showing above it: its top follows the
  // slab's underside 8 cm lower and stops just short of the slab's edges (a box under the slab poked out in front of
  // it, and the line where the two met shimmered). len: along local x; cy, th, dp: the slab's centre height, thickness
  // and depth; tilt: its rotation about x; g0: how far below the ground the embankment starts.
  function underSlab(len, cy, th, dp, tilt, g0, pos, parent) {
    const c = Math.cos(tilt), sn = Math.sin(tilt), at = u => [-th / 2 * sn + u * c, cy - th / 2 * c - u * sn - .08];
    let [z1, y1] = at(-dp / 2 + .15), [z2, y2] = at(dp / 2 - .15); if (z1 > z2) [z1, y1, z2, y2] = [z2, y2, z1, y1];
    const cut = () => z1 + (z2 - z1) * (g0 - y1) / (y2 - y1), pts = y1 > g0 && y2 > g0 ? [[z1, g0], [z2, g0], [z2, y2], [z1, y1]]
      : y2 > g0 ? [[cut(), g0], [z2, g0], [z2, y2]] : y1 > g0 ? [[z1, g0], [cut(), g0], [z1, y1]] : null;
    if (!pts) return null;
    const g = new T.ExtrudeGeometry(new T.Shape(pts.map(q => new T.Vector2(...q))), { depth: len, bevelEnabled: false });
    g.translate(0, 0, -len / 2); g.rotateY(-Math.PI / 2); // shape x -> local z, extruded along local x
    return mesh(g, grassM, pos, parent, false);
  }
  function bridge(o) { // the old banked oval crossing over the road, with its banking running off on both sides
    const i = atS(o.s), y0 = gy(P[i].x, P[i].z), grp = beside(o.s, 0, 0), span = o.span || 40, deck = o.deck || 14, h = o.h || 6.5;
    grp.position.y = y0;
    mesh(new T.BoxGeometry(deck, 1.4, span), concrete, [0, h + .7, 0], grp);
    for (const s of [-1, 1]) {
      const z = s * (maxOver(o.s, deck, k => WD[s > 0 ? 0 : 1][k]) + 2.5);
      mesh(new T.BoxGeometry(deck, h + 2, 2), concrete, [0, h / 2 - 1, z], grp); for (let x = -deck / 2 + 1; x <= deck / 2 - 1 + 1e-6; x += (deck - 2) / 8) solid(grp, x, z, 1.1); // the bridge's end walls
      // banking: a tilted strip carrying on from each end of the bridge, curving gently, on an embankment
      let x = 0, zz = s * span / 2, a = s * Math.PI / 2; const seg = 12;
      for (let k = 0; k < 14; k++) {
        a -= s * .035; const nx = x + Math.cos(a) * seg * .5, nz = zz + Math.sin(a) * seg * .5;
        const odd = (k & 1) * .12; // as for the banking beside the road: overlapping neighbours never share a plane
        const sl = mesh(new T.BoxGeometry(seg + .6, .8 + odd, deck + odd * 3), concrete, [nx, h + .3 + odd * .3, nz], grp, false); sl.rotation.set(0, -a, 0); sl.rotateX(s * .5);
        const em = underSlab(seg + .6, h + .3 + odd * .3, .8 + odd, deck + odd * 3, s * .5, -1.1, [nx, 0, nz], grp); if (em) em.rotation.y = -a;
        x = nx + Math.cos(a) * seg * .5; zz = nz + Math.sin(a) * seg * .5;
      }
      mesh(new T.BoxGeometry(deck, .9, .3), M.metal, [0, h + 1.9, s * (span / 2 - .3)], grp, false);
    }
    foot(o.s, 60, 0, 0, 200); foot(o.s, 60, 1, 0, 200);
  }

  function banking(o) { // stretch of the old oval seen beside the road: a tilted concrete strip on an embankment
    let k = 0;
    for (const p of pieces(o.s, o.len || 150, 20)) {
      let off = maxOver(p.s, p.l, i => WD[o.side][i]) + (o.edge || 10) + (o.depth || 14) / 2;
      off = clearOff(p.s, o.side, off - (o.depth || 14) / 2, p.l, (o.depth || 14) * 1.1, 'banking'); if (off === null) continue; off += (o.depth || 14) / 2;
      const grp = beside(p.s, o.side, off), hh = o.h || 6;
      // neighbouring pieces overlap by half a metre; every other one is a little thicker and wider, so where they overlap
      // their faces are never in the same plane (that made the joins flicker)
      const odd = (k++ & 1) * .12, dp = (o.depth || 14) + odd * 3;
      const sl = mesh(new T.BoxGeometry(p.l + .5, .8 + odd, dp), concrete, [0, hh * .55 + odd * .3, 0], grp, false); sl.rotation.x = -.5;
      underSlab(p.l + .5, hh * .55 + odd * .3, .8 + odd, dp, -.5, -.6, [0, 0, 0], grp);
      foot(p.s, p.l, o.side, off - 9, off + 9);
    }
  }

  // ---------- trees: chunks of instanced trunks and crowns, so whole chunks drop out of view
  const trees = [], spruces = [], blockers = []; // blockers: circles trees keep out of (park buildings, the wheel)
  const within = (s, a, b) => { a = (a % TL + TL) % TL; b = (b % TL + TL) % TL; return a <= b ? s >= a && s <= b : s >= a || s <= b; };
  const okTree = (x, z, clear) => {
    const a = at(x, z); if (a.d < side[a.side].B[a.k] + clear) return false;
    for (const f of footprints) if (a.side === f.q && within(a.s, f.s0, f.s1) && a.d >= f.o0 - 3 && a.d <= f.o1 + 3) return false;
    for (const w of g.water || []) if (w.poly ? inPoly(w.poly, x, z) : Math.hypot((x - w.x) / w.a, (z - w.z) / w.b) < 1.25) return false;
    for (const [bx, bz, r] of blockers) if ((x - bx) ** 2 + (z - bz) ** 2 < r * r) return false;
    return true;
  };
  function woods(o) {
    const qs = o.side === 'both' ? [0, 1] : [o.side], len = o.len || 300, depth = o.depth || 40, n = Math.round(len * depth / (o.dense ? 120 : 170));
    for (const q of qs) for (let k = 0; k < n; k++) {
      const s = o.s + (rnd() - .5) * len, i = atS((s + TL) % TL), off = WD[q][i] + (o.edge || 15) + rnd() * depth;
      const x = P[i].x + Nr[i].x * side[q].nsign * off + (rnd() - .5) * 4, z = P[i].z + Nr[i].z * side[q].nsign * off + (rnd() - .5) * 4;
      if (okTree(x, z, 6)) (o.kind === 'spruce' && rnd() < .8 ? spruces : trees).push([x, gy(x, z) - .2, z, (o.h || 18) / 14 * (.75 + rnd() * .5)]);
    }
  }
  function scatter(o) {
    const xs = P.map(p => p.x), zs = P.map(p => p.z);
    const box = o.box || [Math.min(...xs) - 60, Math.max(...xs) + 60, Math.min(...zs) - 60, Math.max(...zs) + 60];
    let guard = 0, n = 0;
    while (n < o.n && guard++ < o.n * 20) {
      const x = box[0] + rnd() * (box[1] - box[0]), z = box[2] + rnd() * (box[3] - box[2]);
      let b = 1e9, k = 0; for (let i = 0; i < N; i += 2) { const d = (P[i].x - x) ** 2 + (P[i].z - z) ** 2; if (d < b) { b = d; k = i; } }
      b = Math.sqrt(b); const s = k * SS;
      if (b < (o.clearRoad || 17)) continue;
      if (o.clearSpots && o.clearSpots.some(([a, c, r]) => within(s, a, c) && b < r)) continue;
      if (!okTree(x, z, 7)) continue;
      trees.push([x, gy(x, z) - .2, z, .9 + rnd() * 1.1]); n++;
    }
  }

  function horizon(h) { // hills.arc: only that stretch of the circle has land (Monaco: the sea is on the other side)
    const xs = P.map(p => p.x), zs = P.map(p => p.z), mid = h.mid || [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2];
    const leaf = new T.IcosahedronGeometry(1, 1);
    if (h.hills) inst(new T.SphereGeometry(1, 24, 12), std('#fff', { roughness: 1 }), [...Array(h.hills.n)].map((_, i) => { const a = h.hills.arc ? lerp(...h.hills.arc, i / (h.hills.n - 1)) : i / h.hills.n * 6.283, r = h.hills.r + rnd() * 150; return { p: [mid[0] + Math.cos(a) * r, -10, mid[1] + Math.sin(a) * r], s: [260 + rnd() * 90, h.hills.h[0] + rnd() * (h.hills.h[1] - h.hills.h[0]), 200], r: -a, c: i & 1 ? '#5fa653' : '#72b55c' }; }), root);
    if (h.city) inst(new T.BoxGeometry(1, 1, 1), std('#fff', { roughness: .8 }), [...Array(h.city.n)].map(() => { const a = h.hills?.arc ? lerp(...h.hills.arc, rnd()) : rnd() * 6.283, r = h.city.r + rnd() * h.city.w, x = mid[0] + Math.cos(a) * r, z = mid[1] + Math.sin(a) * r, hh = (24 + rnd() * rnd() * h.city.h) * (.45 + .55 * Math.abs(Math.sin(a * 2.3))); return { p: [x, 8 + hh / 2, z], s: [14 + rnd() * 16, hh + 30, 14 + rnd() * 16], r: rnd() * 3, c: ['#e9e4da', '#d8dde3', '#c9d3de', '#f3efe6', '#d9c7b4', '#b9c6d2'][rnd() * 6 | 0] }; }), root);
    if (h.clouds) inst(leaf, new T.MeshBasicMaterial({ color: '#fff', fog: false }), [...Array(h.clouds)].flatMap((_, i) => { const a = i / h.clouds * 6.283 + .2, r = (h.hills?.r || 1450) * .9, x = mid[0] + Math.cos(a) * r, z = mid[1] + Math.sin(a) * r, y = 380 + rnd() * 200; return [0, 1, 2, 3].map(k => ({ p: [x + (k - 1.5) * 62 * Math.sin(a), y + (k % 2) * 15, z - (k - 1.5) * 62 * Math.cos(a)], s: [52, 24 + (k % 3) * 8, 52] })); }), root);
  }

  // a plain building beside the track: look 'hotel' (dark pitched roof), 'glass' (glazed all round) or 'low' (flat roof)
  function block(o) {
    const q = o.side, L = o.len || 30, D = o.depth || 15, H = o.h || 10;
    const off = clearOff(o.s, q, maxOver(o.s, L, i => WD[q][i]) + (o.edge ?? 20), L, D, 'block'); if (off === null) return;
    const grp = beside(o.s, q, off); foot(o.s, L, q, off - 2, off + D + 2);
    const body = o.look === 'glass' ? glassM : o.look === 'hotel' ? std('#e8e1d3', { roughness: .9 }) : M.white;
    mesh(new T.BoxGeometry(L, H, D), body, [0, H / 2 - .5, D / 2], grp, false);
    if (o.look === 'glass') for (let y = 3; y < H - 1; y += 3.5) mesh(new T.BoxGeometry(L + .2, .35, D + .2), M.white, [0, y, D / 2], grp, false); // floor lines
    else for (let y = 2.5; y < H - 1.5; y += 3.2) mesh(new T.BoxGeometry(L + .1, 1.1, D + .1), windowM, [0, y, D / 2], grp, false); // window bands
    if (o.look === 'hotel') { // pitched roof: a triangle across the depth, run along the length
      const rg = new T.ExtrudeGeometry(new T.Shape([[-D / 2 - .4, 0], [D / 2 + .4, 0], [0, D * .32]].map(q => new T.Vector2(...q))), { depth: L + .4, bevelEnabled: false });
      rg.translate(0, 0, -(L + .4) / 2); rg.rotateY(-Math.PI / 2); mesh(rg, std('#4a4e57', { roughness: .8 }), [0, H - .5, D / 2], grp, false);
    }
  }
  // giant screen on two posts, turned to the stand across the track
  const screenT = canvasTex(256, 144, c => {
    const gr = c.createLinearGradient(0, 0, 0, 144); gr.addColorStop(0, '#7cc4f0'); gr.addColorStop(.55, '#cfe8f7'); gr.addColorStop(.56, '#4e8f3a'); gr.addColorStop(1, '#3b7a2c'); c.fillStyle = gr; c.fillRect(0, 0, 256, 144);
    c.fillStyle = '#5b5e66'; c.beginPath(); c.moveTo(0, 144); c.lineTo(110, 82); c.lineTo(150, 82); c.lineTo(256, 144); c.fill();
    c.fillStyle = '#d90d1e'; c.fillRect(112, 104, 34, 12); c.fillStyle = '#111'; for (const x of [114, 140]) c.fillRect(x, 112, 8, 7);
  });
  function screen(o) {
    const q = o.side, off = maxOver(o.s, 12, i => WD[q][i]) + (o.edge ?? 14), grp = beside(o.s, q, off), W = o.len || 10, H = W * .56;
    for (const z of [-W / 2 + .6, W / 2 - .6]) { mesh(new T.BoxGeometry(.5, 7, .5), M.carbon, [z, 3.5, .4], grp); solid(grp, z, .4, .35); } // posts (local x runs along the track)
    mesh(new T.BoxGeometry(W + .6, H + .6, .5), M.carbon, [0, 7 + H / 2, .4], grp);
    const f = mesh(new T.PlaneGeometry(W, H), new T.MeshBasicMaterial({ map: screenT }), [0, 7 + H / 2, .1], grp, false); f.rotation.y = Math.PI; // faces the road
  }
  // the Eau Rouge: a narrow rusty stream crossing under the road at the bottom of the dip, seen on both sides
  function stream(o) {
    const i = atS(o.s), wM = std('#5a3a2a', { roughness: .06, metalness: .55 }); // dark, shiny, a rusty tint
    for (const q of [0, 1]) {
      const a = WD[q][i] + 1.5, b = a + (o.len || 60) / 2, W = Math.min(o.width || 3, 3), n = side[q].nsign, geo = new T.PlaneGeometry(b - a, W, 20, 1), v = geo.attributes.position; geo.rotateX(-Math.PI / 2);
      for (let k = 0; k < v.count; k++) { const f = a + v.getX(k) + (b - a) / 2, g2 = v.getZ(k), x = P[i].x + Nr[i].x * n * f + Tg[i].x * g2 * -n, z = P[i].z + Nr[i].z * n * f + Tg[i].z * g2 * -n; v.setXYZ(k, x, gy(x, z) + .07, z); } // it lies on the ground, whatever its slope
      geo.computeVertexNormals(); mesh(geo, wM, null, root, false);
    }
  }

  // Ferris wheel: two white rims on spokes, an A-frame each side, cabins in bright colours that stay level while the
  // wheel turns slowly (tick). o.off: metres from the centre line to its middle; o.d: wheel across; o.h: top height.
  const wheels = [];
  function wheel(o) {
    const q = o.side, R = (o.d || 46) / 2, Hc = (o.h || 50) - R - 1.6, grp = beside(o.s, q, o.off || 80);
    grp.rotation.y += o.yaw ?? (q ? -.8 : .8); /* about 45 degrees: round from the last corner, still wide from the straight */ blockers.push([grp.position.x, grp.position.z, R + 6]);
    const wM = std('#f3f4f6', { roughness: .45, metalness: .2 }), G = [];
    const bar = (a, b, r) => { const d = new T.Vector3().subVectors(b, a), g = new T.CylinderGeometry(r, r, d.length(), 6, 1, true); g.translate(0, d.length() / 2, 0); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())); g.translate(a.x, a.y, a.z); return g; };
    for (const z of [-2.4, 2.4]) { // legs: an A each side of the hub, standing on the ground
      for (const x of [-R * .5, R * .5]) G.push(bar(new T.Vector3(x, -1, z * 2.6), new T.Vector3(0, Hc, z), .55));
      G.push(bar(new T.Vector3(-R * .3, Hc * .38, z * 1.98), new T.Vector3(R * .3, Hc * .38, z * 1.98), .3));
    }
    mesh(mergeGeometries(G.map(g => g.toNonIndexed())), wM, [0, 0, 0], grp);
    // the turning part, kept out of the static merge
    const rot = new T.Group(); rot.position.set(0, Hc, 0); rot.userData.keep = true; grp.add(rot);
    const W = [], NS = 32;
    for (const z of [-1.8, 1.8]) { const t = new T.TorusGeometry(R, .32, 6, 96); t.translate(0, 0, z); W.push(t.toNonIndexed()); const t2 = new T.TorusGeometry(R * .93, .16, 5, 96); t2.translate(0, 0, z); W.push(t2.toNonIndexed()); }
    for (let k = 0; k < NS; k++) { const a = k / NS * 6.283, c = Math.cos(a), sn = Math.sin(a);
      for (const z of [-1.8, 1.8]) W.push(bar(new T.Vector3(0, 0, z * .5), new T.Vector3(c * R, sn * R, z), .09).toNonIndexed());
      W.push(bar(new T.Vector3(c * R, sn * R, -1.8), new T.Vector3(c * R, sn * R, 1.8), .12).toNonIndexed());
    }
    const hub = new T.CylinderGeometry(1.3, 1.3, 5.2, 12); hub.rotateX(Math.PI / 2); W.push(hub.toNonIndexed());
    mesh(mergeGeometries(W), wM, [0, 0, 0], rot);
    const cabG = new T.CylinderGeometry(1.15, 1.25, 2.3, 8); cabG.translate(0, -1.45, 0);
    const cols = ['#e8343c', '#ffc400', '#1e7be6', '#22b35b', '#ff7a1a', '#c23fd6', '#f2f2f2', '#14b8c9'];
    const cabs = inst(cabG, std('#fff', { roughness: .5 }), [...Array(NS)].map((_, k) => ({ p: [0, 0, 0], s: [1, 1, 1], c: cols[k % cols.length] })), grp);
    cabs.userData.keep = true; cabs.castShadow = true; cabs.frustumCulled = false;
    wheels.push({ rot, cabs, R, Hc, NS, a: 0 });
    // a light on top
    mesh(new T.SphereGeometry(.7, 10, 8), std('#ff2a2a', { emissive: '#ff1010', emissiveIntensity: 1.5 }), [0, Hc + R + .6, 0], grp, false); // stays on top while the wheel turns
  }
  const D2 = new T.Object3D();
  const tick = t => { for (const w of wheels) { const a = t * .02; w.rot.rotation.z = a; for (let k = 0; k < w.NS; k++) { const b = a + k / w.NS * 6.283; D2.position.set(Math.cos(b) * w.R, w.Hc + Math.sin(b) * w.R, 0); D2.updateMatrix(); w.cabs.setMatrixAt(k, D2.matrix); } w.cabs.instanceMatrix.needsUpdate = true; } };
  // amusement park around the wheel: low pavilions with bright roofs, a small coaster with one loop, flags
  function park(o) {
    const q = o.side, L = o.len || 200, D = o.depth || 100, i = atS((o.s + TL) % TL), n = side[q].nsign;
    const cx = P[i].x + Nr[i].x * n * o.off, cz = P[i].z + Nr[i].z * n * o.off, ax = Tg[i].x, az = Tg[i].z, ox = Nr[i].x * n, oz = Nr[i].z * n;
    const wh = list.find(w => w.type === 'wheel'), wp = wh && (() => { const j = atS(wh.s), m = side[wh.side].nsign; return [P[j].x + Nr[j].x * m * wh.off, P[j].z + Nr[j].z * m * wh.off]; })();
    const okAt = (x, z, r) => { const a = at(x, z); if (a.d < side[a.side].B[a.k] + r + 6) return false; return !wp || Math.hypot(x - wp[0], z - wp[1]) > 30 + r; };
    const roofs = ['#e8343c', '#1e7be6', '#ffc400', '#22b35b', '#ff7a1a', '#c23fd6'], wallM = std('#f1ede4', { roughness: .9 });
    let made = 0;
    for (let k = 0; k < 90 && made < 14; k++) {
      const u = (rnd() - .5) * L * .9, v = (rnd() - .5) * D * .9, x = cx + ax * u + ox * v, z = cz + az * u + oz * v, w = 10 + rnd() * 14, d = 8 + rnd() * 8, h = 4 + rnd() * 4;
      if (!okAt(x, z, Math.max(w, d) / 2)) continue; made++; blockers.push([x, z, Math.hypot(w, d) / 2 + 3]);
      const g = new T.Group(); g.position.set(x, gy(x, z), z); g.rotation.y = rnd() * 3; root.add(g);
      mesh(new T.BoxGeometry(w, h, d), wallM, [0, h / 2 - .3, 0], g, false);
      const rf = new T.ConeGeometry(Math.hypot(w, d) / 2 * 1.02, 2.6, 4, 1); rf.rotateY(Math.PI / 4); rf.scale(w / Math.hypot(w, d) * 1.414, 1, d / Math.hypot(w, d) * 1.414);
      mesh(rf, std(roofs[made % roofs.length], { roughness: .7 }), [0, h - .3 + 1.3, 0], g, false);
    }
    // coaster: a loop and a looping track on posts, somewhere clear
    for (let k = 0; k < 40; k++) {
      const u = (rnd() - .5) * L * .7, v = (rnd() - .5) * D * .6, x = cx + ax * u + ox * v, z = cz + az * u + oz * v;
      if (!okAt(x, z, 32)) continue; blockers.push([x, z, 32]);
      const g = new T.Group(), y0 = gy(x, z); g.position.set(x, y0, z); g.rotation.y = rnd() * 6; root.add(g);
      const pts = []; for (let j = 0; j < 24; j++) { const a = j / 24 * 6.283; pts.push(new T.Vector3(Math.cos(a) * 26, 4 + 3.5 * Math.sin(a * 3) + 2.5, Math.sin(a) * 13)); }
      const trackM = std('#1e7be6', { roughness: .4, metalness: .4 }), postM = std('#e9e9e6', { roughness: .6 });
      mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, true), 160, .45, 6, true), trackM, [0, 0, 0], g);
      const loop = new T.TorusGeometry(7, .45, 6, 40); mesh(loop, trackM, [0, 9, 13], g);
      const P2 = []; for (let j = 0; j < 24; j += 2) { const p = pts[j]; const c = new T.CylinderGeometry(.22, .22, p.y + .5, 5, 1, true); c.translate(p.x, (p.y + .5) / 2 - .5, p.z); P2.push(c); }
      for (const xx of [-4, 4]) { const c = new T.CylinderGeometry(.3, .3, 9, 5, 1, true); c.translate(xx, 4.5, 13); P2.push(c); }
      mesh(mergeGeometries(P2.map(c => c.toNonIndexed())), postM, [0, 0, 0], g);
      break;
    }
    // flags on poles along the park's road-side edge
    const flagM = cols => cols.map(c => std(c, { roughness: .8 }));
    const fM = flagM(['#e8343c', '#ffc400', '#1e7be6', '#22b35b', '#f2f2f2']);
    for (let k = 0; k < 14; k++) {
      const u = (k / 13 - .5) * L * .8, v = -D * .46, x = cx + ax * u + ox * v, z = cz + az * u + oz * v; if (!okAt(x, z, 1)) continue;
      const g = new T.Group(); g.position.set(x, gy(x, z), z); g.rotation.y = Math.atan2(-az, ax); root.add(g);
      mesh(new T.CylinderGeometry(.08, .1, 9, 5, 1, true), M.white, [0, 4.5, 0], g, false);
      mesh(new T.PlaneGeometry(2.2, 1.4), fM[k % fM.length], [1.15, 8.1, 0], g, false);
    }
  }

  // how much the ground climbs along a long building
  const rise = o => { const L = o.len || 73, a = atS((o.s - L / 2 + TL) % TL), b = atS((o.s + L / 2) % TL); return Math.abs(gy(P[a].x, P[a].z) - gy(P[b].x, P[b].z)); };
  // build in this order: things with footprints first, then trees around them
  const list = g.scenery || [];
  const CITY = ['facade', 'casino', 'square', 'sportscars', 'lawn', 'palms', 'chapel', 'yachts', 'pool', 'rock', 'tunnel', 'cityfill'];
  const city = list.some(o => CITY.includes(o.type)) ? makeCityKit({ trk, rnd, root, beside, clearOff, fits, foot, blockers, at, gy, trees, inPoly, inst, crowdM, okTree, night }) : null;
  for (const o of list) {
    if (o.type === 'stand') stand(o);
    else if (o.type === 'pitblock' && o.edge == null) pitBlock(o.s, o.side, o.off);
    else if (o.type === 'pitblock') for (const p of pieces(o.s, o.len || 73, rise(o) > 4 ? 25 : 75)) { /* on a slope in short level steps, so no door is buried */ const off = clearOff(p.s, o.side, maxOver(p.s, p.l, i => WD[o.side][i]) + o.edge, p.l, 15, 'pitblock'); if (off !== null) { pitBlock(p.s, o.side, off, p.l - .5); foot(p.s, p.l, o.side, off - 2, off + 16); } }
    else if (o.type === 'block') block(o);
    else if (o.type === 'screen') screen(o);
    else if (o.type === 'stream') stream(o);
    else if (o.type === 'pitbuilding') { const len = o.len || 300; for (const p of pieces(o.s, len, 75)) { pitBlock(p.s, PIT.q, door, p.l - .5, PIT.back ? { D: o.depth, H: o.h, back: true } : {}); foot(p.s, p.l, PIT.q, PIT.back ? PIT.wall : PIT.bay + 2, PIT.back ? PIT.off + PIT.half + 3 : PIT.bay + 40); } }
    else if (o.type === 'banner') banner(o);
    else if (o.type === 'lights') lights(o);
    else if (o.type === 'footbridge') footbridge(o);
    else if (o.type === 'bridge') bridge(o);
    else if (o.type === 'banking') banking(o);
    else if (o.type === 'wheel') wheel(o);
    else if (o.type === 'park') park(o);
    else if (city && CITY.includes(o.type)) city[o.type](o);
  }
  if (city) { city.quay(); city.finish(); }
  for (const o of list) { if (o.type === 'woods') woods(o); else if (o.type === 'scatterTrees') scatter(o); }
  if (g.horizon) horizon(g.horizon);
  if (g.cross) root.add(makeCrossover(trk));
  // no tree grows out of a stand or a building. They are marked, not taken out of the lists: every random draw stays the same, so nothing else moves
  for (const t of [...trees, ...spruces]) if (boxes.some(b => inBox(b, t[0], t[2], 2.5))) t[4] = true;
  const up = l => (_, i) => !l[i][4];
  if (trees.length) {
    const cells = new Map(), CS = 800;
    for (const t of trees) { const k = Math.floor(t[0] / CS) + ',' + Math.floor(t[2] / CS); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
    const trunkG = new T.CylinderGeometry(.3, .42, 3, 5, 1, true), crownG = new T.DodecahedronGeometry(1, 0), trunkM = std('#7a5230'), crownM = std('#fff', { roughness: 1, flatShading: true });
    const greens = ['#2f8f3a', '#3ba344', '#4f9a37', '#2a7d45', '#356f2c'];
    for (const list of cells.values()) {
      inst(trunkG, trunkM, list.map(([x, y, z, k]) => ({ p: [x, y + 1.5 * k, z], s: [k, k, k] })).filter(up(list)), root);
      inst(crownG, crownM, list.map(([x, y, z, k], i) => ({ p: [x, y + 4.6 * k, z], s: [2.7 * k, 3.1 * k, 2.7 * k], r: rnd() * 3, c: greens[rnd() * 5 | 0] })).filter(up(list)), root);
    }
  }
  if (spruces.length) { // spruce: a dark cone on a short trunk (Ardennes forest)
    const cells = new Map(), CS = 800;
    for (const t of spruces) { const k = Math.floor(t[0] / CS) + ',' + Math.floor(t[2] / CS); if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
    const trunkG = new T.CylinderGeometry(.25, .35, 2.4, 5, 1, true), coneG = new T.ConeGeometry(1, 1, 7, 1, true), trunkM = std('#5a3d24'), coneM = std('#fff', { roughness: 1, flatShading: true });
    const darks = ['#1f4d2b', '#24563a', '#1b452c', '#2b5e33', '#1d5236'];
    for (const list of cells.values()) {
      inst(trunkG, trunkM, list.map(([x, y, z, k]) => ({ p: [x, y + 1.2 * k, z], s: [k, k, k] })).filter(up(list)), root);
      inst(coneG, coneM, list.map(([x, y, z, k]) => ({ p: [x, y + 7.2 * k, z], s: [2.6 * k, 11 * k, 2.6 * k], r: rnd() * 3, c: darks[rnd() * 5 | 0] })).filter(up(list)), root);
    }
  }
  root.userData.trees = trees.length + spruces.length;
  mergeStatic(root, { cell: 800 }); // big areas: fewer objects to draw beats finer culling on phones
  for (const o of [...root.children]) if (o.isGroup && !o.children.length) root.remove(o);
  root.userData.placed = placed; root.userData.boxes = boxes; root.userData.treeList = [...trees, ...spruces].filter(t => !t[4]);
  tick(0);
  return { root, stands, cheer, beside, solids, tick };
}

// Braking boards: 300, 250, 200, 150, 100 and 50 metres before every corner that needs a big stop,
// on the outside of the corner, facing the driver. Found from the autopilot's speed plan, so every track gets them.
export function makeBoards(trk, plan) {
  const { P, Tg, Nr, N, SS, ix, curv, side, WD, gy } = trk, root = new T.Group(), DIST = [300, 250, 200, 150, 100, 50];
  const STREET = trk.g?.boards === 'street' && trk.g.corners?.length, corners = trk.g?.corners || []; // [name, from, to, dir, number]
  const W = 256, H = 176, atlas = canvasTex(W * DIST.length, H, c => {
    DIST.forEach((d, k) => { const x = k * W; c.fillStyle = '#15171c'; c.fillRect(x, 0, W, H); c.fillStyle = '#ffffff'; c.fillRect(x + 12, 12, W - 24, H - 24); c.fillStyle = '#15171c'; c.font = '900 118px "Arial Black",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(d, x + W / 2, H / 2 + 6, W - 40); });
  });
  const faceM = new T.MeshBasicMaterial({ map: atlas, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), backM = std('#2a2d33', { roughness: .8 });
  // corners: the point where braking ends (the plan reaches its low), after a fast approach
  const stops = [];
  for (let i = 0; i < N; i++) {
    const a = plan[ix(i - 1)], b = plan[i], c = plan[ix(i + 1)];
    if (!(b < a - .01 && b <= c)) continue;
    let top = 0; for (let j = 1; j <= 120; j++) top = Math.max(top, plan[ix(i - j)]);
    if ((top - b) * 3.6 < 70) continue;
    if (!STREET && stops.length && (i - stops.at(-1)) * SS < 350) continue;
    stops.push(i);
  }
  if (!STREET && stops.length > 1 && (stops[0] + N - stops.at(-1)) * SS < 350) stops.shift();
  const list = [], sets = []; // each board: base point on the ground, which way it faces (r), which number (n)
  const TL = N * SS, fwd = (a, b) => ((b - a) % TL + TL) % TL; // metres from lap position a forward to b
  for (const k0 of stops) {
    let k = k0; while (plan[ix(k - 1)] <= plan[k0] + 4 && k0 - k < 60) k--; // boards count down to where braking ends
    let dir = 0; for (let j = 0; j < 40 && Math.abs(dir) < .004; j++) dir = curv[ix(k + j)]; // the way the first bend turns
    const q = dir > 0 ? 0 : 1, sd = side[q]; // left turn: boards on the right
    let ref = k, room = 1e9;
    if (STREET) {
      // street circuit: count down to where the corner begins, and only along the road since the corner before it
      // (no 300 m board two bends back); the sequence always ends ...100, 50, and fewer than two boards means none
      const sk = k * SS, c = corners.filter(c2 => fwd(c2[1] - 60, sk) <= fwd(c2[1] - 60, c2[2])).sort((u, v) => fwd(u[1] - 60, sk) - fwd(v[1] - 60, sk)).at(-1); // the first corner of a chicane
      if (!c || sets.some(o => o.corner === c) || plan[k] * 3.6 > 160) continue; // a fast bend (the tunnel) gets none
      const prev = corners.filter(c2 => c2 !== c && fwd(c2[2], c[1]) < fwd(c[2], c[1])).sort((u, v) => fwd(u[2], c[1]) - fwd(v[2], c[1]))[0];
      ref = Math.round(c[1] / SS); room = prev ? fwd(prev[2], c[1]) - 5 : 1e9;
      const n0 = list.length; sets.push({ corner: c, ref: c[1], boards: [] });
      for (const d of [...DIST].reverse()) { // 50 first, then further back while there is room
        const i = ix(ref - Math.round(d / SS));
        if (d > room || trk.onDeck?.(i * SS)) break;
        if (trk.g.walls !== 'slide' && sd.B[i] - 1.3 < WD[q][i] + 1.8) break; // on a circuit with room, no board squeezed against a wall (Monza's bridge)
        sets.at(-1).boards.push(d);
      }
      if (sets.at(-1).boards.length < 2) { sets.at(-1).boards = []; continue; }
      for (const d of sets.at(-1).boards) {
        const i = ix(ref - Math.round(d / SS)), n = DIST.indexOf(d);
        let off = Math.min(WD[q][i] + 3, sd.B[i] - 1.3), r = Math.atan2(-Tg[i].x, -Tg[i].z), lift = 0;
        if (off < WD[q][i] + 1.8) {
          // no room in front of the barrier: its post on the rail's line (0.6 m past B; the tunnel wall is 0.9 m past),
          // the board lifted clear of the rail and turned towards the road just enough that its near edge stays 10 cm
          // outside the road (40 to 62 degrees; its far corner may go into the tunnel wall, out of sight)
          const th = Math.acos(clamp((sd.B[i] + .4 - WD[q][i]) / 1.15, Math.cos(62 * Math.PI / 180), Math.cos(40 * Math.PI / 180))), c = Math.cos(th), sn = Math.sin(th);
          off = sd.B[i] + .6 - .12 * sn; lift = .35;
          const ox = Nr[i].x * sd.nsign, oz = Nr[i].z * sd.nsign, fx = -Tg[i].x * c - ox * sn, fz = -Tg[i].z * c - oz * sn; r = Math.atan2(fx, fz);
        }
        const x = P[i].x + Nr[i].x * sd.nsign * off, z = P[i].z + Nr[i].z * sd.nsign * off;
        list.push({ x, y: gy(x, z) + lift, z, r, n, down: false, t: 0, axis: new T.Vector3(), s: Math.round(i * SS), q });
      }
      sets.at(-1).count = list.length - n0;
      continue;
    }
    for (const [n, d] of DIST.entries()) {
      const i = ix(k - Math.round(d / SS));
      if (plan[i] < plan[k] + 8 || Math.abs(curv[i]) > .006) continue; // still in the previous corner
      if (trk.onDeck?.(i * SS)) continue; // on a bridge's deck: no room between its walls
      let off = Math.min(WD[q][i] + 3, sd.B[i] - 1.3); if (off < WD[q][i] + 1.8) off = sd.B[i] + 1.6;
      const x = P[i].x + Nr[i].x * sd.nsign * off, z = P[i].z + Nr[i].z * sd.nsign * off;
      list.push({ x, y: gy(x, z), z, r: Math.atan2(-Tg[i].x, -Tg[i].z), n, down: false, t: 0, axis: new T.Vector3() });
    }
  }
  // Two instanced meshes, so the Monster Truck can knock boards over one by one at the cost of two draw calls.
  // Board frame: origin on the ground under the board, +z towards the cars coming. The post stops at the board's lower
  // edge and stands behind it, so nothing crosses the number; the face sits 2.5 cm in front of the backing board (and is
  // drawn as if closer still), so far away the two do not flicker.
  // (street boards stand 0.35 m higher: their post reaches down 0.3 m into the ground)
  const post = STREET ? new T.BoxGeometry(.14, 1.97, .14) : new T.BoxGeometry(.14, 1.32, .14); post.translate(0, STREET ? .335 : .66, -.12);
  const back = new T.BoxGeometry(2.3, 1.6, .06); back.translate(0, 2.1, -.035);
  const frame = mergeGeometries([post.toNonIndexed(), back.toNonIndexed()]);
  const face = new T.PlaneGeometry(2.3, 1.6); face.translate(0, 2.1, .02);
  face.setAttribute('aIdx', new T.InstancedBufferAttribute(new Float32Array(list.map(b => b.n)), 1));
  faceM.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aIdx;').replace('#include <uv_vertex>', `#include <uv_vertex>\n  vMapUv.x = (aIdx + vMapUv.x) / ${DIST.length}.;`); };
  const frames = new T.InstancedMesh(frame, backM, Math.max(1, list.length)), faces = new T.InstancedMesh(face, faceM, Math.max(1, list.length));
  frames.count = faces.count = list.length; root.add(frames, faces);
  const D = new T.Object3D(), qa = new T.Quaternion(), qr = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
  const put = (b, i, ang = 0) => { D.position.set(b.x, b.y, b.z); D.quaternion.copy(qa.setFromAxisAngle(b.axis, ang)).multiply(qr.setFromAxisAngle(Y, b.r)); D.updateMatrix(); frames.setMatrixAt(i, D.matrix); faces.setMatrixAt(i, D.matrix); };
  list.forEach((b, i) => put(b, i));
  for (const m of [frames, faces]) { m.computeBoundingSphere(); if (m.boundingSphere) m.boundingSphere.radius += 5; }
  root.userData.stops = stops.map(k => Math.round(k * SS)); // lowest planned speed of each corner
  root.userData.list = list; root.userData.sets = sets;
  // Monster Truck: a board it drives into falls over the way it is going and lies flat until the game ends (or reset()).
  root.knock = (dt, S, dm, hit) => {
    const fx = Math.cos(S.h), fz = -Math.sin(S.h); let dirty = false;
    list.forEach((b, i) => {
      if (!b.down && Math.abs(S.v) > 1) {
        const dx = b.x - S.x, dz = b.z - S.z, lx = dx * fx + dz * fz, lz = -dx * fz + dz * fx;
        if (Math.abs(lx) < dm.halfLength + .3 && Math.abs(lz) < dm.halfWidth + 1.2) { b.down = true; b.t = 0; const d = Math.sign(S.v); b.axis.set(fz * d, 0, -fx * d); /* up x forward */ hit(Math.abs(S.v)); }
      }
      if (b.down && b.t < 1.2) { // falls like a pole (faster and faster), then a little bounce on the ground
        b.t += dt; const T0 = .42, flat = Math.PI / 2 - .03, u = b.t - T0;
        put(b, i, u < 0 ? flat * (b.t / T0) ** 2 : flat - .06 * Math.abs(Math.sin(u * 18)) * Math.exp(-u * 7)); dirty = true;
      }
    });
    if (dirty) frames.instanceMatrix.needsUpdate = faces.instanceMatrix.needsUpdate = true;
  };
  root.reset = () => { list.forEach((b, i) => { b.down = false; b.t = 0; b.axis.set(0, 1, 0); put(b, i); }); frames.instanceMatrix.needsUpdate = faces.instanceMatrix.needsUpdate = true; };
  return root;
}
