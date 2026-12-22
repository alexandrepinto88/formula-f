# Headless checks

Python with `playwright`, and Chrome or Chromium (set `FF_CHROME` if it is not at `/usr/bin/google-chrome`).
From the repository root, serve the files, then run a check from this folder:

    python3 -m http.server 8765 --bind 127.0.0.1 &
    cd tests && python3 lap_interlagos.py

- `lap_interlagos.py`: stage 0 proof. Autopilot flying lap at Interlagos equals version 1's 1:26.97 within 0.05 s.
- `check_track.py <id>`: a track loads without errors, the autopilot completes laps without leaving the road, and the main sizes of screen show no overlaps.

The game exposes `window.ff` for these checks: `ff.step(dt)` advances the game without drawing, `ff.draw()` draws one frame.
