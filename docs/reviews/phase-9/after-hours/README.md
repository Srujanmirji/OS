# After Hours · First playable room

The owner approved the [direction](../README.md). This version is on the local Phase 9 branch for review. Production still serves Phase 8.

| View | Entry | Computer in reach | Startup |
| --- | --- | --- | --- |
| 1280 × 720 high | [Studio](studio-1280.jpg) | [Desk](desk-1280.jpg) | [Boot](boot-1280.jpg) |
| 375 × 812 low | [Studio](studio-375.jpg) | [Desk](desk-375.jpg) | [Boot](boot-375.jpg) |
| 1440 × 900 high | [Studio](studio-1440.jpg) | | |
| 390 × 844 low | [Studio](studio-390.jpg) | | |

Chrome rendered these frames from the local production build. The narrow captures use touch emulation and keyboard movement for a repeatable approach. The touch test exercises the movement pad separately.

## What changed

- Blender 5.2.5 exported the original lamp, potted plant, window with a stylized skyline and staggered walnut boards. Floor vertex colours carry contact shading without texture requests. The visual floor and walls continue behind the open camera boundary. The physical 6 × 5 m layout, eight anchors, avatar GLB and five workstation GLBs are unchanged.
- A warm lamp and cool window light shape the desk. Monitor spill follows the existing boot state. The camera now looks past the left shoulder. The monitor fit calculation and handoff state machine are unchanged.
- The studio reserves space for controls and remains scrollable. At 375 × 812 the primary row ended at 683 px on entry and 708 px while moving. At 390 × 844 it ended at 715 px on entry. At 640 × 360 the controls require scrolling and keyboard focus brings each one into view.
- Strict Mode exposed stale Three.js animation bindings during effect replay. Rebuilding playback on each setup reduced uncaught errors from 45 to zero in a development entry and forward movement check.

## Evidence and remaining work

The production build passed the two project asset validators. Khronos glTF Validator 2.0.0-dev.3.10 returned zero errors and warnings on each of seven GLBs. The room is 737,428 bytes, 23,208 triangles and 33 mesh primitives. This adds 523,352 bytes over the previous room. All six avatar clips, seat clearance and hand reach passed. The lazy studio JavaScript chunk still triggers Vite's size warning at 1,113 kB gzip.

Chrome 159 on Apple M5 via Metal, 1280 × 820, DPR 2, local preview. Run `SRUJAN_PROFILE_MOVE=1 node scripts/profile-studio.mjs low high` after building. The studio was ready at 1,769 ms. Seven GLBs transferred 1,155,728 bytes. Offscreen draw count was zero during the 600 ms sample.

| Tier | Canvas | Frame p50 / p95 | Draw calls per frame | Triangles per frame |
| --- | --- | --- | --- | --- |
| Low | 1152 × 580 | 8.3 / 9.2 ms | 67.1 | 38,260 |
| High | 2304 × 1160 | 8.3 / 9.2 ms | 107.2 | 54,881 |

Each tier sampled 660 animation frame intervals. These timings describe desktop frame cadence on this machine. Mobile performance requires a separate device run.

Axe 4.11.1 reported no violations on the four entry layouts. At 375, 640 and 1280 px, Tab reached Quick Access, both primary controls, notes, quality and sound with a visible 2 px outline. Physical iPhone, Safari zoom at 200%, and final owner art review remain open. The skyline is a shallow decorative model. Check it from close range and review the camera feel during manual rotation before merging.
