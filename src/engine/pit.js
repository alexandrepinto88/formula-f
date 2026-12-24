// Pit lane: wall, signs, the crew and their tyre change, and the car's drive through the lane.
// Version 1's choreography, placed by the track file (pit side, entry, box, limiter lines).
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, sstep, wrap } from '../util.js';
import { std, canvasTex } from './materials.js';
import { mesh, LB } from './vehicle.js';
import { mergeStatic } from './batch.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const DRY = [['médios', '#ffd21a'], ['macios', '#ff2a36'], ['duros', '#f7f7f7']];
export const STOP = 2.4;

// place something on the ground: axes from the slope under it
const sm = new T.Matrix4();
// dm: where the vehicle touches the ground (axles and half track); version 1's F1 numbers by default
export function sit(o, gy, x, z, h, dm = { front: 1.75, rear: -1.72, halfTrack: .8 }) { const f = V(Math.cos(h), 0, -Math.sin(h)), r = V(-f.z, 0, f.x), g = (q, w) => gy(x + f.x * q + r.x * w, z + f.z * q + r.z * w), a = g(dm.front, 0), b = g(dm.rear, 0), c = g(0, dm.halfTrack), d = g(0, -dm.halfTrack), fx = V(f.x, (a - b) / (dm.front - dm.rear), f.z).normalize(), rz = V(r.x, (c - d) / (2 * dm.halfTrack), r.z).normalize(), uy = rz.clone().cross(fx).normalize(); rz.crossVectors(fx, uy); o.position.set(x, (a + b + c + d) / 4, z); o.quaternion.setFromRotationMatrix(sm.makeBasis(fx, uy, rz)); }

