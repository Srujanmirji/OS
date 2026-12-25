# ADR 0007 — Studio quality and optional sound

**Status:** Implemented for Phase 6. [ADR 0018](0018-soundscape.md) replaces its rules on loops, hidden tabs and starting muted.

The studio toolbar keeps graphics quality, notes, and audio in the existing DOM control group. Graphics defaults to Auto with explicit Low and High overrides saved in local storage. Low uses 1× pixel density and no real-time shadows. High uses up to 2× pixel density and one 512 px shadow map with a limited set of casters. Both use the same collision geometry, anchors, and animation timings.

Auto begins at Low on a narrow screen, a coarse pointer, or when data saving is enabled. It evaluates p90 frame intervals at 1.25-second windows while the player is exploring. Three slow windows lower the tier. Eight fast windows are required to raise it. This prevents frequent switching and keeps camera handoff independent of the quality selector. The canvas frame loop pauses offscreen, when the tab is hidden, or while the DOM desktop covers it.

Studio notes show how the room and desk were made. They open from the bookshelf marker or the corresponding DOM button. The short original two-tone cue is synthesized locally after an explicit opt-in and defaults to muted on every new page load. Hiding the tab closes the audio context. There are no audio downloads or background loops.

Run npm run build followed by node scripts/profile-studio.mjs low high to repeat the hardware Chrome sample. Set SRUJAN_PROFILE_MOVE=1 to sample while walking. Use SRUJAN_PROFILE_MOBILE=1 with SRUJAN_PROFILE_THROTTLE=1 to sample a mobile viewport and a simulated 40 Mbps network with 60 ms latency. Emulation on the desktop Mac does not establish iPhone or Android performance.

## Verification

Headed Chrome 159 on a physical MacBook Pro (Apple M5, 16 GB, macOS 27.2.1) reported hardware-accelerated WebGL over Apple Metal. Each sample covered about 5.5 seconds. Frame intervals are browser presentation cadence and do not isolate GPU execution time.

| Sample | Canvas pixels | Frame p50/p95 | Draws per frame |
|---|---:|---:|---:|
| Before Phase 6, desktop idle | 1728 × 824 | 8.3 / 9.5 ms | 66 |
| Low, desktop walking | 1152 × 549 | 8.3 / 9.0 ms | 67 |
| High, desktop walking | 2304 × 1098 | 8.3 / 8.9 ms | 92 |
| Low, 390 px mobile emulation, idle | 351 × 565 | 8.3 / 10.1 ms | 61 |

The mobile-sized emulation measured 971 ms from navigation until the harness observed controls and all seven GLBs on a simulated 40 Mbps connection with 60 ms latency. The seven GLB requests transferred 632,376 bytes. Offscreen rendering produced zero draw calls during the sampled window on desktop and mobile emulation. The optional high shadow pass adds approximately 25 draw calls in the desktop sample. Browser heap readings in this short run are not evidence of a long-session leak check.

The paired physical iPhone 14 Pro Max was discovered. The Safari remote launch timed out, so no physical phone sample or Safari frame-time claim is recorded. The later release matrix still needs physical phone, Safari, Firefox, and long-session profiling. Field INP/LCP and production host timings were not measured.
