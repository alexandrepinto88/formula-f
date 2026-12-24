// Puts a game together: loads the chosen track, builds the world (engine), plugs in the rules (practice or race)
// and the game screen's HUD, and runs the loop. The layers themselves never reach upwards.
import { $, makeRnd } from './util.js';
import { makeWorld } from './engine/world.js';
import { PAINTS } from './engine/materials.js';
import { wetVehicle } from './engine/weather.js';
import { makeLoop } from './engine/loop.js';
import { makePractice } from './rules/practice.js';
import { makeRace } from './rules/race.js';
import { makeField } from './rules/difficulty.js';
import { makePace } from './engine/pace.js';
import { makeRivals } from './engine/rivals.js';
import { makePodium } from './screens/podium.js';
import { makeHud } from './screens/hud.js';

const cache = new Map();
const getJSON = url => { if (!cache.has(url)) cache.set(url, fetch(url, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }).catch(e => { cache.delete(url); e.net = true; throw e; })); return cache.get(url); };

export async function startGame({ track, settings, store, onExit, onAgain, onLost, dropped = () => false, test = false, soundOpts = {} }) {
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const racing = settings.mode === 'corrida';
  const [trackData, dryVeh, shots, D] = await Promise.all([getJSON('data/tracks/' + track.file), getJSON(`data/vehicles/${settings.vehicle}.json`), getJSON('data/tv.json').then(t => t[track.id]), racing ? getJSON('data/difficulty.json') : null]);
  if (dropped()) return null; // the player went back while it loaded
  if (!trackData.game) throw Object.assign(new Error('track not baked'), { notReady: true });
  $('game').hidden = false;
  const rain = settings.weather === 'chuva', night = settings.light === 'noite', soft = racing && settings.level === 'facil'; // milder rain in easy races
  const vehData = rain ? wetVehicle(dryVeh, soft ? .8 : .7, soft ? .22 : .6) : dryVeh;
  const world = makeWorld({ night, rain, shots, canvas: $('c'), trackData, vehData, calm, soundOpts });
  const key = `${settings.vehicle}.${track.id}.${settings.weather}`;
  const ghostProxy = { get holo() { return world.ghostMesh()?.holo || { visible: false }; }, show: (...a) => world.ghostMesh()?.show(...a) };
  let hudOn = {}; // what the race tells the HUD, plugged in below
  const rules = racing ? race() : makePractice({ trk: world.trk, S: world.S, key, store, say: m => rules.say?.(m), party: () => world.sound.party(), ghostMesh: ghostProxy, calm });
  function race() {
    const valid = settings.kind === 'valendo', count = valid ? D.race.full[settings.vehicle] : settings.rivals, laps = valid ? D.race.laps[settings.vehicle] : settings.laps, { trk, S } = world, dims = world.veh.dims;
    const number = () => +store.setting('num', +(store.v1('num') ?? 7) || 7), pace = makePace(trk, vehData, dims.halfWidth, D.levels[settings.level].line), rnd = test ? makeRnd(settings.seed || 5) : Math.random;
    const { L, field } = makeField({ D, level: settings.level, vehicle: settings.vehicle, pace, count, taken: number(), body: PAINTS[+store.setting('paint', +(store.v1('cor') ?? 0) || 0) || 0]?.body, rnd }), rivals = makeRivals({ trk, veh: vehData, dims, pace, field, L, laps, rnd });
    world.addRivals(rivals);
    const r = makeRace({ trk, S, dims, rivals, laps, number, valid, rnd, pacer: pace.at(Math.max(...field.map(f => f.skill))).v, say: m => rules.say?.(m), thud: sp => world.sound.thud(sp), lamps: world.scen.root.userData.startLights, put: s => world.toTrack(s),
      on: { lights: n => { hudOn.lights?.(n); world.sound.light(false); }, go: () => { hudOn.go?.(); world.sound.light(true); world.sound.party(); }, last: () => hudOn.last?.(), finish: res => { if (res.medal) res.isNew = store.setTrophy(`${settings.vehicle}.${track.id}.${settings.level}`, res.medal); world.sound.party(); hudOn.finish?.(res); } } });
    world.spot = { s: ((r.slot.p % trk.TL) + trk.TL) % trk.TL, off: r.slot.lat };
    return r;
  }
  world.rules = { update: rules.update, after: rules.ghostStep, reset: rules.reset };
  let exiting = false;
  let paused = false;
  // leaving the pause box is a tap or a key: a good moment to rebuild sound a phone left silent in the background
  // the podium takes over the drawing until it is closed; the race stands still behind it
  let pod = null;
  const podium = {
    open(res, me) { podium.close(); pod = makePodium({ renderer: world.renderer, res, me, vehicle: res.pos <= 3 ? world.veh.car.clone() : null, kind: world.veh.kind, night, calm, env: world.scene.environment }); world.sound.fanfare(); },
    close() { pod?.dispose(); pod = null; }, get on() { return !!pod; },
  };
  world.S.help = racing && settings.level === 'facil' && !!settings.help;
  const hud = makeHud(world, rules, store, { podium, calm, test, onAgain, level: settings.level, valid: settings.kind === 'valendo', onExit: () => { if (!exiting) { exiting = true; onExit(); } }, pause: v => { paused = v; if (v) world.sound.suspend(); else if (stale) { stale = false; world.sound.revive(); } else world.sound.resume(); } });
  hudOn = hud.race;
  const step = dt => { if (pod) { hud.podiumStep(dt); pod?.step(dt); world.sound.podium(); return null; } const r = world.step(dt); hud.update(dt, r.now); return r; };
  world.reset(); world.veh.state.waveT = 3.2;
  step(0); if (!racing) world.buildGhost(); step(0); world.draw();
  const draw = () => pod ? pod.draw() : world.draw();
  const sizeUp = () => world.size(); addEventListener('resize', sizeUp);
  // frames slower than about 22 per second for a few seconds lower the quality step by step
  const loop = makeLoop(dt => { step(paused ? 0 : dt); draw(); if (dt && !paused) world.quality(dt * 1000); });
  // back from the background: the pause box opens; leaving it (or else the first touch or key) rebuilds the sound,
  // which phones can leave silent
  let stale = false; const revive = () => { if (!stale || paused) return; stale = false; world.sound.revive(); };
  loop.onPause = () => world.sound.suspend(); loop.onResume = () => { stale = true; hud.hold(); if (!paused) world.sound.resume(); }; // back from another app: paused, waiting for the player
  for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, revive, true);
  let over = false; $('c').addEventListener('webglcontextlost', e => { e.preventDefault(); if (!over) { over = true; loop.stop(); onLost?.(); } });
  if (!test) loop.start();
  const game = {
    world, rules, hud, loop, step,
    // a lost 3D context cannot be reused: the next game gets a fresh canvas
    dispose() { over = true; for (const ev of ['pointerdown', 'keydown']) removeEventListener(ev, revive, true); loop.dispose(); podium.close(); hud.dispose(); removeEventListener('resize', sizeUp); world.dispose(); const c = $('c'); c.replaceWith(c.cloneNode(false)); $('game').hidden = true; for (const k of hooks) delete window.ff[k]; },
  };
  // hooks for headless checks: step the game without drawing, draw only the frames to look at
  const hooks = ['game', 'S', 'K', 'trk', 'step', 'draw', 'stop', 'start', 'info', 'tBuild'];
  Object.assign(window.ff, { game, S: world.S, K: world.K, trk: world.trk, step, draw, stop: () => loop.stop(), start: () => loop.start(), info: () => world.renderer.info.render, tBuild: world.tBuild });
  return game;
}
