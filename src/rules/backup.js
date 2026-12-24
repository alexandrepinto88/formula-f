// The backup code: trophies, best laps, number and colour in one short line of text to copy to another device.
// Holograms are too big for it and stay behind. Pure text work, no storage and no page here, so it can be checked in Node.
// FF2-<30 digits: trophies>-<20 times in ms, base 36>-<number.colour>-<check>
const VEH = ['f1', 'truck'], TRK = ['interlagos', 'monza', 'spa', 'suzuka', 'monaco'], LEV = ['facil', 'medio', 'dificil'], WEA = ['seco', 'chuva'], RANK = ['bronze', 'prata', 'ouro'];
const T_KEYS = VEH.flatMap(v => TRK.flatMap(t => LEV.map(l => `${v}.${t}.${l}`))), B_KEYS = VEH.flatMap(v => TRK.flatMap(t => WEA.map(w => `${v}.${t}.${w}`)));
const check = s => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(36).padStart(7, '0'); };

export function encode({ trophies = {}, best = {} }, num = 7, paint = 0) {
  const body = [T_KEYS.map(k => RANK.indexOf(trophies[k]) + 1).join(''), B_KEYS.map(k => +best[k] > 0 ? Math.round(best[k] * 1000).toString(36) : '0').join('.'), `${num}.${paint}`].join('-');
  return `FF2-${body}-${check(body)}`;
}
// null when anything at all is off: a mistyped or cut code never gets in
export function decode(text) {
  // spaces, line breaks and invisible characters go; whatever a messaging app put before or after the code is ignored
  const s = String(text).slice(0, 5000).replace(/[\s\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g, '').replace(/[\u2010-\u2015\u2212]/g, '-').toLowerCase(), m = /ff2-([0-3]{30})-((?:[0-9a-z]{1,7}\.){19}[0-9a-z]{1,7})-(\d{1,2})\.(\d{1,2})-([0-9a-z]{7})/.exec(s);
  if (!m || check(`${m[1]}-${m[2]}-${m[3]}.${m[4]}`) !== m[5]) return null;
  const trophies = {}, best = {}, num = +m[3], paint = +m[4]; if (num < 1) return null;
  [...m[1]].forEach((d, i) => { if (+d) trophies[T_KEYS[i]] = RANK[d - 1]; });
  for (const [i, x] of m[2].split('.').entries()) { const t = parseInt(x, 36) / 1000; if (t && (t < 30 || t > 36000)) return null; if (t) best[B_KEYS[i]] = t; }
  return { trophies, best, num, paint };
}
export { VEH, TRK, LEV, RANK };
