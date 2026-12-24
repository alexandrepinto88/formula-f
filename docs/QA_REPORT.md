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

## Round 4 (24 December 2026, about 18 minutes)

Same method as round 3.

**Result: no blocker, no major. Both majors are fixed. Of the 11 minors, 9 are fixed and 2 partly. 3 new minors, 2 of them caused by the fixes.**

### Correction to round 3
The author is right that the Interlagos cases (27 to 50 s) were not stuck vehicles. I ran the old copy again with the pit state logged:
- 4 of 6 (3,856 m) were pit stops of about 31 s. My test had placed the vehicle 24 m before the pit entry.
- The F1 at 4,035 m does not come back once the previous case's pit-exit state is cleared, so it was left over from the case before it.
- The truck at 448 m was moving at about 5 m/s along the inside of the pit wall, where my test had put it. It does the same in the new copy.

Major 1 itself was real: the Monza stop was traced in a normal race, not in the pit. Also, the Monaco posts in major 2 stand behind the rail or the pit wall, so those cases could not happen on the road.

### Re-test

| Item | Verdict | Evidence |
|---|---|---|
| Major 1, help stuck at the barrier | Fixed | Reported seed: 1st in 336 s, longest stop 1.1 s (was 62 s). 20 throttle-only races: longest stop 1.4 s. 2,808 placements at rails on 5 tracks: 1.5 s outside the pit |
| Major 2, stuck to a post | Fixed from the road | Reported race: 2nd, laps 150.4 and 147.4 s (was 10th, 174.0 s). Straight steering at Monza: over 30 s in 6 of 96, both vehicles (was 26 and 24), all behind the row of posts at 3,575 m, away from the road. Nose-on, it still stops, as intended |
| Minor 1, both pedals with help | Fixed | 20 runs: never still for more than 0.2 s, no message |
| Minor 2, reverse with help | Fixed | 20 runs of 111 s: on the road, except one of 1 s and 3 m at Spa (truck, rain) |
| Minor 3, bodies sinking | Partly | Leaning on a rival: 0.04 m at most, 5 set-ups. Rival trucks at Monza: 1.3 s (was 12.5 s). With 21 rival trucks at Monaco nothing changed: 1.75 m deep, 5.4 s over 0.5 m, 12 m from the player at the nearest |
| Minor 4, import message | Fixed | Names number and colour; "already here" only when nothing changed |
| Minor 5, "Nova melhor volta" | Fixed | Record 98.0 imported: 3 slower laps gave the hologram message, 96.52 gave "Nova melhor volta" |
| Minor 6, trophies box | Fixed | Tab stays inside; "Fechar" in view at 5 phone sizes; back closes it |
| Minor 7, text around the code | Fixed | Quotes, "Código:", chat line, text after, digits before |
| Minor 8, confirmation off screen | Fixed | In view at 5 sizes |
| Minor 9, start lights covered | Fixed | Lights on top at 320x480 and 480x320. img/A.png, img/C.png |
| Minor 10, automatic quality | Partly, by the author's choice | Starts at 40 ms a frame, not at 33.4. Skips the empty step. Still only goes down and still draws every rival |
| Minor 11, truck on the podium | Fixed | No truck upright; in full view sideways, also after rotating. img/A.png, img/B.png |

### New, all minor
**N1. The help now jumps the car back to the road more often, sometimes onto a rival.** Caused by the fix for major 1.
- **Steps:** `?pista=interlagos&veiculo=f1&clima=chuva&modo=corrida&nivel=facil&ajuda&sorte=13&teste`, throttle only, 30 steps a second.
- **Evidence:** 35 jumps in the 20 throttle-only races, against 10 in round 3. All but 2 are F1 races. At Interlagos and Suzuka the F1 went from 0 to 3 to 6 a race. The car was usually still moving at 1 to 2 m/s, 13 to 38 m off the road. In 4 of 30 jumps it landed 1.6 to 1.9 m inside a rival (the car is 2 m wide). They part in about 0.1 s; Spa in rain had 0.5 s, as in round 3.
- **Cause:** race.js:52 counts the player's pedal and any speed under 2.5 m/s, so the slow turn on the grass counts too. `put()` does not check who is there.

**N2. At Monza an F1 can sink into the start-line post on the pit side.** Caused by the fix for major 2.
- **Steps:** drive off to the right just before the line at 54 km/h and about 23 degrees, throttle held, brushing the post 10.4 m from the centre.
- **Evidence:** 1.3 m deep for 1.3 s, then it comes out ahead. The old copy stopped in front of the post. 2 of 144 F1 placements at Monza, 0 in 536 others. img/inpost.png.
- **Likely cause:** the sideways push in world.js is now limited per step, and the pit wall 1.1 m further out pushes the car back.

**N3. A tap outside the trophies box also presses what is under it.** Not checked in round 3; the handler is older than the fixes.
- **Steps:** 844x390, touch, open "Troféus e backup", tap beside the box over a track card.
- **Evidence:** the box closes and that track's setup opens. 2 of 2 sizes (also 932x430).
- **Likely cause:** the box closes on pointerdown, and the click then lands on the card.

### Regression checks

