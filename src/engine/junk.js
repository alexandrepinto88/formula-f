// Old cars for the Monster Truck to crush: in the run-off straight on from each braking corner, and in front of the
// tyre walls. Driving over one flattens it (it squashes, the truck rides over it and hops, a crunch plays); it comes
// back a while later.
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

// plan: the autopilot's speed along the lap, to find where cars brake for a corner
export function makeJunk(trk, rnd, plan) {
  const { N, SS, P, Tg, Nr, side, WD, gy, PIT, inPit, ix, curv, at, CAP } = trk;
  const cars = [], HALF = [2.15, .86];
  const free = (x, z) => cars.every(c => Math.hypot(c.x - x, c.z - z) > 4.6); // no two old cars on top of each other
  const add = (x, z, h) => { if (!free(x, z)) return false; cars.push({ x, z, y: gy(x, z), h, k: 0, t: 99, down: false, colour: COLOURS[cars.length % COLOURS.length] }); return true; };

  // 1. in the run-off on the outside of each corner where cars brake, mostly where one that goes straight on would end up
  const stops = [];
  for (let i = 0; i < N; i++) {
    const a = plan[ix(i - 1)], b = plan[i], c = plan[ix(i + 1)];
    if (!(b < a - .01 && b <= c)) continue;
    let top = 0; for (let j = 1; j <= 120; j++) top = Math.max(top, plan[ix(i - j)]);
    if ((top - b) * 3.6 < 25 || (stops.length && (i - stops.at(-1)) * SS < 200)) continue;
    stops.push(i);
  }
  if (stops.length > 1 && (stops[0] + N - stops.at(-1)) * SS < 200) stops.shift();
  // a point off the road on side q, short of the barrier, still beside this part of the lap (not near another one)
  const runOff = (x, z, q, k0) => {
    const f = at(x, z), k = f.k, gap = Math.abs(((k - k0) % N + N + N / 2) % N - N / 2) * SS;
    if (f.side !== q || f.d > CAP - 2 || gap > 160 || (q === PIT.q && inPit(k))) return false;
    return f.d > WD[q][k] + 4.5 && (!side[q].has[k] || f.d < side[q].B[k] - 3);
  };
  for (const k0 of stops) {
    let k = k0; while (plan[ix(k - 1)] <= plan[k0] + 4 && k0 - k < 60) k--; // where braking ends and the bend begins
    let dir = 0; for (let j = 0; j < 40 && Math.abs(dir) < .004; j++) dir = curv[ix(k + j)];
    const q = dir > 0 ? 0 : 1, fx = Tg[k].x, fz = Tg[k].z, h0 = Math.atan2(-fz, fx), sg = side[q].nsign;
    // spots in the run-off on the outside, 5 m apart along the lap and 2.5 m across; the closest to the line straight on come first
    const spots = [];
    for (let j = -2; j <= 18; j++) {
      const i = ix(k + j); for (let off = WD[q][i] + 5; off < Math.min(CAP - 3, side[q].has[i] ? side[q].B[i] - 3 : 30); off += 2.5) {
        const x = P[i].x + Nr[i].x * sg * off, z = P[i].z + Nr[i].z * sg * off, t = (x - P[k].x) * fx + (z - P[k].z) * fz;
        if (t > 0 && runOff(x, z, q, k)) spots.push({ x, z, e: Math.abs((x - P[k].x) * fz - (z - P[k].z) * fx) + t * .05 + rnd() * 1.5 });
      }
    }
    spots.sort((u, v) => u.e - v.e);
    let n = 0; for (const p of spots) if (n < 6 && add(p.x, p.z, h0 + (rnd() - .5) * 1.4 + (rnd() < .5 ? Math.PI : 0))) n++;
  }
  // 2. in front of the tyre walls where there is room
  const runs = [];
  for (const q of [0, 1]) { let a = -1; for (let i = 0; i <= N; i++) { const ok = i < N && side[q].bar[i] === 2 && side[q].B[i] - WD[q][i] > 12 && !(q === PIT.q && inPit(i)); if (ok && a < 0) a = i; if (!ok && a >= 0) { if (i - a > 6) runs.push({ q, a, b: i - 1 }); a = -1; } } }
  runs.sort((x, y) => (y.b - y.a) - (x.b - x.a));
  let wall = 0;
  for (const r of runs.slice(0, 10)) for (const f of (r.b - r.a > 50 ? [.3, .65] : [.5])) {
    if (wall >= 10) break;
    const i = Math.round(r.a + (r.b - r.a) * f), q = r.q, off = Math.max(WD[q][i] + 6, side[q].B[i] - 5.5) /* some room before the tyres */, sg = side[q].nsign;
    if (add(P[i].x + Nr[i].x * sg * off, P[i].z + Nr[i].z * sg * off, Math.atan2(-Tg[i].z, Tg[i].x) + (rnd() - .5) * .5 + (rnd() < .5 ? Math.PI : 0))) wall++;
  }
  cars.splice(52);

  const mesh = new T.InstancedMesh(oldCar(), new T.MeshStandardMaterial({ vertexColors: true, roughness: .85, metalness: .1 }), Math.max(1, cars.length));
  mesh.count = cars.length; mesh.castShadow = mesh.receiveShadow = true;
  const D = new T.Object3D(), C = new T.Color();
  const put = (c, i) => { D.position.set(c.x, c.y - .05 * c.k, c.z); D.rotation.set(0, c.h, c.k * .06); D.scale.set(1 + .06 * c.k, 1 - .64 * c.k, 1 + .1 * c.k); D.updateMatrix(); mesh.setMatrixAt(i, D.matrix); };
  cars.forEach((c, i) => { put(c, i); mesh.setColorAt(i, C.set(c.colour)); });
  mesh.computeBoundingSphere(); if (mesh.boundingSphere) mesh.boundingSphere.radius += 10;

  // how far a point is outside a car's outline (0 inside)
  const outside = (c, x, z) => { const dx = x - c.x, dz = z - c.z, ch = Math.cos(c.h), sh = Math.sin(c.h), lx = dx * ch - dz * sh, lz = dx * sh + dz * ch; return Math.hypot(Math.max(0, Math.abs(lx) - HALF[0]), Math.max(0, Math.abs(lz) - HALF[1])); };
  // what a big tyre rolls over at (x, z): a short ramp up to the car, which is lower once flattened
  function heightAt(x, z) {
    let m = 0;
    for (const c of cars) {
      if (Math.abs(x - c.x) > 3.2 || Math.abs(z - c.z) > 3.2) continue;
      const e = outside(c, x, z); if (e < .8) m = Math.max(m, (.5 + .35 * (1 - c.k)) * (1 - sstep(e, 0, .8)));
    }
    return m;
  }
  // S: the truck; wheels: where its tyres touch the ground; crush(speed): jolt, hop and sound
  function step(dt, S, wheels, crush) {
    let dirty = false;
    cars.forEach((c, i) => {
      const d = Math.hypot(c.x - S.x, c.z - S.z);
      if (!c.down && d < 6 && Math.abs(S.v) > 1.5 && wheels.some(w => outside(c, w.x, w.z) < .3)) { c.down = true; c.t = 0; crush(Math.abs(S.v)); }
      if (c.down) { c.t += dt; const k = sstep(c.t, 0, .16); if (c.t > 25 && d > 20) { c.down = false; c.t = 0; } if (k !== c.k) { c.k = k; put(c, i); dirty = true; } }
      else if (c.k > 0) { c.t += dt; c.k = 1 - sstep(c.t, 0, .8); put(c, i); dirty = true; }
    });
    if (dirty) mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, step, heightAt, cars };
}
