# ADR 0003 — Greybox movement and camera

**Status:** Accepted for Phase 2

Use a 60 Hz Rapier position-based kinematic capsule with move-and-slide and ground snap. A fixed-step callback reads explicit keyboard or pointer input. Actual displacement drives the procedural placeholder gait. React owns studio loading and focus, and the render loop updates the avatar and camera directly. The follow camera sphere-casts around solid walls and furniture, pulls in immediately when obstructed, and eases back out.

The room manifest in `src/world/room.ts` defines its eight named anchors in metres, Y-up. Visible props and collision volumes have independent entries. An invisible front boundary keeps the player in the room while permitting an unobstructed camera view from the open side. No external models or likeness assets are used. The runtime objects establish the anchor names and transforms for Phase 3. GLB export and final animation remain Phase 5 work.

Production tests cover entry, explicit control, Escape, touch control, and WebGL failure in Chrome. Ten fixed-step simulation trials use the same capsule controller and room collider dimensions. The browser smoke suite uses software WebGL, so it does not establish a physical device frame-rate budget.
