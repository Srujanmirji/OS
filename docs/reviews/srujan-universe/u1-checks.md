# U1 landing and studio entry verification

The U1 implementation is based on Phase 9 revision `1fd584e` in the dedicated `codex/srujan-universe-u1` checkout. The landing uses the existing public bio and initials. The optional local photo field is empty pending an owner-supplied and approved image.

| Width | Landing | Studio entry |
| --- | --- | --- |
| 375 px | [Capture](srujan-u1-landing-375.png) | [Capture](srujan-u1-studio-375.png) |
| 1280 px | [Capture](srujan-u1-landing-1280.png) | [Capture](srujan-u1-studio-1280.png) |

- Inspected both layouts in Chrome. A keyboard-only pass reached the scroll cue, studio section, Enter Srujan Universe, movement area, Escape return, and both controls within Settings. Focus was visible and document width matched both viewports. The direct route and Skip to info also passed at 320 px without loading the studio canvas.
- Axe 4.11.1 reported zero violations across the landing, studio entry, and open Settings at both widths. It marked the decorative arrow for manual contrast review. Its orange against obsidian measures 6.97:1.
- Hardware-accelerated Chrome passed all 36 application, interaction, and layout checks in a temporary test copy with the two software-WebGL overrides removed. The remaining release-header check passed after starting the temporary preview with the repository Vite configuration. This accounts for all 37 tests, including touch emulation, window-side orbit, PC handoff, 20 reduced-motion cycles, and no-WebGL fallback.
- The initial run with the existing SwiftShader overrides finished at 28 passed and 9 failed. The failures were timeouts in movement, cinematic transitions, canvas or artifact loading, and the graphics settings test. The worktree retains the existing software launch options. The interaction helper now waits for the first rendered frames before the timed approach, as already used in the local Phase 9 checkout.
- TypeScript, lint, kit validation, production build, git diff check and the Impeccable source scan passed. Vite reported the existing warning for the large lazy studio chunk.

Physical iPhone validation remains open from Phase 9. The outdoor world is U2 work.