| Area | Result |
|---|---|
| Vehicles into posts at speed, Monza (15 to 80 m/s, both vehicles, 60 and 20 steps a second, with and without help) | No launch, no invalid number, nobody through the rail. Turned 1.6 rad at most. One exception: N2 |
| Throttle-only child, all tracks, both vehicles, dry and rain | 20 of 20 finished, 18 won. Spa and Monaco: longest stop 1.4 s |
| "Preso?" hint | Appears after about 3.5 s against a rail in race and practice, and at 4 phone sizes with "Pista" reachable; R works. Never on the grid or in the pause box. The code cannot count time during a pit stop. It also appears when both pedals are held on the open road without help |
| Back and forward around the trophies box | Correct: back, forward, Fechar, Esc, click outside, 6 openings in a row, reload while open |
| 30 "Valendo" races | Positions, laps and trophy slots right |
| Trophies through the real menus | Bronze, gold, bronze: gold kept, `f1.*` keys unchanged |
| Podium, both vehicles, upright, sideways and rotated | Right, 5 set-ups |
| Autopilot flying lap, Interlagos | 86.967 s, equal to version 1 |

### Contact cases that were not valid last time
96 runs: Monza and Monaco, both vehicles, 3 speeds, 2 offsets, from a distance and point blank.
- **Head-on:** they separate every time. No launch. Turned 1.3 rad at most, at Monaco. Deepest overlap 1.8 m, for at most 0.1 s; over 0.5 m only point blank.
- **Hit from behind while stopped:** the rival usually goes round. If it cannot, it pushes the player forward, up to 39 m/s when hit at 80 m/s from close by. No spin at Monza; up to 0.8 rad at Monaco. A rival that stops behind waits up to 5 s and then passes through, as designed. Deepest overlap 1.9 m for 0.15 s (truck, Monaco).

### Not covered
Real phones, sound and feel, as before. Posts at full speed with the wide test only at Monza (a shorter one ran on all five tracks). Barriers at speed without the help: that code did not change. Memory and the 40-set matrix were not repeated.

### After round 4 (fixes by the author, checked with the agent's scripts, not by the agent)
- N1: only a stopped (or turned round) car counts in full towards the rescue, the slow turn on the grass a quarter; it is put down behind any rival standing there. 20 throttle-only races again: 10 rescues (35 before), longest stop 1.5 s.
- N2: a post ahead with more than 0.7 m of overlap stops the car again: 0 of 680 placements inside a post.
- N3: the box closes on the click, so the tap no longer reaches the card under it.
- The "Preso?" hint no longer shows with both pedals held.

## Round 5 (evening of 24 December 2026, after the freeze): everything, by three reviewers and the author

The owner asked for a long QA of the finished game: fix what is wrong, change no feature. Three independent agents (engine and rules by code and in Node; screens, storage, phones and sound; playing) and the author (Safari's engine, a photo tour of the five tracks by day, night and rain, and from above). **No blocker. 13 majors, about 30 minors, all fixed** except those listed under "left". What was wrong, where, and how it was fixed is in `docs/V2_FIXES_FOR_V3.md`, one line each; the short version:

| Area | Majors |
|---|---|
| Tracks | Spa had half its real relief; a tyre wall stood across Spa's pit entry; the pits took in cars that had not asked at Suzuka and Monaco |
| Driving | Driving along a tyre wall glued the car; a rail cost twice the speed on a 120 Hz screen |
| Rivals and autopilot | Easy and medium rivals braked on corner exits where a good driver is flat out (116 places); the truck's autopilot drove beside the road in the rain |
| Picture | At Monaco a dark square travelled with the car (shadows of buildings); the TV camera lost the car up to 10% of the time |
| Phones and Safari | A tap beside the pause box pressed the button under it; Safari could start silent and stay silent; the error page was empty; a zoom made on a menu hid the pedals |

Safari's engine (WebKitGTK 2.52 on Linux) ran the game for the first time: menus, races on all five tracks, podium, table, phone sizes. No script error.

## Round 6 (same evening): the same three re-test a new frozen copy

- **Engine and rules:** 14 of 14 findings fixed; no mistake introduced by the fixes; two races of 99 laps to the end without a wrong lap, place or gap; Spa checked at its real height, nothing floating or buried that can be seen.
- **Playing:** 9 of 9 fixed. Two new majors came from the fixes and were fixed after the round: the truck with steering help crawled behind Monaco's pit wall in the rain (`lost` in `race.js`; now 237 to 271 s a race instead of 360 to 415), and the autopilot had become worse on easy (catch-up 1.2; F1 now 3rd to 9th on average, 6th to 8th before).
- **Screens, phones, sound, loading:** 15 of 18 fixed at the re-test, no blocker or major; the double tap on the podium's buttons, the message without JavaScript and two trifles were fixed after it. 1,230 random real taps, one in five of them double: no error. 47 random starts and returns with slow and failing files: the last action always won.
- **Difficulty:** rivals' lap times within 3% of the approved ones on every track, exactly the same at Interlagos.
- 40 races of the smoke test (every track, vehicle, light and weather), lap proof 86.967 and layout check: right on the published version.

**Left on purpose:** cutting Monza's Roggia and Monaco's Nouvelle Chicane over the grass gains 1.0 to 1.4 s a lap; ragged kerb stripes between the two streets of Monaco's hairpin; TV at Monaco loses the truck for 0.9 s at Sainte Devote; the box panel covers corner names on upright tablets with the list open; estimated times for cars still racing at the flag.

**Never covered:** real phones, how it sounds, how it feels.
