// The frame loop. Steps are capped at 50 ms, and never negative (a frame's time can be older than the start), so a slow frame never throws the car through a wall.
// It stops while the tab is hidden.
export function makeLoop(tick) {
  let last = 0, run = false, id = 0, paused = false;
  const frame = t => { if (!run) return; const dt = Math.max(0, Math.min(.05, (t - last) / 1000 || 0)); last = t; tick(dt, t); id = requestAnimationFrame(frame); };
  const vis = () => { if (document.hidden) { paused = run; loop.stop(); loop.onPause?.(); } else if (paused) { paused = false; loop.start(); loop.onResume?.(); } };
  document.addEventListener('visibilitychange', vis);
  const loop = {
    start() { if (run) return; if (document.hidden) { paused = true; loop.onPause?.(); return; } run = true; last = performance.now(); id = requestAnimationFrame(frame); },
    stop() { run = false; cancelAnimationFrame(id); },
    get running() { return run; },
    dispose() { loop.stop(); document.removeEventListener('visibilitychange', vis); },
  };
  return loop;
}
