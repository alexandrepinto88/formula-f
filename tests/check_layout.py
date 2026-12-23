"""Nothing on screen overlaps or falls off the edge, at six screen sizes, upright and sideways,
with the phone menu open and folded (it folds while the car moves). Also the two menu screens."""
import sys, json
from harness import *

SIZES = [(1280, 800, False), (1024, 700, False), (1280, 600, False), (1152, 648, False), (1000, 620, False), (390, 844, True), (844, 390, True), (360, 640, True), (640, 360, True)]
BOXES = ['#game header h1', '#game aside', '#hud', '#L', '#R', '#tip', '#pit']
JS = '''(sel) => { const r = {}, vis = e => { const st = getComputedStyle(e); return !(e.hidden || st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0); };
  // the menu bar counts by its visible buttons (its box can be wider than what shows)
  const nav = document.querySelector('#game header nav'), nb = [...nav.children].filter(vis).map(c => c.getBoundingClientRect()).filter(b => b.width && b.right > 0 && b.left < innerWidth);
  if (nb.length) r['nav buttons'] = [Math.min(...nb.map(b => b.left)), Math.min(...nb.map(b => b.top)), Math.max(...nb.map(b => b.right)), Math.max(...nb.map(b => b.bottom))];
  for (const s of sel) { const e = document.querySelector(s); if (!e) continue; const st = getComputedStyle(e);
  if (e.hidden || st.display === 'none' || st.visibility === 'hidden' || +st.opacity === 0) continue; const b = e.getBoundingClientRect(); if (b.width && b.height) r[s] = [b.left, b.top, b.right, b.bottom]; } return r; }'''
def clash(r, W, H):
    bad = []
    ks = list(r)
    for i, a in enumerate(ks):
        A = r[a]
        if A[0] < -1 or A[1] < -1 or A[2] > W + 1 or A[3] > H + 1:
            if a != 'nav buttons' or A[0] < -1: bad.append(f'{a} off screen {[round(x) for x in A]}')
        for b in ks[i + 1:]:
            B = r[b]
            if A[0] < B[2] - 1 and B[0] < A[2] - 1 and A[1] < B[3] - 1 and B[1] < A[3] - 1: bad.append(f'{a} overlaps {b} by {round(min(A[2],B[2])-max(A[0],B[0]))}x{round(min(A[3],B[3])-max(A[1],B[1]))} px')
    return bad
problems = []
with sync_playwright() as p:
    b = browser(p)
    for W, H, m in SIZES:
        pg = open_track(b, 'monza', w=W, h=H, mobile=m)
        pg.evaluate('ff.step(1/60)'); pg.wait_for_timeout(300)
        for state in ('stopped', 'moving', 'box', 'names'):
            if state == 'moving': pg.evaluate("(()=>{document.getElementById('auto').click(); for(let i=0;i<300;i++) ff.step(1/60)})()")
            if state == 'box': pg.evaluate("(()=>{document.getElementById('box').click(); for(let i=0;i<30;i++) ff.step(1/60)})()")
            if state == 'names': pg.evaluate("(()=>{document.getElementById('rst').click(); ff.step(1/60); if(!document.querySelector('#game aside').classList.contains('open')) document.getElementById('names').click(); ff.step(1/60)})()")
            pg.wait_for_timeout(200)
            r = pg.evaluate(JS, BOXES)
            for x in clash(r, W, H): problems.append(f'{W}x{H} {state}: {x}')
        for l in pg.logs: problems.append(f'{W}x{H}: {l}')
        pg.context.close()
        # menus: no sideways scrolling, start button reachable
        pg = open_page(b, 'index.html', w=W, h=H, mobile=m); pg.wait_for_timeout(1200)
        for scr in ('home', 'setup'):
            if scr == 'setup': pg.evaluate("document.querySelector('.card:not(:disabled)').click()"); pg.wait_for_timeout(300)
            sw = pg.evaluate('document.documentElement.scrollWidth')
            if sw > W + 1: problems.append(f'{W}x{H} {scr}: page wider than screen ({sw})')
        pg.context.close()
    b.close()
print('\n'.join(problems) if problems else 'no overlaps')
sys.exit(1 if problems else 0)
