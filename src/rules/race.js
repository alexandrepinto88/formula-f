// Race ("Corrida"): the grid, five red lights, laps, live positions, light contact, finish and the result table.
// The same interface as practice, so the world and the HUD treat both alike.
import { clamp } from '../util.js';
import { gridSlot } from '../engine/rivals.js';
import { makeTiming } from './timing.js';

const MEDALS = ['ouro', 'prata', 'bronze'];

// pacer: the speeds of the best rival, point by point. The autopilot keeps to about that, so on easy it does not run away from everybody
// put(s): puts the car back on the road at a lap position. on: { lights(n), go(), last(), finish(result) }, for the HUD
export function makeRace({ trk, S, dims, rivals, laps, number, valid, say, thud, lamps, put, on, pacer, rnd = Math.random }) {
  const { TL, WD, headOf, Nr, side } = trk, RAIL = dims.halfWidth - .6, slot = gridSlot(trk, dims, rivals.cars.length), rel = rivals.rel;
  const timing = makeTiming([...rivals.cars.map(c => c.p), slot.p], laps * TL + 400); // every car's time over every point; the player is the last one
  const pl = { s: 0, lat: 0, v: 0, on: true, dh: 0, nx: 0, nz: 0, n: 999, room: [9, 9] };
  let phase = 'grid', t = 0, lit = 0, out = 0, clock = 0, prog = slot.p, prev = 0, good = 0, done = 0, helped = false, thudT = -9, result = null, warned = false, pos = rivals.cars.length + 1;
  const setLamps = n => { if (lamps) lamps.forEach((m, i) => { m.emissiveIntensity = i < n * 2 ? 3.2 : 0; }); };
  const lapNow = () => clamp(Math.floor(prog / TL) + 1, 1, laps);
  const ahead = r => r.done && phase !== 'done' || r.p > prog;

  function reset() { // on the grid, before the first step (the world has just put the car on its slot)
    prev = good = ((slot.p % TL) + TL) % TL; prog = slot.p; S.hold = true; S.lapOn = false; S.lapT = S.last = S.best = 0; S.tow = S.aim = 0; S.cap = Infinity; out = 6.6 + .7 + rnd() * 1.6; setLamps(0);
  }
  function finish(dt) {
    phase = 'done'; const mine = clock - Math.max(0, prog - laps * TL) / Math.max(1, S.v);
    const rows = [{ num: number(), me: true, t: mine }, ...rivals.cars.map(c => ({ num: c.num, colour: c.colour, t: rivals.finishTime(c, clock - dt) }))] /* the rivals have not moved yet in this step */;
    rows.sort((a, b) => a.t - b.t); rows.forEach((r, i) => { r.pos = i + 1; r.gap = r.t - rows[0].t; });
    pos = rows.find(r => r.me).pos; result = { rows, pos, laps, helped, medal: valid && !helped ? MEDALS[pos - 1] || null : null, best: S.best };
    S.auto = true; S.robot = true; on.finish(result);
  }
  // the autopilot in a race: keeps its distance to the car in front and goes round it where there is room
  let aim = 0;
  function follow(dt, k) {
    S.cap = Infinity; if (!S.auto && !S.help || !pl.on) { S.aim = aim = 0; return; }
    if (S.auto && pacer && phase === 'race') S.cap = pacer[k] * (pos > 1 ? 1.2 : 1); // catches up a little, but once in front it only just stays there
    const W = 2 * dims.halfWidth, L = 2 * dims.halfLength, R = WD[0][k] - W / 2 - .3, Lf = -(WD[1][k] - W / 2 - .3); let b = null, bd = 45, want = 0;
    for (const r of rivals.cars) { const d = rel(r.s - pl.s); if (d > -L - 1 && d < bd && Math.abs(r.lat - (d < L + 1 ? pl.lat : want)) < W + (d < L + 1 ? 1.2 : .3)) { b = r; bd = d; } }
    if (b) { const r = b.lat + W + .6, l = b.lat - W - .6, side = bd < L + 1 ? pl.lat > b.lat : r <= R && (l < Lf || Math.abs(r - pl.lat) < Math.abs(l - pl.lat)); want = clamp(side ? r : l >= Lf || bd < L + 1 ? l : pl.lat, Lf, R); } // always a place on the road: with no room on either side the car stays where it is, and no further out
    aim += clamp(want - aim, -3 * dt, 3 * dt); S.aim = aim;
    for (const r of rivals.cars) { const d = rel(r.s - pl.s), gap = d - L; if (d > 0 && gap < 60 && Math.abs(r.lat - pl.lat) < W + .2) S.cap = Math.min(S.cap, gap < 1.5 ? Math.max(0, r.v - 1) : Math.sqrt(r.v ** 2 + 16 * (gap - 1.5))); }
  }
  let lost = 0; // steering help: how long the car has been going nowhere with the throttle down
  function update(dt, now, gas, brk, up) {
    const a = now, k = a.k, h = headOf(k);
    if (phase === 'grid') {
      if (dt) { t += dt; S.drag = S.t; const n = clamp(Math.floor(t - 1.6), 0, 5); if (n !== lit) { lit = n; setLamps(n); on.lights(n); } if (t >= out) { phase = 'race'; S.hold = false; S.drag = -9; S.lapOn = true; setLamps(0); on.go(); } }
      S.s = a.s;
    } else {
      clock += dt; S.lapT += phase === 'race' ? dt : 0;
      const jump = rel(a.s - prev);
      if (Math.abs(jump) > Math.max(60, Math.abs(S.v) * dt * 4) && !S.pit) { // it came out on another part of the lap: a short cut (or a long way back)
        put(good); prog += rel(good - prev); prev = good; say('Você cortou o caminho e voltou para a pista.');
      } else { prog += jump; prev = a.s; S.s = a.s; if (a.d < WD[a.side][k] + 1.5) good = a.s; }
      if (S.auto && phase === 'race') helped = true;
      // steering help: against a wall, or turned round by a knock, the car comes back to the road by itself
      if (S.help && !S.auto && !S.pit) {
        // stopped counts in full; the slow turn on the grass, which normally ends well, counts little
        // behind the pit wall without a stop (it ran wide there): counts in full too, the wall would hold it at a crawl to its end
        const v = Math.abs(S.v); lost = S.inLane && !S.exitRoad ? lost + dt : !up ? Math.max(0, lost - 2 * dt) : v < .6 || v > 2.5 && Math.cos(S.h - h) < -.2 ? lost + dt : v < 2.5 ? lost + .25 * dt : Math.max(0, lost - 2 * dt);
        if (lost > 1.4) { lost = 0; let s = prev; for (let i = 0; i < 8 && rivals.cars.some(c => !c.ghost && Math.abs(rel(c.s - s)) < 2 * dims.halfLength + 1.5 && Math.abs(c.lat) < 2 * dims.halfWidth + .5); i++) s = (s - 4 + TL) % TL; put(s); // behind whoever is there
          say('De volta para a pista!'); }
      }
      const full = Math.floor(prog / TL);
      if (phase === 'race' && full > done) {
        const over = Math.min(dt, (prog - full * TL) / Math.max(1, S.v)); done = full; S.last = S.lapT - over; S.lastBot = false; if (full > 1 || slot.p < 0) S.best = S.best ? Math.min(S.best, S.last) : S.last; S.lapT = over;
        if (done >= laps) finish(dt); else if (done === laps - 1 && !warned) { warned = true; on.last(); }
      }
    }
    S.ped = 0;
    Object.assign(pl, { s: S.s, lat: a.side ? -a.d : a.d, dh: S.h - h, v: S.v * Math.cos(S.h - h), nx: Nr[k].x, nz: Nr[k].z, on: !S.pit && !(S.exitRoad && a.d > WD[a.side][k]) && a.d < WD[a.side][k] + 6 });
    pl.room[0] = side[1].B[k] - RAIL + pl.lat; pl.room[1] = side[0].B[k] - RAIL - pl.lat;
    if (phase === 'grid') return;
    rivals.step(dt, clock, pl);
    const bump = rivals.touch(S, pl, dt); if (bump && S.t - thudT > .3) { thudT = S.t; thud(bump); }
    S.tow = rivals.tow(pl);
    for (const r of rivals.cars) timing.pass(r.n, r.p, clock); timing.pass(rivals.cars.length, prog, clock);
    // the autopilot keeps its distance too
    follow(dt, k);
    if (phase === 'race') pos = 1 + rivals.cars.filter(ahead).length;
  }
  return {
    race: true, update, reset, ghostStep() { }, slot,
    ghost: null, delta: null, holoOn: false, toggleHolo: () => false, ped: [],
    get phase() { return phase; }, get pos() { return pos; }, get lap() { return lapNow(); }, get clock() { return clock; }, get prog() { return prog; }, get result() { return result; }, get helped() { return helped; },
    laps, total: rivals.cars.length + 1, rivals,
    taken: n => rivals.cars.some(c => c.num === n),
    // the car just in front, and the nearest one behind (for when the player leads): number, gap in seconds (null in the
    // first metres, when they have no point in common yet) and how many whole laps
    next() { let b = null; for (const r of rivals.cars) if (!r.done && r.p > prog && (!b || r.p < b.p)) b = r; return b && { num: b.num, gap: timing.since(b.n, prog, clock), lap: Math.floor((b.p - prog) / TL) }; },
    behind() { let b = null; for (const r of rivals.cars) if (r.p <= prog && (!b || r.p > b.p)) b = r; return b && { num: b.num, gap: timing.since(rivals.cars.length, b.p, clock), lap: Math.floor((prog - b.p) / TL) }; },
    skipLights() { t = out - .02; }, // for the checks
  };
}
