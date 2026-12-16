# Phase 9 mobile performance follow-up

Profiled the local production build for pushed revision `90b49bad020d8604e8d1ec3c6219f70f32eb76d3` with `scripts/profile-studio.mjs`. Chrome 159 ran on an Apple M5 with Metal acceleration and a fresh 390 × 844 mobile context at DPR 2. Network emulation used 40 Mbps down and 60 ms latency. Both samples include movement and cover about 5.5 seconds.

| Quality | Frame p50 | Frame p95 | Average draws/frame | Average triangles/frame |
| --- | ---: | ---: | ---: | ---: |
| Low | 8.3 ms | 9.3 ms | 87.88 | 90,467 |
| High | 8.3 ms | 9.2 ms | 132.87 | 152,376 |

The seven GLBs transferred 3,432,964 bytes including reported transfer overhead. The last GLB finished at 1,466 ms and the movement control was observed at 1,473 ms. Those timings are relative to navigation directly into the studio. After following Quick Access and scrolling off the studio, the profiler recorded zero further draws in the 600 ms observation window. [Raw measurements](chrome-mobile-profile.jsonl)

The paired iPhone 14 Pro Max was discoverable. CoreDevice could not launch Safari because the phone was locked. The hardware frame-time, network, and memory measurements remain open. The Chrome figures describe Mac hardware with a mobile viewport and simulated bandwidth.

## Native iOS follow-up

On the physical iPhone 14 Pro Max running iOS 27.2.1, native Safari opened the same revision from a temporary Mac preview on the local network. Safari reported a 430 × 775 CSS-pixel viewport and DPR 3. Server logs confirmed HTTP 200 responses for all seven GLBs, totaling 3,430,864 response-body bytes. A warm visit revalidated all seven and Safari Resource Timing reported 2,100 transfer bytes and zero encoded body bytes.

Safari delivered an initial animation callback and reached the studio controls during the warm visit. It did not deliver enough consecutive callbacks to produce a valid frame-time sample. The navigation-to-ready interval included time waiting for the remote browser to start delivering frames, so it is excluded from the loading benchmark. Physical-phone touch progression and moving performance remain open.

Native Safari on the iPhone SE (3rd generation) simulator with iOS 26.5 visibly rendered the room, avatar, primary studio controls, and standalone Resume. This check covered rendering and the compact layout. [Studio](ios-se-studio.png) · [Resume](ios-se-resume.png)

## Physical iPhone frame comparison

On the same iPhone 14 Pro Max with Safari 27.2 and iOS 27.2.1, a foreground session finished the plain-page and studio samples back to back. A temporary page measured animation callbacks for roughly 2.5 seconds per window and then imported the existing production bundles in the same tab. The control loaded no WebGL code. The studio was stationary throughout. The viewport was 430 × 775 CSS pixels at DPR 3. [Raw physical-device samples](iphone-frame-comparison.jsonl)

| Sample | Frames in about 2.5 s | Frame p95 | Draws per animation callback |
| --- | ---: | ---: | ---: |
| Plain page | 148–150 | 17 ms | 0 |
| Studio Low, first window including load and warm-up | 88 | 48 ms | Mixed load and render |
| Studio Low, subsequent windows | 150 | 17 ms | 90 |
| Studio High, first window including the quality switch | 137 | 19 ms | Mixed transition and render |
| Studio High, subsequent windows | 150 | 19 ms | 135 |

The steady idle samples meet the 33.3 ms mobile target. The first Low window includes loading and exceeds that threshold. This session showed sustained callbacks on both pages, so the earlier interruption could not be reproduced under these conditions. The comparison does not establish its cause. Physical touch movement, the PC handoff on the current phone build, and a sustained session remain open.

## Compact touch handoff rehearsal

Rehearsed the current build in hardware-accelerated Chrome with a 430 × 775 CSS-pixel touch viewport at DPR 3. Touch input on the movement pad brought the avatar into PC range. Use computer started the cinematic sequence. The guest desktop opened, Resume displayed in the workspace, and Exit to studio restored active movement controls and focus to the studio movement area. The temporary preview recorded the two touch gestures and the state transitions. This run exercised a complete touch journey in emulation. Physical iPhone input and sustained movement remain unverified because the phone was unavailable for the manual lap.

## Five-minute compact studio run

Hardware-accelerated Chrome 159 on the Apple M5 ran the production build at pushed revision `8ea5043`. The local preview used Low graphics, a 390 × 844 CSS-pixel mobile viewport and emulated DPR 3. Low rendered a 351 × 540 canvas. The browser stayed in the foreground and received 426 alternating touch-pad inputs across five minutes. [Raw measurements](chrome-endurance.jsonl)

| Minute | Frame p50 | Frame p95 | Longest frame |
| --- | ---: | ---: | ---: |
| 1 | 8.3 ms | 9.2 ms | 158.2 ms |
| 2 | 8.3 ms | 9.3 ms | 34.0 ms |
| 3 | 8.3 ms | 9.3 ms | 9.5 ms |
| 4 | 8.3 ms | 9.0 ms | 9.4 ms |
| 5 | 8.3 ms | 9.1 ms | 9.4 ms |

No WebGL context loss or browser page errors occurred. Post-GC JavaScript heap fell from 13,653,636 to 11,969,636 bytes. The listener count stayed at 204, DOM nodes rose from 155 to 159, and one studio canvas remained. Quick Access received focus and the offscreen canvas issued zero draw calls during the final 900 ms observation.

This is a five-minute Mac browser result with emulated touch. GPU memory and physical iPhone sustained performance were outside this run. The paired iPhone was unreachable during the device check.
