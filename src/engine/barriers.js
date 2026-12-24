// Barriers: guard rails, concrete walls and tyre stacks. Tyres fall when hit and go home after 12 s
// (version 1's behaviour). Dust puffs from grass and gravel live here too.
import * as T from 'three';
import { clamp, lerp, sstep } from '../util.js';
import { std } from './materials.js';

const V = (x, y, z) => new T.Vector3(x, y, z);

export function makeBarriers(trk, rnd, lite = false) {
  const { P, Nr, N, ix, side, gy, yOf, PIT, garage, WD } = trk, root = new T.Group();
  // rails and walls: one strip mesh each
  const strip = (kinds, off, lo, hi, mat) => {
    const pos = [], idx = [];
    for (const q of [0, 1]) for (let i = 0; i < N; i++) {
      const j = ix(i + 1), b = side[q], ki = kinds.includes(b.bar[i]), kj = kinds.includes(b.bar[j]);
      // where a rail turns into a wall (or back) both run on over that one stretch, so there is no gap between them
      if (!(ki && kj || ki && b.bar[j] > 0 || kj && b.bar[i] > 0) || q === PIT.q && garage(i)) continue;
      const k = ki ? b.bar[i] : b.bar[j], o = pos.length / 3, ri = b.nsign * (b.B[i] + off(ki ? b.bar[i] : k)), rj = b.nsign * (b.B[j] + off(kj ? b.bar[j] : k));
      // on the inside of a bend tighter than the barrier's distance the offset line runs backwards: leave that bit out
      if ((P[j].x + Nr[j].x * rj - P[i].x - Nr[i].x * ri) * (P[j].x - P[i].x) + (P[j].z + Nr[j].z * rj - P[i].z - Nr[i].z * ri) * (P[j].z - P[i].z) <= 0) continue;
      for (const k of [i, j]) { const r = k === i ? ri : rj, x = P[k].x + Nr[k].x * r, z = P[k].z + Nr[k].z * r, y = yOf(k, x, z); pos.push(x, y + lo, z, x, y + hi, z); }
      idx.push(o, o + 1, o + 2, o + 2, o + 1, o + 3);
    }
    if (!pos.length) return;
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); root.add(new T.Mesh(g, mat));
  };
  strip([1, 2], k => k === 2 ? 1.5 : .6, -.4, 1.05, std('#c3c9cf', { roughness: .45, metalness: .5 }));
  strip([3], () => .5, -.6, 1.3, std('#e9e7e2', { roughness: .9 }));

  // tyre stacks in front of the rail where bar is 2
  const TR = .62, TH = .4, tyreG = new T.LatheGeometry([[.34, -.18], [.61, -.17], [.61, .17], [.34, .18], [.34, -.18]].map(p => new T.Vector2(...p)), 8), tyreM = std('#fff', { roughness: .85, side: T.FrontSide });
  // far away a stack is drawn as one plain six-sided column (24 triangles instead of 3 tyres of 64)
  const stackG = new T.CylinderGeometry(TR - .01, TR - .01, TH * 3, 6, 1); stackG.translate(0, TH * 1.5, 0);
  const farList = [], chunkList = [], D = new T.Object3D(), C = new T.Color(), stacks = [], cells = new Map(), live = new Set(), ck = (x, z) => Math.floor(x / 4) + ',' + Math.floor(z / 4);
  for (const q of [0, 1]) {
    const b = side[q], chunks = new Map(); let lx = 1e9, lz = 1e9, c = 0;
    for (let u = 0; u < N; u += .05) {
      const i = u | 0, j = ix(i + 1), t = u - i; if (b.bar[i] !== 2 || b.bar[j] !== 2 || q === PIT.q && garage(i)) continue;
      const o = b.nsign * Math.max(lerp(b.B[i], b.B[j], t), lerp(WD[q][i], WD[q][j], t) + TR + .3), /* never standing on the road, even where the barrier line runs at its edge (Monaco) */ x = lerp(P[i].x, P[j].x, t) + lerp(Nr[i].x, Nr[j].x, t) * o, z = lerp(P[i].z, P[j].z, t) + lerp(Nr[i].z, Nr[j].z, t) * o;
      if ((x - lx) ** 2 + (z - lz) ** 2 < 1.29 ** 2) continue; lx = x; lz = z; c++; const key = i / 30 | 0; if (!chunks.has(key)) chunks.set(key, []);
      const paint = b.grav[i] > .3 ? (c / 5 & 1 ? ['#d5101f', '#d5101f', '#d5101f'] : ['#f2f2f2', '#f2f2f2', '#f2f2f2']) : ['#26272b', '#26272b', c / 3 & 1 ? '#f2f2f2' : '#26272b'], y = gy(x, z);
      chunks.get(key).push({ x, y, z, paint, tyres: [] });
    }
    for (const list of chunks.values()) {
      const m = new T.InstancedMesh(tyreG, tyreM, list.length * 3); m.castShadow = m.receiveShadow = true; let n = 0;
      for (const s of list) {
        for (let k = 0; k < 3; k++) { const h = V(s.x, s.y + TH * (k + .5), s.z); D.position.copy(h); D.rotation.set(0, rnd() * 6, 0); D.scale.setScalar(1); D.updateMatrix(); m.setMatrixAt(n, D.matrix); m.setColorAt(n, C.set(s.paint[k])); s.tyres.push({ m, i: n++, h, hq: D.quaternion.clone(), p: h.clone(), q: D.quaternion.clone(), v: V(0, 0, 0), w: V(0, 0, 0), t: 0 }); }
        s.on = false; stacks.push(s); const c = ck(s.x, s.z); if (!cells.has(c)) cells.set(c, []); cells.get(c).push(s);
      }
      m.computeBoundingSphere(); m.boundingSphere.radius += 25; root.add(m); m.userData.stacks = list; chunkList.push(m);
      const f = new T.InstancedMesh(stackG, tyreM, list.length); list.forEach((s, k) => { D.position.set(s.x, s.y, s.z); D.rotation.set(0, rnd() * 6, 0); D.updateMatrix(); f.setMatrixAt(k, D.matrix); f.setColorAt(k, C.set(s.paint[0])); });
      f.computeBoundingSphere(); f.visible = false; root.add(f); farList.push(f);
    }
  }
  const around = (x, z, f) => { for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) cells.get(ck(x + a * 4, z + b * 4))?.forEach(f); };
  function knock(s, vx, vz, f) { if (s.on || live.size > 80) return false; s.on = true; live.add(s); s.t = 0; s.tyres.forEach((t, k) => { const r = .55 + .25 * k + rnd() * .3; t.v.set(vx * r * f + (rnd() - .5) * 4, 2 + rnd() * 3.5 + Math.hypot(vx, vz) * .05 * k * f, vz * r * f + (rnd() - .5) * 4); t.w.set((rnd() - .5) * 9, (rnd() - .5) * 5, (rnd() - .5) * 9); }); return true; }
  const qa = new T.Quaternion(), one = V(1, 1, 1), mx = new T.Matrix4(), ax = V(0, 0, 0), tq = new T.Quaternion(), done = [];

  // tyre walls far away are tiny on screen: hide whole chunks beyond FAR metres (checked a few times a second)
  // between NEAR and FAR they are plain columns (a chunk with tyres knocked about stays detailed)
  let farT = 0; const FAR = lite ? 260 : 360, NEAR = lite ? 40 : 90; // phones: columns from closer, nothing far off
  const cull = (x, z) => chunkList.forEach((m, k) => {
    const c = m.boundingSphere.center, d = Math.sqrt((c.x - x) ** 2 + (c.z - z) ** 2) - m.boundingSphere.radius + 25, f = farList[k];
    const near = d < NEAR + (m.visible ? 15 : 0) || m.userData.stacks.some(s => s.on); // a little hysteresis, so a chunk does not flip back and forth
    m.visible = near && d < FAR; f.visible = !near && d < FAR;
  });
  // S: car state; carY: car height; hit(speed): bump sound; puff: dust; dm: the vehicle's size (version 1's F1 by default)
  function step(dt, S, carY, hit, puff, dm = { halfLength: 3.2, halfWidth: 1, height: 1.1 }) {
    const KL = dm.halfLength, KW = dm.halfWidth + .55, BL = dm.halfLength - .1, BW = dm.halfWidth + .5, BH = dm.height;
    if ((farT -= dt) <= 0) { farT = .25; cull(S.x, S.z); }
    const cf = Math.cos(S.h), sf = -Math.sin(S.h), vx = cf * S.v, vz = sf * S.v, sp = Math.abs(S.v); let hits = 0;
    const local = (x, z) => { const dx = x - S.x, dz = z - S.z; return [dx * cf + dz * sf, -dx * sf + dz * cf]; };
    around(S.x, S.z, s => { if (s.on) return; const [a, b] = local(s.x, s.z); if (Math.abs(a) < KL + sp * .02 && Math.abs(b) < KW + (S.pit ? 0 : Math.min(2.6, sp * .055)) && sp > .6) { const o = Math.sign(b) * Math.min(5, sp * .25); if (knock(s, vx - sf * o, vz + cf * o, .75)) hits++; } });
    if (hits) { S.v *= Math.max(.5, 1 - .08 * hits); hit(sp); for (let i = 0; i < 6; i++) puff(S.x + cf * 2.4 + (rnd() - .5) * 2, S.z + sf * 2.4 + (rnd() - .5) * 2, '#b9b4aa'); }
    if (!live.size && !done.length) return;
    const all = []; for (const s of live) if (s.t < 12) all.push(...s.tyres);
    for (const s of [...live]) {
      s.t += dt; if (s.t > 12 && !s.back) { if (Math.hypot(S.x - s.x, S.z - s.z) < 6) { s.t = 11; continue; } s.back = true; s.tyres.forEach(t => { t.p0 = t.p.clone(); t.q0 = t.q.clone(); }); }
      if (s.back) { const u = sstep(s.t, 12, 13); s.tyres.forEach((t, k) => { t.p.lerpVectors(t.p0, t.h, u); t.p.y += Math.sin(u * Math.PI) * (1.2 + k * .5); t.q.slerpQuaternions(t.q0, t.hq, u); }); if (s.t >= 13) { s.on = s.back = false; live.delete(s); done.push(s); } }
      else for (const t of s.tyres) {
        t.v.y -= 9.8 * dt; t.p.addScaledVector(t.v, dt);
        const w = t.w.length(); if (w > .01) { qa.setFromAxisAngle(ax.copy(t.w).multiplyScalar(1 / w), w * dt); t.q.premultiply(qa).normalize(); }
        ax.set(0, 1, 0).applyQuaternion(t.q); const lift = Math.abs(ax.y) * TH / 2 + Math.sqrt(Math.max(0, 1 - ax.y * ax.y)) * TR, g = gy(t.p.x, t.p.z) + lift;
        if (t.p.y < g) { t.p.y = g; if (t.v.y < 0) t.v.y *= -.35; const f = Math.exp(-1.8 * dt); t.v.x *= f; t.v.z *= f; t.w.multiplyScalar(Math.exp(-3 * dt)); tq.setFromUnitVectors(ax, V(0, Math.sign(ax.y) || 1, 0)).multiply(t.q); t.q.slerp(tq, 1 - Math.exp(-4 * dt)); }
        const [a, b] = local(t.p.x, t.p.z); if (Math.abs(a) < BL && Math.abs(b) < BW && t.p.y < carY + BH) {
          if (BL - Math.abs(a) < BW - Math.abs(b)) { const e = (BL - Math.abs(a)) * Math.sign(a); t.p.x += cf * e; t.p.z += sf * e; } else { const e = (BW - Math.abs(b)) * Math.sign(b); t.p.x -= sf * e; t.p.z += cf * e; }
          if (sp > 1.5 && (t.v.x * cf + t.v.z * sf) * Math.sign(S.v) < sp * .8) { t.v.x = vx * .95 + (rnd() - .5) * 3; t.v.z = vz * .95 + (rnd() - .5) * 3; t.v.y = Math.max(t.v.y, sp * .06); }
        }
        const ts = Math.hypot(t.v.x, t.v.z); if (ts > 5) around(t.p.x, t.p.z, o => { if (!o.on && (o.x - t.p.x) ** 2 + (o.z - t.p.z) ** 2 < 1.2 && t.p.y < o.y + 1.3) { knock(o, t.v.x, t.v.z, .45); t.v.x *= .45; t.v.z *= .45; } });
      }
    }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i].p, b = all[j].p, dx = b.x - a.x, dz = b.z - a.z, dy = b.y - a.y, d2 = dx * dx + dz * dz; if (d2 < 1.3 && Math.abs(dy) < TH * .95) { const d = Math.sqrt(d2) || .01, e = Math.min(.12, (1.14 - d) * .5); a.x -= dx / d * e; a.z -= dz / d * e; b.x += dx / d * e; b.z += dz / d * e; } }
    const dirty = new Set(); for (const s of live) for (const t of s.tyres) { mx.compose(t.p, t.q, one); t.m.setMatrixAt(t.i, mx); dirty.add(t.m); }
    for (const s of done) for (const t of s.tyres) { t.p.copy(t.h); t.q.copy(t.hq); mx.compose(t.h, t.hq, one); t.m.setMatrixAt(t.i, mx); dirty.add(t.m); }
    done.length = 0; dirty.forEach(m => m.instanceMatrix.needsUpdate = true);
  }
  return { root, step, stacks, live };
}

