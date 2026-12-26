# ADR 0024 — Sit for a chaha, and ride in the auto

**Status:** Proposed on 2026-12-26. Steps 1 to 4 below are approved one at a time. The owner approved step 1 the same day, with its limit for phones. It is built, and the owner chose to keep the auto after seeing its pictures. The owner approved the word on the board, then asked for a realistic stall and auto and a tea seller ([ADR 0025](0025-street-things.md)), and approved steps 2 and 3, all on the same day. Those two are built; [TASKS](../../TASKS.md) has the checks. Step 4 is a plan only, and [ADR 0026](0026-shared-auto.md) proposes a shared ride in its place. Step 1 is Phase 2 of [ADR 0023](0023-hubballi-dharwad.md).

## Goal

A visitor walks up to the chaha stall, sits on the bench and drinks a glass of chaha. Later, if the owner still wants it, the visitor can also sit in the auto and go round the plaza.

## How sure the numbers are

- **Measured in the app:** the arrival-view costs, and the pictures of plain test boxes standing where the stall and auto would be.
- **Scratch simulation:** arm reach, wrist angles, bench positions and driving space. They used the real avatar file and the real colliders, outside the app.
- **Estimate:** everything marked so.

Sitting, sipping, riding and driving have never run in the app. No frame rate was measured.

## Order

Stop after each step and show the owner. Each step has its own yes.

1. **Stall and parked auto** (Phase 2 of ADR 0023, with the changes below).
2. **Sit and drink, alone.**
3. **Other visitors are seen sitting.** Page only, no relay deploy.
4. **The auto, for one person.** Only after Phase 4 of ADR 0023 is safe: colour day must be ready by mid-March 2027.

## Step 1 — What changes in Phase 2

- **Phones need a new limit.** ADR 0023 said the stall takes the patrol drone's place on phones. The drone is not in the phone's arrival view, so removing it saves nothing there: 50 draws and 102,197 triangles with it and without it (measured). Keep the drone. Allow Low at most **54 draws and 105,200 triangles** on arrival, for the stall, the auto and the later bench together. That is 4 draws and about 3,000 triangles more: a body and a clear layer (board or number plate, and ground shade) for each of the two (estimate). **This breaks ADR 0023's rule that Low stays at its baseline, so it needs the owner's yes.**
- **High needs the same 4 draws**, one more than ADR 0023 tries for: about 143 draws and 363,600 triangles on arrival (estimate), with the props kept out of the mirror.
- **The auto needs a better place.** At (−8.5, −17) the stall hides most of it on a computer, and a phone does not see it at all (test pictures). Before modelling it, try a few places and both angles, 35° and 175°, with test boxes. The owner's two unlabelled pictures show the final view. **Built at (4.8, 0, −14), turned −35°**, with its nose towards the plaza, on the other side of the path from the stall. Both are in view on arrival, and a phone shows part of each.
- **The auto is its own mesh and its own collider**, so it can be left out, or move later. Give it an open cabin, a front seat, a handlebar and a floor 0.28–0.30 m up. The underside of the roof must be at least 1.68 m up, or his head goes through it.
- **Leave clear floor in front of the counter** for the bench in step 2.
- **Keep the new props out of the wet mirror.** `WetStoneMirror` draws the whole scene and hides only the ground and the fine campus, so it must hide these too. Otherwise each prop costs one more draw on High.
- **A tap on the stall must not travel to a building.** `link.pick` tests only the four buildings and ignores what stands in front of them. Let the stall and auto boxes block the tap.

## Step 2 — Sit and drink, alone

**What the visitor does.** Near the open end of the bench a button says **Sit for a chaha** (E on a keyboard). He walks to the bench, sits facing the plaza, picks up a glass from a small table and sips every few seconds. The camera comes closer so the glass can be seen. **Get up**, E, Escape, a movement key or the touch pad stands him up again.

