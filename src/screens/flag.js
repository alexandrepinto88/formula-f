// Home screen background: a chequered flag waving in the wind, drawn on a flat 2D canvas (cheap on phones).
// Still with "reduce motion"; paused when the home screen or the tab is hidden; about 30 frames per second.
export function makeFlag(host) {
  const c = document.createElement('canvas'); c.className = 'flag'; c.setAttribute('aria-hidden', 'true'); host.prepend(c);
  const g = c.getContext('2d'), still = matchMedia('(prefers-reduced-motion:reduce)');
  let w = 0, h = 0, raf = 0, on = false, last = 0;
  const size = () => { const r = Math.min(devicePixelRatio || 1, 1.5); w = innerWidth; h = innerHeight; c.width = w * r; c.height = h * r; g.setTransform(r, 0, 0, r, 0, 0); };
  function draw(t) {
    g.clearRect(0, 0, w, h);
    const cs = Math.max(54, Math.min(w, h) / 8.5), cols = Math.ceil(w / cs) + 4, rows = Math.ceil(h / cs) + 4, k = 2 * Math.PI / (cs * 9), sp = 1.7;
    // each corner of the grid moves up and down with a wave travelling across; the slope of the wave lights the cloth
    const X = [], Y = [], L = [];
    for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
      const x = (i - 2) * cs, y = (j - 2) * cs, a = cs * (.32 + .25 * x / w), p = k * x - sp * t + j * .22, q = k * .6 * x - sp * .7 * t + 1.3;
      X.push(x + Math.sin(p * .5 + 1) * cs * .12); Y.push(y + Math.sin(p) * a + Math.sin(q) * a * .35); L.push(Math.cos(p) * .8 + Math.cos(q) * .2);
    }
    const W1 = cols + 1;
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const a = j * W1 + i, b = a + 1, d = a + W1, e = d + 1, lit = (L[a] + L[b] + L[d] + L[e]) / 4, white = (i + j) % 2 === 0;
      g.fillStyle = white ? `rgba(255,255,255,${(.19 + .1 * lit).toFixed(3)})` : `rgba(10,10,14,${(.2 - .08 * lit).toFixed(3)})`;
      g.beginPath(); g.moveTo(X[a], Y[a]); g.lineTo(X[b], Y[b]); g.lineTo(X[e], Y[e]); g.lineTo(X[d], Y[d]); g.closePath(); g.fill();
    }
    // keep the title and the text easy to read: a soft red veil at the top and bottom
    const v = g.createLinearGradient(0, 0, 0, h); v.addColorStop(0, 'rgba(217,13,30,.55)'); v.addColorStop(.3, 'rgba(217,13,30,0)'); v.addColorStop(.8, 'rgba(217,13,30,0)'); v.addColorStop(1, 'rgba(217,13,30,.45)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
  }
  const frame = t => { if (!on) return; raf = requestAnimationFrame(frame); if (t - last < 32) return; last = t; draw(t / 1000); };
  const resize = () => { size(); draw(performance.now() / 1000); };
  const vis = () => { if (document.hidden) cancelAnimationFrame(raf); else if (on && !still.matches) raf = requestAnimationFrame(frame); };
  addEventListener('resize', resize); document.addEventListener('visibilitychange', vis);
  return {
    start() { if (on) return; on = true; size(); draw(performance.now() / 1000); if (!still.matches) raf = requestAnimationFrame(frame); },
    stop() { on = false; cancelAnimationFrame(raf); },
  };
}
