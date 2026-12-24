# Start here: version 3 of Fórmula F

**Copied version 2 before the evening of 24 December 2026? Read `docs/V2_FIXES_FOR_V3.md` first:** a long QA after the freeze found faults in the parts you were told to keep (Spa had half its real height, among others). It says what to bring over and how.

Version 2 is finished (24 December 2026; the home screen shows the version). You are building version 3: **the same game with far better graphics**. This page tells you what exists, what the owner wants, what to keep, and what will bite you. Then read `docs/PROGRESS.md` ("Pending for version 3" and "Tuning with the owner playing"), and `docs/SPEC.md` for the rules of the game itself.

- Play it: https://alexandrepinto88.github.io/formula-f/ (the foot of the home screen shows the version)
- Version 1, the pilot: https://alexandrepinto88.github.io/f1-interlagos/

## 1. What the owner asked for

- "An insane level of graphics." That is the point of version 3. There is no specification yet: write one with him before building.
- **Computer first, phone later.** Version 2 put speed on a weak phone above looks; version 3 turns that round. Version 2 stays online for phones meanwhile.
- **Leaderboard** at the left like on television, on computers, with a switch to show or hide it: every position and the gap in seconds. The timing is already there (`src/rules/timing.js`).
- Monaco with properly modelled buildings; its palms still look odd.
- Mentioned, not decided: a key to look back, or a small mirror (a mirror draws the scene twice).

## 2. Ask him these first, in one go, with your recommendation

1. **Where version 3 lives.** Recommended: a new repository and link, as version 2 did with version 1. His friends are playing version 2 now and it must not change under them. He creates the repository or authorises access himself.
2. **What "insane" looks like to him:** realistic, like a console racing game, or rich but stylised? Show two or three reference pictures and let him choose. Everything else depends on it.
3. **His computer** (model and year) and what matters more when both do not fit: 60 pictures a second or more detail.
4. **How long the first load may take.** It decides texture and model sizes.
5. **Which track first.** Recommended: Interlagos. He knows it by heart and it carries the timing proof.

## 3. Rules that stay

- Everything on screen in Brazilian Portuguese. Code, comments, commits and docs in English. Talk to him in Brazilian Portuguese, short and plain: he is not a developer. He dictates, so expect transcription errors.
- Public repository: no personal information, about anybody. Do not explain what the F stands for.
- No brands: no Formula 1 logos, teams, drivers, sponsors or car badges. Real circuit and corner names are fine. This also applies to downloaded models and textures (billboards, car liveries).
- For every model, texture, sound and sky: record source and licence in the README before using it. Prefer CC0.
- He is sensitive to fast flicker: nothing blinks more than once a second, numbers on screen change slowly, and "reduce motion" is respected. Mind this with rain, night lights, bloom and shimmering edges.
- Never touch version 1 or version 2: repositories, sites, or browser storage. All versions share one domain, so they share storage: `f1.*` is version 1's, `ff2.*` is version 2's. Use `ff3.*`, and offer to bring his records over from `ff2.save`, read-only, as version 2 did with version 1 (`offerV1` in `src/main.js`).
- He types his own passwords and codes.
- Small steps: finish one, publish, send the link, say what to try and what you could not test, wait for his opinion.

## 4. Keep the game, replace the picture

He spent an afternoon tuning how it drives and races, and approved it. Do not rewrite it: carry it over and prove it did not change.

| Keep as it is | What it does |
|---|---|
| `src/engine/physics.js`, `data/vehicles/` | Driving. Dry F1 on the road equals version 1 |
| `src/engine/track.js`, `crossover.js`, `data/tracks/` | Real geometry, heights, distance field, Suzuka's two levels |
| `src/engine/pace.js`, `rivals.js`, `data/difficulty.json` | Rivals: line, speed, overtaking, contact. Approved levels |
| `src/rules/`, `src/store.js`, `src/util.js` | Race, practice, timing, trophies, backup code, storage |
| `src/engine/sound.js`, `audio/`, `pit.js` (the choreography) | Sound, pit stop |

| Replace or redo | What it is today |
|---|---|
| `src/engine/world.js` (set-up of renderer, light, sky) | three.js r170, WebGL2, one sun with a 2048 shadow map that covers only 18 m around the car, a generic indoor reflection map, ACES tone mapping, no post-processing |
| `ground.js` | One terrain mesh; road, kerbs, gravel and lines painted by a shader from the distance field, flat colours. The method is sound (crisp road at any distance); it needs real surface detail |
| `scenery.js`, `city.js`, `batch.js` | Everything built from boxes and few-sided shapes, flat colours; merged by area |
| `vehicle.js` (165,000 triangles), `truck.js` (15,000) | Built by code, plain materials |
| `rivalcars.js` | Three instanced models, 1,900 / 670 / 100 triangles |
| `weather.js` | Painted pools of light at night, a wet sheen, point sprites for spray |
| `podium.js` | Toy-like figures |

