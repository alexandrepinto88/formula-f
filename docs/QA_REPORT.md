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

# Round 2 (/tmp/qa2-game, 2026-12-23, about 27 minutes)
Scripts, logs and images: /tmp/qa/r2. Result: 1 new major (a regression), 1 major missed in round 1, 3 new minor.

## Retest of the 12 bugs
1. Second tab erases trophies and records: **fixed**. Trophy and record both survive (store.log, last.py). The hologram does not: see N3.
2. Space restarts the race: **fixed**. Space, Enter and arrows leave the result open (space.log, and in the real-time race). Reaching the button with Tab and pressing Enter restarts; tapping both buttons works (res.py).
3. Monaco tyres: **partly**. No stack is on the road: smallest gap to the road edge 0.15 m, was -0.47 m. The autopilot still knocks tyres every lap at about 2,106-2,131 m, both vehicles, because it cuts the chicane itself (F1 centre 4.3 m from the centre line, road half-width 4.5 m). hit.py. Other tracks: 0 stacks on the road.
4. Rival stopped for good: **fixed**. Longest total stop of one rival 11 s in 240 s (was 103-144 s), same 4 Monaco runs. across.log.
5. Damaged save: **fixed**. All 8 damaged saves show 5 cards and no error.
6. Panels in short or small computer windows: **fixed** at all 8 sizes of the original test. But the change caused N1.
7. 568x320 Box panel over position: **fixed**. See N4.
8. L in the pause box: **fixed**, 2 of 2. In a race it does nothing, as intended.
9. Network failure message: **fixed** for track and vehicle files.
10. Triangles at Interlagos, phone layout: **partly**. F1 average 425,000 to 406,000, peak 540,844 to 515,860, over budget in 23 of 45 samples (was 32); night rain race average 426,000. Truck average 335,000, peak 450,000.
11. Finger sliding between arrows: **fixed**. The change caused N5.
12. Lost 3D context: **fixed**. Message, "Voltar", and a new game works, 4 of 4, practice and race. A normal exit does not show the message.

## New bugs
### N1. MAJOR, regression: small upright phones lose the Pausa button and get overlapping panels
The compact sideways layout now also applies to upright screens up to 600 px high. At 375x553, 360x560, 320x568 and 412x600 "Pausa" is off the left edge and scrolling the bar cannot reach it (375x553: x from -191 to -153 in practice, -75 to -37 in a race). The speed panel overlaps the arrows and the brake/gas buttons by about 60x50 and 68x50 px. The same sizes were right in the first version. A 375x667 or 360x640 phone gets such a height when the browser shows its bars. narrow.py, img/narrow_new.png against img/narrow_old.png.
### N2. MAJOR, already there in round 1 and missed: Pausa unreachable on small phones held sideways, in practice
667x375: "Pausa" ends at x = 1. Off the left edge from 621 to about 700 px wide, and up to about 740 px with the autopilot on (the TV button is added). In a race it fits. Same in both versions. Cause: the bar is centred and overflows to the left, where it cannot scroll. The project's check_layout.py skips off-screen "nav buttons", so it does not report this. wid.py.
### N3. Minor: a second tab can replace the hologram with a slower lap
Tab A in practice, no hologram yet. Tab B sets 1:26.367. Tab A then laps 1:35.1. Record stays 86.367, stored hologram becomes 95.1. 2 of 2. new.py.
### N4. Minor: the Box panel keeps its race offset in later practice
568x320: practice (panel at y 44), then race, then practice: panel at y 88, 44 px too low, until reload. The style marginTop is never cleared. new.py, m.py; 2 of 2.
### N5. Minor, regression: two fingers on the steering arrows
Left finger down, right finger down too, left finger moves 3 px: the right arrow is cancelled and the car steers left (before: straight). When the left finger then lifts, the car goes straight although the right finger is still down, until that finger moves. First part with real touch input 2 of 2; the lift with simulated pointer events 2 of 2. thumb.py, thumb2.py.

## New coverage
- One whole race through the real menus in real time (Monaco, F1, easy, 3 rivals, 1 lap), driven by keyboard events: lights, flag and result correct, no console error. About 7 minutes of wall time for 97 s of race, since software 3D is slow.
- 12 full "Valendo" races in the rain: Interlagos, Monaco, Spa x both vehicles x easy and hard. All finished; tables, times and trophy slots right. rain.log.
- Layout sweep: 22 widths x 18 heights, practice and race, touch and mouse. Outside the N1 and N2 cases only one more overlap: 320 px wide and up to 600 high, corner list over the race position (34x50 px).
- Storage blocked and full: playable. Records and holograms separate.

## Not covered
Real phones and Safari; real frame rate; sound; steering feel; a real-time truck race through the menus; comparison with version 1.
- Memory: 12 start/leave cycles, 8 restarts, 10 game minutes: levels off as in round 1 (9.5 MB menu, about 40 MB race).
- Random input: 7 runs of 5 game minutes at Monaco: no exception.

