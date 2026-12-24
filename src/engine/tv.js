// The TV camera, for the autopilot: fixed cameras beside the track that watch the car come and go, cutting from one to
// the next. tools/bake_tv.py chose the places (data/tv.json) by looking for what hides the car from where, so a shot
// never ends up behind a building, and nothing has to be searched for while racing.
import * as T from 'three';
import { clamp, lerp } from '../util.js';

// shots: [[lap position where it starts, x, y, z], …] in lap order; an entry with only the position means that nobody
// sees the car there: until the next one the camera flies behind it. size: how much of the vehicle fills the picture
export function makeTV(trk, size, shots) {
  const { ceilAt } = trk; let cur = -1, tx = 0, ty = 0, tz = 0; const p = new T.Vector3();
  const shotAt = s => { let i = shots.length - 1; while (i > 0 && shots[i][0] > s) i--; return shots[i][0] > s ? shots.length - 1 : i; };
  return {
    shots,
    place(cam, S, y, dt) {
      const i = shots.length ? shotAt(S.s) : -2, c = shots[i], cut = i !== cur || !dt; cur = i;
      if (c?.length > 1) p.set(c[1], c[2], c[3]);
      else {
        const a = S.h + Math.PI, u = cut ? 1 : 1 - Math.exp(-5 * dt); p.x = lerp(p.x, S.x + Math.cos(a) * 13, u); p.z = lerp(p.z, S.z - Math.sin(a) * 13, u); p.y = lerp(p.y, y + 6, u);
        if (ceilAt) p.y = Math.min(p.y, ceilAt(S.x, S.z, S.s) - .3);
      }
      cam.position.copy(p);
      const u = cut ? 1 : 1 - Math.exp(-9 * dt), lead = Math.min(6, Math.abs(S.v) * .08); tx = lerp(tx, S.x + Math.cos(S.h) * lead, u); ty = lerp(ty, y + size * .12, u); tz = lerp(tz, S.z - Math.sin(S.h) * lead, u);
      const d = Math.hypot(p.x - tx, p.y - ty, p.z - tz);
      cam.up.set(0, 1, 0); cam.fov = clamp(2 * Math.atan(size / d) * 57.3, 6, 62); cam.near = .35; cam.lookAt(tx, ty, tz); cam.updateProjectionMatrix();
    },
    off() { cur = -1; },
  };
}