What the engine and the rules expect from the picture, so you can swap it: `S` is the player's state (`x, z, h` heading, `v` m/s, `steer, roll, dive, air, s` lap position); `trk` answers where things are (`at, ctr, atS, gy, yOf, WD` half widths, `side`); `rivals.cars` have `x, z, h, s, lat, v, colour, num`; `world` exposes `step(dt), draw(), scene, cam, veh, scen, toTrack, reset`. Conventions: metres; forward is (cos h, −sin h) in (x, z), a larger h turns left; `side[0]` is the right side; `rl` in track files is metres to the LEFT, `lat` in the code is metres to the RIGHT.

**Proofs to rerun after every step that touches the engine** (`tests/`):
- `lap_interlagos.py`: the autopilot's flying lap is 86.967 s, the same as version 1.
- `race_sim.mjs`, `contact_sim.mjs`: whole races and bumps without drawing.
- `check_track.py <id> [truck]`, `check_layout.py`.

## 5. A way to go

1. Specification with him, from the answers in section 2: look, budgets, stages. Put the numbers in: triangles, draw calls, memory, megabytes per track, pictures a second on his machine.
2. **One complete corner of the game first:** Interlagos, day, dry, F1, practice. Road, grass, kerbs, sky, light and car at final quality, nothing else. He approves the look there, before it is multiplied by five tracks.
3. Then rivals, night, rain, the truck, the podium, and one track at a time.
4. Phones last, as a lighter setting of the same game.

Research before choosing the technique (it moves fast; do not trust memory): the current three.js release and whether its WebGPU renderer is ready for this, with WebGL2 as the way back; real materials and skies under free licences; compressed textures and models; ambient occlusion, reflections on wet roads, many lights at night, motion blur, and what each costs. Version 2 has no build step and that kept publishing simple; if version 3 needs one, keep it to a single command.

GitHub Pages: a site up to 1 GB, files up to 100 MB, about 100 GB of traffic a month (checked on 24 December 2026). At 100 MB per visitor that is a thousand visits a month.

## 6. What will bite you

- **The workspace has no graphics card.** Drawing is done by the processor: fine to check that things are in the right place, useless for speed and poor for judging light. For version 3 this is the main obstacle. Judge the look and measure frame rate on his computer, through his Chrome if it is connected (the tab must be in front), and ask for his screenshots.
- **You cannot hear.** He judges sound.
- **Browsers keep files for ten minutes.** Run `node tools/stamp.mjs` before every push, or players get old and new files mixed. It gives every module a version and shows it at the foot of the home screen. Take this tool with you. Models and textures need the same care: put a version in their names.
- What is pushed to `main` is live in about a minute. The workspace cannot open github.io; check through his Chrome.
- The local web server dies often in the workspace; run it in a loop.
- A `//` comment put in the middle of a line silently removes the code after it. It happened several times. Parse every file as a module before pushing.
- Bumpy ground becomes violent shaking at 300 km/h: heights stay smooth, bumps belong in the material. The camera follows a filtered slope.
- Suzuka crosses itself: two ground heights at one place, chosen by lap position. Monaco's hairpin legs are 13 m apart at different heights.
- After changing a track or its scenery, run `tools/bake_tv.py`: the television cameras are chosen by what hides the car.
- Track heights are whole numbers in `heights.unit` (0.001 m, but 0.002 at Spa). Reading them without the unit halves Spa.
- Anything taken off "per picture" instead of "per second" plays differently on his 120 Hz screen.
- A second 3D canvas is too much for phones: the podium is drawn by the game's own renderer.
- Interface overlaps happen on small screens: check by code at many sizes.
- When he says a car "brakes out of nowhere" or "the time is wrong", he has been right every time so far. Measure first, then explain.
- Subagents are good for research, for an independent look, and for QA. The engine is built in one conversation. QA (SPEC section 8) starts when he says so.

## 7. State of version 2 at the freeze

Five tracks, two vehicles, day and night, dry and rain, practice and races at three levels, trophies, podium, backup, steering help, television camera. Last check on the evening of 24 December 2026: 40 races (every track, vehicle, light and weather) finished without errors, also run in Safari's engine.

Tested by the owner on his computer: all five tracks, both vehicles, the three levels, night, rain, podium, custom races, steering help, autopilot.

**Not tested by him yet:** much of it on a phone (only Interlagos with the F1 was tried), steering help on a phone, 21 rivals in the rain on a phone, the backup code between two devices, the "Contramão" sign, cutting the track, the flying lap (key L). If he reports something there, it is fixed in version 2, separately.

The independent QA ran six rounds (`docs/QA_REPORT.md`); the last two covered everything changed on the afternoon and evening of 24 December.
