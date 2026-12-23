"""A track loads without errors, the autopilot laps it cleanly (never further than the kerb from the road),
and the car never floats or digs in. With the truck, also: the body leans, squats and dives within its limits,
and every old car by the tyre walls can be crushed. Usage: python3 check_track.py monza [truck]"""
import sys, json
from harness import *

track = sys.argv[1] if len(sys.argv) > 1 else 'monza'
vehicle = sys.argv[2] if len(sys.argv) > 2 else 'f1'
JS = '''([n, dt]) => { const f = window.ff, t = f.trk, S = f.S; document.getElementById('auto').click();
  const laps = []; let pt = 0, i = 0, worst = [0, 0], minV = 1e9, slow = [], hits = 0, prevV = 0, yErr = 0, roll = 0, pitch = [0, 0], top = 0;
  while (laps.length < n && i < 60 * 300 * n) {
    f.step(dt); i++;
    const a = t.at(S.x, S.z, S.s), e = a.d - t.WD[a.side][a.k];
    if (laps.length && e > worst[0]) worst = [e, Math.round(S.s)];
    if (laps.length && S.v < prevV - 3) hits++; prevV = S.v;
    const car = f.game.world.veh.car, y = t.gyAt(S.x, S.z, S.s); yErr = Math.max(yErr, Math.abs(car.position.y - y));
    roll = Math.max(roll, Math.abs(S.roll)); pitch = [Math.max(pitch[0], S.dive), Math.min(pitch[1], S.dive)]; top = Math.max(top, S.v);
    if (S.lapT < pt - 1 && S.last) laps.push(+S.last.toFixed(3)); pt = S.lapT; // a lap ends when its clock restarts (two identical laps in a row count too)
  }
  const deg = r => +(r * 57.3).toFixed(1);
  return { laps, worstOffRoad: worst, bigDecel: hits, carVsGround: +yErr.toFixed(3), steps: i, topKmh: Math.round(top * 3.6), rollDeg: deg(roll), squatDeg: deg(pitch[0]), diveDeg: deg(pitch[1]) }; }'''
# drive slowly over each old car and count the flattened ones
CRUSH = '''() => { const f = window.ff, S = f.S, cars = f.game.world.junk.cars; document.getElementById('auto').click(); let n = 0;
  for (const c of cars) {
    Object.assign(S, { x: c.x - Math.cos(c.h) * 8, z: c.z + Math.sin(c.h) * 8, h: c.h, v: 8, steer: 0, pit: null });
    for (let i = 0; i < 120; i++) { f.K.up = 1; f.step(1 / 60); }
    f.K.up = 0; if (c.down) n++;
  }
  return { oldCars: cars.length, crushed: n }; }'''
with sync_playwright() as p:
    b = browser(p); pg = open_track(b, track, vehicle)
    info = pg.evaluate('({build: ff.tBuild, tris: (ff.draw(), ff.info().triangles), calls: ff.info().calls})')
    r = pg.evaluate(JS, [3, 1 / 60])
    if vehicle == 'truck': r.update(pg.evaluate(CRUSH))
    print(json.dumps({**info, **r}))
    ok = len(r['laps']) == 3 and r['worstOffRoad'][0] < 1.6 and r['carVsGround'] < .3 and not pg.logs
    if vehicle == 'truck':  # leans and pitches visibly but not absurdly (Monaco's hairpins lean it most); every old car can be crushed
        # Monaco has rails at the road edge all round: no run-off for old cars, as the SPEC expects
        few = track == 'monaco'
        ok = ok and 4 < r['rollDeg'] < 11 and r['squatDeg'] < 7 and r['diveDeg'] > -7.5 and (few or r['oldCars'] >= 6) and r['crushed'] == r['oldCars']
    for l in pg.logs: print(l)
    print('OK' if ok else 'FAIL')
    b.close()
sys.exit(0 if ok else 1)
