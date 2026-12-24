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

// The end of a race: a marshal's chequered flag on its pole, waved from side to side. One picture per call; t: seconds
// since the flag came out, long: how many it stays. calm: reduced motion, the flag is simply there.
export function drawFinishFlag(c, t, long, calm) {
  const r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth, h = c.clientHeight; if (!w) return;
  if (c.width !== Math.round(w * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
  const g = c.getContext('2d'), u = calm ? 0 : t, come = calm ? 1 : 1 - (1 - Math.min(1, t / .45)) ** 3, go = Math.min(1, Math.max(0, (long - t) / .3));
  g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, h); g.globalAlpha = Math.min(come * 1.5, 1) * go;
  // the hand is at the bottom, a little left; the pole leans and swings from there
  const H = h * .92, swing = -.1 + Math.sin(u * 3.1) * .17; g.translate(w * .3, h * .98 + (1 - come) * h * .5); g.rotate(swing);
  const cols = 8, rows = 6, cs = H * .57 / rows, top = -H * .97, X = [], Y = [], L = [];
  // the cloth: fixed at the pole, the wave grows towards the free end, and the whole of it trails behind the swing
  const trail = -Math.cos(u * 3.1) * .3;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    const f = i / cols, p = f * 6.2 - u * 7.5 + j * .28, a = cs * .62 * Math.sqrt(f);
    X.push(i * cs * .97 + Math.sin(p * .8 + 1) * cs * .1 * f); Y.push(top + j * cs + Math.sin(p) * a + f * f * cs * (1.1 + trail * 4)); L.push(f ? Math.cos(p) : .2);
  }
  const W1 = cols + 1; g.lineWidth = 1; g.lineJoin = 'round';
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const a = j * W1 + i, b = a + 1, d = a + W1, e = d + 1, lit = (L[a] + L[b] + L[d] + L[e]) / 4, v = (i + j) % 2 ? Math.round(27 + 16 * lit) : Math.round(232 + 23 * lit);
    g.fillStyle = g.strokeStyle = `rgb(${v},${v},${Math.min(255, v + 3)})`; g.beginPath(); g.moveTo(X[a], Y[a]); g.lineTo(X[b], Y[b]); g.lineTo(X[e], Y[e]); g.lineTo(X[d], Y[d]); g.closePath(); g.fill(); g.stroke();
  }
  // a thin dark edge keeps the white squares readable against a bright sky
  g.strokeStyle = 'rgba(21,23,28,.55)'; g.lineWidth = 2; g.beginPath(); for (let i = 0; i <= cols; i++) g.lineTo(X[i], Y[i]); for (let j = 1; j <= rows; j++) g.lineTo(X[j * W1 + cols], Y[j * W1 + cols]); for (let i = cols - 1; i >= 0; i--) g.lineTo(X[rows * W1 + i], Y[rows * W1 + i]); g.closePath(); g.stroke();
  const pw = Math.max(5, H * .022), wood = g.createLinearGradient(-pw, 0, pw, 0); wood.addColorStop(0, '#f4d58a'); wood.addColorStop(1, '#a9742c');
  g.fillStyle = wood; g.beginPath(); g.roundRect(-pw / 2, top - H * .02, pw, H * .99, pw / 2); g.fill(); g.fillStyle = '#ffc400'; g.beginPath(); g.arc(0, top - H * .03, pw * .95, 0, 6.3); g.fill();
}
