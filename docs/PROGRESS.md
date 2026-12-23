# Progress

**Now:** stages 0, 1 and 2 done; stage 3 under way, one track at a time. Interlagos approved by the owner; Spa done and published, waiting for his opinion and his go-ahead for Suzuka.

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

### Stage 2: Monster Truck in practice at Monza
- Chosen on the home screen ("Monster Truck" next to "F1"); own best laps, holograms (`ff2.ghost.truck.<track>.<weather>`) and trophy slots, all keyed by vehicle.
- Model (`src/engine/truck.js`, about 15k triangles): pickup body with wheel arches and a white band on a tube frame, open cab with the driver visible (window net on the driver's side, glass elsewhere), roof light bar, chrome bumpers and exhaust stacks, axles with coil-over shocks, 1.72 m chevron tyres on beadlock rims, number badges on both doors and the roof, the driver waving out of the left window ("Tchau").
- Handling (`data/vehicles/truck.json`, same physics code as the F1 with other numbers): top speed 160 km/h, soft steering and brakes, keeps 88% of its grip on grass and 78% on gravel, with little drag there (the F1 slows hard off the road). Autopilot at Monza: 2:46.8 first lap, 2:44.07 flying lap (SPEC reference about 2:40), never off the road.
- Body movement is visual only, two damped springs (frequency 6.2 rad/s, damping 0.3): it leans to the outside in corners (up to 8.8° at Monza), squats on throttle (up to 4.9°), dives on braking (up to 6.8°), bounces on grass and gravel and over each old car.
- Vehicle sizes no longer hard-coded: wheel radius, axle positions, track width, body height, camera distances, driver's view, rev dial, guard-rail and pit-wall margins, pit crew spacing, jacks and lift height all come from the vehicle (`dims` in the model, `dial` in the JSON). F1 numbers are unchanged: Interlagos flying lap still 86.967 s.
- Old cars (`src/engine/junk.js`): see the owner's feedback below for where they stand now. Driving over one flattens it in 0.16 s (it squashes, the truck loses 3% speed, a crunch plays); it comes back 25 s later once the truck is 20 m away. One instanced mesh, one draw call.
- Sound: engine synthesised (low V8 diesel rumble with an uneven lope, turbo whistle rising with boost). Air hiss when the throttle is released at speed and the crunch are recordings (CC0), with a synthesised low thump under the crunch. A research subagent looked for free recordings: the only steady diesel engines reachable were small two-cylinder tractors (CC BY 4.0, Work With Sounds), no turbo recording. Because a tractor will likely not sound like a monster truck, the synthesised engine is the default and the tractor loop plays only with `?motor=gravado`, for the owner to compare by ear. Credits in README. See the licence note below.
- Fixes found on the way: in the automatic pit stop the camera went into the garages when the pit is on the right (Monza); it now looks from the track side on either side, for the F1 too. Braking-board posts now end below the board (owner's request).
- Independent review of the finished stage (subagent): no blockers. Fixed: the hologram had lost its wheels (F1 too; a comment swallowed the wheel loop); the air hiss repeated many times a second under the autopilot (now only after the throttle was held 0.5 s, at most one every 1.5 s); the truck reached 242 km/h on the scripted run into the Monza pit lane (now capped by `vmax` in the vehicle file; the F1 keeps version 1's behaviour) and was steered there with the F1's wheelbase; the pit-box lights never changed since stage 1 (a comment swallowed that code); the truck's hologram now fades from further away; the F1's rev dial turns red at 11.9 again, as in version 1. Every source file is now also parsed as a module and scanned for comments that hide code.
- Licences: CC0 for the hiss and crunch files (the crash pack's page read directly; the others from a CC0 mirror and the pack's own waiver text). The tractor recording's CC BY 4.0 comes from the GitHub copy's manifest and matches the other Work With Sounds files on Commons by the same recordist; Commons itself did not open from the workspace.
- Checks: `tests/check_track.py monza truck` (laps, off-road, lean limits, every old car crushed), plus all stage 0 and 1 checks rerun. Truck at Monza: 85 draw calls and 222k triangles at the start; 72 to 265 draw calls around the lap in a phone-sized window (265 in the pit lane, next to the crew).

### Owner's feedback on stage 2 (first round), applied
He finds it fun. He notes the truck is very big (it fills much of Monza's width), which may make racing with several cars hard; he wants to try it as it is, so the size is unchanged.
- The 80 km/h signs at the pit entry and exit read "08" at Monza: on a pit on the right the sign faced away from the cars. Signs now face the cars coming towards them on either side (Interlagos unchanged; the BOX arrow at Monza now points right, as intended).
- More old cars, mostly where a truck that goes straight on at a corner ends up: for each corner where the autopilot brakes by 25 km/h or more, up to 6 cars in the run-off on the outside, the spots closest to the straight-on line first (at least 4.5 m off the road, 3 m short of the barrier, beside that part of the lap only), plus up to 10 in front of tyre walls; at most 52, at least 4.6 m apart. Monza now has 46 (6 at the Variante del Rettifilo), Interlagos 52.
- The truck now rides over the cars and hops: each tyre climbs onto a car (a 0.8 m ramp up to 0.85 m, 0.5 m once flattened), which tilts and lifts the truck, and each crush throws it up 2.6 to 5 m/s (about 0.25 to 0.9 m high, gravity 14 m/s²); on landing the body squashes down and a thump plays. Crushing now starts when a tyre (or the truck's middle) reaches the car's outline. Visual only; the hologram does not hop.

### Stage 3, track 2: Spa-Francorchamps
- Baked with `node --import ./tools/three-loader.mjs tools/bake_tracks.mjs spa` (recipe `spa` and `spaScenery` in `tools/bake_tracks.mjs`). The bake now also reads the newer research layout: pit entry and exit nested (`entry.s`, `exit.s`), and per range a run-off width and a barrier kind (tyre barrier, wall, guardrail, none); Monza bakes byte for byte as before.
- Grid: pole about 100 m after the timing line (the geometry file's `pole_s` 100.6, and RaceFans' "distance from grid to turn one 271 m" with La Source at 373). Pit on the right: entry at the Bus Stop braking zone (6678), garages 6869 to 236 across the timing line, box at 60, exit road round the inside of La Source joining on the descent (658). The research gives no limit lines: 6830 and 330 are estimates (after the split, before La Source). The car stays in the lane through La Source after the limit ends and merges by about 620 m.
- Scenery from the research file: pit building, banner "SPA-FRANCORCHAMPS", start lights, 23 stands (the Raidillon one among them; one at the Bus Stop that stands at right angles to the track was dropped because it would cut the road), grass banks full of fans at Kemmel and Pouhon, the old pits on the descent, the hotel at La Source, the glass hospitality tower, five giant screens, the Eau Rouge stream on both sides of the dip, and 21 belts of spruce forest (about 4,200 trees). New scenery kinds: `block` (hotel, glass, low), `screen`, `stream`, `pitblock` placed from the road edge, stands with `grass`, woods of `spruce` (a cone on a trunk, 14 + 10 triangles).
- Autopilot: F1 2:06.77 flying lap (about 1.25 times the real qualifying lap, the same ratio as at Interlagos); Monster Truck 3:33.6 (SPEC estimate 3:25). Never off the road, car within 5 mm of the ground all lap (Eau Rouge and Raidillon included). Pit stop works with both vehicles. 52 old cars, all crushable.
- Owner's feedback (on an iPhone, Chrome, F1):
  - At the pit exit a wall stood across the lane and the car drove through it. La Source is tighter (8 to 17 m radius) than the lane's 15 m offset, so the pit wall and the inner wall, drawn as lines parallel to the track, folded back over the lane. Now the lane rejoins on the way into La Source (exit at 400, limit ends at 260) instead of going round its inside like the real exit road, and walls, rails and the pit wall leave out any bit where their line would run backwards, at every track.
  - Two quick taps on the steering arrows zoomed the page and pushed the pedals off the screen. A second tap within 0.35 s no longer does its default (ordinary buttons still get their click), and pinch gestures are blocked in the game screen.
  - Sound was lost for good after going to another app and back. Now the first touch or key after coming back rebuilds the sound from scratch (phones can leave the old one silent even when it claims to be running).
- Owner's feedback, round 2: cutting the inside of the Bus Stop over the start of the pit lane sent the car into the pit by itself. Tracks can now set their own pit entry (`pit.ramp`: how soon the lane is fully out, version 1's 95 m by default; `pit.grab`: the stretch where driving into the lane takes the car in, version 1's 15 to 105 m by default, and when set the car must be inside the lane itself, not just off the road). Spa: ramp 55 m, grab 45 to 140 m. Checked: two or four metres past the edge on the pit side no longer takes the car in; following the lane still does (at 49 m). Interlagos and Monza unchanged.
- Posts are now solid for both vehicles: the gantry over the timing line, the start lights gantry, Monza's footbridge and the ends of its bridge, and Spa's giant screens. Nose or tail into one: the car stops dead with a small bounce and a thump; along its side: pushed off and slowed a little (`solids` from `makeScenery`, checked in `world.js`). The truck stopped from 87 km/h at Spa's gantry post; the F1 from 84 at Monza's.
- Phone-sized window: 270k to 375k triangles and 71 to 136 draw calls around the lap. Field 700 by 1,085 cells at 2 m; the track builds in about 0.1 s.

### Stage 3, track 1: Interlagos
- Open on the home screen (`ready: true` in `data/tracks/index.json`), with version 1's geometry, relief and scenery (`interlagos-v1.json`), both vehicles. Everything from stages 1 and 2 works there: corner names and map, braking boards (28), pit on the left with its signs, pit stop with both vehicles, 52 old cars for the truck (the cap), knockable boards and signs.
- Autopilot: F1 1:26.97 flying lap (the stage 0 proof, unchanged); Monster Truck 2:24.33 (SPEC estimate 2:15).
- Version 1's best lap and hologram: on the setup screen for Interlagos (F1, dry), if version 1 has a better lap than this game, a box offers to bring it over ("Trazer volta e holograma" / "Agora não"). Same geometry and same hologram format, so the copy is direct (`store.v1Lap()` reads `f1.best.interlagos` and `f1.ghost.interlagos`; the copy goes to `ff2.save` and `ff2.ghost.f1.interlagos.seco`). "Agora não" is remembered for that lap time; a better version 1 lap is offered again. Checked in a test browser: the `f1.*` values are unchanged afterwards, the game starts with that best lap and its hologram.
- Owner's feedback: the chequered timing line shimmered (Interlagos, seen with the F1). It is painted by the road shader, not a separate surface, so it was aliasing, not two surfaces fighting: the squares are now filtered over each pixel's footprint and fade to grey far away or at a low angle. Same at every track.
- Phone weight: Interlagos was far over budget in a phone-sized window (450k to 1.07M triangles) because of its many tyre walls (about 20,000 tyres of 64 triangles). Tyre walls now have two levels of detail: real tyres within 90 m, plain six-sided columns (24 triangles a stack instead of 192) out to 360 m, nothing beyond; chunks are now 150 m of lap instead of 250, so more of them are skipped when out of view. Interlagos now 375k to 510k triangles with the F1 (counting the shadow pass and the 104k-triangle car), 340k to 600k with the truck; Monza 290k to 420k. Draw calls 79 to 124.

### Owner's feedback on stage 2 (second round), applied
He likes the hop and the extra cars. He notes that the truck loses so little speed off the road that cutting corners pays, unlike the F1; kept as a feature.
- Flicker ("an old TV out of tune") where two surfaces shared a plane. Fixed: the truck's tailgate band (it shared the shell's back face; now 6 cm proud) and side bands (now 1.6 cm proud); the door numbers, which sat 5 mm inside the side band and slipped behind it when seen straight from the side (now 1.4 cm outside the band, drawn as if closer still); the braking boards' faces (now 2.5 cm in front of the backing board, drawn as if closer still); the old banking beside Monza's main straight, which he took for an empty stand, and the banking at the bridge (neighbouring pieces overlap by half a metre and shared planes there; every other piece is now 12 cm thicker and 36 cm deeper). Still shimmering for the owner afterwards (third round): the green box under each tilted slab poked out in front of it and their meeting line shimmered; the box is replaced by a green embankment that follows the slab's underside 8 cm lower and never shows above it (`underSlab` in scenery.js), at the banking and at the bridge. From the road only the concrete shows now. The camera's near limit is now 0.35 m outside the car (0.12 m in the driver's view, as before), which sharpens depth far away for everything.
- The truck's shrill beep that rose with the throttle was the synthesised turbo whistle: removed. The engine is the rumble alone.
- The truck knocks over what it drives into: the braking boards (300 to 50) and the pit signs (80, end of 80, BOX). They fall over the way the truck is going, bounce once and lie flat until the game ends (`reset()` / `resetSigns()` are there for the end of a race). The boards are now two instanced meshes (same two draw calls as before). At Monza the 80 signs stand beyond the pit lane, out of the truck's reach; the boards and the BOX signs on the track side are where it can get to them. Owner chose "both kinds".
- The pit signs now have a plain grey back; a two-sided face showed "08" from behind (seen when the idle camera turns round the car).
- Leaving asks first ("Tem certeza que deseja sair?", "Não, continuar" focused): Esc, Enter, Space or a tap outside the box keep playing; only a deliberate click on "Sim, sair" leaves. The game is paused, sound included, while the question is open. The browser's back button still leaves at once.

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
- Hidden test route: `index.html?pista=<id>` opens practice on any baked track (Interlagos too); `&veiculo=truck` picks the truck. Not linked anywhere.
- Monster Truck engine sound: synthesised by default; the recorded tractor only with `?motor=gravado` (owner to decide after listening).
- Truck records are separate from the F1's (key prefix `truck.`), as are its holograms and trophies.

## Known problems and limits
- Not tested by Claude: sound (any of it, the truck's included), feel on a real phone, frame rate on a real phone (the workspace has no graphics card), fun.
- The truck's old cars need run-off on the outside of braking corners or tyre walls with room in front; a track with walls close everywhere (Monaco) will get few or none (check at each track in stage 3).
- The truck is about 4 m wide; the owner noticed it fills much of the road at Monza. Kept as is for now; revisit when racing with several cars (stage 5, races).
- The truck is the same bicycle model as the F1: no body roll in the physics, no jumps (out of scope).
- Monza's woods and stands are placed from estimates; the banking near the bridge is a simple tilted strip.
- Version 1's crowd of individual people was replaced by painted crowd strips on the stands (much lighter); Interlagos looks slightly different from version 1 for that reason.
- The map box is sized for tall tracks; Suzuka (wide) will need it to turn sideways.
- In the pit lane, near the box, draw calls reach about 280 on a phone: the crew is many small animated parts (drawn only within 170 m of the box). Merge them if the owner sees stutter there.
- GitHub Pages also serves `legacy/v1-interlagos/index.html`, a playable copy of version 1 that writes `f1.*` keys like version 1 itself. Nothing links to it.
- The distance field is built at load. Spa covers about four times Monza's area: at 2 m it is about 6 MB, but check load time and memory there (stage 3).
- The automatic quality step starts from full quality on every game.

## Next (stage 3 continues, after the owner's go-ahead)
Suzuka, then Monaco, one at a time, each published for the owner to approve. Both vehicles on each. Interlagos keeps version 1's geometry (decision above). Watch: distance-field memory and load time at Spa, the map box for Suzuka (wide), Monaco widths and walls, where the old cars land on each track, pit signs on either side.

## Backlog from the owner (for later stages)
- Races (stage 5): the start with five red lights (SPEC 2): they come on one by one, then all go out together and the race starts (owner's wording).
- Races (stage 5): with Monster Trucks, the solid gantry posts make the start straight a funnel; the owner wants that (overtaking off the road is expected elsewhere).
- Races (stage 5): every car has its own number, never repeated in a race. The player picks a number before going on track (it can still change during a lap); no rival gets that number.
- Races with Monster Trucks: maybe about 10 trucks instead of 22, since the truck is huge (his suggestion; decide with him in stage 5).

## Open questions
- Monaco with 22 Monster Trucks: does it jam?
- Real Monaco widths: no published figure found, estimates of 8 to 12 m in use.
- Interlagos measured data shows a 14% descent at the S do Senna: not cross-checked. It does not matter while version 1's geometry is used.

## How to check
Serve the folder (`python3 -m http.server 8765 --bind 127.0.0.1`), then in `tests/`: `python3 lap_interlagos.py`, `python3 check_track.py monza`, `python3 check_track.py monza truck`, `python3 check_layout.py`. See `tests/README.md`. Before pushing, also parse every source file as a module (`node --input-type=module --check < file`): plain `node --check` misses errors the browser reports.
