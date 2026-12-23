# QA report, Formula F (frozen copy /tmp/qa-game), 2026-12-23

About 37 minutes of the 75 allowed. Chrome headless with software 3D, 2 CPU cores. Raw logs, scripts and images: /tmp/qa.

Result: no blocker, 1 major, 11 minor.

## Scope covered
- 40 combinations (5 tracks x 2 vehicles x day/night x dry/rain): 2 autopilot laps each. No console error, never stuck, never more than 4 cm from the ground. Only excursion: F1 at Monaco in rain, 0.79 m past the road edge for about 0.3 s at 2,133 m. Interlagos dry F1 flying lap 1:26.97. (matrix.log)
- 30 full "Valendo" races (5 tracks x 2 vehicles x 3 levels), driven by a script through the normal pedal inputs: all finished, 22 or 10 rows, sorted, no duplicate number, player's time equals the sum of the laps, position on screen correct, trophy in the right slot. (race.log)
- 18 more medium races, ramming or avoiding rivals, dry and rain (ram.py); 15 races with a pit stop, 10 of them finishing in the pit lane (pit.py); 20 further pit exits by keys or autopilot (pit2.py).
- 40 random-input runs of 8 game minutes each: no exception, no invalid number, no car under the ground. (fuzz.log)
- Player stopped, sideways, reversing, wrong way: 4 tracks x 2 vehicles (stop.log, across.py).
- Storage: gold not replaced by a worse result, bronze replaced by gold, custom and autopilot-helped races give nothing, blocked and full storage playable, records and holograms separate, f1.* keys unchanged, 8 damaged saves.
- Menus, back/forward, reload mid-race, pause, simulated tab switch, network and WebGL failure, touch.
- Layout at 12 sizes in race states, plus the project's own check_layout.py ("no overlaps"). Screenshots examined for both.
- Memory: 12 start/leave cycles, 8 race restarts, 30 game minutes: levels off at 9.4 MB (menu) and about 40 MB (race).

## Major
### 1. A second open tab erases trophies and records
Steps: open the game in tab A and leave it on the home screen. In tab B win a trophy or set a record. Return to tab A and change anything (vehicle, day/night).
Expected: the trophy stays. Actual: tab A writes its old copy over ff2.save; trophies and best laps from B are gone. The hologram key survives, but its record does not.
Evidence: reproduced twice, once with a gold trophy and once with a 1:28.017 record; both became `{}`. store.py, last.py. Cause: store.js reads the save once, at page load, and writes the whole object every time.

## Minor
### 2. Space at the end of a race restarts it before the result can be read
Space is a brake key; the result opens 2.2 s after the flag with "Correr de novo" focused. Holding or pressing Space (or Enter) then starts a new race. Any trophy is already saved. 3 of 3 with Space. space.py, last.py.
### 3. Monaco: tyre stacks stand on the edge of the road
47 of 251 stacks reach the road edge or overlap it; at 2,111-2,126 m by up to 0.4 m (also about 855 m and 2,331-2,371 m). The autopilot, both vehicles, hits them every lap at about 2,102-2,125 m: thud and flying tyres. Other four tracks: 0 stacks. tyres.py, img/monaco_tyres.png, img/s_harbour.png.
### 4. Monaco: a rival can stay stopped for good beside a player standing across the road
Steps: race at Monaco, drive 3 s, turn the car 90 degrees and stay. Actual: one rival stops against the player and was still there when the test ended (103-144 s stopped); its 5 s anti-jam timer stays at 0. 4 of 4 runs (2 vehicles, 2 seeds). Not seen on the other tracks. across.py.
### 5. A damaged trophy value breaks the home screen
ff2.save with `"trophies":{"f1.monza.medio":"platina"}`: script error, only 2 of 5 track cards appear. Also with the value 1. A damaged best lap (1e99) shows "1.6666666666666665e+97:00,00". ex1.py.
### 6. Short computer windows: pedals cover the map panel
Below about 575 px of height (and above 520): at 960x540 "Acelera" covers "Ver curvas" by 66x24 px, at 1024x560 by 66x6. With the corner list open the speed panel also covers it at 800x600 (83x59) and 900x650 (33x11). last.py, img/v_*.png, img/l_800x600_names.png.
### 7. 568x320: the "Box chamado" panel covers the race position
134x36 px overlap. lay.log.
### 8. "Volta lancada" shows the shortcut L inside the pause box, but L does nothing there
The button works by click. Seen once by key press; the key handler accepts only P and Esc while the box is open. menu.py.
### 9. A network failure is reported as a 3D failure
If the track or vehicle file does not load, the text is "O 3D nao abriu neste navegador... usar outro navegador". Going back and retrying works. Seen with both files. misc.py.
### 10. Triangle budget exceeded on phone layout at Interlagos
SPEC: about 400,000 triangles and 150 draw calls. F1 at Interlagos: average 425,000, peak 540,844 (2,283 m), over budget in 32 of 45 samples; race at night in rain: average 448,000. Truck peak 475,000. Other tracks fit, apart from Spa F1 (417,667 peak). Draw calls average 79-114, with single peaks up to 296. Effect on frame rate not measurable here. perf.log.
### 11. Sliding a finger from the left arrow to the right keeps steering left
Phone layout; the finger must be lifted. Tested once with synthetic touch. misc.py.
### 12. If the browser drops the 3D context during play, there is no message
Tested once by forcing the loss: the game screen stays and nothing is said. misc.py.

## Notes, not bugs
- Hard level: in race_sim.mjs a simulated player averaging 72.5 s wins 0 of 12 at Interlagos (places 2 to 7); SPEC section 5 expected 99%. That player is a simple rail car, so this is a reason to tune with the owner, not proof.
- English corner names at Suzuka ("S Curves", "Hairpin", "Spoon Curve") and "Tunnel" at Monaco.
- docs/research holds real team and driver names; they are in the public repository, not on screen.

## Not covered
Real phones and Safari; real frame rate; how the sound is heard; 15 minutes in real time (long runs were stepped); whether the Monster Truck steering feels right; difficulty with a human; a comparison with version 1's site; full races through the real menus from start to finish; full Valendo races in rain for easy and hard; the unbuilt items.
