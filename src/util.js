// Small shared helpers. No three.js here, so tools can import this in Node.
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
export const lerp = (a, b, t) => (1 - t) * a + t * b; // same formula as three.js MathUtils.lerp
export function sstep(x, a, b) { // same as three.js MathUtils.smoothstep
  if (x <= a) return 0;
  if (x >= b) return 1;
  x = (x - a) / (b - a);
  return x * x * (3 - 2 * x);
}
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));

// Seeded random numbers (Park-Miller), so scenery is the same on every visit.
export function makeRnd(seed = 7) {
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  r.reset = s => { seed = s; };
  return r;
}

// Times in Brazilian format: 1:26,9 and 1:26,97
// rounded first, so 59.97 s shows as 1:00,0 and never as 0:60,0
const clock = (t, d) => { const u = 10 ** d, n = Math.round(t * u), m = Math.floor(n / (60 * u)), s = (n - m * 60 * u) / u; return `${m}:${s.toFixed(d).padStart(d + 3, '0').replace('.', ',')}`; };
export const fmt = t => clock(t, 1);
export const fmt2 = t => clock(t, 2);
export const km = m => (m / 1000).toFixed(2).replace('.', ',') + '\u00a0km';

export const $ = id => document.getElementById(id);

// Base64 <-> Int16 arrays, for heights baked into track files.
export function b64ToI16(s) {
  const bin = typeof atob === 'function' ? atob(s) : Buffer.from(s, 'base64').toString('binary');
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Int16Array(u8.buffer);
}
// how hard an engine pushes at speed v (m/s2): the tyres' limit at low speed, the power above it. grow: how much the tyres'
// limit rises per m/s (only on a wet road, see wetVehicle); k: share of the power
export const pull = (E, v, k = 1) => Math.min(E.maxAcc + (E.grow || 0) * v, E.power * k / Math.max(1, v));
