// Gaps in seconds, measured the way real timing does it: the track has points (real circuits have a loop in the asphalt
// every 150 to 200 m, here one every 20 m), each car's time over every point is written down, and the gap is how long ago
// the car in front was where the car behind is now. Distance divided by speed would jump with every braking zone.
// Positions are metres raced, as in race.js (negative on a grid before the timing line); times are seconds of race.
export function makeTiming(starts, length, step = 20) {
  const from = Math.floor(Math.min(...starts) / step) * step, n = Math.ceil((length - from) / step) + 2;
  const at = p => Math.floor((p - from) / step), cars = starts.map(p => ({ T: new Float32Array(n), first: at(p) + 1, last: at(p), p, t: 0 }));
  return {
    // car i is at p at time t: write down the points it has gone over since the last call
    pass(i, p, t) {
      const c = cars[i], k = Math.min(at(p), n - 1);
      if (k < c.last) c.last = Math.max(k, c.first - 1); // put back on the road further behind: those points come again
      for (; c.last < k; c.last++) c.T[c.last + 1] = c.t + (t - c.t) * Math.min(1, Math.max(0, (from + (c.last + 1) * step - c.p) / Math.max(1e-6, p - c.p)));
      c.p = p; c.t = t;
    },
    // seconds since car i (in front) was at p; null while it has not been there, as in the first metres of a race
    since(i, p, t) {
      const c = cars[i], k = at(p); if (k < c.first || k > c.last) return null;
      const u = (p - from) / step - k, a = c.T[k], b = k < c.last ? c.T[k + 1] : null; // past its last point: between that one and where it is now
      return Math.max(0, t - (b !== null ? a + (b - a) * u : a + (c.t - a) * Math.min(1, u * step / Math.max(1e-6, c.p - (from + k * step)))));
    },
  };
}
