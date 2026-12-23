// Screen 1: vehicle and the five track cards (outline, length, the player's best lap with this vehicle, trophy for
// this vehicle and difficulty). The difficulty itself is chosen on the setup screen, with the race.
import { $, km, fmt2 } from '../util.js';

export const VEHICLES = [{ id: 'f1', label: 'F1' }, { id: 'truck', label: 'Monster Truck' }];
export const LEVELS = [{ id: 'facil', label: 'Fácil' }, { id: 'medio', label: 'Médio' }, { id: 'dificil', label: 'Difícil' }];
const TROPHY = { ouro: ['Ouro', '#f2b705'], prata: ['Prata', '#aeb7c4'], bronze: ['Bronze', '#c47a3d'] };

// segmented choice; options not built yet are shown with "em breve" and cannot be picked
export function seg(box, options, value, ready, onPick) {
  box.textContent = '';
  for (const o of options) {
    const b = document.createElement('button'), ok = ready.includes(o.id);
    b.type = 'button'; b.textContent = o.label; b.setAttribute('aria-pressed', o.id === value); b.disabled = !ok;
    if (!ok) { const s = document.createElement('span'); s.className = 'soon'; s.textContent = 'em breve'; b.append(s); b.title = 'Ainda não está pronto'; }
    b.onclick = () => { for (const x of box.children) x.setAttribute('aria-pressed', x === b); onPick(o.id); };
    box.append(b);
  }
}

export function outlinePath(pts) {
  const xs = pts.map(p => p[0]), zs = pts.map(p => p[1]), w = Math.max(...xs), h = Math.max(...zs), s = 84, ox = 8 + (1 - w) * s / 2, oz = 8 + (1 - h) * s / 2;
  const P = pts.map(([x, z]) => [ox + x * s, oz + z * s]);
  return { d: 'M' + P.map(p => p.map(v => v.toFixed(1)).join(' ')).join('L') + 'Z', start: P[0] };
}

const cup = colour => `<svg class="cup" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.4A5 5 0 0 1 13 14.9V18h3v3H8v-3h3v-3.1A5 5 0 0 1 8.4 12H8a4 4 0 0 1-4-4V5h3zm-1 4v1a2 2 0 0 0 1.4 1.9A9 9 0 0 1 7 7zm11 0q0 1.6-.4 2.9A2 2 0 0 0 18 8V7z" fill="${colour || 'none'}" stroke="${colour ? '#15171c55' : '#b9bdc6'}" stroke-width="1.2"/></svg>`;

export function renderHome({ tracks, settings, ready, trophyOf, bestOf, onTrack, onSetting }) {
  seg($('vehicles'), VEHICLES, settings.vehicle, ready.vehicle, v => { onSetting('vehicle', v); cards(); });
  function cards() {
    const ul = $('cards'); ul.textContent = '';
    const lvl = LEVELS.find(l => l.id === settings.level).label;
    for (const t of tracks) {
      const li = document.createElement('li'), b = document.createElement('button'), o = outlinePath(t.outline || [[0, 0]]), won = trophyOf(t.id);
      b.className = 'card'; b.type = 'button'; b.disabled = !t.ready;
      b.innerHTML = `<svg class="trk" viewBox="0 0 100 100" aria-hidden="true"><path d="${o.d}"/><circle cx="${o.start[0].toFixed(1)}" cy="${o.start[1].toFixed(1)}" r="3.6"/></svg><b></b><small></small><span class="rec" hidden></span><span class="cups"></span>`;
      b.querySelector('b').textContent = t.name;
      b.querySelector('small').textContent = `${t.place} · ${km(t.length_m)}`;
      const best = t.ready ? bestOf(t.id) : 0, rec = b.querySelector('.rec'); if (best) { rec.hidden = false; rec.textContent = `Seu recorde: ${fmt2(best)}`; }
      b.querySelector('.cups').innerHTML = won ? `${cup(TROPHY[won][1])}<span>${TROPHY[won][0]} no ${lvl}</span>` : `${cup(null)}<span>Sem troféu no ${lvl}</span>`;
      if (!t.ready) { const s = document.createElement('span'); s.className = 'soon'; s.textContent = 'em breve'; b.append(s); b.setAttribute('aria-label', t.name + ', em breve'); }
      else b.setAttribute('aria-label', `${t.name}, ${km(t.length_m)}`);
      b.onclick = () => onTrack(t);
      li.append(b); ul.append(li);
    }
  }
  cards();
}
