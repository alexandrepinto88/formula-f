// The podium: three drivers on the steps, in their car's colour, number on the overalls, trophies up, confetti, and the
// player's own vehicle parked behind. Its own small scene, drawn with the game's renderer (a second 3D canvas would be
// too much for a phone).
import * as T from 'three';
import { clamp, makeRnd } from '../util.js';

const std = (c, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .7, ...o });
const METAL = ['#ffc21f', '#aeb9c7', '#d98a4a'];
const tex = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; };
const FONT = 'Saira,"Arial Black",Arial,sans-serif';
const light = hex => { const c = new T.Color(hex); return c.r * .3 + c.g * .6 + c.b * .1 > .42; };

function cup(colour) {
  const g = new T.Group(), m = std(colour, { metalness: .55, roughness: .28, emissive: colour, emissiveIntensity: .32 }), add = (geo, y) => { const o = new T.Mesh(geo, m); o.position.y = y; o.castShadow = true; g.add(o); return o; };
  add(new T.LatheGeometry([[0, .1], [.05, .1], [.1, .16], [.125, .26], [.13, .34], [.115, .34], [.1, .26], [0, .16]].map(p => new T.Vector2(...p)), 18), 0);
  add(new T.CylinderGeometry(.018, .03, .1, 10), .06); add(new T.CylinderGeometry(.07, .085, .04, 14), 0);
  for (const s of [-1, 1]) { const h = add(new T.TorusGeometry(.055, .012, 6, 14), .27); h.position.x = s * .14; }
  return g;
}

