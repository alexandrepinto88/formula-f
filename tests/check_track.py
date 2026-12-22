"""A track loads without errors, the autopilot laps it cleanly (never further than the kerb from the road),
and the car never floats or digs in. Usage: python3 check_track.py monza"""
import sys, json
from harness import *

track = sys.argv[1] if len(sys.argv) > 1 else 'monza'
JS = '''([n, dt]) => { const f = window.ff, t = f.trk, S = f.S; document.getElementById('auto').click();
  const laps = []; let last = S.last, i = 0, worst = [0, 0], minV = 1e9, slow = [], hits = 0, prevV = 0, yErr = 0;
  while (laps.length < n && i < 60 * 300 * n) {
    f.step(dt); i++;
    const a = t.at(S.x, S.z), e = a.d - t.WD[a.side][a.k];
    if (laps.length && e > worst[0]) worst = [e, Math.round(S.s)];
    if (laps.length && S.v < prevV - 3) hits++; prevV = S.v;
    const car = f.game.world.veh.car, y = t.gy(S.x, S.z); yErr = Math.max(yErr, Math.abs(car.position.y - y));
    if (f.S.last !== last) { last = S.last; laps.push(+S.last.toFixed(3)); }
  }
  return { laps, worstOffRoad: worst, bigDecel: hits, carVsGround: +yErr.toFixed(3), steps: i }; }'''
with sync_playwright() as p:
    b = browser(p); pg = open_track(b, track)
    info = pg.evaluate('({build: ff.tBuild, tris: (ff.draw(), ff.info().triangles), calls: ff.info().calls})')
    r = pg.evaluate(JS, [3, 1 / 60])
    print(json.dumps({**info, **r}))
    ok = len(r['laps']) == 3 and r['worstOffRoad'][0] < 1.6 and r['carVsGround'] < .3 and not pg.logs
    for l in pg.logs: print(l)
    print('OK' if ok else 'FAIL')
    b.close()
sys.exit(0 if ok else 1)
