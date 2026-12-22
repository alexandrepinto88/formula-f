"""Headless checks: open the game in Chrome with software 3D, step it without drawing.
Needs Python with playwright and a Chrome or Chromium. Serve the repository first:
    python3 -m http.server 8765 --bind 127.0.0.1
"""
import os, sys
from playwright.sync_api import sync_playwright

BASE = os.environ.get('FF_BASE', 'http://127.0.0.1:8765/')
CHROME = os.environ.get('FF_CHROME', '/usr/bin/google-chrome')
ARGS = ['--disable-background-networking', '--disable-sync', '--no-first-run', '--disable-component-update',
        '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-gl=angle']

def browser(p):
    kw = {'headless': True, 'args': ARGS}
    if os.path.exists(CHROME): kw['executable_path'] = CHROME
    return p.chromium.launch(**kw)

def open_page(b, path, w=1280, h=800, mobile=False):
    ctx = b.new_context(viewport={'width': w, 'height': h}, is_mobile=mobile, has_touch=mobile)
    pg = ctx.new_page()
    pg.logs = []
    pg.on('console', lambda m: pg.logs.append(f'{m.type}: {m.text}') if m.type in ('error', 'warning') and 'GL Driver' not in m.text else None)
    pg.on('pageerror', lambda e: pg.logs.append(f'PAGEERROR: {e}'))
    pg.goto(BASE + path)
    return pg

def open_track(b, track, vehicle='f1', **kw):
    pg = open_page(b, f'index.html?pista={track}&veiculo={vehicle}&teste', **kw)
    import time
    end = time.time() + 120
    while not pg.evaluate('!!(window.ff && window.ff.S)'):  # stop early on a page error instead of waiting
        if any(l.startswith('PAGEERROR') or 'SyntaxError' in l for l in pg.logs) or time.time() > end:
            raise RuntimeError('game did not start: ' + '; '.join(pg.logs[-3:]))
        pg.wait_for_timeout(250)
    pg.evaluate('ff.stop()')
    return pg

# autopilot laps, stepped at 60 Hz: returns the list of lap times
LAPS_JS = '''([n, dt]) => { const f = window.ff; document.getElementById('auto').click();
  const laps = []; let last = f.S.last, i = 0;
  while (laps.length < n && i < 60 * 300 * n) { f.step(dt); i++; if (f.S.last !== last) { last = f.S.last; laps.push(f.S.last); } }
  return laps; }'''
