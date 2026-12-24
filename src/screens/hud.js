// Game screen: version 1's buttons, pedals, speed and rev dial, lap times, pit panel and map,
// wired to a world and its rules. Phones fold the menu while the car moves.
import { clamp, fmt, fmt2, $ } from '../util.js';
import { makeMap } from './map.js';
import { drawFinishFlag } from './flag.js';

// pause(on): freezes the game while the pause box is open
export function makeHud(world, rules, store, { podium, calm, onExit, onAgain, level, valid, test, pause = () => { } }) {
  const { S, K, trk, veh, sound, PAINTS, COMP, STOP } = world, { PIT } = trk, on = [];
  const listen = (el, ev, f, o) => { el.addEventListener(ev, f, o); on.push(() => el.removeEventListener(ev, f, o)); };
  const click = (id, f) => listen($(id), 'click', e => { f(e); if (e.detail || e.pointerType) $('c').focus({ preventScroll: true }); });
  $('g-name').textContent = trk.name;
  $('tip').textContent = matchMedia('(pointer:coarse)').matches ? 'Dirija com os botões. Arraste pra girar.' : 'Setas dirigem, letras dos botões são atalhos. Arraste pra girar o carro.';
  $('tip').style.opacity = 1;
  const say = m => { const t = $('tip'); t.textContent = m; t.style.opacity = 1; clearTimeout(say.t); say.t = setTimeout(() => { t.style.opacity = 0; }, 4200); };

  // colour and number: saved for this game; version 1's choice is only read, as a first default
  let paint = clamp(+store.setting('paint', +(store.v1('cor') ?? 0) || 0) || 0, 0, PAINTS.length - 1) | 0;
  let num = clamp(+store.setting('num', +(store.v1('num') ?? 7) || 7) || 7, 1, 99);
  const setPaint = () => { veh.setPaint(paint); const p = PAINTS[paint]; $('dot').style.background = p.body; $('cor').setAttribute('aria-label', 'Cor do carro: ' + p.name); $('cor').title = 'Cor do carro: ' + p.name; store.set('paint', paint); };
  const setNum = () => { veh.setNum(num); $('nn').textContent = num; store.set('num', num); };
  setNum(); setPaint(); document.fonts?.load('italic 900 40px Saira').then(() => veh.drawNum(), () => { });
  const turn = d => { do num = (num - 1 + d + 99) % 99 + 1; while (rules.taken?.(num)); setNum(); }; // in a race, a rival's number is skipped
  click('n+', () => turn(1)); click('n-', () => turn(-1));
  click('cor', () => { paint = (paint + 1) % PAINTS.length; setPaint(); });

  // Phones: two quick taps (on the steering arrows, say) must not zoom the page, and two fingers must not pinch it:
  // a zoomed page pushes the pedals off the screen. touch-action alone is not enough on iPhone browsers.
  let lastTap = 0;
  listen($('game'), 'touchend', e => {
    const quick = e.timeStamp - lastTap < 350; lastTap = e.timeStamp; if (!quick || !e.cancelable) return;
    e.preventDefault(); // this also drops the second tap's click, so give it back to ordinary buttons (not the pedals)
    const b = e.target.closest?.('button'); if (b && !b.dataset.k && !b.disabled) b.click();
  }, { passive: false });
  const zoomed = () => (window.visualViewport?.scale || 1) > 1.01, zoomMark = () => $('game').classList.toggle('zoomed', zoomed()); zoomMark(); if (window.visualViewport) listen(visualViewport, 'resize', zoomMark);
  for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) listen(document, ev, e => { if (ev === 'dblclick' || !zoomed()) e.preventDefault(); }, { passive: false });

  // pedals and steering
  const press = (k, v) => { if (v && rules.race && rules.phase === 'done' || S.help && (k === 'left' || k === 'right')) return; K[k] = v; document.querySelector(`[data-k=${k}]`).classList.toggle('on', !!v); if (v) { if (S.auto) setAuto(false); $('tip').style.opacity = 0; } };
  const CUTS = { n: 'names', v: 'cor', b: 'box', q: 'eng', t: 'fan', h: 'holo', e: 'wave', r: 'trk', f: 'auto', c: 'cam', y: 'tv', l: 'askFly', g: 'rst', p: 'out', escape: 'out' };
  const keys = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down', A: 'left', D: 'right', W: 'up', S: 'down', ' ': 'down' };
  listen(window, 'keydown', e => { const snd = !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && { q: 'eng', t: 'fan' }[e.key.toLowerCase()]; if (snd && (podium?.on || !$('result').hidden)) { $(snd).click(); return; } if (podium?.on) { if ([' ', 'Enter'].includes(e.key) && e.target.dataset?.snd) return; if ([' ', 'Enter', 'Escape'].includes(e.key)) { e.preventDefault(); if (!e.repeat && podT > 1) podiumEnd(); } return; } if (!$('result').hidden) { return; } if (!$('ask').hidden) { const k = e.key.toLowerCase(); if (k === 'escape' || k === 'p') { e.preventDefault(); if (!e.repeat) stay(); } else if (k === 'l' && !$('askFly').hidden && !e.repeat) $('askFly').click(); return; } const b = CUTS[e.key.toLowerCase()]; if (b && !e.ctrlKey && !e.metaKey && !e.altKey) { if (!e.repeat && !$(b).hidden) $(b).click(); return; } const k = keys[e.key]; if (!k || e.ctrlKey || e.metaKey || e.altKey || (e.key === ' ' && e.target.tagName === 'BUTTON')) return; e.preventDefault(); if (!e.repeat) press(k, 1); });
  listen(window, 'keyup', e => { const k = keys[e.key]; if (k && K[k]) press(k, 0); });
  listen(window, 'blur', () => Object.keys(K).forEach(k => press(k, 0)));
  // which pedal or arrow each finger is on: a button stays pressed while any finger is on it
  const fingers = new Map(), held = new Set(), hands = () => { const now = new Set(fingers.values()); for (const k of [...held]) if (!now.has(k)) { held.delete(k); press(k, 0); } for (const k of now) if (!held.has(k)) { held.add(k); press(k, 1); } };
  document.querySelectorAll('#game [data-k]').forEach(b => {
    listen(b, 'pointerdown', e => { e.preventDefault(); b.setPointerCapture(e.pointerId); fingers.set(e.pointerId, b.dataset.k); hands(); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) listen(b, ev, e => { if (fingers.delete(e.pointerId)) hands(); });
    // a finger sliding from one steering arrow to the other steers the other way
    if (b.closest('#L')) listen(b, 'pointermove', e => {
      if (!fingers.has(e.pointerId)) return; const over = k => { const r = document.querySelector(`#L [data-k=${k}]`).getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right; };
      const k = ['left', 'right'].find(over); if (k && k !== fingers.get(e.pointerId)) { fingers.set(e.pointerId, k); hands(); }
    });
    listen(b, 'contextmenu', e => e.preventDefault());
  });
  const setAuto = v => { world.setAuto(v); $('auto').setAttribute('aria-pressed', S.auto); if (v) $('tip').style.opacity = 0; };
  click('auto', () => { if (rules.race && rules.phase === 'done') return; setAuto(!S.auto); });
  click('wave', () => { veh.state.waveT = 3.2; sound.party(); });
  click('rst', () => { if (R) return; setAuto(false); world.reset(); });
  click('trk', () => world.toTrack());
  click('cam', () => { S.onboard = !S.onboard; $('cam').setAttribute('aria-pressed', S.onboard); });
  const SND = { eng: 'somMotor', fan: 'somTorcida' };
  for (const k of ['eng', 'fan']) {
    // the same switch is also on the podium and over the result table
    const twins = [$(k), ...document.querySelectorAll(`[data-snd=${k}]`)], show = v => twins.forEach(b => b.setAttribute('aria-pressed', v)); show(false);
    twins.forEach(b => listen(b, 'click', e => { const v = !!sound.toggle(k); show(v); store.set(SND[k], v); if (b === $(k) && (e.detail || e.pointerType)) $('c').focus({ preventScroll: true }); }));
    if (!test && store.setting(SND[k], true)) show(!!sound.toggle(k)); // on from the start, unless the player turned it off before
  }
  // a browser may hold the sound until the first touch or key inside the game
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown']) listen(window, ev, () => { if (sound.au && sound.au.c.state !== 'running' && $('ask').hidden) sound.resume(); });
  let tvOn = !!store.setting('tv', false);
  click('tv', () => { tvOn = !tvOn; store.set('tv', tvOn); });
  click('box', () => { if (S.pit) return; $('tip').style.opacity = 0; world.box(); });
  // Pausa (P or Esc) freezes the game, lap time included; "Continuar" has the focus, so Enter, Space, P, Esc or a tap
  // outside the box keep playing, and leaving takes a deliberate "Sair da pista". It also opens by itself when the
  // player comes back from another app, so the car does not drive on before they are ready.
  const modal = id => { for (const e of $('game').children) e.inert = !!id && e.id !== id; }; on.push(() => modal(null));
  const stay = () => { $('ask').hidden = true; modal(null); pause(false); $('c').focus({ preventScroll: true }); };
  const hold = () => { if (!$('ask').hidden || !$('result').hidden || podium?.on) return; Object.keys(K).forEach(k => press(k, 0)); pause(true); $('ask').hidden = false; modal('ask'); $('askNo').focus({ preventScroll: true }); };
  listen($('out'), 'click', hold);
  listen($('askNo'), 'click', stay);
  listen($('askYes'), 'click', () => { $('ask').hidden = true; onExit(); });
  on.push(() => { $('pit').style.marginTop = ''; $('ask').hidden = true; }); // never left open for the next game
  let askDown = null; listen($('ask'), 'pointerdown', e => { askDown = e.target; }); listen($('ask'), 'click', e => { if (e.target === $('ask') && askDown === $('ask')) stay(); }); // a tap outside the box: keep playing
  world.ev.onPitChange = () => { $('box').setAttribute('aria-pressed', !!(S.pit || S.call)); };
  // ---------- race: position and lap, the lights, the result table
  const R = rules.race ? rules : null; document.body.classList.toggle('racing', !!R); $('rpos').hidden = !R; $('result').hidden = true; $('lamps').hidden = true; $('askAgain').hidden = !R; $('askFly').hidden = !!R;
  const ord = n => n + 'º', FLAG = 3; let resT = 0; // FLAG: seconds of chequered flag before the podium or the table
  const LV = { facil: 'Fácil', medio: 'Médio', dificil: 'Difícil' }, MEDAL = { ouro: 'Ouro', prata: 'Prata', bronze: 'Bronze' };
  const lampsOn = n => { $('lamps').hidden = false; [...$('lamps').children].forEach((e, i) => e.classList.toggle('on', i < n)); };
  const flash = m => { const e = $('flash'); e.textContent = m; e.hidden = false; clearTimeout(flash.t); flash.t = setTimeout(() => { e.hidden = true; }, 1800); };
  let shownAt = 0; for (const i of ['result', 'pod']) listen($(i), 'click', e => { if (performance.now() - shownAt < 400) { e.preventDefault(); e.stopPropagation(); } }, true); // the second tap of a double tap on "Pular" or "Ver o pódio" (also the click that the touchend handler above gives back)
  function showResult(res) { shownAt = performance.now();
    $('resT').textContent = res.pos === 1 ? 'Você venceu!' : `Você chegou em ${ord(res.pos)}`;
    $('resS').textContent = res.medal ? `Troféu de ${MEDAL[res.medal].toLowerCase()} no ${LV[level]}.${res.isNew ? '' : ' Você já tinha um igual ou melhor.'}`
      : !valid ? 'Corrida personalizada não vale troféu.' : res.helped ? 'O automático dirigiu uma parte, então não vale troféu.' : 'Os três primeiros ganham troféu.';
    const tb = $('resB'); tb.textContent = '';
    for (const r of res.rows) { const tr = document.createElement('tr'); if (r.me) tr.className = 'me'; const c = [ord(r.pos), '', r.me ? `${r.num} (você)` : r.num, r.pos === 1 ? fmt(r.t) : '+' + (r.gap < 60 ? r.gap.toFixed(1).replace('.', ',') + ' s' : fmt(r.gap))]; c.forEach((v, i) => { const td = document.createElement('td'); if (i === 1) { const d = document.createElement('i'); d.style.background = r.me ? PAINTS[paint].body : r.colour; td.append(d); } else td.textContent = v; tr.append(td); }); tb.append(tr); }
    $('result').hidden = false; modal('result'); tb.querySelector('.me')?.scrollIntoView({ block: 'center' }); $('resT').focus({ preventScroll: true }); // not on a button: Space is also the brake, and would restart the race before the table is read
  }
  // the podium first (first three only), then the table; the table can show it again
  let podT = 0;
  function podiumShow(res) {
    podT = 0; shownAt = performance.now(); $('result').hidden = true; document.body.classList.add('podium'); $('podT').textContent = res.pos === 1 ? 'Você venceu!' : res.pos < 4 ? `${ord(res.pos)} lugar!` : 'Pódio'; $('podS').textContent = res.medal ? `Troféu de ${MEDAL[res.medal].toLowerCase()} no ${LV[level]}` : ''; $('podS').hidden = !res.medal; $('pod').hidden = false; modal('pod');
    podium.open(res, { colour: PAINTS[paint].body, num });
  }
  const podiumEnd = () => { if (!podium?.on) return; podium.close(); $('pod').hidden = true; document.body.classList.remove('podium'); showResult(race.res); };
  const podiumStep = dt => { podT += dt; if (podT > 14) podiumEnd(); };
  const race = { lights: lampsOn, go: () => { $('lamps').hidden = true; flash('Valendo!'); }, last: () => flash('Última volta'), finish: res => { $('flash').hidden = true; $('finish').hidden = false; Object.keys(K).forEach(k => press(k, 0, true)); resT = FLAG; race.res = res; } };
  if (R) { lampsOn(0); on.push(() => { clearTimeout(flash.t); for (const i of ['rpos', 'lamps', 'flash', 'result', 'finish']) $(i).hidden = true; document.body.classList.remove('racing'); }); listen($('resAgain'), 'click', onAgain); listen($('resOut'), 'click', onExit); listen($('resPod'), 'click', () => podiumShow(race.res)); listen($('podSkip'), 'click', podiumEnd); on.push(() => { $('pod').hidden = true; document.body.classList.remove('podium'); }); }
  document.body.classList.toggle('helped', !!S.help); on.push(() => document.body.classList.remove('helped'));
  if (S.help) $('tip').textContent = 'Ajuda no volante: o carro faz as curvas. Você acelera e freia.';
  listen($('askAgain'), 'click', () => { $('ask').hidden = true; onAgain(); });
  listen($('askFly'), 'click', () => { if (R) return; if (!$('ask').hidden) stay(); if (S.pit) { say('Termine a parada nos boxes primeiro.'); return; } setAuto(false); world.flying(); say('Volta lançada: a volta começa a contar na linha.'); });
  let gapT = 0, gapOf = '', wrT = 0, still = 0; on.push(() => { $('wrong').hidden = true; });
  const holoBtn = () => $('holo').setAttribute('aria-pressed', rules.holoOn);
  holoBtn(); click('holo', () => { const v = rules.toggleHolo(); holoBtn(); if (v) say(rules.ghost ? 'Holograma: verde acelera, branco solta, vermelho freia.' : 'Feche uma volta completa e ela vira o holograma.'); });
  rules.say = say;

  // rev counter: needle dial with the gear in the middle
  const dc = $('rpm'), dg = dc.getContext('2d'), DR = Math.min(3, Math.max(2, devicePixelRatio)); dc.width = dc.height = 96 * DR;
  const DL = world.vehData.dial, MX = DL.max, TK = MX / 10; // F1: 0 to 15 thousand rpm; truck: 0 to 4
  function dial() {
    const g = dg, A = v => (.75 + v / MX * 1.5) * Math.PI, hot = S.rpm > DL.red - .1 * MX / 15 /* F1: 11.9, as version 1 */; g.setTransform(DR, 0, 0, DR, 0, 0); g.clearRect(0, 0, 96, 96); g.lineCap = 'butt';
    const arc = (a, b, c, w, R = 42) => { g.beginPath(); g.arc(48, 48, R, A(a), A(b)); g.strokeStyle = c; g.lineWidth = w; g.stroke(); };
    arc(0, MX, '#ffffff2e', 7); arc(DL.red, MX, '#ff3b4870', 7); arc(0, Math.min(S.rpm, MX), hot ? '#ff3b48' : '#ffe14d', 7);
    for (let n = 0; n <= 10; n++) { const v = n * TK, c = Math.cos(A(v)), d = Math.sin(A(v)), big = n % 2 === 0; g.beginPath(); g.moveTo(48 + c * (big ? 31 : 34), 48 + d * (big ? 31 : 34)); g.lineTo(48 + c * 37, 48 + d * 37); g.strokeStyle = v >= DL.red ? '#ff8088' : '#fff'; g.lineWidth = big ? 2 : 1.2; g.stroke(); }
    g.save(); g.translate(48, 48); g.rotate(A(Math.min(S.rpm, MX))); g.beginPath(); g.moveTo(40, 0); g.lineTo(17, -2.6); g.lineTo(17, 2.6); g.closePath(); g.fillStyle = '#fff'; g.fill(); g.restore();
    g.fillStyle = hot ? '#ff3b48' : '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 900 31px Saira,"Arial Black",Arial,sans-serif'; g.fillText(S.gear, 47, 49);
    g.fillStyle = '#ffffffb8'; g.font = '600 10px Saira,Arial,sans-serif'; g.fillText(S.rpm.toFixed(1).replace('.', ','), 48, 78); g.fillText('mil rpm', 48, 89);
  }
  function pitPanel() {
    const e = $('pit'), p = S.pit, kmh = Math.round(PIT.lim * 3.6); let a = 'A', b = '', c = '';
    if (p) { b = 'Modo box'; c = p.ph === 'in' ? (p.u < PIT.l1 ? 'Entrando nos boxes' : `Limitador em ${kmh} km/h`) : p.ph === 'stop' ? `Trocando os 4 pneus: ${p.t.toFixed(1).replace('.', ',')} s` : `Troca em ${STOP.toFixed(1).replace('.', ',')} s, pneus ${COMP[world.pit.comp()][0]}`; }
    else if (S.modeT > 0) { a = 'M'; b = 'Modo corrida'; c = S.auto ? 'O automático segue dirigindo' : 'O carro é seu!'; }
    else if (S.call) { const d = PIT.in - S.s; b = 'Box chamado'; c = `Entra sozinho em ${Math.round((d < -40 ? d + trk.TL : Math.max(0, d)) / 10) * 10} m`; }
    e.hidden = !b; if (b) { for (const [id, v] of [['pa', a], ['pb', b], ['pc', c]]) if ($(id).textContent !== v) $(id).textContent = v; /* only what changed: screen readers read every write aloud */ const k = p ? 'on' : ''; if (e.className !== k) e.className = k; }
  }

  // phones: while the car is moving the menu folds into one button and the list of turns goes away
  const upright = () => innerWidth < 561 || innerWidth < 761 && innerHeight > 520; // the same limits as index.html
  const isSmall = () => innerHeight < 601 || innerWidth < 761; let quiet = false, uiT = 0, namesOn = store.setting('names', false);
  const map = makeMap(trk, world.phys.plan, () => PAINTS[paint].map);
  function seat() {
    const a = document.querySelector('#game aside'), small = isSmall(), nr = $('n+').closest('nav').getBoundingClientRect(), top = quiet ? nr.top : nr.bottom + (small ? 6 : 10); a.style.top = top + 'px'; map.setScale(($('map').clientWidth || 170) / 170);
    $('rpos').style.top = small ? '' : Math.max(74, nr.bottom + 10) + 'px'; // the menu can take two rows
    if (!small) $('pit').style.marginTop = ''; else if (R) { const k = $('rpos').getBoundingClientRect(); $('pit').style.marginTop = k.height && (!upright() || quiet) ? Math.max(0, k.bottom + 6 - top) + 'px' : ''; }
    $('pit').style.top = (namesOn && !quiet && upright() ? a.getBoundingClientRect().bottom + 6 : top) + 'px';
  }
  function hush(dt) { uiT += dt; const q = isSmall() && uiT > 3 && (Math.abs(S.v) > 3 || !!S.pit); if (q !== quiet) { quiet = q; document.body.classList.toggle('quiet', q); seat(); } }
  const wake = () => { uiT = 0; hush(0); };
  let rT = 0, mT = 0, kT = 0, gT = 0, gapShown = null, lapPrev = 0; const gaps = [];
  function setNames() { $('names').setAttribute('aria-pressed', namesOn); $('names').firstChild.textContent = namesOn ? 'Esconder curvas' : 'Ver curvas'; $('turns').hidden = !namesOn; document.querySelector('#game aside').classList.toggle('open', namesOn); store.set('names', namesOn); seat(); mT = 0; }
  listen(document.querySelector('#game header'), 'pointerdown', () => { if (!quiet) uiT = 0; }, true); click('menu', wake);
  const toggleNames = () => { if (quiet) return wake(); uiT = 0; namesOn = !namesOn; setNames(); };
  click('names', toggleNames); click('map', toggleNames); setNames(); listen(window, 'resize', seat); document.fonts?.ready.then(seat);

  function update(dt, now) {
    S.tv = S.auto && tvOn && !S.hold; if ($('tv').hidden === !!S.auto) { $('tv').hidden = !S.auto; seat(); } $('tv').setAttribute('aria-pressed', tvOn); // the TV camera only while the autopilot drives
    if ((kT -= dt) <= 0 || !dt) { kT = .1; $('kmh').textContent = Math.round(Math.abs(S.v) * 3.6); } dial(); pitPanel(); // speed: ten times a second, calm to read
    if ((mT -= dt) <= 0 || !dt) { mT = .05; const gm = world.ghostMesh(); map.draw(S, now.k, namesOn, quiet, gm && gm.holo.visible ? { x: gm.holo.position.x, z: gm.holo.position.z, colour: gm.colour() } : null, R?.rivals.cars); }
    // the throttle down and going nowhere for a while: tell how to get back
    still = K.up && !K.down && !S.auto && !S.pit && !S.hold && Math.abs(S.v) < 1.2 ? still + dt : 0; if (still > 3.5) { still = -8; say(isSmall() ? 'Preso? Toque em "Pista" para voltar.' : 'Preso? Clique em "Pista" (ou tecle R) para voltar.'); }
    // the wrong way, for half a second or more: a big sign; it goes as soon as the car turns round
    wrT = map.wrongWay(S, now.k) ? wrT + dt : 0; $('wrong').hidden = wrT < .5;
    if (R) {
      if ((rT -= dt) <= 0 || !dt) { rT = .25; $('rp').textContent = ord(R.pos); $('rn').textContent = `de ${R.total}`; $('rl').textContent = `Volta ${R.lap}/${R.laps}`; 
        // the gap is written once a second, or at once when it is about another car
        const go = R.phase === 'race', q = go && R.next(), b = go && !q && R.behind(), who = q ? 'f' + q.num : b ? 'b' + b.num : ''; gapT -= .25;
        if (who !== gapOf || gapT <= 0 || !dt) { gapOf = who; gapT = 1; const x = q || b, sec = x && (x.lap ? x.lap === 1 ? '1 volta' : `${x.lap} voltas` : x.gap === null ? '' : `${x.gap.toFixed(1).replace('.', ',')} s`); $('rq').textContent = q ? `Nº ${q.num}${sec ? ` a ${sec}` : ''}` : b ? `Nº ${b.num} atrás${sec ? `, a ${sec}` : ''}` : go && R.pos === 1 ? 'Você lidera' : ''; }
      }
      if (resT) drawFinishFlag($('finish'), FLAG - resT, FLAG, calm);
      if (resT && dt && (resT = Math.max(0, resT - dt)) === 0) { $('finish').hidden = true; (race.res.pos < 4 && race.res.rows.length > 2 ? podiumShow : showResult)(race.res); }
    }
    hush(dt);
    // gap to the hologram: the average of the last 3 s, written once a second, so the hundredths do not race
    const e = $('t4'), d0 = rules.delta; $('t4c').hidden = !rules.ghost || !rules.holoOn;
    if (d0 === null || S.lapT < lapPrev) { gaps.length = 0; gapShown = null; } lapPrev = S.lapT;
    if (d0 !== null && dt) { gaps.push([S.t, d0]); while (S.t - gaps[0][0] > 3) gaps.shift(); if ((gT -= dt) <= 0 || gapShown === null) { gT = 1; gapShown = gaps.reduce((a, g) => a + g[1], 0) / gaps.length; } }
    const d = d0 === null ? null : gapShown ?? d0;
    if (d === null) { e.textContent = '–'; e.style.color = ''; } else { e.textContent = (d < 0 ? '−' : '+') + Math.abs(d).toFixed(2).replace('.', ','); e.style.color = d < 0 ? '#5df08a' : '#ff8088'; }
    $('t1').textContent = S.lapOn ? fmt(S.lapT) : '–'; $('t2').textContent = S.last ? fmt2(S.last) : '–'; $('t2n').textContent = S.lastBot ? 'Última (auto)' : 'Última'; $('t3').textContent = S.best ? fmt2(S.best) : '–';
    $('auto').setAttribute('aria-pressed', S.auto);
  }
  return {
    update, say, quiet: () => quiet, hold, race, podiumStep,
    dispose() { on.forEach(f => f()); clearTimeout(say.t); document.body.classList.remove('quiet'); Object.keys(K).forEach(k => { K[k] = 0; document.querySelector(`[data-k=${k}]`)?.classList.remove('on'); }); for (const id of ['eng', 'fan', 'cam', 'auto', 'box']) $(id).setAttribute('aria-pressed', false); $('pit').hidden = true; },
  };
}
