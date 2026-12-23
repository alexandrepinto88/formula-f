// Camera: chase view you can drag, pinch and scroll, or the driver's view. Version 1's behaviour.
// It follows a filtered slope, so bumps in the ground never shake it.
import * as T from 'three';
import { clamp, lerp, wrap } from '../util.js';

const UP = new T.Vector3(0, 1, 0);

export function makeCamera(canvas, S, calm, C) { // C: the vehicle's camera numbers
  const cam = new T.PerspectiveCamera(42, 1, .12, 2600), pts = new Map(), camQ = new T.Quaternion(), camP = new T.Vector3(), camT = new T.Vector3();
  let pinch = 0, camS = 0, camY = 0;
  const on = [];
  const listen = (el, ev, f, o) => { el.addEventListener(ev, f, o); on.push(() => el.removeEventListener(ev, f, o)); };
  listen(canvas, 'pointerdown', e => { canvas.focus({ preventScroll: true }); canvas.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); });
  listen(canvas, 'pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) return; if (pts.size === 1) { S.yaw -= (e.clientX - p[0]) * .008; S.pitch = clamp(S.pitch + (e.clientY - p[1]) * .006, .03, 1.45); } pts.set(e.pointerId, [e.clientX, e.clientY]); S.drag = S.t;
    if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) S.dist = clamp(S.dist * pinch / d, C.min, 40); pinch = d; }
  });
  const up = e => { pts.delete(e.pointerId); pinch = 0; };
  listen(canvas, 'pointerup', up); listen(canvas, 'pointercancel', up);
  listen(canvas, 'wheel', e => { e.preventDefault(); S.dist = clamp(S.dist * Math.exp(e.deltaY * .001), C.min, 40); S.drag = S.t; }, { passive: false });

  // c: { car, qc (car attitude), slope, a (speed), off, gy, bay (stopped at the box), pitSign (camera goes to the track side of the box), steering (K.left||K.right), snap }
  function update(dt, c) {
    const { car, qc, slope, a, off, gy } = c, moving = a > 1.5, idle = S.t - S.drag > 2.2 && !pts.size, asp = cam.aspect, fit = Math.max(1, 1.45 / asp) ** .85, cy = car.position.y, shake = calm || !moving ? 0 : Math.sin(S.t * 38) * .0035 * Math.min(1, a / 60) * (off ? 3 : 1);
    if (c.snap) { camQ.copy(qc); camS = slope; camY = 0; } camQ.slerp(qc, 1 - Math.exp(-5 * dt)); camS = lerp(camS, slope, 1 - Math.exp(-2.5 * dt));
    if (idle && c.bay) { S.yaw += wrap(S.h + .95 * (c.pitSign ?? -1) - S.yaw) * (1 - Math.exp(-2.6 * dt)); S.pitch = lerp(S.pitch, .56, 1 - Math.exp(-2.4 * dt)); S.dist = lerp(S.dist, C.bay, 1 - Math.exp(-2.4 * dt)); }
    else if (idle && moving) { const back = S.v < 0 && !S.auto ? 0 : Math.PI; S.yaw += wrap(S.h + back - S.yaw) * (1 - Math.exp(-3.6 * dt)); S.pitch = lerp(S.pitch, .25, 1 - Math.exp(-2 * dt)); S.dist = lerp(S.dist, clamp(S.dist, C.idle[0], C.idle[1]), 1 - Math.exp(-2 * dt)); }
    else if (idle && !calm && !c.steering) S.yaw += .16 * dt;
    if (S.onboard) { camP.set(C.onboard[0], C.onboard[1] + shake, 0).applyQuaternion(camQ).add(car.position); camY = lerp(camY, clamp(S.steer * (1 + a * .03), -.5, .5), 1 - Math.exp(-6 * dt)); camT.set(C.target[0], C.target[1] + shake * 1.7, -camY * C.target[0] / 2).applyQuaternion(camQ).add(car.position); cam.position.copy(camP); cam.up.set(0, 1, 0).applyQuaternion(camQ).lerp(UP, .5).normalize(); cam.lookAt(camT); cam.fov = asp < 1 ? 82 : 66; }
    else { const d = S.dist * fit + (moving ? a * .02 : 0), co = Math.cos(S.pitch); cam.up.set(0, 1, 0); cam.position.set(S.x + Math.cos(S.yaw) * co * d, cy + C.base + shake + Math.sin(S.pitch) * d - (moving ? camS * d * .7 * Math.cos(S.yaw - S.h - Math.PI) : 0), S.z - Math.sin(S.yaw) * co * d); cam.position.y = Math.max(cam.position.y, gy(cam.position.x, cam.position.z) + .35); if (c.ceil) cam.position.y = Math.min(cam.position.y, c.ceil(cam.position.x, cam.position.z)); cam.lookAt(S.x, cy + C.look + shake * 2.2, S.z); cam.fov = 42 + (calm ? 0 : a * .17); }
    cam.near = S.onboard ? .12 : .35; // further out when the camera is outside the car: sharper depth, less flicker far away
    cam.updateProjectionMatrix();
  }
  return { cam, update, touching: () => pts.size > 0, dispose: () => on.forEach(f => f()) };
}