## Round 3 (24 December 2026, about 40 minutes): wave 4

Chrome headless with software 3D, 2 CPU cores, stepped without drawing. 

**Result: no blocker, 2 major, 11 minor.** The contact code holds up: no lock-ups, launches or invalid numbers. Trophies, backup and podium are sound. Both majors are vehicles that get stuck.

### Covered

| Area | What was run | Result |
|---|---|---|
| Contact, one rival | 2,160 placements: 6 track/vehicle/weather sets, 3 speeds, rival stopped or at 60%, 4 angles, 3 offsets, 3 steering inputs, at 60 and 20 steps a second (contact.py). The "stopped" rival was held in place by the test, which is harsher than the game | No invalid number, no launch. Longest overlap over 0.3 m: 3.0 s, against a held rival |
| Contact, named cases | 19 cases x 4 sets: rear, t-bone, sandwiches, wall, pile of three, reverse, "Pista" on top of a rival (contact2.py). Head-on and "rammed from behind" are not valid: the test's own teleport tripped the short-cut rule | All separate, except minor 3 |
| Child, help on, easy, "Valendo" grid (22 F1, 10 trucks) | 100 runs: 5 tracks x 2 vehicles x dry/rain x 5 pedal habits (child.py) | Throttle only: 20 of 20 races finished. Major 1, minors 1 and 2 |
| Child, no help | 51 runs: Interlagos and Monza complete, Spa F1, one Spa truck run | No jam. Rivals got past a player who never left the grid |
| 22 trucks at Monaco, rain, custom | 1 race | Finished, no rival stopped |
| Podium | 12 set-ups: places 1, 2, 3, 4, 22; 1, 2, 5, 21 rivals; day/night/rain; images of 11 examined, 320x480 to 1280x800; reduced motion | Right people, numbers, colours, titles. Closes by itself |
| Podium, hostile | 21 other keys, Space/Enter/Esc, tab switch, rotation, browser back, pause between flag and podium, reload, 12 openings | Clean. Memory 16.1 to 16.7 MB, geometries stay at 167 |
| Trophies, real menus | 6 full races: silver then bronze; bronze, gold, bronze; one gold | Right slot, the better trophy kept, `f1.*` unchanged |
| Backup code | 20,000 round trips; 4,059 single mistakes and cuts; 27 altered texts; 10 MB inputs | 0 round-trip failures, 0 mistakes accepted, under 50 ms each |
| Backup screen | Worse, better, same, broken lines, HTML, 2 MB, blocked and full storage, two tabs, menus after import, 13 sizes | Correct except minors 4 to 7 |
| Start horn | Sounds requested, by code | 5 short at 392 Hz, one long at 784 Hz, none when muted. Not heard |
| Automatic quality | Forced slow frames | Steps 1 to 5, no error. Minor 10 |
| Regression: 40 track/vehicle/light/weather sets, 2 laps each | matrix.py | No error or stuck car. Only excursion: F1 at Monaco in rain, 0.79 m, as in round 1 |
| Regression: 30 "Valendo" races | race.py | All finished; positions, times and trophy slots right |
| Regression: random input | 20 races x 3 game minutes | No exception or invalid number |
| Regression: lap time, layout, memory | Project checks, mem.py | 86.967 s, equal to version 1; "no overlaps"; 9.5 MB menu, about 40 MB race |

### Major (both fixed, see "After round 3")

### 1. Steering help: the vehicle can stay stopped at the barrier for up to a minute with the throttle held
SPEC section 2: it must come back "by itself".
- **Steps:** `?pista=monza&veiculo=truck&clima=chuva&modo=corrida&nivel=facil&ajuda&sorte=8&teste`, hold only the throttle, 30 steps a second. On lap 2, about 947 m, it stops against the rail.
- **Evidence:** stopped 62 s in 2nd place, finished 10th. A traced repeat stopped at the same spot, and a third run again ended 10th. 1 of 20 throttle-only races. Placed by hand at a rail (helpwall.py): 27 to 50 s in 6 of 576 cases at Interlagos, both vehicles, at 448, 3,856 and 4,035 m; none over 10 s on the other tracks. img/stuck.png.
- **Cause (traced):** after the bounce the speed is a tiny negative number (-6e-22). physics.js:76 uses its sign, so the rail treats the car as reversing into it and turns the nose back along the rail, while the help (physics.js:40) turns it to the road. They balance, and the help cuts the throttle while the angle is over 0.5 rad. The rescue in race.js:52 never starts because it reads that cut throttle.
- **Suggestion:** treat speeds under about 0.05 m/s as zero there, and give the rescue the player's real pedal.

