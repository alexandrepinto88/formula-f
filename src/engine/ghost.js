// The hologram: a see-through copy of the car that replays the best lap, green on the throttle,
// white off the pedals, red on the brakes. Version 1's look.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, sstep } from '../util.js';

const V = (x, y, z) => new T.Vector3(x, y, z);

export function makeGhostMesh(veh, gy) {
  const { WR, front: F, rear: R, halfTrack: H } = veh.dims, FADE = Math.max(1, veh.dims.halfWidth); // bigger vehicles fade from further away
  const holo = new T.Group(), holoW = [];
  const holoM = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { t: { value: 0 }, a: { value: 1 }, k: { value: new T.Color('#fff') } },
    vertexShader: 'varying vec3 n,v;varying float y;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=-p.xyz;y=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform float t,a;uniform vec3 k;varying vec3 n,v;varying float y;void main(){float f=pow(1.-abs(dot(normalize(n),normalize(v))),1.6),l=.5+.5*sin(y*70.-t*7.);vec3 c=mix(k*.8,mix(k,vec3(1.),.3),f*.6+l*.2);gl_FragColor=vec4(c,a*(.58+.36*f+.1*l));\n#include <colorspace_fragment>\n}',
  });
  const holoZ = new T.MeshBasicMaterial({ colorWrite: false, transparent: true });
  {
    veh.car.updateMatrixWorld(true);
    const pack = root => { const inv = root.matrixWorld.clone().invert(), l = []; root.traverse(o => { if (!o.isMesh || o.material === veh.nm || !o.visible) return; let g = o.geometry.clone(); if (g.index) g = g.toNonIndexed(); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); g.morphAttributes = {}; g.applyMatrix4(inv.clone().multiply(o.matrixWorld)); l.push(g); }); return mergeGeometries(l); };
    const add = (g, to) => { const a = new T.Mesh(g, holoZ), b = new T.Mesh(g, holoM); a.renderOrder = 5; b.renderOrder = 6; to.add(a, b); };
    { const b = new T.Group(); b.position.copy(veh.body.position); add(pack(veh.body), b); holo.add(b); }
    const wheelGroups = new Set(veh.wheels.map(w => w.steer));
    for (const o of veh.car.children) if (o !== veh.body && !wheelGroups.has(o)) { const b = new T.Group(); b.position.copy(o.position); add(pack(o), b); holo.add(b); } // axles and shocks of the truck
    for (const w of veh.wheels) { const st = new T.Group(), sp = new T.Group(); st.position.copy(w.steer.position); st.add(sp); add(pack(w.spin), sp); holo.add(st); holoW.push({ st, sp, front: w.front }); }
    holo.visible = false;
  }
  const gm = new T.Matrix4(), hGo = new T.Color('#00d84a'), hOff = new T.Color('#ffffff'), hStop = new T.Color('#ff1426'), hNow = holoM.uniforms.k.value;
  let pedNow = 0, pedT = 0;
  // place it: position, heading, steering, distance run (for the wheels), pedal (-1..1), distance to the player's car
  function show(x, z, h, st, run, ped, d, t, calm) {
    const dt = clamp(t - pedT, 0, .1); pedT = t; pedNow = lerp(pedNow, ped, 1 - Math.exp(-14 * dt)); hNow.copy(hOff).lerp(pedNow > 0 ? hGo : hStop, Math.min(1, Math.abs(pedNow) * 1.05));
    const f = V(Math.cos(h), 0, -Math.sin(h)), r = V(-f.z, 0, f.x), g4 = (q, w) => gy(x + f.x * q + r.x * w, z + f.z * q + r.z * w, run), y1 = g4(F, 0), y2 = g4(R, 0), y3 = g4(0, H), y4 = g4(0, -H);
    const fx = V(f.x, (y1 - y2) / (F - R), f.z).normalize(), rz = V(r.x, (y3 - y4) / (2 * H), r.z).normalize(), uy = rz.clone().cross(fx).normalize(); rz.crossVectors(fx, uy);
    holo.position.set(x, (y1 + y2 + y3 + y4) / 4 + .02, z); holo.quaternion.setFromRotationMatrix(gm.makeBasis(fx, uy, rz));
    for (const w of holoW) { w.sp.rotation.z = -run / WR; if (w.front) w.st.rotation.y = st; }
    // fade while it overlaps the car, so it never hides the road
    holoM.uniforms.a.value = lerp(.12, 1, sstep(d, 1.5 * FADE, 7 * FADE)); holoM.uniforms.t.value = calm ? 0 : t; holo.visible = true;
  }
  return { holo, show, colour: () => '#' + hNow.getHexString() };
}