**Place** (scratch simulation, for the stall at (−5.5, −14))

| Thing | Position |
|---|---|
| Bench | 1.54 × 0.32 m, top at 0.46 m, centre (−5.53, −12.5), facing +z |
| Side table | 0.26 m square, 0.66 m high, centre (−5.53, −12.24) |
| First seat | (−5.0, −12.5) |
| Where he starts and ends | (−4.36, −12.5), beside the bench on the path side |
| Second seat, for step 3 | (−6.06, −12.5), entered from (−6.70, −12.5) |

- **Changed when built:** on the first bench, 1.2 m long, his hand went through the table as he sat down, even on the first seat. The bench is longer and the table stands between the seats. The table above holds the built numbers, and `scripts/check-chaha.mjs` tests both seats. The second seat plays `SitDown` and holds the glass in the left hand.
- Draw the bench once, long enough for **two** seats, one entered from each end. The body is 0.60 m wide, and the clips step in from the side, so a third seat could not be reached. Only the first seat works in this step.
- Bench and table join the stall's mesh, with one box collider: no extra draw. The bench can be seen on arrival, so its triangles count in the limit above.
- Offer the button only at the open end, where a straight walk is clear. Then no path planning is needed.

**Movement**
- The first seat plays `SitDownLeft` and the second `SitDown`, both backwards to stand up. If his own end is taken, he walks round the front to the free seat. `SeatedIdle` and `StandUp` hold the hands at a keyboard, and the wrist would jump about 0.4 m.
- One new arm pose, `holdGlass`, in `animator.ts`. It shares the arm maths of the door grip and also turns the wrist. The glass follows a timeline and the hand follows the glass. The thumb must join the animator's list of joints it resets each frame, or its turn piles up.
- Positions and timing go in `src/universe/chaha.ts`, with no React and no Three.js, so Node can test them.
- The camera eases from 4.9 to 2.6 m, or 7.1 to 3.4 m on tall screens. These are starting values, to settle by eye.
- If picking up the glass looks wrong in the app, drop the table and let him sit with the glass already in his hand.

**One rule for being busy**, used by the seat now and the auto later:
- Starting it clears his speed and running effort. The door passage does not do this today, so he could sit with the running camera.
- A movement key still held from walking there is ignored until it is pressed again, or he would stand straight up.
- Pressing the button moves focus to the movement area, or E and W would do nothing afterwards.
- Taps on buildings are ignored.
- **Escape ends the sit or ride first** and does not leave the plaza.
- Map travel, the tour and a 3D failure all clear it.
- If several things are in range, the door wins, then the bench, then the auto.

**Reduced motion:** he is simply seated with the glass in his hand. No walk, no sipping and no camera glide.
**Screen reader:** “Seated at the chaha stall with a glass of chaha. Press E to get up.” and “You are standing by the chaha stall.”
**Cost:** one draw for the glass, only when he is near and with the glass hidden in the mirror pass too (estimate). None on arrival.
**Other visitors** still see him standing beside the bench. Sending the seat's place now would show a standing figure through the bench.

**Passes when**
- Node: his place and heading never jump, he ends exactly beside the bench, he never enters the bench or the stall, the wrist stays under 1.2 m/s, and the glass stays 4 cm from his face.
- After letting go, every arm joint is back in the clip's pose. The door grip gives the same result as before.
- Playwright: sit, then get up by E, button, W, touch pad and Escape, and the plaza is still open. With W held while pressing E, he stays seated. Map travel, tour, quality change and reduced motion all work from the seat.
- On a 390 × 844 screen the button is at least 44 px, and the page still scrolls.
- The owner has seen about 10 seconds of it moving, on High and Low.

**Most likely to look wrong:** he is completely still between sips, his thumb sinks into the glass, and the wrist bends 58° at the mouth.

## Step 3 — Other visitors are seen sitting

