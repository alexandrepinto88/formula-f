// The TV camera, for the autopilot: cameras beside the track that watch the car come and go, with a helicopter shot
// now and then, cutting from one to the next by themselves.
import * as T from 'three';
import { clamp, lerp } from '../util.js';

// scenery: what can stand between a camera and the car. A blocked shot gives way to a crane shot over the car's tail.
export function makeTV(trk, size, scenery) {
  const ray = new T.Raycaster(), from = new T.Vector3(), dir = new T.Vector3(); let testT = 0, crane = false;
  const blocked = (p, x, y, z) => { from.copy(p); dir.set(x, y + 1, z).sub(from); const d = dir.length(); ray.set(from, dir.divideScalar(d)); ray.near = 0; ray.far = d - 5; return d < 6 ? false : ray.intersectObject(scenery, true).length > 0; };
  const { TL, atS, curv, side, WD, ctr, gy, at, ceilAt } = trk, n = Math.round(TL / 280), gap = TL / n, cams = [];
  const roof = s => { if (!ceilAt) return false; const c = ctr(s); return Number.isFinite(ceilAt(c.x, c.z, s)); };
  for (let i = 0; i < n; i++) {
    const s = (i + .5) * gap, k = atS(s), c = ctr(s), inside = roof(s); let bend = 0; for (let j = -8; j <= 8; j++) bend += curv[atS((s + j * 10 + TL) % TL)];
    let q = bend > 0 ? 0 : 1, x, z; // outside of the bend: it sees both ways
    for (let t = 0; t < 2; t++, q = 1 - q) { const off = inside ? WD[q][k] - .3 : Math.min(side[q].B[k] + 2, WD[q][k] + 16); x = c.x + c.nx * side[q].nsign * off; z = c.z + c.nz * side[q].nsign * off; const a = at(x, z, s); if (inside || a.d > WD[a.side][a.k] + 1) break; }
    cams.push({ s, x, z, y: gy(x, z) + (inside ? 3.6 : 4.5 + (i % 3) * 1.8), heli: i % 4 === 2 && !roof(s - gap / 2) && !roof(s + gap / 2) && !inside });
  }
  if (trk.deckY) for (const c of cams) if (trk.onDeck?.(c.s)) c.y = Math.max(c.y, trk.deckY(c.s) + 6);
  let cur = -1, hx = 0, hy = 0, hz = 0, tx = 0, ty = 0, tz = 0;
  return {
    cams,
    place(cam, S, y, dt) {
      const i = Math.min(n - 1, Math.floor((S.s + 25) % TL / gap)), c = cams[i], fresh = i !== cur || !dt; let cut = fresh; cur = i;
      if (fresh) { crane = false; testT = 0; }
      if (!crane && (testT -= dt) <= 0) { testT = .4; if (!c.heli) from.set(c.x, c.y, c.z); else if (fresh) { const a = S.h + Math.PI + .5; from.set(S.x + Math.cos(a) * 30, y + 27, S.z - Math.sin(a) * 30); } else from.set(hx, hy, hz); if (blocked(from.clone(), S.x, y, S.z)) crane = cut = true; }
      if (c.heli || crane) {
        const back = crane ? 13 : 30, up = crane ? 8 : 27, a = S.h + Math.PI + (crane ? 0 : .5 + Math.sin(S.t * .16) * .7), gx = S.x + Math.cos(a) * back, gz = S.z - Math.sin(a) * back, u = cut ? 1 : 1 - Math.exp(-(crane ? 5 : 1.6) * dt);
        hx = lerp(hx, gx, u); hz = lerp(hz, gz, u); hy = lerp(hy, y + up, u); if (ceilAt) hy = Math.min(hy, ceilAt(S.x, S.z, S.s) - .3); cam.position.set(hx, hy, hz);
      } else cam.position.set(c.x, c.y, c.z);
      const u = cut ? 1 : 1 - Math.exp(-9 * dt), lead = Math.min(6, Math.abs(S.v) * .08); tx = lerp(tx, S.x + Math.cos(S.h) * lead, u); ty = lerp(ty, y + size * .12, u); tz = lerp(tz, S.z - Math.sin(S.h) * lead, u);
      const d = Math.hypot(cam.position.x - tx, cam.position.y - ty, cam.position.z - tz);
      cam.up.set(0, 1, 0); cam.fov = clamp(2 * Math.atan(size / d) * 57.3, 8, 62); cam.near = .35; cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix();
    },
    off() { cur = -1; },
  };
}
