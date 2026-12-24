// "Troféus e backup": every trophy won, by vehicle, track and level, and the backup code to copy or paste.
import { $ } from '../util.js';
import { cup, TROPHY, LEVELS, VEHICLES } from './home.js';
import { encode, decode } from '../rules/backup.js';

export function openTrophies({ store, tracks, onChange }) {
  const box = $('trophies'), msg = $('bkMsg'), code = $('bkCode'), paste = $('bkPaste'), back = document.activeElement;
  const say = (m, bad) => { msg.textContent = m; msg.classList.toggle('bad', !!bad); };
  function fill() {
    store.sync(); const d = store.data, t = $('shelf'); t.textContent = '';
    for (const v of VEHICLES) {
      const tb = document.createElement('table'), won = Object.keys(d.trophies).filter(k => k.startsWith(v.id + '.')).length;
      tb.innerHTML = `<caption></caption><thead><tr><td></td>${LEVELS.map(l => `<th scope="col">${l.label}</th>`).join('')}</tr></thead><tbody></tbody>`; tb.querySelector('caption').textContent = `${v.label}: ${won} de ${tracks.length * 3}`;
      for (const k of tracks) { const tr = document.createElement('tr'), th = document.createElement('th'); th.scope = 'row'; th.textContent = k.name; tr.append(th); for (const l of LEVELS) { const w = d.trophies[`${v.id}.${k.id}.${l.id}`], td = document.createElement('td'); td.innerHTML = cup(w ? TROPHY[w][1] : null); td.setAttribute('aria-label', w ? TROPHY[w][0] : 'Sem troféu'); td.title = w ? TROPHY[w][0] : ''; tr.append(td); } tb.querySelector('tbody').append(tr); }
      t.append(tb);
    }
    code.value = encode(d, +store.setting('num', 7) || 7, +store.setting('paint', 0) || 0);
  }
  fill(); say(''); paste.value = ''; box.hidden = false; $('bkClose').focus({ preventScroll: true });
  const close = () => { box.hidden = true; removeEventListener('keydown', esc, true); back?.focus?.({ preventScroll: true }); };
  const esc = e => { if (e.key === 'Escape') { e.preventDefault(); close(); } };
  addEventListener('keydown', esc, true);
  $('bkClose').onclick = close; box.onpointerdown = e => { if (e.target === box) close(); };
  $('bkCopy').onclick = async () => {
    try { await navigator.clipboard.writeText(code.value); say('Código copiado. Cole no outro aparelho, nesta mesma tela.'); }
    catch { code.focus(); code.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { } say(ok ? 'Código copiado. Cole no outro aparelho, nesta mesma tela.' : 'Não consegui copiar sozinho. O código está selecionado: copie com o menu do aparelho.', !ok); }
  };
  $('bkUse').onclick = () => {
    if (!paste.value.trim()) return say('Cole o código do outro aparelho no campo acima.', true);
    const d = decode(paste.value); if (!d) return say('Esse código não confere. Copie de novo, inteiro, do começo ao fim.', true);
    const n = store.merge(d); paste.value = ''; fill(); onChange();
    say(!n.kept ? 'O navegador não deixou gravar. O que veio vale só até fechar a página.' : n.trophies + n.best ? `Pronto: ${n.trophies} ${n.trophies === 1 ? 'troféu' : 'troféus'} e ${n.best} ${n.best === 1 ? 'recorde' : 'recordes'} vieram para cá.` : 'Tudo o que estava no código já estava aqui, igual ou melhor.', !n.kept);
  };
}
