// Whole races without drawing, in Node: do all finish, does anybody overlap or jam, how often does a given player win.
// The "player" is one more rail car starting last with a chosen lap time (player pace as a share of the autopilot's lap).
//   node --import ./tools/three-loader.mjs tests/race_sim.mjs [track] [vehicle] [level] [rivals] [races]
import fs from 'node:fs';
import { buildTrack } from '../src/engine/track.js';
import { makePace } from '../src/engine/pace.js';
import { makeRivals } from '../src/engine/rivals.js';
import { makeField } from '../src/rules/difficulty.js';
import { makeRnd } from '../src/util.js';

const J = f => JSON.parse(fs.readFileSync(new URL('../data/' + f, import.meta.url))), D = J('difficulty.json');
const DIMS = { f1: { halfWidth: 1, halfLength: 3.2 }, truck: { halfWidth: 2, halfLength: 3.3 } };
const [, , T = 'interlagos-v1', V = 'f1', LV = 'medio', NR = '21', RACES = '5', ...PACES] = process.argv;
const trk = buildTrack(J(`tracks/${T}.json`).game), veh = J(`vehicles/${V}.json`), dims = DIMS[V], pace = makePace(trk, veh, dims.halfWidth, D.levels[LV].line), laps = D.race.laps[V];
const off = { on: false, s: 0, lat: 0, v: 0 };
for (const pt of PACES.length ? PACES.map(Number) : [0]) {
  const pos = []; let overlap = 0, jams = 0, unfinished = 0, last = 0, lapT = [], t0 = performance.now(), steps = 0, passes = 0;
  for (let r = 0; r < +RACES; r++) {
    const rnd = makeRnd(11 + r * 977), { L, field } = makeField({ D, level: LV, vehicle: V, pace, count: +NR, taken: 7, rnd });
    if (pt) field.push({ num: 7, skill: 1, plan: pace.forTime(pt), me: true });
    const R = makeRivals({ trk, veh, dims, pace, field, L, laps, rnd }); let t = 0, prev = R.cars.map(c => c.n).join();
    while (t < 1500 && R.cars.some(c => !c.done)) {
      R.step(1 / 60, t += 1 / 60, off); steps++;
      if (steps % 30 === 0) { for (const a of R.cars) for (const b of R.cars) if (a.n < b.n && Math.abs(R.rel(a.s - b.s)) < 2 * dims.halfLength - .6 && Math.abs(a.lat - b.lat) < 2 * dims.halfWidth - .3 && !a.ghost && !b.ghost) overlap++; jams += R.cars.filter(c => c.ghost).length; const o = [...R.cars].sort((a, b) => b.p - a.p).map(c => c.n).join(); if (o !== prev) passes++; prev = o; }
    }
    unfinished += R.cars.filter(c => !c.done).length; const o = [...R.cars].sort((a, b) => a.t - b.t); last = Math.max(last, o.at(-1).t); lapT.push(o[0].t / laps);
    if (pt) pos.push(o.findIndex(c => c.me) + 1);
  }
  console.log(T, V, LV, `${NR} rivals`, pt ? `player ${pt}s: win ${pos.filter(x => x === 1).length}/${pos.length} podium ${pos.filter(x => x < 4).length} places ${pos.join(' ')}` : '', `winner avg lap ${(lapT.reduce((a, b) => a + b) / lapT.length).toFixed(1)}, last home ${last.toFixed(0)}s, unfinished ${unfinished}, overlaps ${overlap}, jams ${jams}, order changes ${passes}, ${((performance.now() - t0) / steps * 1000).toFixed(0)} us/step`);
}
