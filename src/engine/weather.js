// Night and rain: the light, the sky, the lamp posts, falling drops and the spray behind the cars. The road's own look
// (pools of light, wet sheen) is painted by ground.js. No real lights besides the usual two: it stays cheap.
import * as T from 'three';
import { std } from './materials.js';

// a vehicle's numbers on a wet road: k is the share of the grip that is left; `wet` switches the sliding on in physics.js
// grow (Monster Truck): the wheels spin on a wet start, but the tyres' limit is back to normal by the speed where the power
// takes over, so the top speed is the same as in the dry (it had dropped from 185 to 170 km/h)
export const wetVehicle = (v, k, drift) => ({ ...v, wet: drift, grip: v.grip.map(g => g * k), brake: v.brake.map(b => b * (k + .03)), engine: { ...v.engine, maxAcc: v.engine.maxAcc * (k + .1), grow: v.vmax ? v.engine.maxAcc * (.9 - k) / (v.engine.power / v.engine.maxAcc) : 0 }, autopilot: { ...v.autopilot, gripUse: v.autopilot.gripUse * .94, brake: v.autopilot.brake * k * .88, exitBrake: v.autopilot.exitBrake * k * .97 } });

const LAMP = 50; // metres between lamps; ground.js paints a pool of light at each
export const lampAt = n => LAMP / 2 + LAMP * n;

