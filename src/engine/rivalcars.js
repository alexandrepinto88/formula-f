// Draws the rivals: all of them in a handful of draw calls. Three simple models (near, middle, far) as instanced
// meshes, painted per car: vertex colours, with the parts marked as paint taking the car's own colour. Near cars have
// turning wheels and their number; every car has a soft shadow on the ground.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp } from '../util.js';
import { loft } from './vehicle.js';

const C = new T.Color();
// one part: colour, or null for "the car's paint"
function part(g, colour, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0]) {
  if (g.index) g = g.toNonIndexed(); for (const a of Object.keys(g.attributes)) if (a !== 'position' && a !== 'normal') g.deleteAttribute(a);
  if (rx) g.rotateX(rx); if (ry) g.rotateY(ry); if (rz) g.rotateZ(rz); g.translate(x, y, z);
  const n = g.attributes.position.count, col = new Float32Array(n * 3), m = new Float32Array(n).fill(colour ? 0 : 1); C.set(colour || '#ffffff');
  for (let i = 0; i < n; i++) col.set([C.r, C.g, C.b], i * 3);
  g.setAttribute('color', new T.BufferAttribute(col, 3)); g.setAttribute('aPaint', new T.BufferAttribute(m, 1)); return g;
}
const box = (l, h, w, c, p, r) => part(new T.BoxGeometry(l, h, w), c, p, r);
const BLACK = '#0c0d10', CARBON = '#1b1c20', TYRE = '#1a1a1d', RIM = '#8d939c', WHITE = '#f1f1ee', HELM = '#ffcc00';
const bar = (a, b, r, c) => { const A = new T.Vector3(...a), d = new T.Vector3(...b).sub(A), g = new T.CylinderGeometry(r, r, d.length(), 4, 1, true); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize())); const m = A.addScaledVector(d, .5); return part(g, c, [m.x, m.y, m.z]); };