function driver(colour, num, place, seed) {
  const g = new T.Group(), suit = std(colour), dark = std('#1b1d22'), skin = std(['#e8b48c', '#b97a50', '#f0c6a4'][seed % 3]), hair = std(['#3a2416', '#17120e', '#b07a35'][seed % 3]);
  const add = (geo, m, p, to = g) => { const o = new T.Mesh(geo, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; to.add(o); return o; };
  for (const s of [-1, 1]) { add(new T.CapsuleGeometry(.085, .62, 3, 10), suit, [s * .105, .47, 0]); add(new T.BoxGeometry(.13, .1, .27), dark, [s * .105, .05, .04]); }
  const trunk = add(new T.CapsuleGeometry(.185, .36, 4, 14), suit, [0, 1.13, 0]); trunk.scale.set(1.08, 1, .74);
  add(new T.CylinderGeometry(.2, .2, .05, 14), dark, [0, .9, 0]).scale.set(.98, 1, .72);
  // the number, on the chest and on the back
  const nt = tex(128, 128, c => { c.font = `italic 900 92px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; const l = light(colour); c.lineWidth = 12; c.strokeStyle = l ? '#ffffff' : '#15171c'; c.fillStyle = l ? '#15171c' : '#ffffff'; c.strokeText(num, 60, 70, 116); c.fillText(num, 60, 70, 116); });
  const nm = new T.MeshStandardMaterial({ map: nt, transparent: true, roughness: .8, depthWrite: false });
  for (const s of [1, -1]) { const p = new T.Mesh(new T.PlaneGeometry(.34, .34), nm); p.position.set(0, 1.17, s * .152); if (s < 0) p.rotation.y = Math.PI; g.add(p); }
  const head = new T.Group(); head.position.set(0, 1.62, 0); g.add(head);
  add(new T.CylinderGeometry(.055, .065, .12, 10), skin, [0, -.13, 0], head); add(new T.SphereGeometry(.135, 18, 14), skin, [0, .02, 0], head).scale.set(.95, 1.08, 1);
  const h = add(new T.SphereGeometry(.142, 18, 10, 0, 6.283, 0, 1.5), hair, [0, .035, -.012], head); h.rotation.x = -.35;
  for (const s of [-1, 1]) { add(new T.SphereGeometry(.017, 8, 6), dark, [s * .048, .035, .122], head); add(new T.SphereGeometry(.024, 8, 6), skin, [s * .13, .01, 0], head); }
  const smile = add(new T.TorusGeometry(.045, .009, 5, 12, Math.PI), std('#8c2f2a'), [0, -.03, .121], head); smile.rotation.z = Math.PI; smile.castShadow = false;
  const arms = [-1, 1].map(s => {
    const a = new T.Group(); a.position.set(s * .225, 1.33, 0); g.add(a); add(new T.CapsuleGeometry(.055, .46, 3, 8), suit, [0, .26, 0], a); add(new T.SphereGeometry(.058, 10, 8), skin, [0, .56, 0], a); return a;
  });
  const c = cup(METAL[place]); c.position.y = .6; arms[1].add(c);
  return { g, arms, head };
}

// res.rows: the finishing order; me: { colour, num }; vehicle: a copy of the player's vehicle, or null when the player
// is not one of the first three (then only the three drivers are there)
export function makePodium({ renderer, res, me, vehicle, kind, night, calm, env, seed = 3 }) {
  const rnd = makeRnd(seed), scene = new T.Scene(), sky = night ? '#0d1630' : '#8fcdf2'; scene.background = new T.Color(sky); scene.fog = new T.Fog(sky, 24, 90);
  if (env) { scene.environment = env; scene.environmentIntensity = night ? .4 : .55; } // the race's own reflections: without them paint and metal look dark. They belong to the game, not disposed here
  scene.add(new T.HemisphereLight(night ? '#aab9ee' : '#eaf6ff', night ? '#2a2d38' : '#8a8f7a', night ? 1 : 1.5));
  const sun = new T.DirectionalLight(night ? '#fff0cf' : '#fff3dc', night ? 2.4 : 2.5); sun.position.set(5, 9, 8); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -5, near: 1, far: 30 }); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03; sun.target.position.set(0, 1, 0); scene.add(sun, sun.target);
  const add = (geo, m, p) => { const o = new T.Mesh(geo, m); o.position.set(...p); o.castShadow = o.receiveShadow = true; scene.add(o); return o; };
  const floor = add(new T.PlaneGeometry(160, 160), std(night ? '#3b404c' : '#9b9da3', { roughness: .95 }), [0, 0, 0]); floor.rotation.x = -Math.PI / 2;
  // back wall: a chequered band between two stripes
  const wall = tex(1024, 256, (c, w, h) => { c.fillStyle = '#15171c'; c.fillRect(0, 0, w, h); for (let i = 0; i < 32; i++) for (let j = 0; j < 3; j++) { c.fillStyle = (i + j) % 2 ? '#ffffff' : '#15171c'; c.fillRect(i * 32, 24 + j * 32, 32, 32); } c.fillStyle = '#ffc400'; c.fillRect(0, 0, w, 14); c.fillRect(0, 130, w, 8); c.fillRect(0, 244, w, 12); });
  const truck = !!vehicle && kind === 'truck', half = truck ? 3.3 : 4.8; // a narrower wall leaves the big truck in sight beside it
  wall.repeat.x = half / 4.8; add(new T.BoxGeometry(half * 2, 2.4, .2), [std('#15171c'), std('#15171c'), std('#15171c'), std('#15171c'), std('#ffffff', { map: wall }), std('#15171c')], [0, 2.55, -1.5]);
  for (const s of [-1, 1]) add(new T.CylinderGeometry(.07, .07, 3.8, 10), std('#c3cad4', { metalness: .5 }), [s * (half - .1), 1.9, -1.5]);
  // the steps: second on the winner's right, third on the left
  const STEP = [[0, 1.05], [-1.3, .72], [1.3, .45]], people = [];
  res.rows.slice(0, 3).forEach((r, i) => {
    const [x, h] = STEP[i], colour = r.me ? me.colour : r.colour, face = tex(256, 256, c => { c.fillStyle = '#f4f4f1'; c.fillRect(0, 0, 256, 256); c.fillStyle = METAL[i]; c.fillRect(0, 0, 256, 26); c.fillStyle = '#15171c'; c.font = `italic 900 190px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(i + 1, 120, 150); });
    face.repeat.set(1, h / 1.5); face.offset.y = 1 - h / 1.5; const side = std('#dcdcd6'); // the top part of the picture, so the figure keeps its shape on a low step
    if (h < 1) { face.repeat.y = 1; face.offset.y = 0; }
    add(new T.BoxGeometry(1.26, h, 1.3), [side, side, side, side, std('#ffffff', { map: face }), side], [x, h / 2, 0]);
    const d = driver(colour, r.num, i, i); d.g.position.set(x, h, .05); scene.add(d.g); people.push({ ...d, y: h, me: !!r.me, i });
  });
  // the player's vehicle, behind to the side
  if (vehicle) scene.add(vehicle);
  const park = (x, z, a) => { vehicle.position.set(x, 0, z); vehicle.quaternion.setFromEuler(E.set(0, a, 0)); };
  // confetti
  const n = calm ? 90 : 260, geo = new T.PlaneGeometry(.085, .055), conf = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ side: T.DoubleSide }), n), P = [], col = new T.Color(), M = new T.Matrix4(), Q = new T.Quaternion(), E = new T.Euler(), V = new T.Vector3(), one = new T.Vector3(1, 1, 1);
  const COL = ['#ffc400', '#d00414', '#0a3fd0', '#07873a', '#ff5fa8', '#ffffff', me.colour]; conf.frustumCulled = false;
  for (let i = 0; i < n; i++) { P.push({ x: (rnd() - .5) * 11, y: rnd() * 7, z: (rnd() - .4) * 5, s: .7 + rnd() * .8, a: rnd() * 6, b: rnd() * 6 }); conf.setColorAt(i, col.set(COL[i % COL.length])); }
  scene.add(conf);
  const cam = new T.PerspectiveCamera(36, 1, .1, 200); let t = 0;
  function step(dt) {
    t += dt; const k = calm ? 0 : 1;
    for (const p of people) {
      const w = t * (4.6 + p.i * .5) + p.i * 2; p.g.position.y = p.y + k * Math.max(0, Math.sin(w)) * (p.i ? .05 : .11);
      p.arms[1].rotation.z = -.32 + k * Math.sin(w * .5) * .12; p.arms[0].rotation.z = .42 + k * Math.sin(w + 1) * (p.i ? .22 : .32); p.head.rotation.y = k * Math.sin(t * .9 + p.i) * .3;
    }
    P.forEach((c, i) => { if (k) c.y -= c.s * dt; if (c.y < .02) c.y += 7; E.set(c.a + k * t * 3 * c.s, c.b + k * t * 2, 0); M.compose(V.set(c.x + k * Math.sin(t * 1.3 + c.a) * .2, c.y, c.z), Q.setFromEuler(E), one); conf.setMatrixAt(i, M); }); conf.instanceMatrix.needsUpdate = true;
    // on an upright phone the camera stands further back and higher, and the F1 is parked in front of the steps
    const el = renderer.domElement, asp = (el.clientWidth || 16) / (el.clientHeight || 9), tall = asp < 1, d = tall ? clamp(6.3 / asp, 8.6, 14.5) : 8.6, a = (k ? Math.sin(t * .22) * .22 : .1) * (tall ? .6 : 1);
    if (vehicle) { if (tall && !truck) park(0, 4.1, -1.25); else if (truck) { vehicle.visible = !tall; park(6.7, -5.6, -1.95); } else park(4.6, -.4, -2.2); }
    cam.aspect = asp; cam.position.set(Math.sin(a) * d, (tall ? 3.5 : 2.1) + (k ? Math.sin(t * .3) * .15 : 0), Math.cos(a) * d); cam.lookAt(tall || !vehicle ? 0 : truck ? 1.3 : .45, tall ? 1.5 : 1.75, 0); cam.updateProjectionMatrix();
  }
  step(0);
  return {
    scene, cam, step, draw() { renderer.render(scene, cam); },
    dispose() { if (vehicle) scene.remove(vehicle); scene.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { x.map?.dispose(); x.dispose(); }); }); sun.shadow.map?.dispose(); }, // the vehicle's parts belong to the game
  };
}
