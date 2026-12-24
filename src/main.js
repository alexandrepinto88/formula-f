// Entry point: home -> setup -> game, with the browser's back button working between them.
// ?pista=<id> goes straight to practice on that track (used by the headless checks).
import { $ } from './util.js';
import { store } from './store.js';
import { renderHome } from './screens/home.js';
import { renderSetup } from './screens/setup.js';
import { startGame } from './game.js';
import { openTrophies } from './screens/trophies.js';
import { makeFlag } from './screens/flag.js';
import { validGhost } from './rules/practice.js';
import { fmt2 } from './util.js';

window.ff = { version: 2 };

// what can be chosen in this stage of the build; the rest shows "em breve"
const READY = { vehicle: ['f1', 'truck'], mode: ['treino', 'corrida'], light: ['dia', 'noite'], weather: ['seco', 'chuva'] };
// ?motor=gravado: the Monster Truck plays the recorded (tractor) engine, so the owner can compare it; not saved
const SOUND = { recorded: new URLSearchParams(location.search).get('motor') === 'gravado' };
const DEFAULTS = { vehicle: 'f1', level: 'medio', mode: 'treino', light: 'dia', weather: 'seco', kind: 'valendo', rivals: 21, laps: 3, help: false };
const settings = {};
for (const k in DEFAULTS) settings[k] = store.setting(k, DEFAULTS[k]);
// a bad saved value (or a future backup code) must never break the menus
const OPTIONS = { level: ['facil', 'medio', 'dificil'], kind: ['valendo', 'personalizada'] };
for (const k of ['vehicle', 'mode', 'light', 'weather']) if (!READY[k].includes(settings[k])) settings[k] = DEFAULTS[k];
for (const k in OPTIONS) if (!OPTIONS[k].includes(settings[k])) settings[k] = DEFAULTS[k];
settings.help = settings.help === true;
settings.rivals = Math.min(21, Math.max(1, Math.round(+settings.rivals) || 21)); settings.laps = Math.min(99, Math.max(1, Math.round(+settings.laps) || 3));
const setSetting = (k, v) => { settings[k] = v; store.set(k, v); };

let tracks = [], game = null, busy = false;
const screens = ['home', 'setup', 'game'];
const flag = makeFlag($('home'));
// the second tap of a double tap belongs to the screen that has just gone
let shownAt = 0, tap = { x: -99, y: -99, t: 0 }; addEventListener('click', e => { const near = Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 30 && e.timeStamp - tap.t < 400; tap = { x: e.clientX, y: e.clientY, t: e.timeStamp }; if (e.isTrusted && near && performance.now() - shownAt < 400) { e.preventDefault(); e.stopPropagation(); } }, true);
let shutBox = null; // the trophies box, when open
const show = id => { if (shutBox) { const f = shutBox; shutBox = null; f(); } for (const s of screens) $(s).hidden = s !== id; window.scrollTo(0, 0); shownAt = performance.now(); if (id === 'home') flag.start(); else flag.stop(); };
const trophyOf = id => store.data.trophies?.[`${settings.vehicle}.${id}.${settings.level}`] || null;
// the player's best lap on a track with the picked vehicle, in any weather (0: none yet)
const bestOf = id => Object.entries(store.data.best || {}).reduce((b, [k, v]) => k.startsWith(`${settings.vehicle}.${id}.`) && +v > 0 && (!b || +v < b) ? +v : b, 0);

let cardsAgain = () => { };
function home() {
  store.sync(); show('home');
  cardsAgain = () => renderHome({ tracks, settings, ready: READY, trophyOf, bestOf, onSetting: setSetting, onTrack: t => { history.pushState({ s: 'setup', t: t.id }, ''); setup(t); } });
  cardsAgain();
  $('openTrophies').onclick = () => { history.pushState({ s: 'home' }, ''); shownAt = performance.now(); shutBox = openTrophies({ store, tracks, onChange: () => { cardsAgain(); }, onClose: () => { shutBox = null; history.back(); } }); };
}
// Offer, once per lap time, to bring version 1's best Interlagos lap and its hologram into this game (F1, dry).
// Version 1's keys are only read; the copy goes to ff2.* keys.
function offerV1(t) {
  const box = $('v1'), lap = store.v1Lap(), key = 'f1.interlagos.seco', mine = store.best(key);
  const show = t.id === 'interlagos' && settings.vehicle === 'f1' && settings.weather === 'seco' && lap
    && (!mine || lap.t < mine - .0005) && store.setting('v1Skip', 0) !== +lap.t.toFixed(3);
  box.hidden = !show; if (!show) return;
  const holo = validGhost(lap.ghost);
  $('v1txt').textContent = `Na versão 1 sua melhor volta aqui é ${fmt2(lap.t)}${mine ? `, melhor que a ${fmt2(mine)} daqui` : ''}. Quer trazer ${holo ? 'essa volta e o holograma dela' : 'essa volta'} para cá? A versão 1 continua igual.`;
  $('v1yes').textContent = holo ? 'Trazer volta e holograma' : 'Trazer volta';
  $('v1yes').onclick = () => {
    store.setBest(key, lap.t); if (holo) store.setGhost(key, lap.ghost);
    $('v1txt').textContent = `Pronto: ${fmt2(lap.t)} agora é sua melhor volta de F1 em Interlagos${holo ? ', com o holograma' : ''}.`;
    box.querySelector('.v1row').hidden = true;
  };
  $('v1no').onclick = () => { store.set('v1Skip', +lap.t.toFixed(3)); box.hidden = true; };
  box.querySelector('.v1row').hidden = false;
}

