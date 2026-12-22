# Progress

**Now:** stages 0 and 1 done and published, with the owner's first round of feedback applied (see below). Waiting for his go-ahead for stage 2 (Monster Truck in practice at Monza).

## Done

### Stage 0: foundation
- Version 1 split into modules (SPEC section 6): `src/screens` → `src/rules` → `src/engine` → `data`. `src/game.js` puts one game together (world, rules, HUD, loop) and `src/main.js` runs the screens; the layers never import upwards. Physics, pit stop, hologram, kerbs, barriers and HUD are version 1's code, moved, not rewritten.
- `tools/bake_tracks.mjs` bakes each track's `game` block offline (Node, same engine code as the browser). Ground heights are precomputed there; the distance field is computed at load (0.07 s at Monza, 0.16 s at Interlagos in headless Chrome), because downloading it would take longer.
- Interlagos runs from `data/tracks/interlagos-v1.json`: version 1's own geometry and hand-made relief, baked unchanged (positions within 0.07 mm, heights within 0.4 mm of version 1).
- **Proof:** autopilot flying lap at Interlagos 86.967 s (1:26.97), identical to version 1 stepped the same way (`tests/lap_interlagos.py`).
- three.js r170 and the Saira font are in `vendor/`, no CDN.

### Stage 1: the three screens, Monza
- Home: vehicle (F1; Monster Truck "em breve"), difficulty, five track cards with outline, place, length and the trophy slot for the chosen vehicle and difficulty. Only Monza can be chosen; the others say "em breve".
- Setup: mode (Treino; Corrida "em breve"), day (night "em breve"), dry (rain "em breve"). The race options (difficulty, Valendo or Personalizada, rivals, laps) are shown greyed out so the owner can judge the layout.
- Game: version 1's interface, plus "Sair" (Esc) back to the menus. The browser's back button moves between screens.
- Monza from the research file: run-off per side (grass, gravel, paved), guard rails, tyre walls only at run-off zones, concrete at the banking bridge, pit lane on the right with the box at 200 m, limiter lines at 5751 and 523, corner names (turn 11 shown as "Parabolica", the traditional name), grid slots behind the start gantry at 320 m, finish line at 0, stands, pit building, the old banking bridge with the oval running off both sides, park woods.
- Autopilot at Monza: 1:36.17 flying lap, never off the road (`tests/check_track.py monza`). Pit stop from standstill and called while driving both work.
- Phone weight: static meshes merged by material in 800 m areas (`src/engine/batch.js`), the crowd's cheering done in the shader so stands merge too, tyre walls beyond 360 m hidden, and on touch devices a lighter car body with only its big parts casting shadows. Measured in a phone-sized window at Monza: 80 to 150 draw calls and 300k to 415k triangles while driving. An automatic quality step lowers resolution, then shadows, when frames stay slow.
- Independent review of the finished stage (subagent): no blockers; its three majors (back button during loading, Enter pressed twice on the start button, phone draw calls) and most minors were fixed: short computer windows get a smaller map and pedals, saved settings are checked before use, Space no longer re-presses the last clicked button, times never show 0:60,0, a link with `?pista=` is cleaned after leaving.
- No overlaps at six screen sizes, upright and sideways, with the phone menu open and folded (`tests/check_layout.py`).

### Owner's feedback on stage 1 (first round), applied
He played on his Mac and found driving at Monza fun; hologram, box, autopilot and sounds work. Changes asked and made:
- Home screen: a chequered flag waves in the background (`src/screens/flag.js`, 2D canvas, about 30 frames per second, still with "reduce motion").
- "← Pistas" on the setup screen did nothing: now goes back to the track list.
- A stand at the first chicane cut into the road after turn 2. Stand pieces are now shorter where the road bends and every straight piece is checked against all barriers on the track: moved out, or left out if it cannot fit (`fits` in `src/engine/scenery.js`; `scen.root.userData.placed` lists what moved).
- The far road melted into the grass, so braking points were hard to judge at 300 km/h. The road shader now softens edges by how much the distance across the road changes per pixel (`fwidth(d)`), not by the pixel's size on the ground, so the road stays sharp to the horizon.
- Braking boards (300, 250, 200, 150, 100, 50 m) before every corner that needs a big stop, on the outside of the first bend, counting down to where the autopilot's planned braking ends (`makeBoards` in `src/engine/scenery.js`). Found from the speed plan, so every track gets them. Monza: Rettifilo, Roggia, both Lesmos, Ascari, Parabolica.

