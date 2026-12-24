# Version 2 fixes that version 3 must bring over

For the agent building version 3. Version 2 was frozen on 24 December 2026 at 16:15 (commit `439c8b6`) and you probably copied it then: the five tracks, the physics, the rivals, the rules, the screens. That evening it went through a long QA (three independent reviewers, the Safari engine, a photo tour of every track). It found real faults **in the parts you were told to keep as they are**. They are all fixed in version 2 now. This page says what was wrong, where, and how to bring each fix to your side.

- Everything, in one command: `git diff 439c8b6..d513b38 -- src data tools index.html` in https://github.com/alexandrepinto88/formula-f
- If you have not changed a file, take the new one whole. It works from another repository too, when the paths are the same: `git fetch https://github.com/alexandrepinto88/formula-f main`, then `git checkout d513b38 -- <file>`.
- If you have changed it, use the notes below: each one names the function.
- No feature changed. The dry F1 lap at Interlagos is still 86.967 s (`tests/lap_interlagos.py`).

## 1. Take these first: they change the tracks and how the game plays

### 1.1 Spa had half its real height (`src/engine/track.js`, `heightGrid`)
The heights in `data/tracks/*.json` are whole numbers in units of `heights.unit`: 0.001 m on four tracks, **0.002 m at Spa** (its relief does not fit otherwise). The code always divided by 1000. Raidillon climbed 7% instead of 15%, and the whole track had 51 m of relief instead of 102 m.

- Fix: divide by 500 when `h.unit === .002`. **The data was right; anything of yours that reads `heights` must use `unit` too** (a terrain builder, a height map texture, an export to another tool).
- Check: `max - min` of the road height, `trk.gyAt(P[i].x, P[i].z, i * SS)` over all points, must be 102.3 m at Spa, 41.5 Interlagos, 41.5 Monaco, 12.4 Monza, 40.2 Suzuka.
- Everything standing on the ground at Spa moves with it. If you placed models, cameras or lights at Spa by absolute height, place them again.
- The stream at Eau Rouge was a flat strip and sank into the hill; it now follows the ground (`stream` in `scenery.js`). Any long flat thing you add at Spa has the same problem.

### 1.2 Three track files changed (`data/tracks/`, and their recipes in `tools/bake_tracks.mjs`)
| File | Change | Why |
|---|---|---|
| `spa.json` | `game.bar[0]` is 0 at points 1343 to 1347 (6,715 to 6,735 m, right side) | A tyre wall and a rail stood across the pit entry road: every pit stop smashed 26 to 34 stacks |
| `suzuka.json` | `game.pit.grab: [45, 140]` | Cars that ran wide out of the chicane were taken into the pit lane without asking |
| `monaco.json` | `game.pit.grab: [35, 105]` | The same after the last corner |

If you bake the tracks yourself, take the recipe too (`noBar`, `pitExtra.grab`), or the next bake undoes it.

### 1.3 Rivals braked where a good driver is flat out (`src/engine/pace.js` **and** `data/difficulty.json`, together)
The owner complained about this at Monaco and it was only half solved. On the way out of a slow corner, `need` still looked 150 m back, saw the corner, and treated the next gentle bend as another corner: 116 such places over the five tracks, mostly on easy and medium. `need` now counts from the slowest point of the corner just left.

- The two files go together: with the new `need` rivals are faster on exits, so the skills were worked out again to keep the lap times he approved (easy 105 to 115 s, medium 84 to 89, hard 76.5 to 79.5 at Interlagos). New `pace.js` with old skills makes easy rivals 6 s a lap too fast.
- `truckSkill` on hard: `[0.785, 0.69]`.
- On the other tracks the rivals' lap times stayed within 3% of the approved ones.

