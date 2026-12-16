# After Hours workstation upgrade

The second environment pass adds a 0.90 m wide display housing and a 2.35:1 live screen. The live plane, boot texture, and monitor zoom use the same dimensions. The monitor center, physical power-button target, chair, and collision geometry retain their original positions. The speakers sit behind the wider screen, and the light bar follows its new top edge.

The desktop tower has smoked side and front glass, a motherboard, memory sticks, a GPU heatsink, a power-supply shroud, and two fans with rings that light during startup. Glass avoids depth writes and shadow casting. Blender batches the opaque pieces and glass by material while keeping the fan lights and button independently addressable.

[Desk](desk.jpg) · [Window angle](window.jpg) · [Desktop](desktop.jpg) · [375 px view](375.jpg) · [PC prop preview](../../../../art/previews/review/pc.png)

## Rebuild and checks

Sculta 0.4.8-dev passed strict evaluation for both props. Blender 5.2.5 batched the tower using [finish_pc.py](../../../../art/source/blender/finish_pc.py). The [prop exporter](../../../../scripts/export-review-props.sh) includes this step. After the props are exported, run the [room-only exporter](../environment/README.md#source-and-export) so that the editable room source includes the new monitor and PC.

| Asset | Bytes | Triangles | Mesh primitives |
| --- | ---: | ---: | ---: |
| Ultrawide | 14,908 | 288 | 4 |
| Tower | 95,044 | 2,464 | 6 |
| Room | 1,239,076 | 36,424 | 53 |

Khronos validation reported zero errors and warnings for all three assets. The prop checker verified the widescreen ratio, display depth, transparent glass, named static meshes, and interaction targets. The room and character checks, kit validation, scoped lint, and production build passed. The headed Chrome walkthrough verified the camera orbit, keyboard PC handoff, desktop focus, return, and absence of horizontal overflow at 375 px.

The [local profile](profile.jsonl) used Chrome 159 on an Apple M5 at 1280 × 820. Both tiers measured 9.0 ms moving p95. Low averaged 97.15 draws and 92,160 triangles per frame. High averaged 142.22 draws and 154,031 triangles. There were zero offscreen draws. The studio transferred 3,398,500 GLB bytes and readiness was observed at 901 ms on local preview. Physical phone and Safari checks remain open. The display cabinet has no new personal photos or credential claims.

All 34 Playwright tests passed against the workstation build in hardware-accelerated Chrome using an isolated copy of the suite with the SwiftShader override omitted. This covered 20 reduced-motion cycles, pointer and keyboard handoff, sound, context loss, and touch movement. The repository test settings were left as they were.
