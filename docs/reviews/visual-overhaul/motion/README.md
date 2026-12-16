# Studio motion extensions

The active avatar has the six existing studio clips plus Run, TurnLeft, TurnRight, Typing, and Mouse. The [editable Blender file](../../../../art/source/blender/character-production/character-production.blend) keeps the NLA tracks separate. The production build script uses the same pinned source motions described in the [character notes](../production/README.md). The extra clips are authored with explicit foot and wrist targets.

## In the studio

- Hold Shift with a movement key to run at up to 2.65 m/s. The run cycle covers 1.52 m and advances from Rapier's actual movement. Releasing Shift blends back to walking.
- Press Q or R while stationary to turn left or right. Each 45° cycle alternates planted and lifting feet. The turn does not translate the capsule.
- Typing and mouse gestures run during the existing monitor approach. They keep the original handoff duration. The keyboard and mouse tracks animate arm and wrist movement. The desktop still opens with its usual focus behavior.
- With reduced motion enabled, walking and turning remain available. The faster gait, pivot footwork and desk gestures are skipped. Existing mobile movement remains available through the on-screen pad.

[Run](run.jpg) · [Pivot step](turn.jpg) · [Keyboard reach during handoff](handoff.jpg)

## Asset validation

Khronos glTF Validator reported zero errors and warnings. The active avatar is 2,002,856 bytes with 46,190 triangles and 18 draws. The asset check sampled the original clip contacts and 129 frames of each new locomotion clip. Maximum running support drift was 0.36 mm. Maximum pivot support drift was below 0.01 mm. The new clips preserved floor clearance and placed both workstation wrist contacts within their target tolerances. The Rapier checks verified higher run speed with the same collision bounds, stationary turns and input suspension. [Measured contacts](asset-check.json)

## Browser and performance results

TypeScript, scoped lint, production build and the kit check passed. The standard software-WebGL suite was stopped after five interaction timeouts. It recorded 18 passes, one interrupted test and nine unrun tests. An isolated copy of the suite with the SwiftShader override removed passed all 34 tests in hardware-accelerated Chrome, including the 20 reduced-motion loops, context-loss recovery and touch controls. Repository browser settings were preserved.

The [moving profile](profile.jsonl) used headful Chrome 159 with Metal on an Apple M5 at 1280 × 820. The measured p95 was 9.2 ms on Low and 9.1 ms on High, with zero offscreen draws. The world loaded 3,110,296 GLB bytes, with readiness observed at 1,251 ms on local preview. The profile covers ordinary movement on this Mac. Physical phone and Safari performance remain unmeasured during this pass.

The captures show the local studio with the in-progress room art. Before pushing the isolated character and motion changes, the staged tree also passed asset checks, lint, build and four Chrome tests with the committed room. Those tests covered the keyboard and pointer handoffs, 20 reduced-motion cycles and run collision.
