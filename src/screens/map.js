// Track map in the corner: the lap, the pit lane, the stretch ahead coloured by speed, the car,
// the hologram, and the corner numbers and names (version 1's map, for any track).
import { clamp, $ } from '../util.js';

// list entries: consecutive corners with the same name are written once ("1 e 2", "8 a 10"); unnamed ones show only the number
export function cornerGroups(CORNERS) {
  const out = [];
  CORNERS.forEach((c, i) => { const p = out.at(-1); if (p && c[0] && p.name === c[0]) p.to = i + 1; else out.push({ name: c[0], from: i + 1, to: i + 1 }); });
  for (const g of out) g.label = g.from === g.to ? String(g.from) : g.to === g.from + 1 ? `${g.from} e ${g.to}` : `${g.from} a ${g.to}`;
  return out;
}
export const cornerName = c => c[0] || `Curva ${c[4]}`;

export function makeMap(trk, plan, paintOf) {
  const { P, Nr, TL, atS, ix, PIT, laneD, CORNERS, headOf } = trk;
  const mc = $('map'), mg = mc.getContext('2d'), MW = 170, MH = 250, MR = Math.min(3, Math.max(2, devicePixelRatio)); mc.width = MW * MR; mc.height = MH * MR;
  // a track wider than the box (Suzuka) is turned a quarter turn so it fills the box; the start ends up at the bottom
  const wide = (Math.max(...P.map(p => p.x)) - Math.min(...P.map(p => p.x))) / (Math.max(...P.map(p => p.z)) - Math.min(...P.map(p => p.z))) > 1.15;
  const th = !wide ? 0 : P[0].x > (Math.min(...P.map(p => p.x)) + Math.max(...P.map(p => p.x))) / 2 ? Math.PI / 2 : -Math.PI / 2;
  const co = Math.cos(th), si = Math.sin(th), R = (x, z) => [x * co - z * si, x * si + z * co], rn = n => { const [x, z] = R(n.x, n.z); return { x, z }; };
  const RP = P.map(p => R(p.x, p.z)), bx = [Math.min(...RP.map(p => p[0])), Math.max(...RP.map(p => p[0])), Math.min(...RP.map(p => p[1])), Math.max(...RP.map(p => p[1]))], ms = Math.min((MW - 28) / (bx[1] - bx[0]), (MH - 28) / (bx[3] - bx[2]));
  const mp = p => { const [x, z] = R(p.x, p.z); return [(x - (bx[0] + bx[1]) / 2) * ms + MW / 2, (z - (bx[2] + bx[3]) / 2) * ms + MH / 2]; };
  const mbase = document.createElement('canvas'); mbase.width = mc.width; mbase.height = mc.height;
  {
    const g = mbase.getContext('2d'); g.scale(MR, MR); g.lineJoin = g.lineCap = 'round'; g.beginPath();
    for (let u = 20; u < PIT.end - 20; u += 5) { const k = atS((PIT.in + u) % TL), d = (laneD(u) + 8) * PIT.sign; g[u > 20 ? 'lineTo' : 'moveTo'](...mp({ x: P[k].x + Nr[k].x * d, z: P[k].z + Nr[k].z * d })); }
    g.strokeStyle = '#7fc4ff'; g.lineWidth = 1.6; g.stroke(); g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](...mp(p))); g.closePath(); g.strokeStyle = '#ffffff'; g.lineWidth = 5; g.stroke(); g.strokeStyle = '#5b616c'; g.lineWidth = 2.4; g.stroke();
    const [a, b] = mp(P[0]), n = rn(Nr[0]); g.strokeStyle = '#ff3b48'; g.lineWidth = 3; g.beginPath(); g.moveTo(a - n.x * 7, b - n.z * 7); g.lineTo(a + n.x * 7, b + n.z * 7); g.stroke();
  }
  const heat = k => { const v = plan[k]; return v < 32 ? '#ff3b48' : v < 55 ? '#ff9a1f' : '#ffe14d'; };
  const NAMES = cornerGroups(CORNERS), list = $('turns'); list.textContent = '';
  for (const n of NAMES) { const li = document.createElement('li'), b = document.createElement('b'); b.textContent = n.label; li.append(b, n.name || ''); list.append(li); }
  // the number column as wide as its longest label ("16 e 17" at Spa), so no number runs into its name
  { const w = Math.max(...NAMES.map(n => n.label.length)); for (const b of list.querySelectorAll('b')) b.style.minWidth = (w * .62 + .6) + 'em'; }
  const inside = trk.g.mapInside || [], spots = CORNERS.map((c, i) => ({ k: atS((c[1] + c[2]) / 2), o: (c[3] > 0 ? 1 : -1) * (inside.includes(i + 1) ? -1 : 1) })); // numbers sit outside the bend, except where they would collide
  let mScale = 1;
  function draw(S, k, namesOn, quiet, holo, rivals) {
    mg.setTransform(1, 0, 0, 1, 0, 0); mg.clearRect(0, 0, mc.width, mc.height); mg.drawImage(mbase, 0, 0); mg.scale(MR, MR); mg.lineCap = 'round'; mg.lineWidth = 4.6;
    for (let j = 0; j < 90; j += 2) { mg.strokeStyle = heat(ix(k + j + 1)); mg.beginPath(); mg.moveTo(...mp(P[ix(k + j)])); mg.lineTo(...mp(P[ix(k + j + 2)])); mg.stroke(); }
    const here = CORNERS.findIndex(c => S.s < c[2]), cur = here < 0 ? 0 : here;
    if (namesOn && !quiet) {
      const z = 1 / mScale; mg.font = `800 ${11 * z}px Saira,Arial,sans-serif`; mg.textAlign = 'center'; mg.textBaseline = 'middle'; mg.lineJoin = 'round';
      spots.forEach((q, i) => { const p = P[q.k], n = rn(Nr[q.k]), [a, b] = mp(p), d = 10.5 * Math.max(1, z * .92), x = clamp(a + n.x * q.o * d, 8 * z, MW - 8 * z), y = clamp(b + n.z * q.o * d, 7 * z, MH - 7 * z); mg.lineWidth = 3 * z; mg.strokeStyle = '#15171c'; mg.strokeText(i + 1, x, y); mg.fillStyle = i === cur ? '#ffe14d' : '#fff'; mg.fillText(i + 1, x, y); });
      [...list.children].forEach((li, i) => li.classList.toggle('on', cur + 1 >= NAMES[i].from && cur + 1 <= NAMES[i].to)); mg.lineWidth = 4.6;
    }
    if (holo) { const [u, v] = mp({ x: holo.x, z: holo.z }); mg.beginPath(); mg.arc(u, v, 5, 0, 7); mg.fillStyle = holo.colour; mg.strokeStyle = '#15171c'; mg.lineWidth = 1.5; mg.fill(); mg.stroke(); }
    if (rivals) { mg.lineWidth = 1; mg.strokeStyle = '#15171c'; for (const r of rivals) { const [u, v] = mp(r); mg.beginPath(); mg.arc(u, v, 3.4, 0, 7); mg.fillStyle = r.colour; mg.fill(); mg.stroke(); } }
    const [x, y] = mp(S); mg.save(); mg.translate(x, y); mg.rotate(th - S.h); mg.beginPath(); mg.moveTo(10, 0); mg.lineTo(-6, 6.5); mg.lineTo(-3, 0); mg.lineTo(-6, -6.5); mg.closePath(); mg.fillStyle = paintOf(); mg.strokeStyle = '#fff'; mg.lineWidth = 2; mg.stroke(); mg.fill(); mg.restore();
    const wrong = S.v > 4 && Math.cos(S.h - headOf(k)) < -.3; let c = CORNERS.find(c => S.s < c[2]) || CORNERS[0], d = c[1] - S.s; if (d < -500) d += TL;
    $('nx').textContent = wrong ? 'Contramão!' : (namesOn && c[0] ? c[4] + '. ' : '') + cornerName(c);
    $('nd').textContent = wrong ? 'Dê meia-volta' : d > 0 ? `em ${Math.round(d / 10) * 10} m` : 'agora';
    $('na').style.transform = wrong ? 'rotate(180deg)' : c[3] > 0 ? '' : 'scaleX(-1)'; $('next').style.color = wrong ? '#ff8088' : heat(atS((c[1] + c[2]) / 2 % TL));
  }
  // against the traffic: moving forwards (or autopilot off) with the nose the wrong way round
  return { draw, wrongWay: (S, k) => S.v > 4 && !S.pit && Math.cos(S.h - headOf(k)) < -.3, setScale: s => { mScale = s; } };
}
