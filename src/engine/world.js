// The 3D world for one track and one vehicle: renderer, scene, car, ground, scenery, pit, camera, sound.
// world.step(dt) advances everything; the rules plug in through hooks. Nothing here touches the page's HUD.
import * as T from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { clamp, lerp, makeRnd } from '../util.js';
import { buildTrack } from './track.js';
import { makeMaterials, PAINTS } from './materials.js';
import { makeF1 } from './vehicle.js';
import { makeTruck } from './truck.js';
import { makeJunk } from './junk.js';
import { makeGround } from './ground.js';
import { inst, makeScenery, makeBoards } from './scenery.js';
import { makeBarriers, makePuffs } from './barriers.js';
import { makePit, STOP } from './pit.js';
import { makePhysics } from './physics.js';
import { makeCamera } from './camera.js';
import { makeSound } from './sound.js';
import { makeGhostMesh } from './ghost.js';
import { makeRivalCars } from './rivalcars.js';
import { makeWeather } from './weather.js';
import { makeTV } from './tv.js';

const V = (x, y, z) => new T.Vector3(x, y, z);

export function makeWorld({ canvas, trackData, vehData, calm = false, soundOpts = {}, night = false, rain = false, shots = [] }) {
  const t0 = performance.now();
  const trk = buildTrack(trackData.game), tBuild = performance.now() - t0;
  const { P, Nr, SS, TL, atS, at, gy, headOf, PIT } = trk;
  const rnd = makeRnd(7);

  // ---------- renderer and scene (version 1's light)
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  let pixelRatio = Math.min(devicePixelRatio, 2); renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
  const scene = new T.Scene(); scene.background = new T.Color('#8fcdf2'); scene.fog = new T.Fog('#b5def5', 350, 1900);
  const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; scene.environmentIntensity = .55; pm.dispose();
  const hemi = new T.HemisphereLight('#dff2ff', '#5c8a3a', 1); scene.add(hemi);
  const SUN = [9, 17, 11];
  const sun = new T.DirectionalLight('#fff3dc', 3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 60 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .035;
  scene.add(sun, sun.target);

  // ---------- state of the player's car (version 1's fields)
  const S = { x: 0, z: 0, h: 0, v: 0, steer: 0, auto: false, onboard: false, yaw: .6, pitch: .2, dist: 6.2, drag: -9, t: 0, s: 0, lapT: 0, lapOn: false, half: false, best: 0, pit: null, call: false, inLane: null, exitRoad: false, roll: 0, dive: 0, rollV: 0, diveV: 0, heave: 0, heaveV: 0, air: 0, vy: 0, gear: 1, ped: 0, r: 0, rpm: 4, last: 0, lastBot: false, robot: false, modeT: 0 };
  const K = { left: 0, right: 0, up: 0, down: 0 };

  // phones get a lighter car body (same shape, coarser curves)
  const lite = matchMedia('(pointer:coarse)').matches, M = makeMaterials(rain && vehData.model !== 'truck'), veh = (vehData.model === 'truck' ? makeTruck : makeF1)(M, lite, { right: trk.id === 'suzuka' }); scene.add(veh.car);
  const DM = veh.dims; S.dist = DM.cam.dist; S.rpm = vehData.dial.idle;
  const ground = makeGround(trk, rnd, { night, rain }); scene.add(ground.group);
  const scen = makeScenery(trk, M, rnd, night); scene.add(scen.root);
  const bars = makeBarriers(trk, rnd, lite); scene.add(bars.root);
  const puffs = makePuffs(gy, rnd); scene.add(puffs.mesh);
  const pit = makePit(trk, M, veh, scen.beside, { wheelbase: vehData.wheelbase, steerMax: vehData.steerMax, vmax: vehData.vmax ?? Infinity }, rain && vehData.model !== 'truck'); scene.add(pit.root);
  const phys = makePhysics(trk, vehData, DM);
  const boards = makeBoards(trk, phys.plan); scene.add(boards);
  const camera = makeCamera(canvas, S, calm, DM.cam), cam = camera.cam;
  const sound = makeSound(vehData.sound || 'f1', soundOpts);
  // old cars to crush, for the Monster Truck only
  const junk = veh.kind === 'truck' ? makeJunk(trk, rnd, phys.plan) : null; if (junk) scene.add(junk.mesh);
  let rivalCars = null, rivalList = null; // races only
  const weather = night || rain ? makeWeather({ scene, sun, hemi, trk, inst, night, rain, lite, calm, rnd }) : null, tv = makeTV(trk, veh.kind === 'truck' ? 9 : 6.5, shots);
  let ghostMesh = null; // built after the car has its colours

  let snap = true, joy = 0, crewT = null;
  const closeTo = p => { const d = Math.hypot(p.x - S.x, p.z - S.z); return clamp(1.12 - d / 170, 0, 1) ** 1.4; };
  const place = (k, off = 0) => Object.assign(S, { x: P[k].x + Nr[k].x * off, z: P[k].z + Nr[k].z * off, h: headOf(k), v: 0, sl: 0, steer: 0, s: k * SS, drag: -9, pit: null, call: false, inLane: false, exitRoad: false });
  const clearPit = () => { for (const w of veh.wheels) w.spin.visible = true; };
  const ev = { onLapReset: () => { }, onPitChange: () => { } };
  const world = {
    trk, S, K, scene, cam, renderer, veh, M, sound, pit, phys, scen, bars, boards, junk, vehData, PAINTS, COMP: pit.COMP, STOP, tBuild, weather, tv,
    rules: null, // set by the game: { update(dt, now, gas, brk, up: the player's own pedal), after() }
    snap() { snap = true; },
    place,
    spot: null, // a race's grid slot { s, off }, instead of practice's starting place
    reset() { const p = world.spot || trk.g.practice; place(atS(p.s), p.off); if (world.spot) { const c = trk.ctr(p.s); S.x = c.x + c.nx * p.off; S.z = c.z + c.nz * p.off; } clearPit(); if (crewT !== null) { crewT = null; pit.resetColours(); } Object.assign(S, { lapOn: false, half: false, lapT: 0, yaw: S.h + (world.spot ? Math.PI + .35 : .75) }); snap = true; world.rules?.reset?.(); ev.onPitChange(); },
    // practice: a lap from a flying start, at the autopilot's speed about 15 s before the line
    flying() {
      if (S.pit || world.spot) return; let k = trk.N, t = 0; while (t < 15) { k--; t += SS / Math.max(8, phys.plan[k]); }
      place(k); S.v = phys.plan[k]; clearPit(); Object.assign(S, { lapOn: false, half: false, lapT: 0, auto: false, yaw: S.h + Math.PI }); snap = true; world.rules?.reset?.(); ev.onPitChange();
    },
    toTrack(s) { if (S.pit || S.hold) return; place(s == null ? at(S.x, S.z, S.s).k : atS(s)); clearPit(); snap = true; ev.onPitChange(); },
    setAuto(v) { const a = at(S.x, S.z, S.s); if (v && !S.pit && (a.d > 9 && (!S.exitRoad || Math.abs(trk.latP(a) - trk.laneD(trk.pu(a.s))) > PIT.half + 1.5) || !S.exitRoad && Math.cos(S.h - headOf(a.k)) < .5)) world.toTrack(); S.auto = v; if (v) S.robot = true; },
    // box button: stopped, go straight to the lane; moving, call the box for the next pass
    box() {
      if (S.pit || S.hold) return;
      if (Math.abs(S.v) < 2 && !world.spot) { /* in a race there is no short way to the box */ place(atS(PIT.in - 70)); snap = true; S.yaw = S.h + Math.PI; S.lapOn = false; S.half = false; world.rules?.reset?.(); pit.enterPit(S, -70, 42); }
      else S.call = !S.call;
      ev.onPitChange();
    },
    ev,
    ghostMesh: () => ghostMesh,
    nearestStand() { let n = 0, b = scen.stands[0] || V(0, 0, 0); for (const p of scen.stands) { const k = closeTo(p); if (k > n) { n = k; b = p; } } return [n, b]; },
  };
  const hooks = {
    enterPit: (u, v) => { pit.enterPit(S, u, v); ev.onPitChange(); },
    pitMove: dt => pit.pitMove(S, dt, { party: () => sound.party(), gun: () => sound.gun(), joy: j => { joy = j; }, done: () => { S.modeT = 2.2; ev.onPitChange(); } }),
    thud: sp => sound.thud(sp),
  };
  const qc = new T.Quaternion(), bm = new T.Matrix4();

  world.step = dt => {
    const h0 = S.hold && [S.x, S.z, S.h], r = phys.step(S, K, dt, hooks); if (h0) { [S.x, S.z, S.h] = h0; S.v = 0; } // on the grid: the engine revs, the car waits for the lights
    const now = at(S.x, S.z, S.s);
    world.rules?.update(dt, now, r.gas, r.brk, K.up); S.s = now.s; // the lap position is also the hint for the next step's lookups (crossover)
    // car on the ground
    const f = V(Math.cos(S.h), 0, -Math.sin(S.h)), rr = V(-f.z, 0, f.x), h4 = (a, b) => trk.gyAt(S.x + f.x * a + rr.x * b, S.z + f.z * a + rr.z * b, S.s);
    let a1 = h4(DM.front, 0), b1 = h4(DM.rear, 0), r1 = h4(0, DM.halfTrack), l1 = h4(0, -DM.halfTrack);
    // truck: its tyres climb onto the old cars (front-right, front-left, rear-right, rear-left, then the middle)
    const tyres = junk && [[DM.front, DM.halfTrack], [DM.front, -DM.halfTrack], [DM.rear, DM.halfTrack], [DM.rear, -DM.halfTrack], [0, 0]].map(([a, b]) => ({ x: S.x + f.x * a + rr.x * b, z: S.z + f.z * a + rr.z * b }));
    if (junk) { const j = tyres.slice(0, 4).map(p => junk.heightAt(p.x, p.z)); a1 += (j[0] + j[1]) / 2; b1 += (j[2] + j[3]) / 2; r1 += (j[0] + j[2]) / 2; l1 += (j[1] + j[3]) / 2; }
    const car = veh.car; car.position.set(S.x, (a1 + b1 + r1 + l1) / 4, S.z); const fx = V(f.x, (a1 - b1) / (DM.front - DM.rear), f.z).normalize(), rz = V(rr.x, (r1 - l1) / (2 * DM.halfTrack), rr.z).normalize(), uy = rz.clone().cross(fx).normalize(); rz.crossVectors(fx, uy);
    joy = Math.max(0, joy - dt); S.modeT = Math.max(0, S.modeT - dt);
    const pt = S.pit && S.pit.ph !== 'in' ? S.pit.t : null, far2 = Math.hypot(S.x - pit.pitG.position.x, S.z - pit.pitG.position.z) > 150;
    if (pt !== null) crewT = pt; else if (crewT !== null && (far2 || S.pit)) { crewT = null; pit.resetColours(); } else if (crewT !== null) crewT += dt;
    car.position.y += DM.lift * pit.crewStep(crewT, joy, S);
    if (junk) { // the hop after crushing a car: a little flight, then the body settles on landing
      if (snap || S.pit) { S.air = 0; S.vy = 0; }
      else if (dt && (S.air > 0 || S.vy > 0)) { S.vy -= 14 * dt; S.air += S.vy * dt; if (S.air <= 0) { if (S.vy < -2) { S.heaveV += S.vy * .35; sound.thud(-S.vy * 3); } S.air = 0; S.vy = 0; } }
      car.position.y += S.air;
    }
    qc.setFromRotationMatrix(bm.makeBasis(fx, uy, rz)); snap ? car.quaternion.copy(qc) : car.quaternion.slerp(qc, 1 - Math.exp(-14 * dt));
    const body = veh.body, a = Math.abs(S.v), SP = vehData.springs;
    const push = S.hold || r.brk && S.v < .3 ? 0 : r.acc; // what makes the body dive or squat: nothing while the car stands still, whatever the pedals
    if (!SP) { // F1: version 1's small lean and dive
      S.roll = lerp(S.roll, clamp(S.v * S.v / phys.LB * Math.tan(S.steer) * .0011, -.034, .034), 1 - Math.exp(-6 * dt)); S.dive = lerp(S.dive, clamp(push * .001, -.024, .015), 1 - Math.exp(-6 * dt));
      body.rotation.x = S.roll; body.rotation.z = S.dive; body.position.y = calm ? 0 : Math.sin(S.t * 47) * .0015 * Math.min(1, a / 20) + (r.off ? Math.sin(S.t * 31) * .009 * Math.min(1, a / 6) : 0);
    } else if (dt) { // soft body on two damped springs: leans out in corners, squats on the throttle, dives on the brakes
      const w2 = SP.w * SP.w, c = 2 * SP.zeta * SP.w, lat = S.v * S.v / phys.LB * Math.tan(S.steer);
      const tr = clamp(lat * SP.roll, -SP.rollMax, SP.rollMax), tp = clamp(push * SP.pitch, -SP.pitchMax, SP.pitchMax);
      if (r.off && a > 3 && !calm) { S.heaveV += (rnd() - .5) * SP.bump * Math.min(1, a / 15); S.rollV += (rnd() - .5) * SP.bump * .3 * Math.min(1, a / 15); }
      S.rollV += (w2 * (tr - S.roll) - c * S.rollV) * dt; S.roll += S.rollV * dt;
      S.diveV += (w2 * (tp - S.dive) - c * S.diveV) * dt; S.dive += S.diveV * dt;
      S.heaveV += (w2 * 1.6 * (0 - S.heave) - c * S.heaveV) * dt; S.heave += S.heaveV * dt;
      body.rotation.x = S.roll; body.rotation.z = S.dive; body.position.y = DM.bodyY + S.heave;
    }
    for (const w of veh.wheels) { w.spin.rotation.z -= S.v * dt / DM.WR; if (w.front) w.steer.rotation.y = vehData.steerShow ? clamp(S.steer * (1 + a * vehData.steerShow), -vehData.steerMax, vehData.steerMax) : S.steer; } // the truck's wheels are drawn turned more than they are: at speed the real angle is too small to see
    if (r.off && a > 5 && rnd() < dt * 40) puffs.puff(S.x + f.x * (DM.rear - .18) + rr.x * (rnd() < .5 ? DM.halfTrack : -DM.halfTrack), S.z + f.z * (DM.rear - .18) + rr.z * (rnd() < .5 ? DM.halfTrack : -DM.halfTrack), r.onGravel ? '#d8c09a' : '#9fae78');
    // posts: a dry stop against them, not a drive through them (both vehicles)
    if (dt) for (const [px, pz, r] of scen.solids) {
      const dx = px - S.x, dz = pz - S.z; if (dx * dx + dz * dz > 100) continue;
      const fx = Math.cos(S.h), fz = -Math.sin(S.h), lx = dx * fx + dz * fz, lz = -dx * fz + dz * fx, ex = DM.halfLength + r - Math.abs(lx), ez = DM.halfWidth + r - Math.abs(lz);
      if (ex <= 0 || ez <= 0) continue;
      if (ez > .7 && (ex < ez || lx * S.v > 0 && ex < 2.5)) { // nose or tail into it: back off it and stop, with a small bounce
        S.x -= fx * Math.sign(lx) * ex; S.z -= fz * Math.sign(lx) * ex;
        if (Math.sign(S.v) === Math.sign(lx) && Math.abs(S.v) > .3) { const hit = Math.abs(S.v); S.v = -Math.sign(lx) * Math.min(1.5, hit * .1); sound.thud(Math.min(hit, 30)); S.diveV -= .8 * Math.sign(lx); }
      } else { // a glancing touch: pushed aside, the nose turned away (a row of posts, like Monza's old bridge, then works as a wall)
        const out = Math.min(ez, (Math.abs(S.v) + 3) * dt); S.x += fz * Math.sign(lz) * out; S.z -= fx * Math.sign(lz) * out; if (lx * S.v >= 0 && Math.abs(lx) > 1) S.h += Math.sign(lz) * Math.sign(lx) * Math.min(.03, 1.5 * dt);
        if (Math.abs(S.v) > 4) S.v *= Math.exp(-6.3 * dt); if (Math.abs(S.v) > 3) sound.thud(Math.abs(S.v) * .3); } // brushed along its side: it slows down to a crawl, never to a stop
    }
    if (junk) junk.step(dt, S, tyres, sp => { S.v *= .97; S.heaveV += .6; S.rollV += (rnd() - .5) * .8; S.vy = Math.max(S.vy, 2.6 + Math.min(2.4, sp * .06)); sound.crunch(sp); });
    if (junk && dt) { const hit = sp => sound.thud(Math.min(sp, 15)); pit.knockSigns(dt, S, DM, hit); boards.knock(dt, S, DM, hit); } // the truck knocks signs and boards over
    M.rain.emissiveIntensity = r.brk ? 4 : Math.sin(S.t * 14) > 0 ? 1.6 : .2;
    veh.state.waveT = Math.max(0, veh.state.waveT - dt); car.updateMatrixWorld(true); veh.pose(clamp(S.steer * (1 + a * .02), -vehData.steerMax, vehData.steerMax), S.t);
    scen.cheer.uCar.value.set(S.x, S.z); scen.cheer.uT.value = calm ? 0 : S.t; scen.tick(calm ? 0 : S.t);
    bars.step(dt, S, car.position.y, sp => sound.thud(sp), puffs.puff, DM); puffs.step(dt); phys.revs(S, r.gas, dt); sound.engine(S, r.gas, dt);
    const [n, p] = world.nearestStand(); sound.crowd(dt, n, p, cam);
    const bay = S.pit && (S.pit.ph === 'stop' || S.pit.ph === 'in' && PIT.box - S.pit.u < 75);
    camera.update(dt, { car, qc, slope: r.slope, a, off: r.off, gy: (x, z) => trk.gyAt(x, z, S.s), bay, pitSign: PIT.sign * (PIT.back ? -1 : 1), ceil: trk.ceilAt && ((x, z) => trk.ceilAt(x, z, S.s)), steering: K.left || K.right, snap });
    if (S.tv && !S.pit && !S.exitRoad) tv.place(cam, S, car.position.y, snap ? 0 : dt); else tv.off(); // autopilot only (the HUD sees to it); in the pits the garages would hide the car, so the pit's own camera stays on
    weather?.step(dt, S, DM.halfWidth, rivalList, cam, canvas.clientHeight || 600);
    // the sun's direction (x east, y up, z south): south-east and about 50 degrees up, unless the track says otherwise
    const cy = car.position.y, sd = trk.g.sun || SUN; sun.position.set(S.x + sd[0], cy + sd[1], S.z + sd[2]); sun.target.position.set(S.x, cy, S.z); snap = false;
    world.rules?.after?.(); rivalCars?.draw(cam, dt);
    return { now, ...r };
  };

  // automatic quality: if frames are slow for a while, draw fewer pixels, then drop soft shadows, then use the simple models for all but the nearest rivals
  let slowT = 0, fastT = 0, level = 0;
  world.quality = frameMs => {
    if (frameMs > 37) { // slower than 27 a second (a phone saving battery runs at a steady 30)
      slowT += frameMs / 1000; fastT = 0; } else { fastT += frameMs / 1000; slowT = Math.max(0, slowT - frameMs / 4000); }
    if (slowT > 3 && level < (rivalCars ? 5 : 4)) {
      level++; slowT = 0;
      if (level <= 3 && pixelRatio <= .6) level = 4; // no pixels left to save
      if (level <= 3) { pixelRatio = Math.max(.6, pixelRatio * .75); renderer.setPixelRatio(pixelRatio); world.size(); }
      else if (level === 5) rivalCars.simple(); else { renderer.shadowMap.type = T.BasicShadowMap; sun.shadow.mapSize.set(1024, 1024); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    }
  };
  world.qualityLevel = () => level;
  world.size = () => { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  world.draw = () => renderer.render(scene, cam);
  world.buildGhost = () => { ghostMesh = makeGhostMesh(veh, trk.gyAt); scene.add(ghostMesh.holo); return ghostMesh; };
  world.addRivals = rivals => { rivalList = rivals.cars; rivalCars = world.rivalCars = makeRivalCars({ trk, rivals, dims: DM, kind: veh.kind, lite, calm }); scene.add(rivalCars.group); };
  world.dispose = () => {
    camera.dispose(); sound.close();
    scene.traverse(o => { o.geometry?.dispose(); const m = o.material; if (m) (Array.isArray(m) ? m : [m]).forEach(x => { for (const k in x) if (x[k]?.isTexture) x[k].dispose(); x.dispose(); }); });
    for (const u of Object.values(ground.uniforms)) u.value?.dispose?.();
    scene.environment?.dispose(); renderer.dispose(); renderer.forceContextLoss?.();
  };
  world.size();
  return world;
}
