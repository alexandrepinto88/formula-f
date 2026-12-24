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
const RANK = ['bronze', 'prata', 'ouro'];
let data = fresh(), kept = true; // kept: the last write reached the browser's storage
// what is saved now, or null (nothing, broken, or storage blocked); odd values are left out, so they cannot break a screen
function read() {
  try {
    const d = JSON.parse(raw.get(SAVE) || 'null'), obj = x => x && typeof x === 'object' && !Array.isArray(x); if (!obj(d) || d.v !== VERSION) return null;
    const o = fresh(), pick = (k, ok) => { if (obj(d[k])) for (const [n, v] of Object.entries(d[k])) if (ok(v)) o[k][n] = v; };
    pick('settings', () => true); pick('best', v => +v > 10 && +v < 36000); pick('trophies', v => RANK.includes(v)); return o;
  } catch { return null; }
}
data = read() || data;
// another tab may have saved since: start every change from what is stored now, not from this tab's old copy
// (unless this tab's last write failed: then its own copy is the newer one)
const sync = () => { if (kept) data = read() || data; };
const change = f => { sync(); const r = f(); kept = raw.set(SAVE, JSON.stringify(data)); return r; };

export const store = {
  setting(k, d) { return k in data.settings ? data.settings[k] : d; },
  sync,
  set(k, v) { change(() => { data.settings[k] = v; }); },
  best(key) { return +data.best[key] || 0; },
  setBest(key, t) { change(() => { const b = +data.best[key] || 0; if (!b || t < b) data.best[key] = +t.toFixed(3); }); },
  // a better trophy replaces a worse one, never the reverse; returns true when this one is new or better
  setTrophy(key, medal) { return change(() => { if (RANK.indexOf(medal) <= RANK.indexOf(data.trophies[key])) return false; data.trophies[key] = medal; return true; }); },
  // a backup code from another device: the better trophy and the better lap stay, whichever side they come from
  merge(d) { const n = { trophies: 0, best: 0, look: 0 }; change(() => { for (const [k, m] of Object.entries(d.trophies)) if (RANK.indexOf(m) > RANK.indexOf(data.trophies[k])) { data.trophies[k] = m; n.trophies++; } for (const [k, t] of Object.entries(d.best)) if (!(+data.best[k] <= t)) { data.best[k] = t; n.best++; } n.look = +(data.settings.num ?? 7) !== d.num || +(data.settings.paint ?? 0) !== d.paint; data.settings.num = d.num; data.settings.paint = d.paint; }); n.kept = kept; return n; },
  ghost(key) { try { return JSON.parse(raw.get('ff2.ghost.' + key) || 'null'); } catch { return null; } },
  // the hologram is the best lap: a slower one never replaces it, even if another tab saved the better one
  setGhost(key, g) { const o = this.ghost(key); if (o && o.t > 30 && Array.isArray(o.p) && o.t < g.t) return false; return raw.set('ff2.ghost.' + key, JSON.stringify(g)); },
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
