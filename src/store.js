// Browser storage. Everything this game writes starts with "ff2.".
// Keys starting with "f1." belong to version 1 (same domain): read them, never write or delete them.
// Every access is wrapped: the game must work with storage blocked or full.
const SAVE = 'ff2.save', VERSION = 1;

const raw = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) {
    if (!k.startsWith('ff2.')) throw new Error('refusing to write outside ff2.*: ' + k);
    try { localStorage.setItem(k, v); return true; } catch { return false; }
  },
};

const fresh = () => ({ v: VERSION, settings: {}, best: {}, trophies: {} });
let data = fresh();
try {
  const d = JSON.parse(raw.get(SAVE) || 'null');
  const obj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (obj(d) && d.v === VERSION) for (const k of ['settings', 'best', 'trophies']) if (obj(d[k])) data[k] = d[k];
} catch { /* broken save: start fresh, keep the broken copy untouched */ }

const save = () => raw.set(SAVE, JSON.stringify(data));

export const store = {
  setting(k, d) { return k in data.settings ? data.settings[k] : d; },
  set(k, v) { data.settings[k] = v; save(); },
  best(key) { return +data.best[key] || 0; },
  setBest(key, t) { data.best[key] = +t.toFixed(3); save(); },
  // a better trophy replaces a worse one, never the reverse; returns true when this one is new or better
  setTrophy(key, medal) { const R = ['bronze', 'prata', 'ouro']; if (R.indexOf(medal) <= R.indexOf(data.trophies[key])) return false; data.trophies[key] = medal; save(); return true; },
  ghost(key) { try { return JSON.parse(raw.get('ff2.ghost.' + key) || 'null'); } catch { return null; } },
  setGhost(key, g) { return raw.set('ff2.ghost.' + key, JSON.stringify(g)); },
  // read-only access to version 1's keys
  v1(k) { return raw.get('f1.' + k); },
  // version 1's best lap and hologram at Interlagos (same geometry, same hologram format), read only; null if none
  v1Lap() {
    const t = +raw.get('f1.best.interlagos') || 0; if (!(t > 30)) return null;
    let g = null; try { g = JSON.parse(raw.get('f1.ghost.interlagos') || 'null'); } catch { g = null; }
    return { t, ghost: g && typeof g === 'object' && !Array.isArray(g) ? { ...g, v: 1 } : null };
  },
  get data() { return data; },
};
