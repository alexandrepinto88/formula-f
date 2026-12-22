// Old cars for the Monster Truck to crush: a few parked in front of the tyre walls, where there is room.
// Driving over one flattens it (it squashes, the truck jolts, a crunch plays); it pops back up a while later.
// No detailed physics: one instanced mesh, one draw call.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, sstep } from '../util.js';

const COLOURS = ['#8a3b2e', '#3f6f73', '#7a6a4a', '#c9b98f', '#5a5f68', '#6b2f45', '#9a7b2f', '#41583a'];

function oldCar() { // a boxy old sedan, 4.3 m long, white where the paint goes (the instance colour tints it)
  const parts = [], box = (w, h, d, x, y, z, c) => { const g = new T.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); const col = new T.Color(c), a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(col.r, col.g, col.b); g.setAttribute('color', new T.Float32BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); };
  box(4.3, .62, 1.72, 0, .6, 0, '#ffffff'); // lower body
  box(1.05, .12, 1.66, 1.55, .95, 0, '#e8e8e8'); box(.95, .1, 1.66, -1.65, .95, 0, '#e8e8e8'); // bonnet, boot
  box(2.1, .5, 1.5, -.15, 1.17, 0, '#16181c'); // windows
  box(1.7, .1, 1.52, -.2, 1.45, 0, '#ffffff'); // roof
  box(.06, .3, 1.5, 2.16, .62, 0, '#9da2a8'); box(.06, .3, 1.5, -2.16, .62, 0, '#9da2a8'); // bumpers
  box(.03, .12, .3, 2.18, .8, .55, '#fff3c4'); box(.03, .12, .3, 2.18, .8, -.55, '#fff3c4'); // lamps
  box(.4, .22, .1, .9, .5, .87, '#6e4a2e'); box(.5, .2, .1, -1.1, .72, -.87, '#6e4a2e'); // rust
  for (const [x, z] of [[1.35, .78], [1.35, -.78], [-1.35, .78], [-1.35, -.78]]) { const g = new T.CylinderGeometry(.33, .33, .24, 10).toNonIndexed(); g.rotateX(Math.PI / 2); g.translate(x, .33, z); const a = []; for (let i = 0; i < g.attributes.position.count; i++) a.push(.06, .06, .07); g.setAttribute('color', new T.Float32BufferAttribute(a, 3)); g.deleteAttribute('uv'); parts.push(g); }
  const g = mergeGeometries(parts); g.computeVertexNormals(); return g;
}

export function makeJunk(trk, rnd) {
  const { N, P, Tg, Nr, side, WD, gy, PIT, inPit } = trk;
  // stretches with a tyre wall and room in front of it
  const runs = [];
  for (const q of [0, 1]) { let a = -1; for (let i = 0; i <= N; i++) { const ok = i < N && side[q].bar[i] === 2 && side[q].B[i] - WD[q][i] > 12 && !(q === PIT.q && inPit(i)); if (ok && a < 0) a = i; if (!ok && a >= 0) { if (i - a > 6) runs.push({ q, a, b: i - 1 }); a = -1; } } }
  runs.sort((x, y) => (y.b - y.a) - (x.b - x.a));
  const spots = [];
  for (const r of runs.slice(0, 8)) for (const f of (r.b - r.a > 50 ? [.3, .65] : [.5])) spots.push({ q: r.q, i: Math.round(r.a + (r.b - r.a) * f) });
  const cars = spots.slice(0, 12).map(({ q, i }, n) => {
    const off = Math.max(WD[q][i] + 6, side[q].B[i] - 5.5) /* some room before the tyres */, sg = side[q].nsign, x = P[i].x + Nr[i].x * sg * off, z = P[i].z + Nr[i].z * sg * off;
    return { x, z, y: gy(x, z), h: Math.atan2(-Tg[i].z, Tg[i].x) + (rnd() - .5) * .5 + (rnd() < .5 ? Math.PI : 0), k: 0, t: 99, down: false, colour: COLOURS[n % COLOURS.length] };
  });
  const mesh = new T.InstancedMesh(oldCar(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: .1 }), Math.max(1, cars.length));
  mesh.count = cars.length; mesh.castShadow = mesh.receiveShadow = true;
  const D = new T.Object3D(), C = new T.Color();
  const put = (c, i) => { D.position.set(c.x, c.y - .05 * c.k, c.z); D.rotation.set(0, c.h, c.k * .06); D.scale.set(1 + .06 * c.k, 1 - .64 * c.k, 1 + .1 * c.k); D.updateMatrix(); mesh.setMatrixAt(i, D.matrix); };
  cars.forEach((c, i) => { put(c, i); mesh.setColorAt(i, C.set(c.colour)); });
  mesh.computeBoundingSphere(); if (mesh.boundingSphere) mesh.boundingSphere.radius += 10;

  // S: the truck; reach: how close its centre must come; crush(speed): jolt and sound
  function step(dt, S, reach, crush) {
    let dirty = false;
    cars.forEach((c, i) => {
      const d = Math.hypot(c.x - S.x, c.z - S.z);
      if (!c.down && d < reach && Math.abs(S.v) > 1.5) { c.down = true; c.t = 0; crush(Math.abs(S.v)); }
      if (c.down) { c.t += dt; const k = sstep(c.t, 0, .16); if (c.t > 25 && d > 20) { c.down = false; c.t = 0; } if (k !== c.k) { c.k = k; put(c, i); dirty = true; } }
      else if (c.k > 0) { c.t += dt; c.k = 1 - sstep(c.t, 0, .8); put(c, i); dirty = true; }
    });
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, step, cars };
}
