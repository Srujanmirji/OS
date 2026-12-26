# ADR 0026 — Three visitors share the auto

**Status:** Proposed on 2026-12-26. Step 1, a still picture, is done. Step 2, the ride with one person, is built on the owner's word of the same day. Passengers are not approved and not built. The owner's idea: one visitor drives and two sit behind. It would replace step 4 of [ADR 0024](0024-chaha-seat-and-auto.md), which plans a ride for one person and advises against sharing.

**Measured** means worked out from the real avatar, auto and collider files, outside the app. **Estimate** means a guess to test. Nobody has ridden in the app.

## The conflict

The [PRD](../01-PRD.md) lists open world, multiplayer and a mandatory backend as non-goals. [ADR 0020](0020-other-visitors.md) says visitors cannot affect each other.

- **Multiplayer: this breaks the rule.** One visitor would move two others. No wording avoids that.
- **Open world:** steering anywhere comes close to it. Driving on one fixed loop does not.
- **Backend:** still optional. Without the relay, the auto carries one person.

The owner must accept shared play as an exception, for the auto only, or say no.

## Recommended: a fixed loop

The driver has **Go** and **Stop**, and the auto follows the road by itself. That keeps it inside the plaza, off walls and safe for riders. Free steering needs reverse, crashes, jams and a relay that cannot tell a good move from a bad one. It would need its own yes.

| Loop (measured) | |
|---|---|
| Shape | Circle round the middle, 11 m radius, 69 m long |
| Closest thing | 0.36 m. A 10.5 m circle leaves only 4 cm, and an 11.5 m one hits |
| Direction | As built: anticlockwise on a map with north up, past the stall first. The front wheel of the model is turned a little to the left, and this circle turns left. The auto is open on both sides |
| From the stand | As built: 8.9 m, first left and then right round the inside of the post at (2.28, -12), with bends of about 3 m. At least 0.35 m to spare on the whole road |
| Going home | As built: none. Getting out cuts back to the stand. For passengers: no forward way back was found; the search was cut short. Backing in along the same 5.2 m works on paper |
| Speed | 3 m/s, about 23 s a lap (estimate) |

If the loop feels tight, reshape it by hand and check it again.

## Do three people fit?

| (metres, measured) | Has | Needs | Result |
|---|---|---|---|
| Back seat width | 1.14 pad, 1.16 between the sides | 2 × 0.60, elbows out | 4 cm too narrow. Arms closer to the body fix it |
| Back seat length | 0.87 to the partition | 0.70 | Fits |
| Back seat to its floor | 0.37 | 0.44 | Feet sink 7 cm. Raise the knees |
| Head room behind | roof 1.65 | head 1.62 to 1.65 | 0 to 3 cm. Lower him about 3 cm |
| Head room, driver | roof 1.60 to 1.62 | head 1.63, upright | **Goes through the roof** |
| Driver's hand to the grip | arm 0.50 | 0.60, upright | **Does not reach** |

One new pose can fix both: 5 cm forward on the seat and leaning 15°. That puts the grips at 0.45, his head 6 cm under the roof and his face 14 cm from the windscreen (measured).

So **two fit behind and one in front, but not with today's clips.** It needs a driver pose and a back-seat pose. ADR 0024 asked for a roof 1.68 m up; the auto as built is lower.

**Step 1 was done on 2026-12-26:** three still figures in the real auto, in a scratch picture outside the app. All three fit, both hands of the driver are on the grips, and nobody goes through the roof. The poses, in the auto's own metres:

| | Hips | Lean | Feet (ankles) | Room above the head |
|---|---|---|---|---|
| Driver | 0, 0.805, 0.18 | 14° forward, head level | ±0.15, 0.385, 0.45 | 9 cm, and 20 cm to the windscreen |
| Riders | ±0.285, 0.80, -0.78 | 4° and 7° back | 0.10 out from the hips, 0.44, about -0.35 | 7 to 8 cm |

The riders' elbows just touch, with hands on their thighs. From high at the side, the rolled-up blind hides the nearer rider's face. Getting in and out and the moving auto were not tried.

## The relay

**It must change and be deployed again.** Today it only passes on places.

- **The driver's own place is the auto's place.** His page sends the same message as when he walks, at most 8 a second. The auto needs no new position message.
- **Riders send no places.** Every page draws them in the auto.
- **Three new words** from the page: `drive`, `ride` and `out`. They are fixed words, like `ring`, so no text from a visitor is passed on.
- **One new message** to pages: `['auto', driver, left, right]`, the numbers of who sits where, or 0. It is sent on each change and to everyone who arrives.
- Each seat is kept with its visitor's connection, as his place is now, so nothing is stored.
- The version goes from 2 to 3. A page uses the new words only with a version 3 relay. An older page ignores the message: it sees the driver run round the loop on foot, the riders standing, and the auto parked.