function f1Body(q) { // q: 0 near, 1 middle
  const R = q ? 8 : 14, N = q ? 8 : 18, l = [];
  l.push(part(loft([[2.66, .06, .2, .26, 2.6], [2.52, .115, .185, .325, 3], [2, .155, .22, .46, 3.4], [1.5, .2, .19, .585, 3.6], [1, .275, .15, .69, 3.8], [.5, .36, .12, .73, 4], [-.5, .4, .11, .74, 4], [-1.6, .21, .13, .5, 3], [-2.25, .1, .2, .38, 2.6]], { R, N }), null));
  l.push(part(loft([[-.42, .12, .66, 1.1, 2.4], [-.6, .165, .5, 1.115, 2.3], [-1, .2, .4, 1.02, 2.1], [-1.5, .15, .3, .8, 2.1], [-2.15, .06, .28, .46, 2.2]], { R: q ? 6 : 10, N: q ? 4 : 8 }), null));
  for (const s of [-1, 1]) l.push(part(loft([[.46, .17, .36, .65, 3.6, .55 * s], [-.3, .255, .21, .65, 3.4, .53 * s], [-.95, .23, .12, .5, 3, .46 * s], [-2, .07, .1, .2, 2.4, .27 * s]], { R: q ? 6 : 10, N: q ? 3 : 7 }), null));
  l.push(box(3.2, .03, 1.5, CARBON, [-.55, .08, 0]), box(.6, .05, .52, BLACK, [.12, .745, 0]));
  // wings: main plane in white, flaps and end plates in the car's colour
  l.push(box(.24, .03, 1.92, WHITE, [2.7, .13, 0], [0, 0, .08]), box(.3, .03, 1.9, null, [2.5, .21, 0], [0, 0, -.35]));
  l.push(box(.32, .04, 1.06, null, [-2.3, .9, 0], [0, 0, -.2]), box(.2, .03, 1.06, WHITE, [-2.47, 1.0, 0], [0, 0, -.75]));
  for (const s of [-1, 1]) l.push(box(.5, .22, .03, null, [2.45, .18, .965 * s]), box(.5, .72, .03, null, [-2.36, .76, .53 * s]));
  l.push(part(new T.SphereGeometry(.14, q ? 6 : 10, q ? 4 : 7), HELM, [-.12, .87, 0]), box(.05, .07, .2, BLACK, [.01, .88, 0]));
  if (!q) {
    for (const s of [-1, 1]) {
      l.push(bar([-.52, .8, .3 * s], [.05, .995, .285 * s], .03, CARBON), bar([.05, .995, .285 * s], [.52, .998, 0], .03, CARBON), box(.05, .09, .18, null, [.5, .86, .57 * s]));
      for (const [x, z] of [[1.75, .68], [-1.72, .6]]) l.push(bar([x + .15, .5, .15 * s], [x, .45, z * s], .014, CARBON), bar([x - .2, .5, .15 * s], [x, .45, z * s], .014, CARBON), bar([x + .15, .24, .14 * s], [x, .28, z * s], .014, CARBON));
    }
    l.push(bar([.51, 1, 0], [.74, .72, 0], .024, CARBON), box(.5, .42, .02, null, [-1.6, .9, 0]), box(.03, .1, .07, '#ff1020', [-2.6, .25, 0]));
  } else l.push(box(1, .05, .5, CARBON, [0, .98, 0]));
  return l;
}
function truckBody(q) {
  const l = [], V2 = p => new T.Vector2(...p), arch = [[-2.95, 1.62], [-2.7, 1.62], [-2.35, 1.95], [-1.37, 1.95], [-1.0, 1.62], [1.0, 1.62], [1.37, 1.95], [2.35, 1.95], [2.7, 1.62], [2.96, 1.62], [3.02, 2.3], [2.85, 2.5], [1.15, 2.6], [-1.02, 2.62], [-2.95, 2.5]];
  const sh = new T.ExtrudeGeometry(new T.Shape(arch.map(V2)), { depth: 2.42, bevelEnabled: false }); l.push(part(sh, null, [0, 0, -1.21]));
  const cab = new T.ExtrudeGeometry(new T.Shape([[-1.0, 2.6], [1.15, 2.6], [.5, 3.42], [-1.0, 3.42]].map(V2)), { depth: 2.2, bevelEnabled: false }); l.push(part(cab, '#101a28', [0, 0, -1.1]));
  l.push(box(1.62, .1, 2.3, null, [-.24, 3.45, 0]), box(.14, .82, 2.28, null, [-.95, 3.0, 0]));
  for (const s of [-1, 1]) l.push(bar([1.15, 2.6, 1.1 * s], [.52, 3.42, 1.1 * s], .07, null), box(5.4, .16, .02, WHITE, [0, 2.12, 1.225 * s]), box(.04, .2, .34, '#fff3c8', [3.03, 2.12, .9 * s]));
  l.push(box(.05, .42, 1.4, BLACK, [3.0, 2.05, 0]), box(5.8, .16, 1.3, CARBON, [0, 1.42, 0]));
  for (const x of [-1.86, 1.86]) l.push(box(.24, .24, 2.6, CARBON, [x, .86, 0]));
  if (!q) {
    for (const s of [-1, 1]) { l.push(part(new T.CylinderGeometry(.09, .09, 2.3, 8), '#c9ced4', [-1.15, 2.85, .95 * s])); for (const x of [-1.86, 1.86]) l.push(bar([x + .3, .95, .95 * s], [x + .5, 1.6, .8 * s], .1, HELM), bar([x - .3, .95, .95 * s], [x - .5, 1.6, .8 * s], .1, HELM)); }
    l.push(box(.25, .14, 1.7, BLACK, [.32, 3.57, 0]), bar([3.25, 1.5, -1], [3.25, 1.5, 1], .08, '#c9ced4'), bar([-3.15, 1.5, -1], [-3.15, 1.5, 1], .08, '#c9ced4'));
  }
  return l;
}
// a wheel round its own centre, axle along z
function wheelGeo(kind, q) {
  const [r, w, rim, n] = kind === 'truck' ? [.86, .92, .5, q ? 10 : 16] : [.36, .36, .24, q ? 8 : 14], l = [];
  const c = new T.CylinderGeometry(r, r, w, n); l.push(part(c, TYRE, [0, 0, 0], [Math.PI / 2, 0, 0]));
  for (const s of [-1, 1]) { const d = new T.CircleGeometry(rim, n); if (s < 0) d.rotateY(Math.PI); l.push(part(d, kind === 'truck' ? WHITE : RIM, [0, 0, s * (w / 2 + .004)])); if (!q) l.push(box(rim * 1.7, rim * .22, .02, kind === 'truck' ? RIM : '#ffd21a', [0, 0, s * (w / 2 + .012)])); }
  if (kind === 'truck') for (let i = 0; i < (q ? 0 : 14); i++) for (const s of [-1, 1]) { const g = new T.BoxGeometry(.22, .1, w * .42); g.rotateY(s * .45); g.translate(0, r - .01, s * w * .21); g.rotateZ(i / 14 * Math.PI * 2 + (s > 0 ? .1 : 0)); l.push(part(g, TYRE)); }
  return l;
}
const at4 = (kind) => kind === 'truck' ? [[1.86, .86, 1.56], [1.86, .86, -1.56], [-1.86, .86, 1.56], [-1.86, .86, -1.56]] : [[1.75, .36, .83], [1.75, .36, -.83], [-1.72, .36, .79], [-1.72, .36, -.79]];

