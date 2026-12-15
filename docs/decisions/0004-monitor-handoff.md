# ADR 0004 — PC interaction and monitor handoff

**Status:** Accepted for Phase 3

A shared sequence carries the world from exploration through alignment, sitting, power-on, monitor approach, guest desktop, and exit. Each occurrence has a token that invalidates callbacks from cancelled sequences. Camera blends and procedural joint motion advance from frame progress. A separate watchdog handles hangs.

The computer uses a horizontal range of 1.5 m with a 1.7 m exit threshold and an eye-level Rapier visibility query. The DOM control, keyboard shortcut, and scene click share one request. A capsule cast validates each leg of the path to either side of the seat. The capsule stays parked at a clear exit point as the placeholder rig sits. This permits an immediate safe cancellation without moving the collider through the chair. On normal exit, the camera pulls back and the avatar stands at the parked point before control is restored.

The monitor uses a local canvas texture for the simulated start screen. Its camera framing accounts for the viewport aspect before the React DOM guest panel fades in. The panel links to the live portfolio routes and puts focus on its exit action. The world frame loop pauses while the desktop covers it. Reduced motion cuts the choreography after validating the same seat path. Window management and production avatar animation belong to later phases.