## Decisions
- Fifth track: Suzuka.
- Trophies only in "Valendo": 22 vehicles, player starts last, default laps.
- Hard rivals: 1:17 to 1:22 at Interlagos as a starting point, to be tuned with the owner.
- Interlagos keeps version 1's geometry so times stay comparable (`interlagos-v1.json`); the measured `interlagos.json` is kept for later. Switching is the owner's decision.
- Only the nearest rivals are drawn; all are simulated.
- Storage: one versioned object `ff2.save` (settings, best laps, trophies) plus one key per hologram, `ff2.ghost.<vehicle>.<track>.<weather>` (holograms carry `v: 1`). Version 1's `f1.*` keys are only read (colour and number as first defaults), never written.
- Monza pit lane uses version 1's lane, wall and garage offsets (15 m, 11.5 m, 19.3 m from the centre line); positions along the lap come from the research file. Pit limit 80 km/h.
- Distance field at 1 m for Interlagos (as version 1), 2 m for Monza (memory on phones); two floats per cell, the side travels in the sign of the lap position.
- Run-off defaults by type (metres past the edge): grass 9, gravel 24, paved 26, wall 2.4, tyre wall at the Parabolica 42. Estimates, like the research.
- Braking boards are generic (from the F1 speed plan), not taken from real circuit photos.
- Hidden test route: `index.html?pista=<id>` opens practice on any baked track (Interlagos too). Not linked anywhere.

## Known problems and limits
- Not tested by Claude: sound, feel on a real phone, frame rate on a real phone (the workspace has no graphics card), fun.
- Monza's woods and stands are placed from estimates; the banking near the bridge is a simple tilted strip.
- Version 1's crowd of individual people was replaced by painted crowd strips on the stands (much lighter); Interlagos looks slightly different from version 1 for that reason.
- The map box is sized for tall tracks; Suzuka (wide) will need it to turn sideways.
- In the pit lane, near the box, draw calls reach about 280 on a phone: the crew is many small animated parts (drawn only within 170 m of the box). Merge them if the owner sees stutter there.
- GitHub Pages also serves `legacy/v1-interlagos/index.html`, a playable copy of version 1 that writes `f1.*` keys like version 1 itself. Nothing links to it.
- The distance field is built at load. Spa covers about four times Monza's area: at 2 m it is about 6 MB, but check load time and memory there (stage 3).
- The automatic quality step starts from full quality on every game.

## Next (stage 2, after the owner's go-ahead)
Monster Truck in practice at Monza: tall body and huge wheels, about 160 km/h, soft and heavy, leaning body (two damped springs), old cars to crush by the tyre barriers, diesel sound (look for a freely licensed recording first). Its own records and holograms (key prefix `truck.`). Vehicle numbers go in `data/vehicles/truck.json`.

## Open questions
- Monaco with 22 Monster Trucks: does it jam?
- Real Monaco widths: no published figure found, estimates of 8 to 12 m in use.
- Interlagos measured data shows a 14% descent at the S do Senna: not cross-checked. It does not matter while version 1's geometry is used.

## How to check
Serve the folder (`python3 -m http.server 8765 --bind 127.0.0.1`), then in `tests/`: `python3 lap_interlagos.py`, `python3 check_track.py monza`, `python3 check_layout.py`. See `tests/README.md`.
