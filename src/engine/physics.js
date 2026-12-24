// Driving: version 1's car physics, unchanged so lap times stay comparable, with its numbers read from data/vehicles.
// Also the autopilot (the "Médio" line: centre of the road) and the walls and rails.
import { clamp, lerp, wrap, pull } from '../util.js';

export function makePhysics(trk, veh, dims) {
  const { P, Nr, N, SS, ix, curv, at, side, WD, kerb, PIT, pu, laneD, inPit, walled, headOf, latP, CAP } = trk, ps = PIT.sign;
  const LB = veh.wheelbase, [g0, g1] = veh.grip, SM = veh.steerMax, E = veh.engine, [b0, b1] = veh.brake, AP = veh.autopilot;
  const WET = veh.wet || 0; // how far past the grip the steering may go on a wet road (0: dry, version 1's handling)
  const SLIDE = trk.g?.walls === 'slide';
  const grip = v => g0 + g1 * v * v;
  const [G0, G1] = PIT.grab || [15, 105];
  // how far the car's centre may go: its side touches the rail or the pit wall (version 1: 0.4 and 1.25 for the F1)
  const railIn = dims.halfWidth - .6, wallGap = dims.halfWidth + .25, AXL = dims.front;
  // speed the autopilot may carry at each point, braking planned backwards
  const plan = curv.map(c => { const k = Math.max(Math.abs(c), .0005) * 1.04, a = AP.gripUse; return k <= a * g1 + .0022 ? AP.top : Math.min(AP.top, Math.sqrt(a * g0 / (k - a * g1))); });
  for (let i = 2 * N; i > 0; i--) plan[ix(i - 1)] = Math.min(plan[ix(i - 1)], Math.sqrt(plan[ix(i)] ** 2 + 2 * AP.brake * SS));
  // speed the autopilot may carry down the pit exit road, which turns tighter than the track
  const left = PIT.q ? 1 : -1;
  const planX = curv.map((c, i) => { const D = (inPit(i) ? laneD(pu(i * SS)) : 0) * left, k = Math.max(.0008, Math.abs(c / (1 - c * D))); return Math.min(AP.exitTop, Math.sqrt(AP.exitGripUse * g0 / k)); });
  for (let i = 2 * N; i > 0; i--) planX[ix(i - 1)] = Math.min(planX[ix(i - 1)], Math.sqrt(planX[ix(i)] ** 2 + 2 * AP.exitBrake * SS));

  // one step. K: pedals and steering (0/1). hooks: enterPit(u,v), pitMove(dt) -> acc, thud(speed). Returns what the rest of the game needs.
  function step(S, K, dt, hooks) {
    S.t += dt; let turn = K.left - K.right, gas = K.up, brk = K.down; const x0 = S.x, z0 = S.z;
    const a0 = at(S.x, S.z, S.s), k = a0.k, sd = side[a0.side], u0 = pu(a0.s), lv = u0 < PIT.end && a0.side === PIT.q && Math.abs(a0.d - laneD(u0)) < PIT.half + .6, e = a0.d - WD[a0.side][k];
    const onGravel = !lv && sd.grav[k] > .5 && e > 4.2 && e < sd.B[k], paved = lv || sd.grav[k] < -.5 && e < sd.B[k] + 2, off = e > (kerb[k] ? 1.6 : .4) && !paved, mu = !off ? 1 : onGravel ? veh.mu.gravel : veh.mu.grass, G = grip(S.v) * mu;
    if (!S.pit && dt && S.v > 4 && u0 < PIT.end && Math.cos(S.h - headOf(k)) > .7) {
      if (S.call && u0 < 40 && a0.d < WD[a0.side][k] + 3) hooks.enterPit(u0, S.v);
      // driving into the lane takes the car in: version 1's window, or a track's own (grab: [from, to] in metres after the
      // entry, and the car must be inside the lane itself, not just off the road). With the steering help only the Box button leads there
      else if (!S.help && a0.side === PIT.q && u0 > G0 && u0 < G1 && a0.d > WD[PIT.q][k] + 1.4 && (!PIT.grab || a0.d > laneD(u0) - PIT.half)) hooks.enterPit(u0, S.v);
    }
    const lim = Math.min(SM, Math.atan(LB * G * (WET && !S.auto && !S.help ? 1 + WET : 1) / Math.max(1, S.v * S.v)));
    if (S.pit) { /* the pit lane drives the car */ }
    else if (S.auto || S.help) { // help (easy races): the car steers itself, the player only has the pedals
      const L = 6 + S.v * .3, q = ix(k + Math.round(L / SS)), of = S.exitRoad ? laneD(pu(q * SS)) * ps : S.aim || 0 /* races: metres to the right, to go round a slower car */, p = { x: P[q].x + Nr[q].x * of, z: P[q].z + Nr[q].z * of }, er = wrap(Math.atan2(-(p.z - S.z), p.x - S.x) - S.h), D2 = Math.hypot(p.x - S.x, p.z - S.z);
      if (S.help && gas && brk) { if (S.v > 8) gas = 0; else brk = 0; } // both pedals: it slows down, but never stands still
      const pl = S.exitRoad ? planX : plan, vt = Math.min(pl[k], pl[ix(k + 1)], S.cap ?? Infinity); if (S.auto) { gas = S.v < vt ? 1 : 0; brk = S.v > vt + 1 ? 1 : 0; }
      // the help only steers: speed is the player's (owner's rule: holding the throttle, the car runs wide and comes back, it never
      // brakes or lifts by itself). Only when it has all but stopped off the road does it turn on the spot towards it, without pushing into the wall
      if (S.help && !S.auto && off) { if (gas && Math.abs(S.v) < 9) { S.h += clamp(er, -1.6 * dt, 1.6 * dt); if (Math.abs(er) > .5) gas = 0; } }
      // backwards with the help: the tail follows the road
      const back = -1.5 * wrap(headOf(k) - clamp((a0.side ? -a0.d : a0.d) * .08, -.5, .5) - S.h);
      S.steer += clamp(clamp(S.v < -.5 ? back : Math.atan(2 * LB * Math.sin(er) / D2), -lim, lim) - S.steer, -2.5 * dt, 2.5 * dt);
    } else { const want = turn * lim, r = Math.max(lim, .02) * (turn && Math.sign(turn) !== -Math.sign(S.steer) ? 3.6 : 7) * dt; S.steer += clamp(want - S.steer, -r, r); }
    const gy = (x, z) => trk.gyAt(x, z, S.s), f0x = Math.cos(S.h), f0z = -Math.sin(S.h), yF = gy(S.x + f0x * AXL, S.z + f0z * AXL), yB = gy(S.x - f0x * AXL, S.z - f0z * AXL), slope = (yF - yB) / (2 * AXL), av = Math.abs(S.v);
    let acc = 0;
    if (S.pit) { acc = hooks.pitMove(dt); gas = acc > 1 ? 1 : 0; brk = acc < -3 ? 1 : 0; }
    else {
      if (gas) acc += S.v < 0 ? E.reverse : pull(E, av) * (off ? E.offroad : 1); if (brk) acc -= S.v > .3 ? (b0 + b1 * S.v * S.v) * mu : (S.v > -(E.reverseTop ?? 8) ? 7 : 0); acc -= veh.drag * S.v * av * (1 - (S.tow || 0)); /* tow: slipstream, races only */ if (!gas && !brk) acc -= clamp(S.v * 2, -veh.coast, veh.coast);
      if (onGravel) acc -= clamp(S.v * 3, -1, 1) * (veh.gravelDrag[0] + av * veh.gravelDrag[1]); else if (off) acc -= clamp(S.v * 3, -1, 1) * (veh.grassDrag[0] + av * veh.grassDrag[1]); if (gas || brk || av > 1) acc -= 9.8 * slope;
      // wheels on a kerb: a light brake, more the further the car is on it (owner's wish; version 1's kerbs were free)
      const ke = !off && !lv && kerb[k] && veh.kerbDrag ? clamp((e + dims.halfWidth) / (dims.halfWidth + .6), 0, 1) : 0; S.kerb = ke; if (ke) acc -= clamp(S.v * 3, -1, 1) * ke * (veh.kerbDrag[0] + av * veh.kerbDrag[1]);
      const v0 = S.v; S.v += acc * dt; if (brk && v0 > .3 && S.v < 0) S.v = 0; if (!gas && !brk && v0 * S.v <= 0) S.v = 0;
      const yaw = S.v / LB * Math.tan(S.steer) * dt; S.h += yaw;
      if (WET && S.v > 3) {
        // wet road: the car may point elsewhere than it travels (S.sl). Its path can only bend as fast as the grip left
        // over by the throttle or the brakes allows; ask for more and the tail comes round, until it is caught
        const used = Math.min(.8, Math.abs(acc) / (G * 1.25)), turnable = G * Math.sqrt(1 - used * used) / S.v * dt; S.sl = (S.sl || 0) + yaw;
        S.sl -= clamp(S.sl * (1 - Math.exp(-10 * dt)), -turnable, turnable); const back = S.sl * (1 - Math.exp(-1.1 * dt)); S.h -= back; S.sl = clamp(S.sl - back, -.85, .85);
        S.v -= Math.abs(Math.sin(S.sl)) * G * .45 * dt; const th = S.h - S.sl; S.x += Math.cos(th) * S.v * dt; S.z -= Math.sin(th) * S.v * dt;
      } else { S.sl = 0; S.x += Math.cos(S.h) * S.v * dt; S.z -= Math.sin(S.h) * S.v * dt; }
    }
    // two streets side by side (Monaco's hairpin): a fast car must not come out on the other side of the rail between them
    if (SLIDE && !S.pit) { const j = at(S.x, S.z, S.s).s - a0.s; if (Math.abs(((j % trk.TL) + trk.TL * 1.5) % trk.TL - trk.TL / 2) > 60) { S.x = x0; S.z = z0; S.v *= .3; } }
    if (S.exitRoad && u0 > PIT.end - 8 && u0 < PIT.end + 300) S.exitRoad = false;
    const bounce = (a, nx, nz, inc, k2) => { if (dt && inc > 0) { if (inc > .2 && Math.abs(S.v) > 6) hooks.thud(Math.abs(S.v)); if (inc > .55) S.v *= -.22; else { S.v *= (1 - Math.min(.9, inc * 4 / 60 + inc * k2)) ** (dt * 60); const tan = headOf(a.k) + (Math.cos(S.h - headOf(a.k)) < 0 ? Math.PI : 0); S.h += wrap(tan - S.h) * Math.min(1, 6 * dt); } } };
    // pit wall: solid from either side
    if (!S.pit) {
      const a = at(S.x, S.z, S.s), w = walled(a.k) && a.side === PIT.q; if (!walled(a.k)) S.inLane = null; else if (S.inLane === null) S.inLane = a.side === PIT.q && a.d > PIT.wall;
      if (w || walled(a.k) && S.inLane) {
        const lat = latP(a), over = S.inLane ? (PIT.back && trk.garage(a.k) ? PIT.bay - 3.9 /* the garage doors stand in front of the wall */ : PIT.wall) + wallGap - lat : lat - (PIT.wall - wallGap);
        if (over > 0) { const sg = S.inLane ? 1 : -1, nx = Nr[a.k].x * ps * sg, nz = Nr[a.k].z * ps * sg, m = Math.min(over, (Math.abs(S.v) + 12) * dt); S.x += nx * m; S.z += nz * m; const inc = -(Math.cos(S.h) * nx - Math.sin(S.h) * nz) * Math.sign(S.v); bounce(a, nx, nz, inc, .2); }
      }
    }
    // guard rail
    {
      const a = at(S.x, S.z, S.s), b = side[a.side], over = a.d - (b.B[a.k] - railIn);
      if (!S.pit && (b.has[a.k] || a.side === PIT.q && trk.garage(a.k)) && over > 0 && a.d < CAP - 1) {
        const nx = Nr[a.k].x * b.nsign, nz = Nr[a.k].z * b.nsign, inc = (Math.cos(S.h) * nx - Math.sin(S.h) * nz) * (S.help && Math.abs(S.v) < .05 ? 0 : Math.sign(S.v)); // stopped is stopped: a speed of -1e-22 made the rail turn the nose against the steering help
        const m = Math.min(over, (Math.abs(S.v) + 12) * dt); S.x -= nx * m; S.z -= nz * m;
        // version 1: a steep hit bounces the car back, a glancing one scrapes it to a crawl. Monaco ("slide"): rails all
        // round, so a hit slows the car and turns it along the rail instead, and it carries on
        if (dt && inc > 0) { if (Math.abs(S.v) > 6 && (!SLIDE || inc > .15 && S.t - (S.thudT || -9) > .25)) { hooks.thud(Math.abs(S.v)); S.thudT = S.t; } const tan = headOf(a.k) + (Math.cos(S.h - headOf(a.k)) < 0 ? Math.PI : 0);
          if (SLIDE) { S.v *= 1 - Math.min(.9, inc * 6 * dt); S.h += wrap(tan - S.h) * Math.min(1, 10 * dt); }
          else if (inc > .55) S.v *= -.22; else { S.v *= (1 - Math.min(.9, inc * 4 / 60 + inc * .25)) ** (dt * 60); S.h += wrap(tan - S.h) * Math.min(1, 6 * dt); } }
      }
    }
    return { gas, brk, acc, off, onGravel, slope };
  }

  // engine speed and gear for the dial and the sound
  const GEARS = veh.gears, DL = veh.dial;
  function revs(S, gas, dt) {
    const a = Math.abs(S.v), i = GEARS.findIndex((g, j) => a < GEARS[j + 1]), lo = i ? GEARS[i] * .72 : 0, hi = i >= GEARS.length - 2 ? DL.top : GEARS[i + 1], r = clamp((a - lo) / (hi - lo), 0, 1);
    S.gear = S.pit?.ph === 'stop' ? 'N' : S.v < -.1 ? 'R' : i + 1; S.r = r; const want = S.gear === 'N' ? DL.neutral + Math.sin(S.t * 9) * DL.wobble : DL.idle + r * DL.span + (gas ? DL.gas : 0); S.rpm = dt ? lerp(S.rpm, want, 1 - Math.exp(-(want < S.rpm ? 16 : 9) * dt)) : want;
  }
  return { step, revs, plan, planX, grip, LB };
}