### 1.4 Driving and barriers
| Where | What was wrong | Fix |
|---|---|---|
| `physics.js`, `bounce` and the guard rail | Touching a rail took speed off **per picture**, not per second: the same scrape cost twice as much on a 120 Hz screen (**the owner's Mac has one**) as on a 60 Hz one. Pausing while touching a rail also ate the speed | `S.v *= (1 - Math.min(.9, inc * 4 / 60 + inc * k)) ** (dt * 60)`, and only when `dt > 0`. Every screen now gets the 60 Hz result |
| `physics.js`, pit entry, and `race.js` | With the steering help the car went into the pits by itself and lost 20 to 30 s | `!S.help` on that branch: with the help only the Box button leads there. It must come with `lost = S.inLane && !S.exitRoad ? lost + dt : …` in `race.js`, or a truck that runs wide at Monaco crawls behind the pit wall for a minute |
| `physics.js`, guard rail | Garages were not solid (Monza, Spa, Suzuka, Monaco): after a pit stop you could reverse through the building and cut half the lap | The rail also holds where `garage(k)` on the pit side; at Monaco (`PIT.back`) the wall counted from the lane is the garage doors, `PIT.bay - 3.9` |
| `physics.js`, after moving | Monaco hairpin: above 144 km/h a car could cross the rail between the two streets in one step | At Monaco, a step that moves the lap position by more than 60 m is undone and the car slows |
| `barriers.js`, `knock` | Driving along a tyre wall glued the car at 2 km/h for 7 s: with more than 80 stacks flying, standing ones braked it on every picture | `knock` returns whether a stack really fell; only those brake |
| `barriers.js`, `step` | Stacks beside the pit lane flew before being touched | No early knock while `S.pit` |
| `pit.js`, `enterPit` | In the rain the sliding angle survived the stop and the car left sideways | `S.sl = 0` |
| `world.js`, `reset` | "Recomeçar" during a tyre change: a car without wheels, floating | `crewT = null` and `pit.resetColours()` |
| `world.js`, `setAuto` | Spa: autopilot stuck for ever if switched on after running wide off the pit exit road | Put back on the track unless it is really in the lane |

### 1.5 Race and practice rules
| Where | What was wrong | Fix |
|---|---|---|
| `race.js`, `follow` | The autopilot (and the steering help) drove beside the road for up to 30 s behind another truck in the rain | The target is always clamped to the road: `clamp(…, Lf, R)`. The autopilot's catch-up factor went from 1.1 to 1.2, because rivals are now better out of corners: on easy it finishes 3rd to 9th again, as he had approved |
| `race.js`, `update` | After "Você cortou o caminho…" the race distance was wrong for the rest of the race: laps ended up to 274 m after the line | `prog += rel(good - prev)` before `prev = good` |
| `race.js`, `finish` and `rivals.js`, `finishTime` | A photo finish always went to the player | Rivals are timed from the step before (`clock - dt`); no `max(.05, t)` |
| `race.js`, `pl.on` | No contact with rivals for 1 to 5 s after the pit exit | Only while the car is still off the road |
| `race.js`, `next` / `behind`, and `hud.js` | The gap said "1 volta" even for two, three or four laps | They return how many laps; the text has a plural |
| `difficulty.js`, `makeField` | A single rival had the same red as the player | The player's colour is given out last (`body`, passed by `game.js`) |
| `practice.js` | A lap could count with half the track missing; a damaged hologram locked its track | The checkpoint needs the car near the road; `validGhost` checks the length |

### 1.6 Television camera (`data/tv.json`, `tools/bake_tv.py`, `world.js`)
The tool that chose the places ignored rails and walls: the car was hidden 10% of the time at Suzuka, 9% at Monaco, 7% at Spa. Now they count (`W.bars.root`, `W.pit.root`), and all five tracks were done again (0 to 2.6% hidden). In the pits the TV gives way to the pit's own camera (`S.tv && !S.pit && !S.exitRoad`); at Monaco it showed 15 s of blank wall. **Run the tool again on your scenery**: different trees and buildings hide different things.

## 2. Screens, phone and sound (take them if you kept these files)

| Where | What was wrong | Fix |
|---|---|---|
| `hud.js`, pause box | Phone: a tap beside the box also pressed the button under it. Over "Automático" it cost the trophy | Close on `click`, and only if the finger also went down there |
| `hud.js` and `sound.js` | Safari can start a game silent and keep it silent: it has a third sound state, `'interrupted'` | Wake it whenever the state is not `'running'`, on pointerup and touchend too; `resume().catch()` |
| `game.js` | Sound stayed off after changing tabs on the podium | `resume()` on return when no pause box opened |
| `loop.js` | Leaving the tab while a track loads: the game started in the background, with sound | `start()` waits if the page is hidden |
| `index.html`, `main.js` | When the game cannot open, an empty red page: the message was written into a hidden box | `#load` starts visible (red like the home screen: a blue one flashed at every opening) and is hidden just before the home screen; hidden by a `<noscript>` style when JavaScript is off |
| `index.html`, `hud.js` | Phone: a pinch on a menu carried into the race, the pedals were off the screen and could not be brought back | Pinch allowed while zoomed (`.zoomed`); text fields at 16 px, or iPhones zoom by themselves |
| `index.html`, `hud.js` | Small phone sideways, practice: the button bar could not be swiped to the car number | `touch-action: pan-x`, and no `preventDefault` on events that cannot be cancelled |
| `main.js`, `hud.js` | Second tap of a double tap pressed something on the next screen (restarted the race, switched to night) | A close second click within 400 ms of a screen change is dropped; on the podium and the table every click in their first 400 ms (`shownAt`), because on phones the game itself gives back the second tap's click |
| `main.js`, `game.js` | After leaving a stalled download, "Ir para a pista" did nothing | Every start has a number; an old one that ends late is dropped |
| `hud.js`, keyboard | P or Esc held: opened and closed. Ctrl/Cmd + S, A, D, W drove the car. Space on "Motor" closed the podium. Shortcuts worked with their button hidden. Tab left the boxes | `!e.repeat`; ignored with a modifier; `data-snd` let through; `hidden` respected; `inert` behind an open box |
| `hud.js` | "Volta lançada" during a pit stop said it worked and did not | Says "Termine a parada nos boxes primeiro." |
| `hud.js`, `seat` | Box panel hidden behind the position box on 360 px phones | Offset also upright, while the menu is folded |
| `hud.js`, `pitPanel` | Screen readers were told the same text 180 times a second | Writes only what changed, and `#pit` is no longer a `status` region |
| `trophies.js` | The backup code carried number 7 for people who chose theirs in version 1 | Reads version 1's number and colour as the game does |

## 3. Scenery (only if you still use version 2's builders)

- **`city.js`: buildings do not cast shadows.** The shadow map covers an 18 m square round the car, so a building's shadow was a dark square that travelled with it, in the tunnel too. If you build proper shadows for the whole view (cascades), let them cast again, but keep the tunnel's inside out of the sun.
- **`ground.js`: a jagged ribbon of pit lane on the grass** between Rascasse and Monaco's pits. The distance field jumps there from one road to another; mixing the two distances painted whatever lies between. The shader now uses one road's cells where they differ by more than 5 m. **If you turn the distance field into textures or meshes, the same jump is waiting there** (147 cells, all at Monaco: lap positions 2,430 to 2,480 against 60 to 130, and beside Rascasse).
- **`scenery.js`:** 54 trees grew out of stands at Spa and 8 at Suzuka; some stands stood inside others at Monza, Suzuka and Spa. `boxes` (in `scen.root.userData`) now lists what stands where as boxes on the ground: useful for placing your own models.
- **`city.js`:** yachts crossed each other in the corner of Monaco's harbour.
- **`scenery.js`, `pitblock`:** the old garages beside the road at Spa (530 to 730 m) were 67 m long, level, on a slope: half their doors were buried. They now go down the hill in steps of 25 m. Mind this with any long building at Spa.
- **Not fixed:** where the two streets of Monaco's hairpin nearly touch (about 1,170 to 1,190 m), the kerb's stripes break into ragged triangles, because the cells of the distance field switch between the two roads there. You will redraw the ground anyway; paint each road from its own distance.

## 4. Tools

- `tools/stamp.mjs` ignored changes made only in `index.html` (all the styles): the page kept its old version and players were not reloaded. The page now counts too.

## 5. Left as it is, on purpose

- Cutting two chicanes over the grass gains time (F1, dry): Monza's Roggia about 1.4 s a lap, Monaco's Nouvelle Chicane 1.0 s. It is balance, and the owner eased grass and gravel himself. Ask him.
- The times of cars still racing when the player finishes are estimates (up to 6 s off, far down the order).
- Changing the car's number while the flag waves: the button shows the new one, the table the old one.
- Upright tablet with the corner list open: the box panel covers three corner names.

## 6. Measured on his computer

MacBook with an M1 Pro, Chrome, 1920 points wide at double density, 120 Hz screen. Version 2's worst case (Monaco, 22 cars, night, rain, 390,000 triangles, about 100 draw calls): 100 to 110 pictures a second once it settles, with some slow ones (25 to 90 ms) in the first eight seconds. Computing one step takes 2.0 ms and preparing one picture 3.3 ms, on the processor. So there is a lot of room for graphics. The slow start was not traced: it also came back after the loop had been stopped and started again, so it is not only shader compilation; the 22 cars close together in the spray are the first suspect. Measure it on his machine before adding effects.

## 7. How to know you have it all

1. `tests/lap_interlagos.py`: 86.967 s.
2. Road height range at Spa: 102.3 m.
3. A pit stop at Spa, both vehicles: no tyre stack moves.
4. Suzuka, F1, easy, steering help, only the throttle held for a whole race: no pit stop.
5. Truck race at Spa in the rain, autopilot: never more than 2 s off the road.
6. The same scrape along a rail at 60 and at 120 steps a second: the same lowest speed.
