// Monster Truck: tall pickup body on a tube frame, four huge tyres with chevron tread, coil-over shocks,
// exhaust stacks behind the cab, a driver who waves out of the window. Kept light (about 15k triangles).
// Same frame and interface as the F1 model: points to +X, right side +Z, ground at y = 0.
import * as T from 'three';
import { clamp, lerp, sstep } from '../util.js';
import { std, PAINTS } from './materials.js';
import { mesh, span, rodG } from './vehicle.js';
import { mergeStatic } from './batch.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const WR = .86, AX = 1.86, TRK = 1.56, TW = .92; // wheel radius, axle distance from the middle, half track, tyre width
const PIVOT = 1.35; // the body rolls and pitches around this height

// right: the driver sits on the right (Japan)
export function makeTruck(M, lite = false, { right = false } = {}) {
  const DS = right ? 1 : -1;
  const car = new T.Group(), body = new T.Group(); body.position.y = PIVOT; car.add(body);
  const add = (g, m, p, parent = body, shadow = true) => { const o = mesh(g, m, p ? [p[0], p[1] - (parent === body ? PIVOT : 0), p[2]] : null, parent, shadow); return o; };
  const rod = (a, b, r, m, parent = body) => { const o = mesh(rodG, m, null, parent); const off = parent === body ? V(0, -PIVOT, 0) : V(0, 0, 0); span(o, a.clone().add(off), b.clone().add(off)); o.scale.x = o.scale.z = r; return o; };
  const chrome = std('#d9dde2', { roughness: .18, metalness: 1 }), frameM = std('#2b2d33', { roughness: .5, metalness: .6 }), glass = new T.MeshPhysicalMaterial({ color: '#0c1626', roughness: .06, metalness: .4, clearcoat: 1, transparent: true, opacity: .55, depthWrite: false, side: T.DoubleSide });
  const springM = std('#ffd21a', { roughness: .4, metalness: .3 });

  // ---------- body shell: a pickup side profile with wheel arches, pushed out across the width
  const arch = (cx, from, to, pts) => { for (let k = 0; k <= 14; k++) { const a = lerp(from, to, k / 14); pts.push([cx + Math.cos(a) * 1.07, .86 + Math.sin(a) * 1.07]); } };
  const yb = 1.62, a0 = Math.asin((yb - .86) / 1.07), side = [[-2.95, yb]];
  arch(-AX, Math.PI - a0, a0, side); arch(AX, Math.PI - a0, a0, side);
  // the shell stops at the belt line under the cab; the cab above is built open, so the driver can be seen
  side.push([2.96, yb], [3.02, 2.3], [2.85, 2.5], [1.15, 2.6], [-1.02, 2.62], [-1.02, 2.55], [-2.95, 2.5]);
  const sh = new T.Shape(side.map(p => new T.Vector2(...p)));
  const shellG = new T.ExtrudeGeometry(sh, { depth: 2.3, bevelEnabled: true, bevelSize: .07, bevelThickness: .07, bevelSegments: 2, curveSegments: 4 }); shellG.translate(0, 0, -1.15);
  add(shellG, M.paint, [0, 0, 0]);
  // a white band along each side, and the bed's tailgate edge
  // the bands stand 1.6 cm proud of the shell (its sides at z = ±1.22, its back at x = -3.02), so the two never fight on screen
  for (const s of [-1, 1]) { const b = add(new T.BoxGeometry(5.4, .16, .016), M.accent, [0, 2.12, s * 1.228]); b.castShadow = false; }
  add(new T.BoxGeometry(.06, .12, 2.36), M.accent, [-3.05, 2.42, 0], body, false);
  // cab: roof, pillars, back wall, dashboard, a dark floor; glass in front, at the back and on the right
  const W2 = 1.13, A = [1.12, 2.66], R = [.5, 3.38]; // windscreen bottom and top (x, y)
  add(new T.BoxGeometry(1.55, .1, 2.3), M.paint, [-.22, 3.42, 0]);
  for (const s of [-1, 1]) {
    rod(V(A[0], A[1], s * W2), V(R[0], R[1], s * W2), .07, M.paint);
    add(new T.BoxGeometry(.16, .78, .12), M.paint, [-.92, 3.02, s * W2]);
    add(new T.BoxGeometry(1.42, .08, .1), M.paint, [-.2, 2.68, s * W2]);
  }
  add(new T.BoxGeometry(.1, .3, 2.3), M.paint, [-.97, 2.77, 0]);
  add(new T.BoxGeometry(.5, .12, 2.1), M.black, [.82, 2.72, 0], body, false);
  add(new T.BoxGeometry(1.9, .04, 2.16), M.black, [.05, 2.63, 0], body, false);
  const wsc = add(new T.PlaneGeometry(2.2, .98), glass, [.82, 3.03, 0], body, false); wsc.rotation.set(0, Math.PI / 2, 0); wsc.rotateX(-.67);
  const rw = add(new T.PlaneGeometry(2.2, .5), glass, [-.97, 3.15, 0], body, false); rw.rotation.y = -Math.PI / 2;
  const sideWin = new T.ShapeGeometry(new T.Shape([[-.86, 2.72], [1.05, 2.72], [.54, 3.36], [-.86, 3.36]].map(p => new T.Vector2(...p))));
  add(sideWin, glass, [0, 0, -DS * (W2 + .02)], body, false); // the driver's window stays open
  // a window net on the driver's side
  { const net = add(new T.PlaneGeometry(.9, .45), new T.MeshStandardMaterial({ color: '#111', transparent: true, opacity: .35, side: T.DoubleSide }), [.15, 2.95, DS * (W2 + .02)], body, false); }
  // grille, bumpers, roof light bar, mirrors
  add(new T.BoxGeometry(.06, .42, 1.5), M.black, [3.01, 2.05, 0], body, false);
  for (const s of [-1, 1]) add(new T.BoxGeometry(.08, .2, .34), std('#fff8d8', { emissive: '#ffe9a8', emissiveIntensity: .6 }), [3.02, 2.12, s * .9], body, false);
  rod(V(3.25, 1.5, -1.0), V(3.25, 1.5, 1.0), .08, chrome); rod(V(3.25, 1.5, -.85), V(2.95, 1.8, -.85), .06, chrome); rod(V(3.25, 1.5, .85), V(2.95, 1.8, .85), .06, chrome);
  rod(V(-3.2, 1.5, -1.0), V(-3.2, 1.5, 1.0), .08, chrome);
  add(new T.BoxGeometry(.25, .14, 1.7), M.black, [.32, 3.56, 0]);
  for (let i = 0; i < 4; i++) add(new T.BoxGeometry(.04, .1, .3), std('#fffbe6', { emissive: '#fff2c0', emissiveIntensity: .5 }), [.46, 3.56, -.6 + i * .4], body, false);
  for (const s of [-1, 1]) { rod(V(1.0, 2.75, s * 1.2), V(1.05, 2.9, s * 1.45), .025, M.black); add(new T.BoxGeometry(.06, .26, .2), M.black, [1.05, 2.98, s * 1.48]); }
  // exhaust stacks behind the cab, chrome with dark tips
  for (const s of [-1, 1]) { const p = add(new T.CylinderGeometry(.09, .09, 2.3, 12), chrome, [-1.12, 2.85, s * .95]); add(new T.CylinderGeometry(.1, .1, .16, 12), M.black, [-1.12, 4.04, s * .95]); }

  // ---------- frame (rolls with the body): two rails, cross tubes, a little roll cage under the bed
  for (const s of [-1, 1]) { rod(V(-3.0, 1.38, s * .62), V(3.1, 1.38, s * .62), .07, frameM); rod(V(-2.4, 1.4, s * .62), V(-1.4, 1.62, s * .7), .05, frameM); rod(V(1.4, 1.62, s * .7), V(2.4, 1.4, s * .62), .05, frameM); }
  for (const x of [-2.6, -1.86, -.6, .6, 1.86, 2.7]) rod(V(x, 1.38, -.62), V(x, 1.38, .62), .055, frameM);
  rod(V(.3, 1.4, 0), V(-1.6, 1.0, 0), .06, frameM); // drive shaft (stays near the frame)

  // ---------- axles, differentials and coil-over shocks (fixed to the wheels, not the body)
  for (const x of [-AX, AX]) {
    rod(V(x, WR, -TRK + .3), V(x, WR, TRK - .3), .1, frameM, car);
    const d = mesh(new T.SphereGeometry(.26, 14, 10), frameM, [x, WR, 0], car); d.scale.set(1, .85, 1);
    for (const s of [-1, 1]) for (const dx of [-.32, .32]) {
      const lo = V(x + dx, WR + .05, s * (TRK - .62)), hi = V(x + dx * 1.6, 1.72 - .2, s * .82);
      rod(lo, hi, .055, chrome, car); const sp = mesh(new T.CylinderGeometry(.13, .13, 1, 10, 1, true), springM, null, car); span(sp, lo.clone().lerp(hi, .35), lo.clone().lerp(hi, .8)); sp.scale.x = sp.scale.z = 1;
    }
  }

  // ---------- wheels: huge tyre with chevron lugs, a coloured beadlock rim
  const wheels = [], segs = lite ? 22 : 30;
  const prof = [[.5, -TW / 2 + .02], [.62, -TW / 2], [.8, -TW / 2 + .02], [WR - .03, -TW / 2 + .08], [WR, -TW / 2 + .2], [WR, TW / 2 - .2], [WR - .03, TW / 2 - .08], [.8, TW / 2 - .02], [.62, TW / 2], [.5, TW / 2 - .02]].map(p => new T.Vector2(...p));
  const tyreG = new T.LatheGeometry(prof, segs); tyreG.rotateX(Math.PI / 2);
  const lugs = []; const nL = lite ? 16 : 22;
  for (let k = 0; k < nL; k++) for (const s of [-1, 1]) {
    const g = new T.BoxGeometry(.24, .09, TW * .42); g.rotateY(s * .45); g.translate(0, 0, s * TW * .2); g.translate(0, WR - .02, 0); g.rotateZ(k / nL * Math.PI * 2); lugs.push(g);
  }
  for (const [x, z, front] of [[AX, TRK, true], [AX, -TRK, true], [-AX, TRK, false], [-AX, -TRK, false]]) {
    const steer = new T.Group(), spin = new T.Group(), s = Math.sign(z); steer.position.set(x, WR, z); steer.add(spin); car.add(steer);
    mesh(tyreG, M.tyre, null, spin);
    for (const g of lugs) mesh(g, M.tyre, null, spin);
    const rim = mesh(new T.CylinderGeometry(.5, .5, TW * .7, 24, 1, true), M.rim, null, spin); rim.rotation.x = Math.PI / 2;
    const face = mesh(new T.CylinderGeometry(.48, .48, .04, 24), M.accent, [0, 0, s * TW * .3], spin); face.rotation.x = Math.PI / 2;
    const ring = mesh(new T.TorusGeometry(.5, .035, 8, 24), M.comp, [0, 0, s * TW * .34], spin, false);
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, b = mesh(new T.CylinderGeometry(.03, .03, .05, 6), chrome, [Math.cos(a) * .42, Math.sin(a) * .42, s * TW * .34], spin, false); b.rotation.x = Math.PI / 2; }
    const hub = mesh(new T.CylinderGeometry(.14, .16, .14, 14), M.paint, [0, 0, s * TW * .34], spin); hub.rotation.x = Math.PI / 2;
    wheels.push({ steer, spin, front });
  }

  // ---------- driver in the cab: helmet, steering wheel, and an arm that waves out of the left window
  const pilot = new T.Group(); body.add(pilot); pilot.position.y = -PIVOT;
  const head = new T.Group(); head.position.set(-.15, 3.05, DS * .42); pilot.add(head);
  mesh(new T.SphereGeometry(.17, 18, 14), new T.MeshPhysicalMaterial({ color: '#ffcc00', roughness: .25, clearcoat: 1 }), null, head);
  const vis = mesh(new T.SphereGeometry(.172, 18, 10, Math.PI - 1.1, 2.2, 1.2, .6), M.visor, null, head);
  mesh(new T.SphereGeometry(1, 14, 10), M.suit, [-.2, 2.7, DS * .42], pilot).scale.set(.2, .28, .24);
  const sw = new T.Group(); sw.position.set(.32, 2.82, DS * .42); sw.rotation.z = .9; pilot.add(sw);
  const swr = mesh(new T.TorusGeometry(.17, .025, 8, 20), M.black, null, sw); swr.rotation.y = Math.PI / 2;
  const arm = new T.Group(); arm.position.set(-.05, 2.86, DS * 1.12); pilot.add(arm);
  mesh(new T.CapsuleGeometry(.07, .5, 4, 8), M.suit, [0, .3, 0], arm); mesh(new T.SphereGeometry(.08, 10, 8), M.glove, [0, .62, 0], arm); arm.visible = false;
  const state = { waveT: 0 };
  function pose(steer, t) {
    swr.rotation.z = -steer * 2.2; head.rotation.y = steer * .8;
    const w = sstep(Math.min(state.waveT, 3.2 - state.waveT), 0, .45); arm.visible = w > .02;
    if (arm.visible) { arm.rotation.set(-DS * (-.4 - w * .9 + Math.sin(t * 9) * .35 * w), 0, Math.sin(t * 11) * .12); arm.position.z = DS * (1.12 + w * .18); }
  }

  // ---------- number on both doors and on the roof
  const nc = document.createElement('canvas'); nc.width = nc.height = 256; const nt = new T.CanvasTexture(nc); nt.colorSpace = T.SRGBColorSpace; nt.anisotropy = 8;
  const nm = new T.MeshStandardMaterial({ map: nt, transparent: true, roughness: .4, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, depthWrite: false });
  for (const s of [-1, 1]) { const d = add(new T.PlaneGeometry(.95, .95), nm, [.05, 2.15, s * 1.25], body, false) /* 1.4 cm outside the band */; if (s < 0) d.rotation.y = Math.PI; }
  { const d = add(new T.PlaneGeometry(.8, .8), nm, [-.5, 3.5, 0], body, false); d.rotation.set(-Math.PI / 2, 0, Math.PI / 2); }
  let num = 7, paint = 0;
  const drawNum = () => { const g = nc.getContext('2d'); g.clearRect(0, 0, 256, 256); g.beginPath(); g.arc(128, 128, 118, 0, 7); g.fillStyle = '#ffffff'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#15171c'; g.stroke(); g.font = 'italic 900 150px Saira,"Arial Black",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#15171c'; g.fillText(num, 124, 136, 200); nt.needsUpdate = true; };
  const setPaint = i => { paint = i; const p = PAINTS[paint]; M.paint.color.set(p.body); M.paintV.color.set(p.body); M.accent.color.set(p.accent); M.suit.color.set(p.suit); drawNum(); };
  const setNum = n => { num = n; drawNum(); };

  // fewer draw calls: everything that does not move on its own is merged by material
  head.userData.keep = sw.userData.keep = arm.userData.keep = true; mergeStatic(pilot);
  pilot.userData.keep = true; mergeStatic(body); for (const w of wheels) mergeStatic(w.spin);
  { const keep = new Set([body, ...wheels.map(w => w.steer)]); for (const o of car.children) if (!keep.has(o)) o.userData.static = true; }
  const loose = new T.Group(); for (const o of [...car.children]) if (o.userData.static) { car.remove(o); loose.add(o); } car.add(loose); mergeStatic(loose);
  if (lite) car.traverse(o => { if (o.isMesh) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.castShadow = o.castShadow && o.geometry.boundingSphere.radius > .45; } });

  // sizes the rest of the game needs (ground contact, camera, crashes, pit crew)
  const dims = { WR, front: AX, rear: -AX, halfTrack: TRK, halfWidth: 2.0, halfLength: 3.3, height: 3.6, tyreHalf: TW / 2, bodyY: PIVOT, lift: .2, jack: [5.0, -4.6],
    cam: { dist: 10.5, look: 2.0, base: 1.6, min: 5, idle: [9, 17], bay: 13, onboard: [1.75, 3.3], target: [14, 1.9] } }; // the driver's view: just ahead of the windscreen, high over the bonnet
  return { kind: 'truck', car, body, wheels, pose, state, setPaint, setNum, drawNum, nm, dims, paint: () => paint };
}
