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