export function makeWeather({ scene, sun, hemi, trk, inst, night, rain, lite, calm, rnd }) {
  const root = new T.Group(), sky = night ? rain ? '#0b111d' : '#070c1a' : '#98a6b2', fog = night ? rain ? '#0d1420' : '#0a1122' : '#a2aeb8';
  scene.background = new T.Color(sky); scene.fog = new T.Fog(fog, night ? 70 : 130, night ? rain ? 560 : 900 : 950);
  if (night) { sun.color.set('#e6ecff'); sun.intensity = 1.7; hemi.color.set('#8ea2d6'); hemi.groundColor.set('#1b2028'); hemi.intensity = .5; scene.environmentIntensity = .2; }
  else { sun.color.set('#dfe7ee'); sun.intensity = 1.1; hemi.color.set('#d5dee6'); hemi.groundColor.set('#5f6f58'); hemi.intensity = 1.25; scene.environmentIntensity = .5; }
  scene.traverse(o => { // painted-on whites (clouds, boards) do not know it is dark
    const m = o.material; if (!m || Array.isArray(m)) return;
    if (m.isMeshBasicMaterial && !m.map && !m.fog) m.color.multiplyScalar(night ? .1 : .62); else if (night && m.isMeshBasicMaterial && m.map) m.color.multiplyScalar(.75);
    if (night && m.color?.getHexString() === '3d4f60') { m.emissive.set('#ffce7a'); m.emissiveIntensity = .55; } // window bands
  });
  if (night) {
    const pts = [], up = []; for (let i = 0; i < 700; i++) { const a = rnd() * 6.283, h = .06 + rnd() * .9, r = Math.sqrt(1 - h * h); pts.push(Math.cos(a) * r * 2100, h * 2100, Math.sin(a) * r * 2100); }
    if (!rain) {
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3)); const s = new T.Points(g, new T.PointsMaterial({ color: '#dfe8ff', size: 2.2, sizeAttenuation: false, fog: false })); s.frustumCulled = false; up.push(s);
      const moon = new T.Mesh(new T.SphereGeometry(60, 20, 14), new T.MeshBasicMaterial({ color: '#f4f1dc', fog: false })); moon.position.set(-1100, 900, -1300); up.push(moon);
    }
    const dome = new T.Group(); dome.add(...up, new T.Group()); root.add(dome); root.userData.dome = dome;
    // lamp posts on alternate sides, behind the barrier; none in a tunnel, on a bridge or by the garages
    const post = [], head = [], arm = [];
    for (let n = 0; lampAt(n) < trk.TL; n++) {
      const s = lampAt(n), k = trk.atS(s), q = n % 2, sd = trk.side[q], off = sd.B[k] + 2.2; if (trk.onDeck?.(s) || trk.garage(k) && q === trk.PIT.q) continue;
      const c = trk.ctr(s), x = c.x + c.nx * sd.nsign * off, z = c.z + c.nz * sd.nsign * off, y = trk.gy(x, z), a = trk.at(x, z); if (trk.ceilAt && Number.isFinite(trk.ceilAt(x, z, s))) continue;
      if (a.d < trk.WD[a.side][a.k] + 1.5 || trk.inPit(k) && q === trk.PIT.q) continue; // another stretch of road, or the pit lane, is there
      const r = Math.atan2(-c.nz * sd.nsign, c.nx * sd.nsign), i = 1.3; post.push({ p: [x, y + 4.5, z], s: [1, 1, 1], r }); arm.push({ p: [x - c.nx * sd.nsign * i, y + 9, z - c.nz * sd.nsign * i], s: [1, 1, 1], r }); head.push({ p: [x - c.nx * sd.nsign * 2.7, y + 8.93, z - c.nz * sd.nsign * 2.7], s: [1, 1, 1], r });
    }
    const metal = std('#6d747e', { roughness: .6 }); inst(new T.CylinderGeometry(.09, .15, 9, 6), metal, post, root); inst(new T.BoxGeometry(2.8, .1, .12), metal, arm, root);
    inst(new T.BoxGeometry(1.1, .16, .6), new T.MeshBasicMaterial({ color: '#fff4d2' }), head, root);
    const gp = new T.BufferGeometry(); gp.setAttribute('position', new T.Float32BufferAttribute(head.flatMap(h => h.p), 3));
    const glow = new T.Points(gp, new T.PointsMaterial({ map: soft(), color: '#ffe9b0', size: 7, transparent: true, opacity: .55, depthWrite: false, blending: T.AdditiveBlending })); glow.frustumCulled = false; root.add(glow);
  }

  let drops = null, spray = null; const SP = lite ? 130 : 260;
  if (rain) {
    const n = lite ? 420 : 850, p = [], e = []; for (let i = 0; i < n; i++) { const v = [rnd(), rnd(), rnd()]; p.push(...v, ...v); e.push(0, 1); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('e', new T.Float32BufferAttribute(e, 1));
    drops = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new T.Vector3() }, v: { value: new T.Vector3() }, k: { value: new T.Color(night ? '#9fb4d8' : '#eef4fa') } },
      vertexShader: 'attribute float e;uniform float t;uniform vec3 c,v;varying float a;void main(){vec3 B=vec3(26.,14.,26.);vec3 q=mod(position*B+vec3(1.5,-13.,.8)*t-c,B)-B*.5;q+=e*(vec3(-.04,.42,-.02)+v*.012);a=(1.-e*.8)*smoothstep(13.,6.,length(q.xz))*smoothstep(1.,2.5,length(q));gl_Position=projectionMatrix*viewMatrix*vec4(q+c,1.);}',
      fragmentShader: 'uniform vec3 k;varying float a;void main(){gl_FragColor=vec4(k,a*.6);}' }));
    drops.frustumCulled = false; root.add(drops);
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(new Float32Array(SP * 3).fill(-999), 3)); sg.setAttribute('l', new T.BufferAttribute(new Float32Array(SP).fill(1), 1));
    // the hard limit: faint, short-lived, gone when close to the camera, so the road ahead can always be read
    spray = new T.Points(sg, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { m: { value: soft() }, h: { value: 400 }, k: { value: new T.Color(night ? '#d8deea' : '#dfe6ec') /* light at night too: a grey one looked like black smoke */ } },
      vertexShader: 'attribute float l;uniform float h;varying float a;void main(){vec4 p=modelViewMatrix*vec4(position,1.);a=.27*(1.-l)*smoothstep(4.,11.,-p.z);gl_PointSize=min(h*.5,(.9+l*3.2)*h*1.3/max(.1,-p.z));gl_Position=projectionMatrix*p;}',
      fragmentShader: 'uniform sampler2D m;uniform vec3 k;varying float a;void main(){gl_FragColor=vec4(k,a*texture2D(m,gl_PointCoord).a);}' }));
    spray.frustumCulled = false; root.add(spray);
  }
  scene.add(root);
  const P = [...Array(SP)].map(() => ({ l: 1, x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0 })); let pi = 0, last = null; const vel = new T.Vector3();
  const emit = (x, z, h, v, w, s, dt) => { let n = Math.min(3, Math.abs(v) * .035 * dt * 60 * (lite ? .4 : .7)); for (n = Math.floor(n + rnd()); n > 0; n--) { const o = P[pi]; pi = (pi + 1) % SP; const c = Math.cos(h), q = Math.sin(h), r = (rnd() - .5) * w * 2, b = -2.6; Object.assign(o, { l: 0, x: x + c * b + q * r, z: z - q * b + c * r, y: trk.gyAt(x, z, s) + .3, vx: c * v * .35 + (rnd() - .5) * 2, vz: -q * v * .35 + (rnd() - .5) * 2, vy: 1.2 + rnd() * 1.6 }); } };
  return {
    root,
    // S: the player; hw: half width; rivals: the others, if it is a race
    step(dt, S, hw, rivals, cam, height) {
      if (root.userData.dome) root.userData.dome.position.set(cam.position.x, 0, cam.position.z);
      if (!rain) return;
      const under = trk.ceilAt && Number.isFinite(trk.ceilAt(S.x, S.z, S.s)); drops.visible = !under;
      if (dt) { if (last) vel.copy(cam.position).sub(last).divideScalar(dt).clampLength(0, 70); last = (last || new T.Vector3()).copy(cam.position); if (!calm) drops.material.uniforms.t.value += dt; }
      drops.material.uniforms.c.value.copy(cam.position); drops.material.uniforms.v.value.copy(vel); spray.material.uniforms.h.value = height;
      if (!dt) return;
      if (!under && Math.abs(S.v) > 10) emit(S.x, S.z, S.h, S.v, hw, S.s, dt);
      if (rivals) for (const r of rivals) if (r.v > 10 && (r.x - S.x) ** 2 + (r.z - S.z) ** 2 < 8100 && !(trk.ceilAt && Number.isFinite(trk.ceilAt(r.x, r.z, r.s)))) emit(r.x, r.z, r.h, r.v, hw, r.s, dt * .6);
      const a = spray.geometry.attributes.position, l = spray.geometry.attributes.l;
      P.forEach((o, i) => { if (o.l < 1) { o.l = Math.min(1, o.l + dt / .85); o.x += o.vx * dt; o.y += o.vy * dt; o.z += o.vz * dt; o.vx *= 1 - 1.5 * dt; o.vz *= 1 - 1.5 * dt; } a.setXYZ(i, o.x, o.l < 1 ? o.y : -999, o.z); l.setX(i, o.l); }); a.needsUpdate = l.needsUpdate = true;
    },
  };
}
function soft() { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#ffffffff'); r.addColorStop(.35, '#ffffff88'); r.addColorStop(1, '#ffffff00'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new T.CanvasTexture(c); }
