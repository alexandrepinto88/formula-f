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
  const { TL, N, SS, WD, ix, ctr } = trk, HW = dims.halfWidth, LEN = 2 * dims.halfLength, SOFT = 11, NEED = 2 * HW + .35, E = veh.engine, [b0, b1] = veh.brake;
  const gauss = () => Math.sqrt(-2 * Math.log(1 - rnd() * .999999)) * Math.cos(6.2832 * rnd());
  const mod = s => ((s % TL) + TL) % TL, rel = d => mod(d + TL / 2) - TL / 2; // along the road, the short way round
  const mix = (a, s) => { const u = s / SS, i = Math.floor(u); return lerp(a[ix(i)], a[ix(i + 1)], u - i); };
  const cars = field.map((f, n) => {
    const g = gridSlot(trk, dims, n);
    return { ...f, n, p: g.p, s: mod(g.p), lat: g.lat, lv: 0, v: 0, run: 0, bias: (rnd() * 2 - 1) * L.laneSpread, react: .15 + rnd() * .45, lap: 0, f: 1, slip: null, side: 0, wait: 0, ghost: 0, push: 0, rub: 0, t: 0, done: false, x: 0, z: 0, h: 0, wob: 0 };
  });
  const newLap = c => {
    c.f = c.plan.t / Math.max(c.plan.t * .9, c.plan.t + gauss() * L.vary); c.lap++;
    // a mistake happens in a real corner, never on a straight, and is over in a few seconds (about 30% of its cost is the speed to win back)
    let s = 0; for (let n = 0; n < 40; n++) { s = mod(c.s + TL * (.12 + .76 * rnd())); if (pace.need[trk.atS(s)] > .6) break; }
    c.slip = c.lap <= laps && rnd() < L.mistake ? { s, left: .7 * (L.cost[0] + rnd() * (L.cost[1] - L.cost[0])), on: false, dir: rnd() < .5 ? -1 : 1 } : null;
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
        if (c.slip.on) { vt *= .5; c.slip.left -= dt * .5; want += c.slip.dir * 2; c.wob = Math.sin(clock * 7) * c.v * .05; if (c.slip.left <= 0) c.slip = null; }
      }
      c.ghost = Math.max(0, c.ghost - dt);
      if (!c.ghost) {
        // who is in the way
        const look = 14 + c.v * 1.3 + LEN; let b = null, bd = look, tow = false;
        for (const q of all) {
          if (q === c || q.ghost > 0) continue; const d = rel(q.s - c.s), w = q.lat - c.lat;
          // in the way: ahead and in line. A car beside it (overlapping along the road, bodies clear or just brushing) is not:
          // braking for that one made two cars that touched slow each other down for ever
          if (d > 0 && d < bd && Math.abs(w) < NEED && (d > LEN - .4 || Math.abs(w) < HW * 1.2)) { bd = d; b = q; }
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
          const gap = bd - LEN; cap = gap < 1 ? Math.max(0, b.v - 1) : Math.sqrt(Math.max(0, b.v) ** 2 + 2 * SOFT * (gap - 1)); // closes in gently, no stamping on the brakes on a straight
        } else if (!b) {
          // beside or just behind the one being passed: hold the lane until clear of it
          if (c.side) { if (all.some(q => q !== c && Math.abs(q.lat - want) < NEED && rel(q.s - c.s) > -LEN - 1 && rel(q.s - c.s) < LEN + 9)) want = c.lat; else c.side = 0; }
        }
        // rubbing against the player for a while with the player's nose in front: give way
        c.rub = Math.max(0, c.rub - dt); if (c.rub > .6 && pl.on) { const d = rel(pl.s - c.s); if (d > .8 && d < LEN) cap = Math.min(cap, Math.max(0, pl.v - 2)); }
        if (lo > hi) { const m = (lo + hi) / 2; lo = hi = m; } // squeezed between two: the middle
        // nose to tail at a standstill for long (a stopped player in a narrow street): go through rather than jam for ever
        c.wait = c.v < 1.5 && clock > 8 ? c.wait + dt : 0; if (c.wait > 5) { c.ghost = 4; c.wait = 0; }
      }
      want = clamp(clamp(want, lo, hi), Lf, R);
      const mr = Math.min(4.5, .1 * c.v), lineMove = (mix(pace.line, c.s + 2) - base) / 2 * c.v;
      const hold = Math.abs(want - base - c.bias) < .6 ? lineMove : 0; // on the line: move with it
      c.lv += clamp(clamp((want - c.lat) * 2.2, -mr, mr) + hold - c.lv, -14 * dt, 14 * dt);
      c.lat = clamp(c.lat + c.lv * dt, Lf, R);
      c.push = Math.max(0, c.push - 3.5 * dt);
      const goal = Math.min(vt + c.push, cap);
      if (c.v < goal) c.v = Math.min(goal, c.v + (Math.min(E.maxAcc, E.power * c.plan.pw * 1.05 / Math.max(1, c.v)) - veh.drag * c.v * c.v) * dt); else {
        // brakes only for a corner or a car in front; a little over its own pace on a straight (leaving a slipstream, a new lap) it just rolls down to it
        const brake = cap < vt || c.slip?.on || mix(c.plan.v, c.s + c.v * .25) < mix(c.plan.v, c.s) - .3; c.v = Math.max(goal, c.v - (brake ? b0 + b1 * c.v * c.v : 3 + veh.drag * c.v * c.v) * dt);
      }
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
      else { const m = Math.min(ew / 2, 2.5 * dt); a.lat = clamp(a.lat - sg * m, -(mix(WD[1], a.s) - HW), mix(WD[0], a.s) - HW); b.lat = clamp(b.lat + sg * m, -(mix(WD[1], b.s) - HW), mix(WD[0], b.s) - HW);
        if (2 * HW - Math.abs(b.lat - a.lat) > .25) { const [back, front] = d > 0 ? [a, b] : [b, a]; back.v = Math.min(back.v, Math.max(0, front.v - 2)); } } // no room to part sideways: the one behind lets go
    }
    cars.forEach(pose);
  }

  // Light contact with the player's vehicle, no damage: two equal boxes. The boxes are kept apart, and only the speed
  // INTO each other is shared (what one loses the other gets), so a push from behind hands speed to the car in front,
  // and rubbing side by side costs next to nothing. S: the player's state; pl as above, plus nx, nz (the road's
  // right-hand normal there), dh (its heading against the road's) and room: how far it may still be pushed to the left
  // and to the right before the rail. Returns the speed of the bump, 0 for none.
  const GIVE = 1.35, HL = dims.halfLength, axes = [[0, 0], [0, 0], [0, 0], [0, 0]];
  function touch(S, pl, dt) {
    if (!pl.on || !dt) return 0; let bump = 0;
    for (const r of cars) {
      if (r.ghost || Math.abs(rel(r.s - pl.s)) > LEN + 3) continue;
      const dx = r.x - S.x, dz = r.z - S.z; if (dx * dx + dz * dz > (LEN + 2 * HW) ** 2) continue;
      // separating axes: the shallowest way out is the direction of the contact (n, from the player to the rival)
      axes[0][0] = Math.cos(S.h); axes[0][1] = -Math.sin(S.h); axes[1][0] = Math.sin(S.h); axes[1][1] = Math.cos(S.h); axes[2][0] = Math.cos(r.h); axes[2][1] = -Math.sin(r.h); axes[3][0] = Math.sin(r.h); axes[3][1] = Math.cos(r.h);
      let deep = 1e9, nx = 0, nz = 0;
      for (const [x, z] of axes) {
        const e = HL * (Math.abs(axes[0][0] * x + axes[0][1] * z) + Math.abs(axes[2][0] * x + axes[2][1] * z)) + HW * (Math.abs(axes[1][0] * x + axes[1][1] * z) + Math.abs(axes[3][0] * x + axes[3][1] * z)), c = dx * x + dz * z, o = e - Math.abs(c);
        if (o < deep) { deep = o; const g = c < 0 ? -1 : 1; nx = x * g; nz = z * g; }
      }
      if (deep <= 0) continue;
      const k = trk.atS(r.s), t = trk.Tg[k], q = trk.Nr[k], nt = nx * t.x + nz * t.z, nq = nx * q.x + nz * q.z; // the contact along and across the road
      // speeds along n; the player's car travels where it points, less its slide on a wet road
      const th = S.h - (S.sl || 0), pv = S.v * (Math.cos(th) * nx - Math.sin(th) * nz), rv = r.v * nt + r.lv * nq, into = pv - rv;
      const j = into > 0 ? Math.min(12, into * .56) : 0; // equal masses, a slight rebound. The car in front gets more than the one behind gives (GIVE): bumping sends it away
      if (j) {
        const fwd = Math.cos(S.h) * nx - Math.sin(S.h) * nz, side = Math.sin(S.h) * nx + Math.cos(S.h) * nz;
        S.v -= j * fwd; S.h += clamp(j * side / Math.max(12, Math.abs(S.v)), -.06, .06); // the part across turns the nose away
        const along = j * nt * (nt > 0 ? GIVE : 1); if (along > 0) r.push = Math.min(10, Math.max(r.push, 0) + along); else r.v = Math.max(0, r.v + along); // a shove carries it on for a moment
        if (along > 0) r.v += along; r.lv = clamp(r.lv + j * nq, -5, 5); if (j > .5) bump = Math.max(bump, 1.5 + j * 2.2);
      }
      // apart again at once: half each, or all of it on the one that has room
      const m = Math.min(deep, (10 + Math.abs(into)) * dt), lim = [-(mix(WD[1], r.s) - HW - .15), mix(WD[0], r.s) - HW - .15] /* the same limits as in step */, to = clamp(r.lat + nq * m * .5, Math.min(lim[0], r.lat), Math.max(lim[1], r.lat)) - r.lat, across = nq * m;
      let mine = across - to; if (mine > pl.room[0]) mine = Math.max(0, pl.room[0]); if (-mine > pl.room[1]) mine = -Math.max(0, pl.room[1]); // mine > 0: the player goes left
      S.x -= t.x * nt * m * .5 + q.x * mine; S.z -= t.z * nt * m * .5 + q.z * mine;
      r.lat = clamp(r.lat + across - mine, Math.min(lim[0], r.lat), Math.max(lim[1], r.lat)); r.p += nt * m * .5; r.s = mod(r.p); r.rub = Math.min(1.5, r.rub + 2 * dt); pose(r);
    }
    return bump;
  }
  // slipstream for the player: how much of the air drag the car in front takes away
  function tow(pl) { let k = 0; if (pl.on && pl.v > 25) for (const r of cars) { const d = rel(r.s - pl.s); if (d > LEN && d < 30 && Math.abs(r.lat - pl.lat) < 1.8) k = Math.max(k, .35 * (1 - (d - LEN) / (30 - LEN))); } return k; }
  // finishing time of a rival still racing when the player is done: the rest of its race at its own pace, corner by corner
  // (the lap's average speed would make 100 m on the last straight look like twice the time)
  function finishTime(c, clock) {
    if (c.done) return c.t; let t = c.slip?.on ? c.slip.left : 0, v = Math.max(3, c.v);
    for (let p = c.p, end = laps * TL; p < end;) {
      const d = Math.min(SS, end - p), s = mod(p), m = d * mix(pace.ds, s) / SS, a = Math.min(E.maxAcc, E.power * c.plan.pw * 1.05 / v) - veh.drag * v * v;
      const w = Math.max(3, Math.min(mix(c.plan.v, s + d) * c.f, Math.sqrt(Math.max(9, v * v + 2 * a * m)))); t += 2 * m / (v + w); v = w; p += d;
    }
    return clock + Math.max(.05, t);
  }
  return { cars, step, touch, tow, finishTime, rel, laps };
}