export function makeRivalCars({ trk, rivals, dims, kind, lite, calm }) {
  const cars = rivals.cars, n = cars.length, group = new T.Group(), truck = kind === 'truck', body = truck ? truckBody : f1Body, W = at4(kind);
  const withWheels = (l, q) => mergeGeometries([...l, ...W.flatMap(p => wheelGeo(kind, q).map(g => g.translate(...p)))]);
  const farG = mergeGeometries(truck ? [box(5.9, .8, 2.4, null, [0, 2.1, 0]), box(1.8, .8, 2.2, '#101a28', [0, 2.95, 0]), ...W.map(p => box(1.6, 1.6, .9, TYRE, p))]
    : [box(4.6, .4, .5, null, [.2, .4, 0]), box(2.2, .5, 1.3, null, [-.6, .38, 0]), box(.4, .5, 1.1, null, [-2.3, .8, 0]), box(.3, .1, 1.9, null, [2.5, .15, 0]), ...W.map(p => box(.66, .7, .38, TYRE, p))]);
  // paint: the car's colour only where the part is marked as paint
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: .42, metalness: .08, side: T.DoubleSide });
  mat.onBeforeCompile = s => { s.vertexShader = 'attribute float aPaint;\n' + s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n#ifdef USE_INSTANCING_COLOR\n vColor.rgb = mix(color.rgb, color.rgb * instanceColor.rgb, aPaint);\n#endif'); };
  mat.customProgramCacheKey = () => 'rival-paint';
  const im = (g, m, k = n, shadow = false) => { const o = new T.InstancedMesh(g, m, k); o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = shadow; o.count = 0; o.userData.keep = true; group.add(o); return o; };
  const near = im(mergeGeometries(body(0)), mat, n, true), wheels = im(mergeGeometries(wheelGeo(kind, 0)), mat, n * 4, !lite), mid = im(withWheels(body(1), 1), mat), far = im(farG, mat);
  const white = new T.Color('#ffffff'); for (const o of [near, mid, far]) for (let i = 0; i < n; i++) o.setColorAt(i, white); for (let i = 0; i < n * 4; i++) wheels.setColorAt(i, white);
  // soft shadow: a dark patch, fading at its rim
  const sc = document.createElement('canvas'); sc.width = 64; sc.height = 32; { const g = sc.getContext('2d'); g.filter = 'blur(4px)'; g.fillStyle = '#000'; g.fillRect(8, 7, 48, 18); }
  const st = new T.CanvasTexture(sc), sg = new T.PlaneGeometry(dims.halfLength * 2.35, dims.halfWidth * 2.7); sg.rotateX(-Math.PI / 2); sg.translate(0, .045, 0);
  const shade = im(sg, new T.MeshBasicMaterial({ map: st, transparent: true, opacity: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
  // numbers: one picture with every rival's number, each instance shows its own cell
  const CS = 128, COL = 8, ROW = Math.ceil(n / COL), nc = document.createElement('canvas'); nc.width = CS * COL; nc.height = CS * ROW; const nt = new T.CanvasTexture(nc); nt.colorSpace = T.SRGBColorSpace; nt.anisotropy = 4;
  const drawNums = () => {
    const g = nc.getContext('2d'); g.clearRect(0, 0, nc.width, nc.height); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    cars.forEach((c, i) => { const x = (i % COL + .5) * CS, y = ((i / COL | 0) + .5) * CS; if (truck) { g.beginPath(); g.arc(x, y, 58, 0, 7); g.fillStyle = '#fff'; g.fill(); g.lineWidth = 5; g.strokeStyle = '#15171c'; g.stroke(); }
      g.font = `italic 900 ${truck ? 74 : 94}px Saira,"Arial Black",Arial,sans-serif`; C.set(c.colour); const dark = truck || C.r * .3 + C.g * .6 + C.b * .1 > .45; g.lineWidth = 9; g.strokeStyle = dark ? '#ffffff' : '#15171c'; g.fillStyle = dark ? '#15171c' : '#ffffff'; if (!truck) g.strokeText(c.num, x - 3, y + 5, 112); g.fillText(c.num, x - 3, y + 5, 112); });
    nt.needsUpdate = true;
  };
  drawNums(); document.fonts?.load('italic 900 40px Saira').then(drawNums, () => { });
  const plates = truck ? [[1.0, [.05, 2.15, 1.25], [0, 0, 0]], [1.0, [.05, 2.15, -1.25], [0, Math.PI, 0]], [.9, [-.5, 3.52, 0], [-Math.PI / 2, 0, Math.PI / 2]]]
    : [[.42, [-1.6, .9, .02], [0, 0, 0]], [.42, [-1.6, .9, -.02], [0, Math.PI, 0]], [.4, [-2.36, .78, .555], [0, 0, 0]], [.4, [-2.36, .78, -.555], [0, Math.PI, 0]]];
  const pg = mergeGeometries(plates.map(([w, p, r]) => { const g = new T.PlaneGeometry(w, w); g.rotateX(r[0]); if (r[2]) { g.rotateX(-r[0]); g.rotateZ(r[2]); g.rotateX(r[0]); } g.rotateY(r[1]); g.translate(...p); return g; }));
  const cell = new T.InstancedBufferAttribute(new Float32Array(n), 1); pg.setAttribute('aCell', cell);
  const nm = new T.MeshStandardMaterial({ map: nt, transparent: true, roughness: .5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  nm.onBeforeCompile = s => { s.vertexShader = 'attribute float aCell;\n' + s.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>\n vMapUv = vec2((mod(aCell, ${COL}.) + vMapUv.x) / ${COL}., 1. - (floor(aCell / ${COL}.) + 1. - vMapUv.y) / ${ROW}.);`); };
  nm.customProgramCacheKey = () => 'rival-num';
  const nums = im(pg, nm);

  const V = () => new T.Vector3(), fx = V(), rz = V(), uy = V(), pos = V(), one = new T.Vector3(1, 1, 1), M = new T.Matrix4(), Q = new T.Quaternion(), MW = new T.Matrix4(), QW = new T.Quaternion(), ZA = new T.Vector3(0, 0, 1), pw = V(), up = V(), lean = new T.Quaternion(), XA = new T.Vector3(1, 0, 0);
  let NEAR = lite ? 45 : 70, MID = lite ? 170 : 260, NMAX = lite ? 6 : 10; const FAR = 1300, lvl = cars.map(() => 2), order = cars.map((_, i) => i), dist = new Float32Array(n), roll = new Float32Array(n), col = new T.Color();
  // cam: the camera; dt: for the leaning of the trucks
  function draw(cam, dt) {
    cars.forEach((c, i) => { dist[i] = Math.hypot(c.x - cam.position.x, c.z - cam.position.z); }); order.sort((a, b) => dist[a] - dist[b]);
    let a = 0, b = 0, f = 0, w = 0, sh = 0;
    order.forEach((i, rank) => {
      const c = cars[i], d = dist[i]; if (d > FAR) return;
      // a margin when changing model, so a car does not flip back and forth
      lvl[i] = d < NEAR * (lvl[i] === 0 ? 1.12 : 1) && rank < NMAX + (lvl[i] === 0 ? 2 : 0) ? 0 : d < MID * (lvl[i] <= 1 ? 1.1 : 1) ? 1 : 2;
      const ch = Math.cos(c.h), sh2 = Math.sin(c.h), g = (u, v) => trk.gyAt(c.x + ch * u + sh2 * v, c.z - sh2 * u + ch * v, c.s), F = dims.front, R = dims.rear, H = dims.halfTrack;
      if (d < MID) { const y1 = g(F, 0), y2 = g(R, 0), y3 = g(0, H), y4 = g(0, -H); fx.set(ch, (y1 - y2) / (F - R), -sh2).normalize(); rz.set(sh2, (y3 - y4) / (2 * H), ch).normalize(); pos.set(c.x, (y1 + y2 + y3 + y4) / 4, c.z); }
      else { const y = g(0, 0); fx.set(ch, (g(8, 0) - y) / 8, -sh2).normalize(); rz.set(sh2, 0, ch); pos.set(c.x, y, c.z); }
      uy.crossVectors(rz, fx).normalize(); rz.crossVectors(fx, uy); Q.setFromRotationMatrix(M.makeBasis(fx, uy, rz)); M.compose(pos, Q, one); col.set(c.colour);
      shade.setMatrixAt(sh++, M);
      if (lvl[i] === 0) {
        for (const p of W) { QW.setFromAxisAngle(ZA, -c.run / dims.WR).premultiply(Q); pw.set(...p).applyQuaternion(Q).add(pos); wheels.setMatrixAt(w++, MW.compose(pw, QW, one)); }
        if (truck && dt) { const k = trk.curv[trk.atS(c.s)]; roll[i] = lerp(roll[i], clamp(c.v * c.v * k * .011, -.12, .12), 1 - Math.exp(-5 * dt)); }
        if (truck) { up.set(0, 1.35, 0); lean.setFromAxisAngle(XA, roll[i]); MW.compose(pw.copy(up).sub(up.clone().applyQuaternion(lean)), lean, one); M.multiply(MW); } // the body leans out, the wheels stay
        near.setMatrixAt(a, M); near.setColorAt(a, col); nums.setMatrixAt(a, M); cell.setX(a, i); a++;
      } else if (lvl[i] === 1) { mid.setMatrixAt(b, M); mid.setColorAt(b, col); b++; } else { far.setMatrixAt(f, M); far.setColorAt(f, col); f++; }
    });
    for (const [o, k] of [[near, a], [mid, b], [far, f], [wheels, w], [nums, a], [shade, sh]]) { o.count = k; o.visible = k > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; } cell.needsUpdate = true;
  }
  const tris = { near: near.geometry.attributes.position.count / 3 + 4 * wheels.geometry.attributes.position.count / 3, mid: mid.geometry.attributes.position.count / 3, far: far.geometry.attributes.position.count / 3 };
  return { group, draw, tris, simple() { NEAR = 12; NMAX = 2; MID = lite ? 60 : 90; } }; // simple: for devices still slow after everything else
}
