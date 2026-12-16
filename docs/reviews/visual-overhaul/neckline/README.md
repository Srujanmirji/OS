# Phase 9 hoodie neckline

The collar opening now dips toward the front and blends the skin and cotton vertex colors along the existing neckline. This softens the sawtooth edge and clears the bright patches above the shoulders. The close-ups still show some low-poly faceting at the base of the neck.

| Pose | Before | After |
| --- | --- | --- |
| Standing | [Before](before-standing.png) | [After](after-standing.png) |
| Back | [Before](before-back.png) | [After](after-back.png) |
| Seated idle | [Before](before-seated.png) | [After](after-seated.png) |

Both versions were rendered in Chrome with the same camera and lighting for each pose. The Blender source and runtime GLB were rebuilt with the same CC0 base and pinned source animation described in the [production rebuild instructions](../production/README.md).

The GLB remains 2,002,856 bytes, with 46,190 triangles and 18 draws. A comparison found changes in two vertex-color streams and triangle ordering in one primitive. The oriented triangle set, vertex positions, UVs, normals, skin weights, and all 11 animation clips were preserved. Khronos reported zero errors and warnings. The [asset check](asset-check.json) reconfirmed 1.64 mm of minimum seated sole clearance and a 37.6 mm wrist error at the power button. The kit, studio checks, TypeScript, scoped lint, and production build passed.

All 34 Playwright tests passed on the production build in hardware-accelerated Chrome. The suite verified PC startup, the desktop handoff, return to the studio, and 20 reduced-motion cycles. Safari and physical iPhone checks remain open.
