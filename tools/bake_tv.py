# Chooses the TV cameras of every track: fixed places beside the road that really see the car, one after the other round
# the lap. Slow (it looks through the built scenery many thousand times), so it runs here once and the game just reads
# data/tv.json. Run again after changing a track's geometry or scenery (needs the local server, see tests/README.md):
#   python3 tools/bake_tv.py [track ...]
import json, os, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tests'))
from harness import *
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'data', 'tv.json')
JS = r'''async () => {
  ff.stop(); const T = await import('three'), t = ff.trk, W = ff.game.world, root = W.scen.root, { TL, atS, ctr, WD, side, gy, at, ceilAt } = t;
  // what can hide the car, with its box in the world, to skip most of it quickly
  const parts = []; root.updateMatrixWorld(true); const see = o => { if (!o.isMesh || !o.visible || o.material?.transparent && o.material.opacity < .5) return; const b = new T.Box3().setFromObject(o); parts.push({ o, b }); }; root.traverse(see); W.boards?.traverse?.(see); W.pit.root.traverse(see); W.bars.root.traverse(o => { if (!o.isInstancedMesh) see(o); }); /* rails and walls hide a low car too; the tyre stacks stand right in front of a rail of about their height */
  const ray = new T.Raycaster(), p = new T.Vector3(), q = new T.Vector3(), d = new T.Vector3(), hits = [], hp = new T.Vector3(); let rays = 0;
  const half = (a, b, far) => { d.subVectors(b, a); const L = d.length(); d.divideScalar(L); ray.set(a, d); ray.near = 0; ray.far = L - far; for (const { o, b: box } of parts) { if (!box.containsPoint(a)) { if (!ray.ray.intersectBox(box, hp) || hp.distanceTo(a) > ray.far) continue; } hits.length = 0; o.raycast(ray, hits); rays++; if (hits.some(h => h.distance < ray.far)) return false; } return true; };
  const ry = s => { const c = ctr(s); return t.yOf(atS(s), c.x, c.z); };
  const STEP = 10, M = Math.floor(TL / STEP), gap = TL / M, road = Array.from({ length: M }, (_, i) => { const s = i * gap, c = ctr(s); return new T.Vector3(c.x, ry(s) + .55, c.z); });
  const roof = (x, z, s) => { const y = ceilAt ? ceilAt(x, z, s) : NaN; return Number.isFinite(y) ? y : null; };
  const sees = (c, i) => { const r = road[i]; if (c.distanceTo(r) > 185) return false; return half(c, r, 1.5) && half(r, c, .1); }; // both ways: from inside a building only the way back is blocked
  const cams = [], CS = 30, C = Math.round(TL / CS);
  for (let n = 0; n < C; n++) { const s = n * TL / C, k = atS(s), c = ctr(s), y0 = ry(s);
    for (const sd of [0, 1]) for (const [off, h] of [[Math.min(side[sd].B[k] + 1.2, WD[sd][k] + 14), 3.2], [Math.min(side[sd].B[k] + 1.2, WD[sd][k] + 14), 7], [Math.min(side[sd].B[k] + 5, WD[sd][k] + 20), 14], [WD[sd][k] - .4, 3.6]]) {
      const x = c.x + c.nx * side[sd].nsign * off, z = c.z + c.nz * side[sd].nsign * off, cl = roof(c.x, c.z, s); if (off < WD[sd][k] ? !cl : cl) continue; // inside the road only in a tunnel
      const a = at(x, z, s); if (off > WD[sd][k] && a.d < WD[a.side][a.k] + .8) continue; // on another part of the track
      let y = Math.max(y0, gy(x, z)) + h; if (cl) y = Math.min(y, cl - .5); const v = new T.Vector3(x, y, z), i0 = Math.round(s / gap); if (!sees(v, i0 % M)) continue;
      let a0 = i0, a1 = i0, miss = 0; for (let j = 1; j <= 20; j++) { if (sees(v, (i0 - j + M) % M)) { a0 = i0 - j; miss = 0; } else if (++miss > 1) break; } miss = 0; for (let j = 1; j <= 20; j++) { if (sees(v, (i0 + j) % M)) { a1 = i0 + j; miss = 0; } else if (++miss > 1) break; }
      if (a1 - a0 >= 4) cams.push({ x, y, z, i0, a0, a1, sd, h });
    } }
  // the cheapest chain of shots round the lap. A good shot lasts 3.5 to 6 seconds of an F1, sees the car come (two thirds of it) and go
  const T0 = [0]; for (let i = 0; i < 2 * M; i++) T0.push(T0[i] + gap / W.phys.plan[atS((i % M) * gap)]);
  const best = new Float64Array(2 * M + 1).fill(1e9), via = new Array(2 * M + 1).fill(null); best[0] = 0;
  const shots = []; for (const c of cams) for (const lap of [0, 1]) shots.push({ c, a: c.a0 + lap * M, b: c.a1 + 1 + lap * M, m: c.i0 + lap * M });
  const byEnd = Array.from({ length: 2 * M + 1 }, () => []); for (const s of shots) for (let e = Math.max(1, s.a + 3); e <= Math.min(2 * M, s.b); e++) byEnd[e].push(s);
  for (let e = 1; e <= 2 * M; e++) {
    if (best[e - 1] + 1.2 < best[e]) { best[e] = best[e - 1] + 1.2; via[e] = { i: e - 1, c: null }; } // nobody sees it: 10 m of following shot
    for (const s of byEnd[e]) for (let i = Math.max(0, s.a); i <= e - 3; i++) { const sec = T0[e] - T0[i], comes = (s.m - i) / (e - i); let k = 1 + Math.max(0, 3.5 - sec) * .9 + Math.max(0, sec - 6) * .6 + Math.abs(clampU(comes) - .62) * 1.6 + (comes < .15 || comes > 1 ? .8 : 0) + (s.c.h === 14 ? .25 : 0); const pv = via[i]; if (pv && pv.c && pv.c.sd !== s.c.sd) k += .25; const v = best[i] + k; if (v < best[e]) { best[e] = v; via[e] = { i, c: s.c }; } }
  }
  function clampU(u) { return Math.max(0, Math.min(1.2, u)); }
  // read the chain back from the end of the second lap: one whole lap of it, where it has settled
  let e = 2 * M; const list = []; while (e > 0) { const v = via[e]; list.unshift({ i: v.i, e, c: v.c }); e = v.i; }
  const from = list.findIndex(v => v.i >= M / 2), one = []; for (let n = from; n < list.length && list[n].i < list[from].i + M; n++) one.push(list[n]);
  const out = []; for (const v of one) { const s = (v.i % M) * gap, r = x => Math.round(x * 100) / 100; if (v.c) out.push([r(s), r(v.c.x), r(v.c.y), r(v.c.z)]); else if (!out.length || out.at(-1).length > 1) out.push([r(s)]); }
  out.sort((a, b) => a[0] - b[0]); for (let i = out.length - 1; i > 0; i--) if (out[i].length > 1 && ((out[(i + 1) % out.length][0] - out[i][0] + TL) % TL) < 45) out.splice(i, 1); /* the seam of the lap */ const lens = out.map((c, i) => (out[(i + 1) % out.length][0] - c[0] + TL) % TL);
  return { out, info: { parts: parts.length, cands: cams.length, rays, shots: out.length, followM: Math.round(out.reduce((a, c, i) => a + (c.length === 1 ? lens[i] : 0), 0)), lens: lens.map(Math.round).join(' ') } };
}'''
if __name__ == '__main__':
    data = json.load(open(OUT)) if os.path.exists(OUT) else {}
    with sync_playwright() as p:
        b = browser(p)
        for t in sys.argv[1:] or ['interlagos', 'monza', 'spa', 'suzuka', 'monaco']:
            pg = open_page(b, f'index.html?pista={t}&teste', w=320, h=200); pg.set_default_timeout(1800000)
            while not pg.evaluate('!!(window.ff&&ff.S)'): pg.wait_for_timeout(200)
            t0 = time.time(); r = pg.evaluate(JS); print(t, f'{time.time() - t0:.0f}s', r['info'], pg.logs[:2], flush=True); data[t] = r['out']; pg.close()
        b.close()
    old = json.load(open(OUT)) if os.path.exists(OUT) else {}; old.update({t: data[t] for t in (sys.argv[1:] or data)})
    open(OUT, 'w').write('{\n "note": "TV cameras, made by tools/bake_tv.py. One shot per entry: lap position where it starts, then x, y, z; only the position: nobody sees the car there, the camera follows it.",\n' + ',\n'.join(f' "{k}": {json.dumps(v)}' for k, v in old.items() if k != 'note') + '\n}\n')
