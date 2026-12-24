// Screen 2: mode, light and weather; for races, difficulty, "Valendo" or "Personalizada", rivals and laps.
import { $ } from '../util.js';
import { seg, outlinePath, LEVELS } from './home.js';

const MODES = [{ id: 'treino', label: 'Treino' }, { id: 'corrida', label: 'Corrida' }];
const LIGHTS = [{ id: 'dia', label: 'Dia' }, { id: 'noite', label: 'Noite' }];
const WEATHERS = [{ id: 'seco', label: 'Seco' }, { id: 'chuva', label: 'Chuva' }];
const KINDS = [{ id: 'valendo', label: 'Valendo' }, { id: 'personalizada', label: 'Personalizada' }];

export function renderSetup({ track, settings, ready, onSetting, onStart, onBack }) {
  $('s-name').textContent = track.name;
  $('s-outline').querySelector('path').setAttribute('d', outlinePath(track.outline).d);
  seg($('modes'), MODES, settings.mode, ready.mode, v => { onSetting('mode', v); race(); });
  seg($('lights'), LIGHTS, settings.light, ready.light, v => onSetting('light', v));
  seg($('weathers'), WEATHERS, settings.weather, ready.weather, v => onSetting('weather', v));
  const raceOn = ready.mode.includes('corrida');
  function race() {
    const p = $('race'), on = raceOn && settings.mode === 'corrida';
    p.classList.toggle('off', !on); p.setAttribute('aria-disabled', !on); p.querySelector('.soon').hidden = raceOn;
    seg($('levels2'), LEVELS, settings.level, on ? LEVELS.map(l => l.id) : [], v => { onSetting('level', v); $('helpRow').hidden = v !== 'facil'; });
    seg($('kinds'), KINDS, settings.kind, on ? KINDS.map(k => k.id) : [], v => { onSetting('kind', v); race(); });
    // with the panel switched off, the chips still show the current choice but cannot be pressed
    for (const b of p.querySelectorAll('.seg button')) { b.querySelector('.soon')?.remove(); }
    // the steering help: only for easy races
    $('helpRow').hidden = !(on && settings.level === 'facil');
    seg($('help'), [{ id: false, label: 'Desligada' }, { id: true, label: 'Ligada' }], settings.help, [false, true], v => onSetting('help', v));
    const custom = settings.kind === 'personalizada';
    $('rv').textContent = custom ? settings.rivals : settings.vehicle === 'truck' ? 9 : 21; $('lp').textContent = custom ? settings.laps : (settings.vehicle === 'truck' ? 2 : 3);
    for (const id of ['rv-', 'rv+', 'lp-', 'lp+']) $(id).disabled = !on || !custom;
    for (const id of ['rv', 'lp']) $(id).parentNode.parentNode.classList.toggle('fixed', !custom); // greyed: fixed when racing for the trophy
    $('kindnote').textContent = custom ? 'Personalizada: você escolhe rivais e voltas, mas não vale troféu.' : `Valendo troféu: ${settings.vehicle === 'truck' ? 10 : 22} carros, você larga em último.`;
  }
  const bump = (k, d, lo, hi) => { settings[k] = Math.min(hi, Math.max(lo, (+settings[k] || lo) + d)); onSetting(k, settings[k]); race(); };
  $('rv-').onclick = () => bump('rivals', -1, 1, 21); $('rv+').onclick = () => bump('rivals', 1, 1, 21);
  $('lp-').onclick = () => bump('laps', -1, 1, 99); $('lp+').onclick = () => bump('laps', 1, 1, 99);
  race();
  $('start').onclick = onStart;
  $('back').onclick = onBack;
}
