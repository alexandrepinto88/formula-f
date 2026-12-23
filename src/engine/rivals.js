// Rivals: every one of them is always simulated, on rails (a lap position, an offset across the road and a speed that
// follows its own pace plan), with simple race sense: follow, pull out and pass where there is room, leave room beside,
// make the odd mistake. No drawing here (rivalcars.js draws them), so the checks can run whole races in Node.
// Offsets are metres to the right of the centre line. p: metres raced, counted from the timing line (negative on a grid
// that stands before it); laps end at multiples of the track's length.
import { clamp, lerp } from '../util.js';

export const gridSlot = (trk, dims, n) => {
  const p = trk.g.grid.start - 8.5 - 8 * n, k = trk.atS(((p % trk.TL) + trk.TL) % trk.TL), q = n % 2;
  return { p, lat: (q ? -1 : 1) * Math.min(3.2, trk.WD[q][k] - dims.halfWidth - .3) };
};

// field: [{ num, colour, plan, skill }] in grid order; pace: from makePace; L: the level in data/difficulty.json
export function makeRivals({ trk, veh, dims, pace, field, L, laps, rnd }) {
  const { TL, N, SS, WD, ix, ctr } = trk, HW = dims.halfWidth, LEN = 2 * dims.halfLength, NEED = 2 * HW + .35, E = veh.engine, [b0, b1] = veh.brake;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd() * .999999)) * Math.cos(6.2832 * rnd());
  const mod = s => ((s % TL) + TL) % TL, rel = d => mod(d + TL / 2) - TL / 2; // along the road, the short way round
  const mix = (a, s) => { const u = s / SS, i = Math.floor(u); return lerp(a[ix(i)], a[ix(i + 1)], u - i); };
  const cars = field.map((f, n) => {
    const g = gridSlot(trk, dims, n);
    return { ...f, n, p: g.p, s: mod(g.p), lat: g.lat, lv: 0, v: 0, run: 0, bias: (rnd() * 2 - 1) * L.laneSpread, react: .15 + rnd() * .45, lap: 0, f: 1, slip: null, side: 0, wait: 0, ghost: 0, t: 0, done: false, x: 0, z: 0, h: 0, wob: 0 };
  });
  const newLap = c => {
    c.f = c.plan.t / Math.max(c.plan.t * .9, c.plan.t + gauss() * L.vary); c.lap++;
    c.slip = c.lap <= laps && rnd() < L.mistake ? { s: mod(c.s + TL * (.12 + .76 * rnd())), left: L.cost[0] + rnd() * (L.cost[1] - L.cost[0]), on: false, dir: rnd() < .5 ? -1 : 1 } : null;
  };
  cars.forEach(newLap);
  function pose(c) {
    const a = ctr(c.s - 1.5), b = ctr(c.s + 1.5), l = c.lat, m = ctr(c.s); c.x = m.x + m.nx * l; c.z = m.z + m.nz * l;
    c.h = Math.atan2(-(b.z + b.nz * l - a.z - a.nz * l), b.x + b.nx * l - a.x - a.nx * l) - Math.atan2(c.lv + c.wob, Math.max(4, c.v));
  }
  cars.forEach(pose);

  // pl: the player, { s, lat, v (along the road), on (on or beside the road, not in the pit) }; clock: seconds since the lights went out
  function step(dt, clock, pl) {
    if (!dt) return;
    const all = pl.on ? [...cars, pl] : cars;
    for (const c of cars) {
      if (clock < c.react) continue;
      const base = mix(pace.line, c.s), R = mix(WD[0], c.s) - HW - .15, Lf = -(mix(WD[1], c.s) - HW - .15);
      let vt = mix(c.plan.v, c.s) * c.f * (c.done ? .85 : 1), want = base + c.bias, lo = Lf, hi = R, cap = Infinity;
      // a mistake: a late brake or a slide that costs a set amount of time
      c.wob = 0;
      if (c.slip) {
        if (!c.slip.on && Math.abs(rel(c.s - c.slip.s)) < 8 && c.v > 12) c.slip.on = true;
        if (c.slip.on) { vt *= .62; c.slip.left -= dt * .38; want += c.slip.dir * 2; c.wob = Math.sin(clock * 7) * c.v * .05; if (c.slip.left <= 0) c.slip = null; }
      }
      c.ghost = Math.max(0, c.ghost - dt);
      if (!c.ghost) {
        // who is in the way
        const look = 14 + c.v * 1.3 + LEN; let b = null, bd = look, tow = false;
        for (const q of all) {
          if (q === c || q.ghost > 0) continue; const d = rel(q.s - c.s), w = q.lat - c.lat;
          if (d > 0 && d < bd && Math.abs(w) < NEED) { bd = d; b = q; }
          if (d > LEN && d < 28 && Math.abs(w) < 1.6) tow = true;
          if (Math.abs(d) < LEN + .8) { if (w > 0 || w === 0 && q.n > c.n) hi = Math.min(hi, q.lat - NEED); else lo = Math.max(lo, q.lat + NEED); }
        }
        if (tow && c.v > 25) vt *= 1.025; // slipstream
        if (b && b.v < vt - .2) {
          // room to pass on one side or the other: inside the road, and nobody there already
          const free = t => t <= R && t >= Lf && !all.some(q => q !== c && q !== b && !(q.ghost > 0) && Math.abs(q.lat - t) < NEED - .1 && rel(q.s - c.s) > -LEN - 2 && rel(q.s - c.s) < bd + LEN * .6);
          const tr = b.lat + NEED + .25, tl = b.lat - NEED - .25, fr = free(tr), fl = free(tl);
          const side = c.side > 0 && fr ? 1 : c.side < 0 && fl ? -1 : fr && fl ? (Math.abs(tr - c.lat) < Math.abs(tl - c.lat) ? 1 : -1) : fr ? 1 : fl ? -1 : 0;
          c.side = side; if (side) want = side > 0 ? tr : tl;
          const gap = bd - LEN; cap = gap < 1 ? Math.max(0, b.v - 1) : Math.sqrt(Math.max(0, b.v) ** 2 + 2 * .6 * b0 * veh.autopilot.gripUse * (gap - 1));
        } else if (!b) {
          // beside or just behind the one being passed: hold the lane until clear of it
          if (c.side) { if (all.some(q => q !== c && Math.abs(q.lat - want) < NEED && rel(q.s - c.s) > -LEN - 1 && rel(q.s - c.s) < LEN + 9)) want = c.lat; else c.side = 0; }
        }
        if (lo > hi) { const m = (lo + hi) / 2; lo = hi = m; } // squeezed between two: the middle
        // nose to tail at a standstill for long (a stopped player in a narrow street): go through rather than jam for ever
        c.wait = c.v < 1.5 && clock > 8 ? c.wait + dt : 0; if (c.wait > 5) { c.ghost = 4; c.wait = 0; }
      }
      want = clamp(clamp(want, lo, hi), Lf, R);
      const mr = Math.min(4.5, .1 * c.v), lineMove = (mix(pace.line, c.s + 2) - base) / 2 * c.v;
      const hold = Math.abs(want - base - c.bias) < .6 ? lineMove : 0; // on the line: move with it
      c.lv += clamp(clamp((want - c.lat) * 2.2, -mr, mr) + hold - c.lv, -14 * dt, 14 * dt);
      c.lat = clamp(c.lat + c.lv * dt, Lf, R);
      const goal = Math.min(vt, cap);
      if (c.v < goal) c.v = Math.min(goal, c.v + (Math.min(E.maxAcc, E.power * c.plan.pw * 1.05 / Math.max(1, c.v)) - veh.drag * c.v * c.v) * dt); else c.v = Math.max(goal, c.v - (b0 + b1 * c.v * c.v) * dt);
      // the plan's times are for the driven line, longer or shorter than the centre line it is measured on
      const k = mix(pace.ds, c.s) / SS, dp = c.v * dt / k; c.p += dp; c.s = mod(c.p); c.run += c.v * dt;
      const n = Math.floor(c.p / TL);
      if (n >= c.lap && c.p > 0) { if (!c.done && n >= laps) { c.done = true; c.t = clock - (c.p - laps * TL) * k / Math.max(1, c.v); } newLap(c); }
    }
    // never two in the same place: brushing sides push apart, a nose stops at the tail in front
    for (let i = 0; i < cars.length; i++) for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j]; if (a.ghost || b.ghost) continue; const d = rel(b.s - a.s), w = b.lat - a.lat; if (Math.abs(d) >= LEN || Math.abs(w) >= 2 * HW) continue;
      const ew = 2 * HW - Math.abs(w), ed = LEN - Math.abs(d), sg = Math.sign(w) || 1;
      if (ed < ew * 1.5) { const [back, front] = d > 0 ? [a, b] : [b, a]; back.v = Math.min(back.v, Math.max(0, front.v - .4)); back.p -= Math.min(ed, 3 * dt); back.s = mod(back.p); }
      else { const m = Math.min(ew / 2, 2.5 * dt); a.lat = clamp(a.lat - sg * m, -(mix(WD[1], a.s) - HW), mix(WD[0], a.s) - HW); b.lat = clamp(b.lat + sg * m, -(mix(WD[1], b.s) - HW), mix(WD[0], b.s) - HW); }
    }
    cars.forEach(pose);
  }

  // Light contact with the player's vehicle, no damage. S: its state; pl as above, plus nx, nz (the road's right-hand
  // normal there) and dh (its heading against the road's). Returns the speed of the bump, 0 for none.
  function touch(S, pl, dt) {
    if (!pl.on || !dt) return 0; let bump = 0; const c = Math.abs(Math.cos(pl.dh)), s = Math.abs(Math.sin(pl.dh)), EX = dims.halfLength * (1 + c) + HW * s, EZ = HW * (1 + c) + dims.halfLength * s;
    for (const r of cars) {
      if (r.ghost) continue; const d = rel(r.s - pl.s), w = r.lat - pl.lat, ed = EX - Math.abs(d), ew = EZ - Math.abs(w); if (ed <= 0 || ew <= 0) continue;
      const along = Math.cos(pl.dh) >= 0 ? 1 : -1, pv = S.v * Math.cos(pl.dh);
      if (ew < ed) { // side by side: both give way
        const sg = Math.sign(w) || 1, m = Math.min(ew, 6 * dt); S.x -= pl.nx * sg * m * .6; S.z -= pl.nz * sg * m * .6; r.lat += sg * m * .4; r.lv += sg * 1.5 * dt; S.v *= 1 - .12 * dt; bump = Math.max(bump, 4);
      } else { // nose to tail
        const f = d > 0, dv = f ? pv - r.v : r.v - pv, m = Math.min(ed, 8 * dt), t = trk.Tg[trk.atS(pl.s)];
        if (f) { S.x -= t.x * m * .7; S.z -= t.z * m * .7; r.p += m * .3; } else { r.p -= m; } r.s = mod(r.p);
        if (dv > 0) { if (f) { S.v -= along * dv * .75; r.v += dv * .35; } else { r.v = Math.max(0, r.v - dv); S.v += along * dv * .3; } bump = Math.max(bump, 3 + dv); }
      }
    }
    return bump;
  }
  // slipstream for the player: how much of the air drag the car in front takes away
  function tow(pl) { let k = 0; if (pl.on && pl.v > 25) for (const r of cars) { const d = rel(r.s - pl.s); if (d > LEN && d < 30 && Math.abs(r.lat - pl.lat) < 1.8) k = Math.max(k, .35 * (1 - (d - LEN) / (30 - LEN))); } return k; }
  // finishing time of a rival still racing when the player is done: what is left at its own pace
  const finishTime = (c, clock) => c.done ? c.t : clock + Math.max(.1, (laps * TL - c.p) / TL * c.plan.t * 1.01);
  return { cars, step, touch, tow, finishTime, rel, laps };
}