export function makePuffs(gy, rnd) {
  const PF = 70, D = new T.Object3D(), C = new T.Color(), puffs = [...Array(PF)].map(() => ({ t: 9, p: V(0, -99, 0), v: V(0, 0, 0) }));
  const m = new T.InstancedMesh(new T.IcosahedronGeometry(1, 1), new T.MeshStandardMaterial({ roughness: 1, transparent: true, opacity: .5, depthWrite: false }), PF);
  m.frustumCulled = false; for (let i = 0; i < PF; i++) m.setColorAt(i, C.set('#fff'));
  let pi = 0;
  const puff = (x, z, c) => { const p = puffs[pi]; p.t = 0; p.p.set(x, gy(x, z) + .25, z); p.v.set((rnd() - .5) * 3, 1 + rnd() * 1.6, (rnd() - .5) * 3); m.setColorAt(pi, C.set(c)); m.instanceColor.needsUpdate = true; pi = (pi + 1) % PF; };
  const step = dt => { puffs.forEach((p, i) => { p.t += dt; p.p.addScaledVector(p.v, dt); const s = p.t < 1.1 ? (.25 + p.t * 1.1) * (1 - sstep(p.t, .5, 1.1)) : 0; D.position.copy(p.p); D.rotation.set(0, 0, 0); D.scale.setScalar(s || 1e-5); D.updateMatrix(); m.setMatrixAt(i, D.matrix); }); m.instanceMatrix.needsUpdate = true; };
  return { mesh: m, puff, step };
}