**The relay checks** that the visitor stood within 4 m of the auto, that a driver's place is on the loop, the joining path or the stand, and that he moves no faster than 5 m/s with 1 m to spare. A place that fails is dropped.

**Delay.** Others see the auto 0.24 s late, about 0.7 m at 3 m/s. A network gap of 1 s hides 3 m of road. Riders' pages then ease along the loop instead of jumping, because the view sits in the auto.

## Who drives, and for how long

| When | What happens |
|---|---|
| Two press Drive at once | The relay handles one message at a time. The first drives. The other is told, and offered a back seat |
| All seats are taken | “The auto is full.” Once a seat has been held for 2 minutes, the next person who asks gets it |
| The driver gets out | The ride ends for all. Everyone stands beside the auto, and it fades back to its stand |
| His connection closes | The same |
| His connection goes silent | The auto slows and stops after 2 s. Riders can get out. After 20 s anyone may take the wheel |
| He stands idle for 20 s | The same: the wheel is free to take |
| He never gives it up | The same 2 minutes |

The relay checks these times only when somebody asks, so it needs no timer and still sleeps. A seat is therefore not a lock, and one idle tab cannot keep the auto. A rider may ask too. The new driver goes on from where the auto stopped. Nobody becomes the driver without pressing.

## Getting out safely

- **E**, **Escape** or **Get out** works at any moment, also while moving, and never waits for the driver or the relay.
- The view cuts to a spot on the open side, 1.1 m from the middle of the auto. His page tries four spots along the side. At least one is clear on the whole loop (measured), but not always the same one. If none is, he goes to the stand.
- Map travel, the tour, doors, a hidden tab and a 3D failure all get him out first.

## Keeping it off people

- It slows to 1.5 m/s within 3 m of someone on the road ahead, and waits up to 3 s. Then it goes on slowly and turns see-through where it would touch him. Visitors already pass through each other.
- While it moves it is not solid for people walking, so it cannot push or trap anyone. Parked, it is solid as now.
- A fake visitor can slow the auto but not stop it.

## The hostile visitor

He can send anything the relay accepts, so the worst he can do is drive badly on the loop for 2 minutes, or fill seats. One address may open 6 connections, enough for all three seats, so the 2-minute rule applies to every seat. At most one seat change every 2 s is heard from one person. He learns nothing about others, and cannot message them, name himself or move anyone off the loop.

## Everyone else

- **Reduced motion:** no ride, because the whole view turns. The parked auto says why. Others' rides are shown without swaying.
- **Screen readers:** each change is said once: “You are driving. Two people are behind you.” “The driver got out. You are standing in the plaza.” The buttons are real buttons, and nothing depends on seeing the auto.
- **Phones:** Go/Stop and Get out are at least 44 px. The page still scrolls. The view is wider than in the plaza (to settle by eye).
- **Chime** is hidden during the ride.

## Cost (all estimates)

- Arrival view: nothing more, so the phone limit of 54 draws holds.
- During a ride: 1 to 3 more draws for a moving shade and shadow. The figures of light already share three draws. The poses add about 256 KB of texture memory.
- Relay: a driver costs the same as someone walking, and riders cost less. The free plan still gives about 70 hours a day in total.
- Work: about three times the ride for one person.

## Tests

- **Node, relay:** two `drive` at once give one driver; a fourth person is refused until a seat is 2 minutes old; leaving, silence, 20 s and 2 minutes each free the seat; places off the road or too fast are dropped; version 2 pages keep working.
- **Node, loop:** the auto clears every collider, bench included, by 0.3 m, and an exit is clear at every point.
- **Playwright, three pages:** one drives, two ride, and all agree within 0.5 m. Close the driver's page and both riders stand on clear floor. Get out while moving. Reduced motion offers no ride.
- **By eye:** 10 seconds of a full auto on High and Low, seen from inside and from outside.

## Order

Each step has its own yes.

1. **A small first step, about the look only:** a scratch picture of three still figures in the auto, from the front and the open side. No site change and no relay. If it looks wrong, stop.
2. One person drives the loop alone. No relay change. **Built on 2026-12-26.** Getting in and out are cuts at the stand, Go and Stop are the only controls, others see him wait at the stand, and with reduced motion the auto stays parked. The model is one mesh, so its wheels do not spin. There is no engine sound, and it does not slow down for other visitors.
3. The relay's three words, with two people.
4. Three people, then the hostile and lost-connection tests, then the deploy.

Start after colour day is ready (mid-March 2027), as ADR 0024 says.

## What only the owner can decide

1. May the auto be an exception to “no multiplayer”?
2. Is Go and Stop on a fixed loop enough, or must the driver steer?
3. May a stranger's page move a visitor's view, if he can get out at any time?
4. May the relay be deployed again? That drops every connection for a few seconds.