function setup(t) {
  show('setup'); offerV1(t);
  renderSetup({ track: t, settings, ready: READY, onSetting: (k, v) => { setSetting(k, v); offerV1(t); }, onBack: () => { if (history.state?.s === 'setup') history.back(); else { history.replaceState({ s: 'home' }, ''); home(); } }, onStart: () => { if (busy || game) return; history.pushState({ s: 'game', t: t.id }, ''); play(t); } });
}
// the browser took the 3D away in the middle of a game (memory running out, most likely)
function lost() {
  const load = $('load'), p = document.createElement('p'), b = document.createElement('button'); load.hidden = false; load.innerHTML = '';
  p.textContent = 'O navegador interrompeu o 3D. Volte e entre na pista de novo.'; b.textContent = 'Voltar'; b.onclick = () => { load.hidden = true; history.back(); }; load.append(p, b);
}
let turn = 0; // each start and each move with the browser's buttons gets a number: an older start that ends late is dropped
async function play(t, test = false) {
  if (busy) return; busy = true; const my = ++turn;
  const load = $('load'); load.style.background = ''; load.hidden = false; load.textContent = 'Aquecendo os pneus…'; // red only while the page opens, like the home screen behind it: no blue flash
  try {
    const g = await startGame({ track: t, settings: { ...settings }, store, test, dropped: () => my !== turn, soundOpts: SOUND, onLost: () => { leave(); lost(); }, onAgain: () => { if (busy) return; leave(); play(t, test); }, onExit: () => { if (history.state?.s === 'game') history.back(); else { leave(); home(); } } });
    // the back button was pressed while it loaded: drop it
    if (!g) return;
    if (history.state?.s !== 'game') { g.dispose(); load.hidden = true; return; }
    game = g; show('game'); load.hidden = true; $('c').focus({ preventScroll: true });
  } catch (e) {
    if (my !== turn) return;
    console.error(e); leave();
    load.innerHTML = '';
    const p = document.createElement('p'); p.textContent = e.net ? 'Não consegui baixar a pista. Confira a internet e tente de novo.' : e.notReady ? 'Essa pista ainda não está pronta.' : 'O 3D não abriu neste navegador. Tente recarregar a página ou usar outro navegador.';
    const b = document.createElement('button'); b.textContent = 'Voltar'; b.onclick = () => { load.hidden = true; history.back(); };
    load.append(p, b);
  } finally { if (my === turn) busy = false; }
}
function leave() { if (game) { game.dispose(); game = null; } }

addEventListener('popstate', e => {
  const st = e.state || { s: 'home' };
  turn++; busy = false; leave(); $('load').hidden = true;
  const t = tracks.find(x => x.id === st.t);
  if (st.s === 'setup' && t) setup(t);
  else if (st.s === 'game' && t) { history.replaceState({ s: 'setup', t: t.id }, ''); setup(t); }
  else home();
});

(async () => {
  try { tracks = (await (await fetch('data/tracks/index.json', { cache: 'no-cache' })).json()).tracks; } // ask the server each time: a new track shows at once, not when the browser's copy expires
  catch { $('load').hidden = false; $('load').textContent = 'Não consegui carregar as pistas. Confira a internet e recarregue a página.'; return; }
  const q = new URLSearchParams(location.search), direct = tracks.find(t => t.id === q.get('pista'));
  if (direct && READY.vehicle.includes(q.get('veiculo'))) settings.vehicle = q.get('veiculo'); // for the checks, not saved
  if (direct) { settings.weather = q.get('clima') === 'chuva' ? 'chuva' : 'seco'; settings.light = q.get('luz') === 'noite' ? 'noite' : 'dia'; }
  if (direct) settings.mode = q.get('modo') === 'corrida' ? 'corrida' : 'treino';
  if (direct && settings.mode === 'corrida') { settings.kind = q.has('rivais') || q.has('voltas') ? 'personalizada' : 'valendo'; settings.rivals = Math.min(21, Math.max(1, +q.get('rivais') || 21)); settings.laps = Math.min(99, Math.max(1, +q.get('voltas') || 3)); if (OPTIONS.level.includes(q.get('nivel'))) settings.level = q.get('nivel'); settings.help = q.has('ajuda'); settings.seed = +q.get('sorte') || 0; }
  if (direct) { history.replaceState({ s: 'home' }, '', location.pathname); history.pushState({ s: 'game', t: direct.id }, ''); show('game'); play(direct, q.has('teste')); return; }
  history.replaceState({ s: 'home' }, ''); $('load').hidden = true; home(); newer();
})();
// The browser may have opened a page it kept from an earlier visit (up to ten minutes). Ask the server which version is
// the current one (tools/stamp.mjs writes it) and, if the player is still on the home screen, reload once.
async function newer() {
  try {
    const mine = document.querySelector('meta[name=build]')?.content, now = /name="build" content="([^"]+)"/.exec(await (await fetch(location.pathname, { cache: 'no-cache' })).text())?.[1];
    if (!mine || !now || now === mine || sessionStorage.getItem('ff2.reload') === now) return;
    sessionStorage.setItem('ff2.reload', now); if (!$('home').hidden && $('trophies').hidden) location.reload();
  } catch { } // offline, or storage blocked: play the version that is here
}