// drive: the vehicle's wheelbase, steering limit and top speed (vmax caps the scripted run into the lane)
export function makePit(trk, M, veh, beside, drive = { wheelbase: LB, steerMax: .42, vmax: Infinity }, wet = false) {
  const COMP = wet ? [['de chuva', '#2f7bff']] : DRY;
  const { P, Nr, Tg, N, SS, TL, ix, gy, PIT, pu, laneD, pathD, walled, ctr, g } = trk, root = new T.Group(), ps = PIT.sign;
  // pit wall: white with a red top, solid from both sides
  {
    const pos = [], col = [], idx = [], w = new T.Color('#eef0f2'), rd = new T.Color('#d90d1e');
    for (let i = 0; i < N; i++) {
      const j = ix(i + 1); if (!walled(i) || !walled(j)) continue; const o = pos.length / 3, e0 = PIT.wall * ps;
      // never draw the wall where its line would run backwards (the inside of a bend tighter than its distance)
      if ((P[j].x + Nr[j].x * e0 - P[i].x - Nr[i].x * e0) * (P[j].x - P[i].x) + (P[j].z + Nr[j].z * e0 - P[i].z - Nr[i].z * e0) * (P[j].z - P[i].z) <= 0) continue;
      for (const k of [i, j]) for (const [d, h, c] of [[-.16, -.4, w], [-.16, .75, w], [-.16, .75, rd], [-.16, .95, rd], [.16, .95, rd], [.16, .75, rd], [.16, .75, w], [.16, -.4, w]]) { const e = (PIT.wall + d) * ps, x = P[k].x + Nr[k].x * e, z = P[k].z + Nr[k].z * e; pos.push(x, gy(x, z) + h, z); col.push(c.r, c.g, c.b); }
      for (const a of [0, 2, 3, 4, 6]) idx.push(o + a, o + a + 1, o + a + 8, o + a + 8, o + a + 1, o + a + 9);
    }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new T.Float32BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals(); const o = new T.Mesh(geo, std('#fff', { vertexColors: true })); o.castShadow = o.receiveShadow = true; root.add(o);
  }
  // signs: speed limit at both limiter lines, BOX arrows before the entry
  const signs = [], backs = {};
  {
    const kmh = Math.round(PIT.lim * 3.6), arrow = PIT.q ? '←' : '→';
    const sign = (s, off, draw) => {
      const grp = beside(s, PIT.q, off), t = canvasTex(256, 256, draw); mesh(new T.CylinderGeometry(.05, .05, 2.6, 8), M.white, [0, 1.1, 0], grp);
      // the face stands 5 cm clear of the post, facing the cars that come towards it, on either side; behind it a plain
      // grey back of the same shape (a two-sided face showed its number mirrored from behind)
      const f = PIT.q ? 1 : -1, shape = draw === box ? 'rect' : 'disc', bt = backs[shape] ??= canvasTex(256, 256, c => { c.fillStyle = '#9aa0a8'; if (shape === 'rect') c.fillRect(0, 40, 256, 176); else { c.beginPath(); c.arc(128, 128, 122, 0, 7); c.fill(); } });
      const p = mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshStandardMaterial({ map: t, roughness: .6, transparent: true }), [f * .1, 2.7, 0], grp); p.rotation.y = f * Math.PI / 2;
      const pb = mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshStandardMaterial({ map: bt, roughness: .8, transparent: true }), [f * .09, 2.7, 0], grp); pb.rotation.y = -f * Math.PI / 2;
      signs.push({ grp, q0: grp.quaternion.clone(), down: false, t: 0, axis: new T.Vector3() });
    };
    const lim = out => c => { c.beginPath(); c.arc(128, 128, 122, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 26; c.strokeStyle = out ? '#15171c' : '#d90d1e'; c.beginPath(); c.arc(128, 128, 108, 0, 7); c.stroke(); c.fillStyle = '#15171c'; c.font = '900 118px "Arial Black",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(kmh, 128, 136); if (out) { c.lineWidth = 16; c.beginPath(); c.moveTo(48, 208); c.lineTo(208, 48); c.stroke(); } };
    const box = c => { c.fillStyle = '#1747d1'; c.fillRect(0, 40, 256, 176); c.fillStyle = '#fff'; c.font = '900 78px "Arial Black",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('BOX', 128, 100); c.font = '900 90px Arial'; c.fillText(arrow, 128, 172); };
    const S = g.pitSigns; sign(S.lim[0], S.off[0], lim(false)); sign(S.lim[1], S.off[0], lim(true)); for (const s of S.box) sign(s, S.off[1], box);
  }
  // crew and spare tyres at the box
  // the garage side of the box, in its local frame (+z is the car's right): -1 for a pit on the left, +1 on the right
  const gz = (PIT.q ? -1 : 1) * (PIT.back ? -1 : 1); // garages backing onto the track (Monaco): their doors face the box from the track side
  const pitG = new T.Group(), crew = [], tyresNew = [], tyresOld = [], matNew = std(COMP[1 % COMP.length][1]), matOld = std(COMP[0][1]);
  const boxS = (PIT.in + PIT.box) % TL;
  {
    const e = boxS / SS, k = e | 0, t = e - k, m = ix(k + 1), L = (p, q) => lerp(p, q, t);
    sit(pitG, gy, L(P[k].x + Nr[k].x * ps * PIT.bay, P[m].x + Nr[m].x * ps * PIT.bay), L(P[k].z + Nr[k].z * ps * PIT.bay, P[m].z + Nr[m].z * ps * PIT.bay), Math.atan2(-Tg[k].z, Tg[k].x)); root.add(pitG);
    // merge meshes that share a material, to keep it light
    const bake = (rt, swap) => {
      rt.updateMatrixWorld(true); const inv = rt.matrixWorld.clone().invert(), mm = new Map();
      rt.traverse(o => { if (!o.isMesh) return; let gg = o.geometry.clone(); if (gg.index) gg = gg.toNonIndexed(); for (const a of Object.keys(gg.attributes)) if (a !== 'position' && a !== 'normal') gg.deleteAttribute(a); gg.applyMatrix4(inv.clone().multiply(o.matrixWorld)); const mt = swap?.get(o.material) || o.material; mm.has(mt) ? mm.get(mt).push(gg) : mm.set(mt, [gg]); });
      const out = new T.Group(); mm.forEach((l, mt) => { const o = new T.Mesh(mergeGeometries(l), mt); o.castShadow = o.receiveShadow = true; out.add(o); }); return out;
    };
    for (const w of veh.wheels) { const n = bake(w.spin, new Map([[M.comp, matNew]])), o = bake(w.spin, new Map([[M.comp, matOld]])); pitG.add(n, o); n.hub = o.hub = w.steer.position.clone(); tyresNew.push(n); tyresOld.push(o); }
    const cap = (r, l, m, p, to, rx = 0, rz = 0) => { const o = mesh(new T.CapsuleGeometry(r, l, 4, 10), m, p, to); o.rotation.set(rx, 0, rz); return o; };
    const helmY = new T.MeshPhysicalMaterial({ color: '#ffcc00', roughness: .3, clearcoat: 1 });
    // a crew member faces +X; on a pit on the right the whole box is mirrored by its frame
    const man = (job, x, z, face, tool) => {
      const gg = new T.Group(), b = new T.Group(), a = new T.Group(), low = job === 'gun';
      cap(.085, low ? .2 : .55, M.suit, [low ? .1 : 0, low ? .22 : .42, -.11], b, 0, low ? -.9 : 0); cap(.085, low ? .2 : .55, M.suit, [low ? .1 : 0, low ? .22 : .42, .11], b, 0, low ? .5 : 0); const H = low ? -.42 : 0;
      cap(.17, .34, M.suit, [0, 1.12 + H, 0], b); mesh(new T.BoxGeometry(.05, .3, .2), M.white, [.155, 1.15 + H, 0], b); mesh(new T.SphereGeometry(.15, 20, 14), helmY, [.02, 1.56 + H, 0], b); const v = mesh(new T.SphereGeometry(.12, 16, 10), M.visor, [.075, 1.56 + H, 0], b); v.scale.set(.95, .55, 1);
      for (const s of [-1, 1]) { cap(.055, .42, M.suit, [.24, 0, .2 * s], a, 0, Math.PI / 2 - .15); mesh(new T.SphereGeometry(.07, 12, 8), M.glove, [.5, -.03, .2 * s], a); } a.position.set(0, 1.28 + H, 0);
      if (tool === 'gun') { mesh(new T.BoxGeometry(.34, .13, .12), M.yellow, [.58, -.02, 0], a); const n = mesh(new T.CylinderGeometry(.05, .05, .2, 12), M.metal, [.82, -.02, 0], a); n.rotation.z = Math.PI / 2; mesh(new T.CylinderGeometry(.03, .03, .22, 8), M.carbon, [.52, -.16, 0], a); }
      if (tool === 'jack') { cap(.03, 1.15, M.metal, [.78, -.5, 0], a, 0, .95); mesh(new T.BoxGeometry(.5, .1, .42), M.red, [1.3, -.98, 0], a); for (const s of [-1, 1]) { const w = mesh(new T.CylinderGeometry(.1, .1, .06, 16), M.tyre, [1.12, -1.08, .24 * s], a); w.rotation.x = Math.PI / 2; } }
      gg.add(bake(b), a.arms = bake(a)); a.arms.position.copy(a.position); gg.position.set(x, 0, z); gg.rotation.y = face; pitG.add(gg); const c = { job, g: gg, arms: a.arms, x, z, face, low }; crew.push(c); return c;
    };
    // crew stand clear of the tyres: version 1's spacing for the F1, wider for big tyres
    const half = veh.dims.tyreHalf || .2;
    veh.wheels.forEach((w, i) => { const { x, z } = w.steer.position, s = Math.sign(z), f = s > 0 ? Math.PI / 2 : -Math.PI / 2, gz2 = Math.max(2.02, Math.abs(z) + half + .55); Object.assign(man('gun', x, s * gz2, f, 'gun'), { i, s }); Object.assign(man('off', x + .78, s * Math.max(2.55, gz2 + .53), f), { i, s }); Object.assign(man('on', x - .78, s * Math.max(2.55, gz2 + .53), f), { i, s }); });
    man('front', veh.dims.jack[0], 0, Math.PI, 'jack'); man('rear', veh.dims.jack[1], 2.5 * gz, 0, 'jack'); man('look', 1.2, 3.3 * gz, Math.PI / 2 * gz); man('look', -1.1, 3.3 * gz, Math.PI / 2 * gz);
    // number board, light arm
    const bd = mesh(new T.PlaneGeometry(1.5, 1.5), veh.nm, [0, 4.55, 3.62 * gz], pitG, false); if (gz > 0) bd.rotation.y = Math.PI;
    mesh(new T.BoxGeometry(6.4, 1.7, .12), M.paint, [0, 4.55, 3.7 * gz], pitG);
    { const d = mesh(new T.PlaneGeometry(6.2, 3.5), new T.MeshStandardMaterial({ color: '#08090a', roughness: .9 }), [0, 1.9, 3.62 * gz], pitG, false); if (gz > 0) d.rotation.y = Math.PI; } // the dark doorway: one-sided, seen from the lane only, so from inside the garage the car shows
    mesh(new T.CylinderGeometry(.05, .05, 3.7, 10), M.carbon, [4.9, 3.05, 1.8 * gz], pitG).rotation.x = Math.PI / 2; mesh(new T.CylinderGeometry(.06, .06, 3.1, 10), M.carbon, [4.9, 1.5, 3.6 * gz], pitG); mesh(new T.BoxGeometry(.16, .8, .34), M.carbon, [4.9, 2.7, 0], pitG);
  }
  const lamp = [['#ff1626', 2.9], ['#19ff5a', 2.5]].map(([c, y]) => { const m = std(c, { emissive: c, emissiveIntensity: 0 }); mesh(new T.SphereGeometry(.12, 16, 12), m, [4.81, y, 0], pitG, false); return m; });

  let comp = 0; const OUT = Math.max(1.2, (veh.dims.tyreHalf || 0) * 2 + .7); // how far a tyre is pulled out
  // t: seconds since the car stopped; null while waiting
  function crewStep(t, joy, S) {
    const T0 = t === null ? -1 : t, e = (a, b) => sstep(T0, a, b), lift = t === null ? 0 : e(.05, .28) * (1 - e(2, 2.18)), buzz = T0 > .2 && T0 < .55 || T0 > 1.45 && T0 < 1.95;
    // the crew is many small parts: drawn only when close
    const near = pitG.visible = Math.hypot(S.x - pitG.position.x, S.z - pitG.position.z) < 170;
    lamp[0].emissiveIntensity = T0 >= 0 && T0 < 2.2 ? 3 : t === null ? 1.2 : .05; lamp[1].emissiveIntensity = T0 >= 2.2 ? 4 : .05; if (!near) return lift;
    const out = e(.5, .92), inn = e(.98, 1.44);
    veh.wheels.forEach((w, i) => {
      const h = tyresNew[i].hub, s = Math.sign(h.z), y = lift * veh.dims.lift, o = tyresOld[i], n = tyresNew[i];
      o.visible = T0 >= .5; n.visible = T0 < 1.45; w.spin.visible = !(t !== null && T0 >= .5 && T0 < 1.45);
      o.position.set(h.x + .78 * out, h.y + y * (1 - out) + Math.sin(out * Math.PI) * .12 + .2 * out, h.z + s * (OUT * sstep(out, 0, .7)));
      n.position.set(h.x - .78 * (1 - inn), h.y + y * inn + .2 * (1 - inn), h.z + s * OUT * (1 - sstep(inn, .3, 1)));
    });
    for (const c of crew) {
      let x = c.x, z = c.z, arm = -.12, y = 0;
      if (c.job === 'gun') { z += c.s * (T0 >= .5 && T0 < 1.4 ? .42 * e(.5, .62) * (1 - e(1.28, 1.42)) : 0) - c.s * (T0 >= 0 ? .2 * e(0, .15) : 0); if (buzz) { x += Math.sin(S.t * 95) * .012; arm += Math.sin(S.t * 80) * .02; } arm -= .42; }
      if (c.job === 'off') z = c.z - c.s * 1.05 * (e(.3, .5) - e(.5, .95));
      if (c.job === 'on') z = c.z - c.s * 1.05 * (e(1.05, 1.4) - e(1.55, 1.95));
      if (c.job === 'front') { x -= .55 * e(0, .15) * (1 - e(2.05, 2.2)); z += 2.3 * gz * e(2.08, 2.38); arm += .16 * lift; }
      if (c.job === 'rear') { z -= 2.5 * gz * e(0, .16) * (1 - e(2.1, 2.4)); x += .35 * e(.02, .18) * (1 - e(2, 2.1)); arm += .16 * lift; }
      if (c.job === 'look') arm = -.9;
      if (joy > 0) { const k = Math.min(1, joy * 2); arm = lerp(arm, 1.35, k); y = Math.abs(Math.sin(S.t * 8 + c.x * 2 + c.z)) * .22 * k; }
      c.g.position.set(x, y, z); c.arms.rotation.z = arm; c.g.rotation.y = c.face;
    }
    return lift;
  }
  const latP = trk.latP;
  // drive into the lane: the car follows the lane at the limiter, stops at the box, then leaves
  function enterPit(S, u, v) {
    const a = trk.at(S.x, S.z, S.s); S.call = false; S.pit = { u, ph: 'in', t: 0, u0: u, lat: latP(a) - pathD(u), x: S.x, z: S.z }; S.v = v; S.sl = 0; S.inLane = true; S.exitRoad = false;
    const nx = (comp + 1) % COMP.length; matNew.color.set(COMP[nx][1]); matOld.color.set(COMP[comp][1]);
  }
  // returns the acceleration; events: gun(), party(), done()
  function pitMove(S, dt, ev) {
    const p = S.pit, v0 = S.v, ss = sstep;
    if (p.ph === 'in') {
      const lim = p.u < PIT.l1 ? Math.min(drive.vmax, Math.sqrt(PIT.lim ** 2 + 2 * 30 * (PIT.l1 - p.u))) : PIT.lim; S.v = S.v > lim ? Math.max(lim, S.v - 40 * dt) : Math.min(lim, Math.max(6, S.v) + 9 * dt); S.v = Math.min(S.v, Math.sqrt(2 * 11 * Math.max(0, PIT.box - p.u)) + .05);
      if (PIT.box - p.u < .03) { p.u = PIT.box; S.v = 0; p.ph = 'stop'; p.t = 0; ev.party(); }
    } else if (p.ph === 'stop') {
      S.v = 0; const t = p.t; p.t += dt; if (t < .2 && p.t >= .2 || t < 1.45 && p.t >= 1.45) ev.gun(); if (t < 1.45 && p.t >= 1.45) { comp = (comp + 1) % COMP.length; M.comp.color.set(COMP[comp][1]); } if (p.t >= STOP) { p.ph = 'out'; ev.joy(3.5); }
    } else { p.t += dt; S.v = Math.min(PIT.lim, S.v + 10 * dt); }
    if (S.v > 0) {
      const Dd = u => pathD(u) + p.lat * (1 - ss(u, p.u0, p.u0 + 60)), pt = u => { const c = ctr(PIT.in + u), d = Dd(u) * ps; return [c.x + c.nx * d, c.z + c.nz * d]; }, [ax, az] = pt(p.u - .4), [bx, bz] = pt(p.u + .4);
      let du = S.v * dt / Math.max(.3, Math.hypot(bx - ax, bz - az) / .8); if (p.ph === 'in') du = Math.min(du, PIT.box - p.u); p.u += du; [S.x, S.z] = pt(p.u);
      const h = Math.atan2(-(bz - az), bx - ax), dh = clamp(wrap(h - S.h), -2.6 * dt, 2.6 * dt); S.h += dh; S.steer = lerp(S.steer, clamp(Math.atan(drive.wheelbase * dh / Math.max(.05, S.v * dt)), -drive.steerMax, drive.steerMax), 1 - Math.exp(-10 * dt));
    } else S.steer = lerp(S.steer, 0, 1 - Math.exp(-6 * dt));
    if (p.ph === 'out' && p.u >= PIT.out) { S.pit = null; S.exitRoad = true; S.inLane = true; ev.done(); }
    return dt ? (S.v - v0) / dt : 0;
  }
  pitG.userData.keep = true; mergeStatic(root); pitG.userData.keep = false;
  const resetColours = () => { matNew.color.set(COMP[(comp + 1) % COMP.length][1]); matOld.color.set(COMP[comp][1]); };
  // Monster Truck only: a sign it drives over tips over away from it and lies flat; it stays down until the game ends
  // (or resetSigns()). dm: the vehicle's size; hit(speed): sound.
  const qa = new T.Quaternion();
  function knockSigns(dt, S, dm, hit) {
    const fx = Math.cos(S.h), fz = -Math.sin(S.h);
    for (const g of signs) {
      const p = g.grp.position;
      if (!g.down && Math.abs(S.v) > 1) {
        const dx = p.x - S.x, dz = p.z - S.z, lx = dx * fx + dz * fz, lz = -dx * fz + dz * fx;
        if (Math.abs(lx) < dm.halfLength + .2 && Math.abs(lz) < dm.halfWidth + .8) { g.down = true; g.t = 0; const d = Math.sign(S.v); g.axis.set(fz * d, 0, -fx * d); /* up x forward: the top falls the way the truck is going */ hit(Math.abs(S.v)); }
      }
      if (g.down && g.t < 1.2) { // falls like a pole (faster and faster), then a little bounce on the ground
        g.t += dt; const T0 = .42, flat = Math.PI / 2 - .02, u = g.t - T0;
        const ang = u < 0 ? flat * (g.t / T0) ** 2 : flat - .06 * Math.abs(Math.sin(u * 18)) * Math.exp(-u * 7);
        g.grp.quaternion.copy(qa.setFromAxisAngle(g.axis, ang)).multiply(g.q0);
      }
    }
  }
  const resetSigns = () => { for (const g of signs) { g.down = false; g.t = 0; g.grp.quaternion.copy(g.q0); } };
  return { COMP, root, pitG, crew, crewStep, enterPit, pitMove, comp: () => comp, resetColours, boxS, knockSigns, resetSigns, signs };
}
