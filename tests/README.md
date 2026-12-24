# Headless checks

Python with `playwright`, and Chrome or Chromium (set `FF_CHROME` if it is not at `/usr/bin/google-chrome`).
From the repository root, serve the files, then run a check from this folder:

    python3 -m http.server 8765 --bind 127.0.0.1 &
    cd tests && python3 lap_interlagos.py

- `lap_interlagos.py`: stage 0 proof. Autopilot flying lap at Interlagos equals version 1's 1:26.97 within 0.05 s.
- `check_track.py <id> [truck]`: a track loads without errors and the autopilot completes laps without leaving the road. With `truck`: the body leans, squats and dives within limits, and every old car can be crushed.
- `contact_sim.mjs` and `race_sim.mjs` (Node, `node --import ../tools/three-loader.mjs <file>`): the player touching one rival at several speeds and angles; whole races on rails, checking that everybody finishes without jams or overlaps.
- `check_layout.py`: no overlaps between the game's buttons and panels at several screen sizes, upright and sideways.
- Before pushing, parse each source file as a module: `for f in src/*.js src/*/*.js; do node --input-type=module --check < $f || echo $f; done` (plain `node --check` misses errors that stop the page in the browser).

The game exposes `window.ff` for these checks: `ff.step(dt)` advances the game without drawing, `ff.draw()` draws one frame.
