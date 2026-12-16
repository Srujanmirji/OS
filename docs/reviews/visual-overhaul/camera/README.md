# Phase 9 window-side camera clearance

The production preview reproduced the problem on Low graphics in hardware-accelerated Chrome at 1280 × 820. From spawn, move right into the window-side boundary, advance along the window, then orbit. Four of the eight sampled headings became almost entirely obscured by dark foreground surfaces. The bookshelf briefly occluded part of the avatar from another angle.

The follow camera now keeps its desired position inward of the window before running the existing Rapier sphere cast. The cast still handles scene obstacles. On replay, all eight sampled headings retained a usable view of the studio. The camera pulls closer at the wall, and the bookshelf can still partially occlude the avatar at shallow angles.

[Window orbit before](window-before.jpg) · [Window orbit after](window-after.jpg) · [Monitor transition](monitor-transition.jpg)

An independent approach from spawn reached the desk and passed E activation, seating, PC startup, animated monitor handoff, desktop focus, and Exit to studio with movement focus restored. The walkthrough recorded zero page errors. This check covered the window-side keyboard and mouse orbit on Chrome. It did not measure native Safari or touch orbit behavior.

All 35 Playwright tests passed against the corrected production build in hardware-accelerated Chrome, including the 20 reduced-motion cycles, touch movement, and both pointer and keyboard PC activation. TypeScript, scoped lint, kit validation, and the production build passed.

## Native macOS Safari retest

The local production preview identified the pushed revision `67d4215`. In native Safari, keyboard movement reached the window wall and three successive mouse drags showed the avatar and studio from the tight window-side angles. The view stayed usable at the observed positions. The bookshelf partly covered the avatar at one shallow angle.

After reloading and approaching from spawn, E started the PC sequence and the guest desktop focused Exit to studio. Clicking it restored the focused movement area, active movement controls, and the PC reach indicator. The physical iPhone camera orbit remains open.

## Compact touch orbit regression

Playwright exercises the window-side path at a 375 × 810 CSS-pixel viewport on Low graphics. It uses Chromium touch input to move right into the boundary, walk along the window, and drag through eight headings. Each screenshot must retain at least 2.5% brighter samples to detect the near-black obstruction without relying on pixel-perfect snapshots.

On the pre-fix production build, heading four retained only 0.37% brighter samples and failed. The corrected build passed three consecutive runs of the initial check and passed again with the final test. The visual test records a skip on recognized software WebGL renderers because the timed orbit produced inconsistent results under SwiftShader. The existing software-WebGL touch smoke test remains in the suite.

The full production suite passed all 36 tests in hardware-accelerated Chrome. A forced SwiftShader run confirmed the new test reports a skip. The paired iPhone was unreachable during this pass.
