# How the track files were made

These scripts only need Python with numpy, scipy and matplotlib. They are not part of the game.

1. Make a folder `work/` with `work/tel/`. Put in `work/` the CSV files `SaoPaulo`, `Monza`, `Spa`, `Suzuka` from TUMFTM/racetrack-database and `mc-1929.json` (the geojson) from bacinger/f1-circuits.
2. In `work/tel/`, clone TracingInsights/2025 as `r25` with `--filter=blob:none --no-checkout --depth 1`, then from inside `r25` run `fetch_telemetry.py`: it saves the best qualifying laps of each driver.
3. From `work/tel/`, run `build_tracks.py`, then `finish_tracks.py`. Results land in `work/tracks/`.

`race_difficulty_sim.py` estimates win rates for a given spread of rivals. `lap_time_sim.py` estimates lap times from the geometry with version 1's physics (about 2% optimistic at Interlagos).