### 2. Without help, a vehicle that brushes a post sticks to it
Borderline major. Already in the code of rounds 1 and 2, and missed.
- **Steps:** Monza, touch a post with the side of the vehicle (3,575 m, 1.4 m from the road edge) and hold the throttle.
- **Evidence:** in the regression race (Monza, truck, medium, seed 8) the scripted driver sat at 0.2 m/s for 24 s and fell from 2nd to 10th; repeated once, same result. Placed by hand with straight steering: over 30 s in 26 of 96 cases (truck) and 24 of 96 (F1) at Monza, 3 and 2 of 16 at Monaco. With the help on: never over 5 s. Reverse or "Pista" should free it (not timed).
- **Cause:** world.js:147 multiplies speed by 0.9 on every step while touching, which beats the engine and also depends on the frame rate.

### Minor
1. **Both pedals held, help on:** the car does not move and "De volta para a pista!" repeats every 1.4 s although it is on the road. 20 of 20 runs, and again with real key presses. race.js:52 does not check the brake.
2. **Brake held, help on:** the vehicle reverses in a straight line off the road, up to 42 m (Monza), and stays there while the pedal is down. All runs except Monaco, where the rails stop it. physics.js steers straight in reverse.
3. **Leaning on a rival at the edge of the road:** bodies sink into each other, F1 up to 0.8 m for 0.8 s, trucks up to 1.4 m for 2.5 s. Traced for the F1: touch() gives the rival half of the push, then step() moves it back because its side limit is 0.15 m tighter. rivals.js. Rival trucks also overlap each other at times: one pair by 0.9 m for 12.5 s at Monza.
4. **Import message is wrong when only number and colour change:** "Tudo o que estava no código já estava aqui", yet number 11 became 55 and the colour changed. An old code also overwrites both. 2 of 2. trophies.js:32.
5. **After importing a record, slower laps say "Nova melhor volta":** record 1:20,12 imported, laps of 1:47,7, 1:36,8 and 1:36,6 each gave the message. The record itself is kept. Tested once, three laps. practice.js:34.
6. **Trophies dialog, keyboard and screen reader:** Tab goes to the buttons behind it. On phones the only "Fechar" is below the fold (793 to 1,051 px of content), and it takes the focus unseen. The browser's back button leaves the site instead of closing the dialog.
7. **Codes with anything around them are refused:** quotes, "Código: ", a chat name and time, a final full stop, or invisible characters. The advice "copie de novo, inteiro" does not help there. Broken lines and capitals work.
8. **Copy confirmation off screen** at 667x375 and 844x390, when "Copiar código" is in the middle of the screen: the message is below the fold.
9. **Very small phones, help on:** at 320x480 the tip covers the start lights; at 480x320 the speed panel does. img/L.png.
10. **Automatic quality:** starts only below about 22 frames a second (SPEC: 30 at worst), never goes back up, and does not reduce the number of rivals drawn, only their detail. On a normal-density screen step 3 changes nothing.
11. **Podium, upright phone, truck:** the truck is parked behind the board and shows as a black shape. img/M3.png.

### Notes, not bugs
- Without help, a child who only holds the throttle ends at a barrier and stays there (over 80 s in the runs), with no hint to use "Pista".
- Podium keys are ignored for the first second, on purpose.
- With the help on and throttle only, easy "Valendo" was won in 16 of 20 races.

### Not covered
Real phones and Safari; real frame rate; how anything sounds; steering feel and difficulty with a person; no-help child runs at Suzuka, Monaco and most of Spa; head-on contact and being hit from behind while stopped; the effect of kerbs on speed measured by itself (only the lap time, unchanged); real multi-touch on the two big pedals; 15 minutes in real time (40 game minutes were stepped); the full layout sweep of round 2.

### After round 3 (fixes by the author)
- Major 1: a speed of practically zero is zero at the rail, and the rescue reads the player's own pedal. Same runs again: never still for more than 1.4 s in 8 throttle-only races on four tracks; the reported seed runs through. The 27 to 50 s cases at Interlagos were pit stops: the test had placed the car at the pit entry.
- Major 2: a glancing touch pushes the car aside and turns its nose away, and slows it to a crawl at most (frame-rate independent). The place at Monza is a row of posts 1.5 m apart (the old banking bridge). From the road side it no longer holds anyone.
- Minor 1, 2: both pedals means slow, never still; backwards the help keeps the car on the road (0 s off it on four tracks).
- Minor 3: same side limits in both places: leaning on a rival at the road's edge, overlap 0.00 m. Rivals that cannot part sideways now let the one behind drop back: longest overlap above 0.6 m went from 12.5 s to 1.6 s.
- Minor 4 to 8: message names what came in; "Nova melhor volta" only for a new best; the box traps focus, "Fechar" stays at the top, the browser's back button closes it; codes are found inside other text; the confirmation scrolls into view.
- Minor 9: on those sizes the tip is hidden while racing with the help.
- Minor 10: starts below 27 frames a second (30 would catch phones that save battery at a steady 30), skips steps that change nothing. Still goes only down, and simplifies rivals instead of hiding them.
- Minor 11: no truck on the upright podium.
- The note: holding the throttle against a barrier for 3.5 s now shows a hint to use "Pista".
