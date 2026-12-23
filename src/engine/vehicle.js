// The player's F1 car, exactly as in version 1: body, wings, wheels, driver with steering wheel and waving arm.
// Car points to +X, right side is +Z, metres.
import * as T from 'three';
import { clamp, lerp, sstep } from '../util.js';
import { std, PAINTS } from './materials.js';
import { mergeStatic } from './batch.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
export const UP = V(0, 1, 0);
export const mesh = (g, m, p, parent, shadow = true) => { const o = new T.Mesh(g, m); if (p) o.position.set(...p); o.castShadow = shadow; o.receiveShadow = true; parent.add(o); return o; };

// smooth interpolation between sections, sorted by descending x
const hermite = (s, x, k) => {
  let i = 0; while (i < s.length - 2 && x < s[i + 1][0]) i++;
  const p = j => s[clamp(j, 0, s.length - 1)], a = p(i), b = p(i + 1), h = b[0] - a[0], t = clamp((x - a[0]) / h, 0, 1);
  const d = (u, v, w) => { const l = (v[k] - u[k]) / ((v[0] - u[0]) || 1e9), r = (w[k] - v[k]) / ((w[0] - v[0]) || 1e9); return l * r > 0 ? 2 * l * r / (l + r) : 0; };
  const m0 = i ? d(p(i - 1), a, b) : (b[k] - a[k]) / h, m1 = i + 2 < s.length ? d(a, b, p(i + 2)) : (b[k] - a[k]) / h, t2 = t * t, t3 = t2 * t;
  return (2 * t3 - 3 * t2 + 1) * a[k] + (t3 - 2 * t2 + t) * h * m0 + (-2 * t3 + 3 * t2) * b[k] + (t3 - t2) * h * m1;
};
// section: [x, halfWidth, yBottom, yTop, squareness, zCentre]
export function loft(s, { R = 56, N = 70, mod } = {}) {
  const pos = [], col = [], idx = [], x0 = s[0][0], x1 = s.at(-1)[0], red = new T.Color('#ffffff'), dark = new T.Color('#08090a');
  for (let i = 0; i <= N; i++) {
    const x = lerp(x0, x1, i / N), [w, b, t, n] = [1, 2, 3, 4].map(k => hermite(s, x, k)), zc = s[0].length > 5 ? hermite(s, x, 5) : 0;
    for (let j = 0; j < R; j++) {
      const a = j / R * Math.PI * 2, c = Math.cos(a), q = Math.sin(a), e = 2 / n;
      let z = w * Math.sign(c) * Math.abs(c) ** e, y = (b + t) / 2 + (t - b) / 2 * Math.sign(q) * Math.abs(q) ** e, k = 0;
      if (mod) [y, k] = mod(x, y, z, q);
      pos.push(x, y, z + zc); const C = red.clone().lerp(dark, k); col.push(C.r, C.g, C.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, a + R, b, b, a + R, b + R); }
  for (const i of [0, N]) {
    const o = pos.length / 3; let y = 0, z = 0; for (let j = 0; j < R; j++) { y += pos[(i * R + j) * 3 + 1] / R; z += pos[(i * R + j) * 3 + 2] / R; }
    pos.push(i ? x1 : x0, y, z); col.push(red.r, red.g, red.b); for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; i ? idx.push(a, o, b) : idx.push(a, b, o); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// wing element: f(u) with u in -1..1 gives x (leading edge), y, chord, angle
function wing(half, f, N = 40, th = .1) {
  const P = [[0, 0], [.05, .6], [.2, 1], [.5, .8], [.8, .35], [1, .04], [1, -.04], [.8, -.05], [.5, -.05], [.2, -.2], [.05, -.3]], R = P.length, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N * 2 - 1, o = f(u), c = Math.cos(o.a), s = Math.sin(o.a);
    for (const [p, q] of P) { const X = -p * o.c, Y = q * o.c * th + p * p * o.c * .12; pos.push(o.x + X * c + Y * s, o.y - X * s + Y * c, u * half); }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < R; j++) { const a = i * R + j, b = i * R + (j + 1) % R; idx.push(a, b, a + R, b, b + R, a + R); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
const plate = (pts, t, bevel = 0) => { const s = new T.Shape(pts.map(p => new T.Vector2(...p))); const g = new T.ExtrudeGeometry(s, { depth: t, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2 }); g.translate(0, 0, -t / 2); return g; };
export const span = (o, a, b) => { o.position.copy(a).add(b).multiplyScalar(.5); const d = b.clone().sub(a); o.scale.y = d.length(); o.quaternion.setFromUnitVectors(UP, d.normalize()); };
export const rodG = new T.CylinderGeometry(1, 1, 1, 14);
const rod = (a, b, r, m, parent, flat = 1) => { const o = mesh(rodG, m, null, parent); span(o, a, b); o.scale.x = r * flat; o.scale.z = r; return o; };
const tube = (pts, r, m, parent, closed = false) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts, closed), 90, r, 12, closed), m, null, parent);

export const WR = .36, LB = 3.47; // wheel radius, wheelbase

// lite: fewer triangles for phones (same shape, coarser curves)
export function makeF1(M, lite = false) {
  const car = new T.Group(), body = new T.Group(); car.add(body);
  const hole = (x, z) => Math.abs((x - .1) / .56) ** 3.2 + Math.abs(z / .25) ** 3.2;
  mesh(loft([[2.66, .06, .2, .26, 2.6], [2.52, .115, .185, .325, 3], [2, .155, .22, .46, 3.4], [1.5, .2, .19, .585, 3.6], [1, .275, .15, .69, 3.8], [.5, .36, .12, .755, 4], [0, .4, .11, .77, 4], [-.5, .4, .11, .77, 4], [-.95, .34, .11, .7, 3.4], [-1.6, .21, .13, .5, 3], [-2.25, .1, .2, .38, 2.6]],
    { R: lite ? 110 : 180, N: lite ? 150 : 260, mod: (x, y, z, q) => { if (q <= 0) return [y, 0]; const d = hole(x, z), k = 1 - sstep(d, .8, 1.02); return [lerp(y, .3, k), d < 1.12 ? 1 : 0]; } }), M.paintV, null, body);
  // cockpit padding
  tube([...Array(40)].map((_, i) => { const a = i / 40 * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / 3.2, x = .1 + .56 * Math.sign(c) * Math.abs(c) ** e; return V(x, .772 - Math.max(0, x - .35) * .06, .25 * Math.sign(s) * Math.abs(s) ** e); }), .022, M.black, body, true);
  // engine cover, intake, fin
  mesh(loft([[-.42, .12, .66, 1.1, 2.4], [-.6, .165, .5, 1.115, 2.3], [-1, .2, .4, 1.02, 2.1], [-1.5, .15, .3, .8, 2.1], [-2.15, .06, .28, .46, 2.2]]), M.paint, null, body);
  const intake = mesh(new T.SphereGeometry(1, 28, 16), M.black, [-.425, .99, 0], body); intake.scale.set(.015, .082, .085);
  const ring = mesh(new T.TorusGeometry(1, .13, 12, 40), M.carbon, [-.425, .99, 0], body); ring.rotation.y = Math.PI / 2; ring.scale.set(.09, .087, .1);
  mesh(new T.BoxGeometry(.1, .2, .3), M.black, [-.4, .82, 0], body);
  mesh(plate([[-.85, 1.02], [-1.35, 1.07], [-1.98, 1.02], [-2.06, .55], [-1.5, .74]], .014, .004), M.paint, null, body);
  // T camera
  mesh(new T.BoxGeometry(.1, .035, .2), M.yellow, [-.62, 1.165, 0], body); mesh(new T.BoxGeometry(.06, .06, .03), M.carbon, [-.62, 1.13, 0], body);
  // floor and diffuser
  const fl = mesh(plate([[1.15, .2], [.95, .55], [.6, .76], [-1.15, .78], [-1.35, .5], [-2.2, .48], [-2.2, -.48], [-1.35, -.5], [-1.15, -.78], [.6, -.76], [.95, -.55], [1.15, -.2]], .025, .004), M.carbon, [0, .075, 0], body); fl.rotation.x = Math.PI / 2;
  const dif = mesh(new T.BoxGeometry(.5, .02, .94), M.carbon, [-2.28, .16, 0], body); dif.rotation.z = -.38;
  for (const z of [-.45, -.22, 0, .22, .45]) mesh(plate([[-2.02, .07], [-2.5, .1], [-2.5, .27], [-2.05, .1]], .012), M.carbon, [0, 0, z], body);
  for (const s of [-1, 1]) {
    // sidepods
    mesh(loft([[.46, .17, .4, .63, 3.6, .55 * s], [.3, .23, .32, .675, 3.6, .555 * s], [-.3, .255, .21, .65, 3.4, .53 * s], [-.95, .23, .12, .5, 3, .46 * s], [-1.55, .15, .1, .31, 2.6, .36 * s], [-2, .07, .1, .2, 2.4, .27 * s]]), M.paint, null, body);
    const inl = mesh(new T.SphereGeometry(1, 24, 16), M.black, [.462, .515, .55 * s], body); inl.scale.set(.012, .088, .145);
    // mirrors
    rod(V(.55, .75, .3 * s), V(.5, .85, .52 * s), .01, M.carbon, body);
    const mi = mesh(new T.SphereGeometry(1, 20, 14), M.paint, [.5, .86, .57 * s], body); mi.scale.set(.045, .05, .1);
    const mg = mesh(new T.CircleGeometry(1, 24), M.metal, [.464, .862, .57 * s], body); mg.rotation.y = -Math.PI / 2; mg.scale.set(.075, .036, 1);
    // bargeboards
    mesh(plate([[1.12, .09], [.6, .09], [.62, .34], [.98, .3]], .012), M.carbon, [0, 0, .5 * s], body);
  }
  // halo
  const hp = [[-.52, .8, .3], [-.3, .93, .305], [.05, .995, .285], [.4, 1, .17], [.52, .998, 0]];
  tube([...hp, ...hp.slice(0, 4).reverse().map(([x, y, z]) => [x, y, -z])].map(p => V(...p)), .028, M.carbon, body);
  rod(V(.51, 1, 0), V(.74, .72, 0), .02, M.carbon, body, 1.6);
  // front wing
  [[0, 2.86, .115, .2, .05, M.accent], [1, 2.7, .15, .15, .22, M.paint], [2, 2.585, .2, .13, .4, M.paint], [3, 2.49, .26, .1, .55, M.paint]].forEach(([i, x, y, c, a, m]) =>
    mesh(wing(.96, u => { const k = Math.abs(u); return { x: x - .2 * k * k, y: y + (i ? -.035 * i * (k ** 3) : 0) + .02 * k * k, c: c * (1 - .15 * k), a: a * (i ? 1 - .35 * k : 1) }; }), m, null, body));
  for (const s of [-1, 1]) {
    mesh(plate([[2.72, .07], [2.2, .07], [2.2, .3], [2.4, .31], [2.64, .17]], .014, .003), M.paint, [0, 0, .965 * s], body);
    rod(V(2.6, .13, .09 * s), V(2.52, .24, .08 * s), .014, M.carbon, body, 3);
  }
  // rear wing
  mesh(wing(.52, u => ({ x: -2.16, y: .9 - .05 * (1 - u * u), c: .3, a: .18 })), M.paint, null, body);
  mesh(wing(.52, u => ({ x: -2.42, y: .985 - .02 * (1 - u * u), c: .17, a: .75 })), M.accent, null, body);
  mesh(wing(.5, u => ({ x: -2.2, y: .46, c: .2, a: .3 })), M.carbon, null, body);
  for (const s of [-1, 1]) { mesh(plate([[-2.1, 1.0], [-2.6, 1.13], [-2.63, .82], [-2.45, .42], [-2.2, .36], [-2.1, .72]], .016, .004), M.paint, [0, 0, .53 * s], body); rod(V(-2.12, .4, .05 * s), V(-2.3, .88, .05 * s), .012, M.carbon, body, 2.5); }
  const ex = mesh(new T.CylinderGeometry(.055, .05, .3, 24, 1, true), M.metal, [-2.25, .37, 0], body); ex.rotation.z = Math.PI / 2;
  mesh(new T.BoxGeometry(.03, .1, .07), M.rain, [-2.56, .25, 0], body);

  // number decals
  const nc = document.createElement('canvas'); nc.width = nc.height = 256; const nt = new T.CanvasTexture(nc); nt.colorSpace = T.SRGBColorSpace; nt.anisotropy = 8;
  const nm = new T.MeshStandardMaterial({ map: nt, transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  const decal = (w, p, parent, rx, ry, rz) => { const o = mesh(new T.PlaneGeometry(w, w), nm, p, parent, false); o.rotation.set(rx, ry, rz); return o; };
  { const g = new T.Group(); g.position.set(1.72, .568, 0); g.rotation.z = -.236; body.add(g); decal(.27, [0, 0, 0], g, -Math.PI / 2, 0, Math.PI / 2); }
  decal(.4, [-1.62, .9, .014], body, 0, 0, 0); decal(.4, [-1.62, .9, -.014], body, 0, Math.PI, 0);
  decal(.38, [-2.36, .78, .544], body, 0, 0, 0); decal(.38, [-2.36, .78, -.544], body, 0, Math.PI, 0);
  let num = 7, paint = 0;
  const drawNum = () => { const g = nc.getContext('2d'); g.clearRect(0, 0, 256, 256); g.font = 'italic 900 190px Saira,"Arial Black",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 16; g.strokeStyle = '#15171c'; g.fillStyle = PAINTS[paint].num; g.strokeText(num, 122, 138, 224); g.fillText(num, 122, 138, 224); nt.needsUpdate = true; };
  const setPaint = i => { paint = i; const p = PAINTS[paint]; M.paint.color.set(p.body); M.paintV.color.set(p.body); M.accent.color.set(p.accent); M.suit.color.set(p.suit); drawNum(); };
  const setNum = n => { num = n; drawNum(); };

  // wheels
  const wheels = [];
  function wheel(x, z, w, front) {
    const steer = new T.Group(), spin = new T.Group(), s = Math.sign(z), h = w / 2; steer.position.set(x, WR, z); steer.add(spin); car.add(steer);
    const prof = [[.235, -h * .9], [.27, -h], [.32, -h * .97], [.348, -h * .84], [.36, -h * .6], [.36, h * .6], [.348, h * .84], [.32, h * .97], [.27, h], [.235, h * .9]].map(p => new T.Vector2(...p));
    const ty = mesh(new T.LatheGeometry(prof, lite ? 36 : 64), M.tyre, null, spin); ty.rotation.x = Math.PI / 2;
    const bar = mesh(new T.CylinderGeometry(.236, .236, w * .86, 48, 1, true), M.rim, null, spin); bar.rotation.x = Math.PI / 2;
    for (const q of [-1, 1]) {
      for (const a of [.35, .35 + Math.PI]) { const r = mesh(new T.RingGeometry(.278, .316, 40, 1, a, 2.3), M.comp, [0, 0, q * (h + .0025)], spin, false); if (q < 0) r.rotation.y = Math.PI; }
      mesh(new T.TorusGeometry(.236, .009, 10, 56), M.metal, [0, 0, q * h * .9], spin);
    }
    const o = s * h * .62;
    const disc = mesh(new T.CylinderGeometry(.225, .225, .01, 40), M.black, [0, 0, o - s * .05], spin); disc.rotation.x = Math.PI / 2;
    for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2, c = V(Math.cos(a) * .04, Math.sin(a) * .04, o + s * .03), e = V(Math.cos(a + .12) * .232, Math.sin(a + .12) * .232, o); rod(c, e, .011, i % 5 ? M.metal : M.yellow, spin, 1.6); }
    const hub = mesh(new T.CylinderGeometry(.05, .06, .07, 24), M.paint, [0, 0, o + s * .03], spin); hub.rotation.x = Math.PI / 2;
    const nut = mesh(new T.CylinderGeometry(.026, .026, .1, 6), M.metal, [0, 0, o + s * .035], spin); nut.rotation.x = Math.PI / 2;
    const duct = mesh(new T.CylinderGeometry(.2, .2, .08, 32), M.carbon, [0, 0, -s * (h * .95)], steer); duct.rotation.x = Math.PI / 2;
    wheels.push({ steer, spin, front });
    // suspension
    const b = front ? .17 : .14, iz = z - s * (h + .02);
    [[.14, .52, .2], [-.22, .54, .2], [.18, .24, -.1], [-.24, .24, -.1], [front ? -.12 : .1, front ? .4 : .3, front ? .03 : -.02]].forEach(([dx, y, hy]) => rod(V(x + dx, front ? y : y - .08, s * b), V(x + (dx > 0 ? .03 : -.03), WR + hy * .75, iz), .011, M.carbon, body, 2));
    if (front) rod(V(x - .02, .55, s * b), V(x, WR - .08, iz), .012, M.carbon, body);
  }
  wheel(1.75, .83, .31, true); wheel(1.75, -.83, .31, true); wheel(-1.72, .79, .41, false); wheel(-1.72, -.79, .41, false);

  // driver
  const pilot = new T.Group(); body.add(pilot);
  const torso = mesh(new T.SphereGeometry(1, 32, 20), M.suit, [-.17, .55, 0], pilot); torso.scale.set(.15, .22, .205); torso.rotation.z = .25;
  for (const s of [-1, 1]) { const b = mesh(new T.BoxGeometry(.02, .3, .045), M.white, [-.045, .62, .075 * s], pilot); b.rotation.z = .45; }
  mesh(new T.CylinderGeometry(.07, .1, .1, 20), M.black, [-.13, .755, 0], pilot);
  const head = new T.Group(); head.position.set(-.12, .87, 0); pilot.add(head);
  const hc = document.createElement('canvas'); hc.width = 512; hc.height = 256; { const g = hc.getContext('2d'); g.fillStyle = '#ffcc00'; g.fillRect(0, 0, 512, 256); g.fillStyle = '#17181b'; g.fillRect(0, 206, 512, 8); }
  const ht = new T.CanvasTexture(hc); ht.colorSpace = T.SRGBColorSpace;
  const helm = mesh(new T.SphereGeometry(.13, 48, 32), new T.MeshPhysicalMaterial({ map: ht, roughness: .25, clearcoat: 1 }), null, head); helm.scale.set(1.12, 1.04, .95);
  const chin = mesh(new T.SphereGeometry(.09, 32, 20), new T.MeshPhysicalMaterial({ color: '#ffcc00', roughness: .25, clearcoat: 1 }), [.062, -.062, 0], head); chin.scale.set(1.05, .62, .95);
  const vis = mesh(new T.SphereGeometry(.1335, 40, 16, Math.PI - 1.2, 2.4, 1.18, .56), M.visor, null, head); vis.scale.copy(helm.scale);
  const sw = new T.Group(); sw.position.set(.34, .745, 0); sw.rotation.z = .35; pilot.add(sw); const swr = new T.Group(); sw.add(swr);
  mesh(new T.BoxGeometry(.03, .085, .17), M.carbon, null, swr); for (const s of [-1, 1]) mesh(new T.CapsuleGeometry(.018, .09, 6, 12), M.black, [0, 0, .115 * s], swr);
  if (!lite) { // buttons and screen on the steering wheel: too small to see on a phone
    [['#ff3040', .05, .02], ['#35d06a', -.05, .02], ['#ffd21a', .05, -.022], ['#3b8bff', -.05, -.022]].forEach(([c, z, y]) => mesh(new T.SphereGeometry(.009, 10, 8), std(c, { emissive: c, emissiveIntensity: .5 }), [-.018, y, z], swr, false));
    mesh(new T.BoxGeometry(.004, .03, .06), std('#8fe3ff', { emissive: '#4bc4ff', emissiveIntensity: .8 }), [-.017, .012, 0], swr, false);
  }
  const arms = [-1, 1].map(s => {
    const a = { s, sh: V(-.11, .67, .17 * s), up: mesh(rodG, M.suit, null, pilot), lo: mesh(rodG, M.suit, null, pilot), el: mesh(new T.SphereGeometry(.05, 18, 12), M.suit, null, pilot), hand: mesh(new T.SphereGeometry(.043, 18, 12), M.glove, null, pilot) };
    mesh(new T.SphereGeometry(.066, 18, 12), M.suit, a.sh.toArray(), pilot); a.up.scale.set(.052, 1, .052); a.lo.scale.set(.042, 1, .042);
    a.f = []; for (let i = 0; i < 4; i++) { const f = mesh(new T.CapsuleGeometry(.0105, .045, 4, 8), M.glove, [0, .05, (i - 1.5) * .021], a.hand, false); f.rotation.x = (i - 1.5) * .13; a.f.push(f); }
    return a;
  });
  const state = { waveT: 0 };
  function pose(steer, t) {
    swr.rotation.x = -steer * 2.6; head.rotation.y = steer * .9; head.rotation.x = -steer * .2; pilot.updateMatrixWorld(true);
    const inv = pilot.matrixWorld.clone().invert(), w = sstep(Math.min(state.waveT, 3.2 - state.waveT), 0, .45);
    for (const a of arms) {
      const h = swr.localToWorld(V(-.005, .01, .118 * a.s)).applyMatrix4(inv), wv = a.s > 0 ? w : 0;
      if (wv) h.lerp(V(.12, 1.16, .17 + Math.sin(t * 11) * .055), wv);
      const L1 = .25, L2 = .26, d = h.clone().sub(a.sh); let D = d.length(); if (D > L1 + L2 - .01) { d.multiplyScalar((L1 + L2 - .01) / D); h.copy(a.sh).add(d); D = L1 + L2 - .01; }
      const n = d.clone().normalize(), k = (L1 * L1 - L2 * L2 + D * D) / (2 * D), b = V(lerp(0, .6, wv), lerp(-1, -.2, wv), a.s * .5); b.addScaledVector(n, -b.dot(n)).normalize();
      const e = a.sh.clone().addScaledVector(n, k).addScaledVector(b, Math.sqrt(Math.max(0, L1 * L1 - k * k)));
      span(a.up, a.sh, e); span(a.lo, e, h); a.el.position.copy(e); a.hand.position.copy(h); a.hand.rotation.set(wv * Math.sin(t * 11) * .35, 0, 0); a.f.forEach(f => f.visible = wv > .25);
    }
  }
  // fewer draw calls: static parts merged by material; the driver (animated) stays as it is
  head.userData.keep = sw.userData.keep = true; for (const a of arms) for (const o of [a.up, a.lo, a.el, a.hand]) o.userData.keep = true;
  mergeStatic(pilot); mergeStatic(swr);
  pilot.userData.keep = true; mergeStatic(body); for (const w of wheels) mergeStatic(w.spin);
  // phones: only the big parts cast a shadow (the shadow pass draws every caster again)
  if (lite) car.traverse(o => { if (o.isMesh) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.castShadow = o.castShadow && o.geometry.boundingSphere.radius > .34; } });
  // sizes the rest of the game needs (version 1's numbers)
  const dims = { WR, front: 1.75, rear: -1.72, halfTrack: .8, halfWidth: 1.0, halfLength: 3.2, height: 1.1, bodyY: 0, lift: .11, jack: [4.45, -3.9],
    cam: { dist: 6.2, look: .7, base: .5, min: 2.6, idle: [6.6, 12], bay: 8.8, onboard: [-.72, 1.45], target: [2, .5] } };
  return { kind: 'f1', car, body, wheels, pose, state, setPaint, setNum, drawNum, nm, dims, paint: () => paint };
}
