"""Stage 0 proof: the autopilot laps Interlagos in version 1's time, 1:26.97 flying lap, to within 0.05 s."""
import sys
from harness import *

V1_FLYING = 86.967  # version 1, autopilot, stepped at 60 Hz (measured on the legacy page)
with sync_playwright() as p:
    b = browser(p); pg = open_track(b, 'interlagos')
    laps = pg.evaluate(LAPS_JS, [3, 1 / 60])
    print('laps:', ['%.3f' % t for t in laps])
    ok = abs(laps[1] - V1_FLYING) <= .05 and not pg.logs
    print('flying lap %.3f vs version 1 %.3f: %s' % (laps[1], V1_FLYING, 'OK' if ok else 'FAIL'))
    for l in pg.logs: print(l)
    b.close()
sys.exit(0 if ok else 1)
