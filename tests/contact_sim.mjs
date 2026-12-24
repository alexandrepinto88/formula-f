// Contact between the player's car and a rival, in Node: real player physics on a straight, throttle held, one rival.
// Prints both speeds over time, the deepest overlap and how long they stay stuck together.
//   node --import ./tools/three-loader.mjs tests/contact_sim.mjs [vehicle]
import fs from 'node:fs';
import { buildTrack } from '../src/engine/track.js';
import { makePace } from '../src/engine/pace.js';
import { makeRivals } from '../src/engine/rivals.js';
import { makePhysics } from '../src/engine/physics.js';

const J = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url))), V = process.argv[2] || 'f1';
const dims = V === 'truck' ? { halfWidth: 2, halfLength: 3.3, front: 1.86, rear: -1.86 } : { halfWidth: 1, halfLength: 3.2, front: 1.75, rear: -1.72 };
const D = J('difficulty.json'), trk = buildTrack(J('tracks/monza.json').game), veh = J(`vehicles/${V}.json`), pace = makePace(trk, veh, dims.halfWidth, 'centre');
const L = { ...D.levels.medio, mistake: 0, vary: 0, laneSpread: 0 };
// how deep two boxes are inside each other (0: apart)
export function overlap(a, b) {
  const ax = o => [[Math.cos(o.h), -Math.sin(o.h)], [Math.sin(o.h), Math.cos(o.h)]], A = ax(a), B = ax(b), dx = b.x - a.x, dz = b.z - a.z, HL = dims.halfLength, HW = dims.halfWidth; let m = 1e9;
  for (const [x, z] of [...A, ...B]) { const ext = f => HL * Math.abs(f[0][0] * x + f[0][1] * z) + HW * Math.abs(f[1][0] * x + f[1][1] * z); m = Math.min(m, ext(A) + ext(B) - Math.abs(dx * x + dz * z)); }
  return Math.max(0, m);
}
// the start of the longest stretch with no corner
let START = 0; { let run = 0, best = 0; for (let i = 0; i < trk.N; i++) { run = Math.abs(trk.curv[i]) < .0006 ? run + 1 : 0; if (run > best) { best = run; START = (i - run + 6) * trk.SS; } } console.log('straight from', Math.round(START), 'm, length', Math.round(best * trk.SS)); }
const v0 = V === 'truck' ? 42 : 70, cases = {
  'rear, 5 m/s faster': { ds: 9, lat: 0, dv: 5, dh: 0, turn: 0 },
  'rear, 20 m/s faster': { ds: 14, lat: 0, dv: 20, dh: 0, turn: 0 },
  'side by side, leaning in': { ds: 0, lat: 2 * dims.halfWidth + .4, dv: 0, dh: 0, turn: -1 },
  'nose into its side, 8 degrees': { ds: 3, lat: 2 * dims.halfWidth + .8, dv: 2, dh: -.14, turn: -.4 },
  'rear, half a car to the side': { ds: 9, lat: dims.halfWidth * 1.2, dv: 5, dh: 0, turn: 0 },
};
for (const [name, c] of Object.entries(cases)) {
  const rv = makeRivals({ trk, veh, dims, pace, field: [{ num: 1, colour: '#fff', plan: pace.at(.8), skill: .8 }], L, laps: 9, rnd: () => .5 }), r = rv.cars[0], ph = makePhysics(trk, veh, dims);
  const s0 = START; r.p = r.s = s0 + c.ds; r.lat = 0; r.v = v0; r.react = 0;
  const p = trk.ctr(s0), k = trk.atS(s0), S = { x: p.x - p.nx * c.lat, z: p.z - p.nz * c.lat, h: trk.headOf(k) + c.dh, v: v0 + c.dv, steer: 0, t: 0, s: s0, auto: false, pit: null, inLane: null };
  const K = { left: c.turn > 0 ? 1 : 0, right: c.turn < 0 ? 1 : 0, up: 1, down: 0 }; let deep = 0, stuck = 0, out = [], minP = 1e9, minR = 1e9;
  for (let i = 0; i < 240; i++) {
    if (i === 40) { K.right = K.left = 0; S.auto = true; } S.aim = S.auto ? S.keep : 0; S.keep ??= 0; if (i === 40) { const b = trk.at(S.x, S.z, S.s); S.aim = S.keep = b.side ? -b.d : b.d; } ph.step(S, K, 1 / 60, { enterPit() { }, thud() { }, pitMove: () => 0 }); const a = trk.at(S.x, S.z, S.s), h = trk.headOf(a.k), n = trk.Nr[a.k]; S.s = a.s;
    const pl = { s: a.s, lat: a.side ? -a.d : a.d, v: S.v * Math.cos(S.h - h), dh: S.h - h, nx: n.x, nz: n.z, on: true, n: 999, room: [9, 9] };
    rv.step(1 / 60, 20 + i / 60, pl); rv.touch(S, pl, 1 / 60); const o = overlap(S, r); deep = Math.max(deep, o); if (o > .25) stuck++; minP = Math.min(minP, S.v); minR = Math.min(minR, r.v);
    if (i % 40 === 39) out.push(`${(S.v * 3.6).toFixed(0)}/${(r.v * 3.6).toFixed(0)}`);
  }
  console.log(name.padEnd(32), `start ${((v0 + c.dv) * 3.6).toFixed(0)}/${(v0 * 3.6).toFixed(0)}`, '| every 0.67 s player/rival km/h', out.join(' '), '| lowest', (minP * 3.6).toFixed(0), (minR * 3.6).toFixed(0), '| deepest', deep.toFixed(2), 'm, overlapped', (stuck / 60).toFixed(1), 's');
}
