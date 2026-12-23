# Tools

Not part of the game. The game only reads what these produce.

## Baking tracks for the game (Node 18 or newer)

    node --import ./tools/three-loader.mjs tools/bake_tracks.mjs            # all
    node --import ./tools/three-loader.mjs tools/bake_tracks.mjs monza      # one (monza, spa, suzuka, interlagos-v1)

Reads `data/tracks/<id>.json` (geometry) and `docs/research/<id>.json` (corners, run-off, pit, scenery) and writes the `game` block into the track file: centre line, widths, run-off codes and barrier distances per side, ground heights on a grid (the slow part, so it is done here and not on the phone), pit lane, corner list and scenery list. It also refreshes outlines and lengths in `data/tracks/index.json`.
Interlagos is baked from version 1's own geometry and relief (`legacy/v1-interlagos/index.html`) into `interlagos-v1.json`, so lap times stay comparable. `three-loader.mjs` lets Node find the vendored three.js.
A crossover (Suzuka: the back straight passes over the road after Degner 2) is set with the recipe's `cross` option: lap positions near the crossing on the lower and upper road, and a stretch of the lower road whose telemetry heights are replaced by a straight line. The bake finds the exact crossing, lowers the ground to the lower road in a band around it (and keeps it at the upper road's height elsewhere), and ends the upper road's deck wherever the ground under it is back at road height. That stretch is left out of the distance field, gets walls on both sides, and the game builds the deck, embankment, slab and abutments from it (`src/engine/crossover.js`).
The distance field (distance to the centre line for every 1 or 2 m of ground) is not stored: the game computes it at load in about 0.1 s, faster than downloading it.

## How the track geometry files were made (Python with numpy, scipy and matplotlib)

1. Make a folder `work/` with `work/tel/`. Put in `work/` the CSV files `SaoPaulo`, `Monza`, `Spa`, `Suzuka` from TUMFTM/racetrack-database and `mc-1929.json` (the geojson) from bacinger/f1-circuits.
2. In `work/tel/`, clone TracingInsights/2025 as `r25` with `--filter=blob:none --no-checkout --depth 1`, then from inside `r25` run `fetch_telemetry.py`: it saves the best qualifying laps of each driver.
3. From `work/tel/`, run `build_tracks.py`, then `finish_tracks.py`. Results land in `work/tracks/`.
4. `convert_research.py <research folder> <telemetry folder> <tracks folder> <output folder>` puts the research on the track files' distance scale. `monaco_widths.py` then applies Monaco's estimated widths.
5. `check_scenery.py` lists scenery that would land on the road if drawn as straight boxes (the game's scenery kit cuts long items into pieces that follow the bend).

`race_difficulty_sim.py` estimates win rates for a given spread of rivals. `lap_time_sim.py` estimates lap times from the geometry with version 1's physics (about 2% optimistic at Interlagos).