- While seated, the page sends the seat's own place and heading. The relay already accepts them, so **the relay does not change**.
- Other pages see that someone is on a seat, within 6 cm and facing its way, and draw the figure of light seated. Bake one more pose from the **end of `SitDownLeft`**, lowered by the seat height. The baker wraps the time, so ask for 0.999, not 1.
- While he is sitting down, send his moving place, or others see a 0.64 m slide.
- Open the second seat, entered from the other end. The table is on the wrong side for it, so that visitor sits with the glass already in hand.
- **Nobody is ever refused a seat.** Prefer the free one and let two figures overlap if both are taken. A lock would let one idle tab close the bench, and ADR 0020 says visitors cannot affect each other.
- The figures of light get no glass and no sip at first.
- Cost: no extra draw, and about 128 KB more texture memory (estimate).

**Passes when** a second page sees the first visitor seated, also when it joins later; a visitor walking past or facing away is never shown seated; and colours and chimes work as before.

## Step 4 — The auto, for one person

**Built on 2026-12-26**, earlier than planned and on the owner's word: a ride round, on a fixed road, with Go and Stop. He gets in and out by a cut, always at the stand. The road and the measurements are in [ADR 0026](0026-shared-auto.md).

Two ways to do it. The owner chooses when this step comes.

| | **A ride round** | **Drive it** |
|---|---|---|
| What happens | He sits in and the auto drives one lap back to its stand | He steers with the same keys or pad |
| Known so far | A legal lap of about 95 m, about 19 s at 5 m/s. A sketch from a coarse search | Laps and 3 hours of random driving without getting stuck, but without the bench |
| Work | Small: a fixed path, no steering, reversing or jams | Bigger: steering, reverse, collisions, exit spots, two invisible limits |
| Fits the PRD | Yes, it is a short scene | Close to “Open world”, which the PRD lists as a non-goal |

**Recommended: build the ride first.** It is not free roaming. If the owner wants to steer after trying it, driving gets its own yes.

For both:
- These results hold only for an auto at (−8.5, −17), turned 175°, with this stall and bench. If step 1 moves any of them, run them again. **Step 1 did move the auto, to (4.8, −14) turned −35°, so the ride and the driving results above no longer count.** Work the lap out again before step 4.
- E or Escape gets him out at any time. On the ride, the view cuts back to the stand, so nobody is trapped.
- Not offered with reduced motion, because the whole view turns with the auto.
- Other visitors see him waiting at the stand. His page stops sending his place, and Chime is hidden until he gets out.
- Map travel and doors return the auto to its stand.
- He may sit with `SeatedIdle` here, because the handlebar is where the keyboard was.
- Only while it moves, the auto needs a live shadow, which means putting it on the moving-shadow layer. This is an exception to rule 4 of ADR 0023.
- A soft engine sound only while it moves would change ADR 0023's “no engine sound”. Ask then.
- Driving also needs a 2.6 m limit round each door, and one round the bench's side spot, so the auto is never left where he stands up.

## Not recommended

- **One auto shared live, with other people driving or riding along.** The PRD lists multiplayer as a non-goal. It also needs a relay deploy, rules for who may drive, and a guard against one person keeping the auto. At 6 m/s, a network gap of 0.5–1 s makes it jump 3–5 m. The owner asked about it and can overrule this, with its own ADR.
- **People made up to fill the plaza.** Everyone seen there is a real visitor today, and that should stay true.
- A third seat, seat locks, and a glass for the figures of light in the first version.

## What only the owner can settle

1. **Before step 1:** may phones go up to 54 draws and 105,200 triangles?
2. **During step 1:** is **ಚಹಾ** right for the board?
3. **During step 1:** does the owner recognise the auto from two unlabelled pictures? If not, the auto and all of step 4 are dropped.
4. **Before step 2:** is a waiting glass on a small table fine? The glass shape and tea colour are guesses, so a photo of a real glass would help.
5. **Before step 4:** a ride round, driving, or neither.
