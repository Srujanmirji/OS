# SRUJAN OS character quality review

## Baseline audit

The active avatar is 755,200 bytes, 18,580 triangles and 12 mesh primitives. Its six clips pass the existing anchor and pose checks, including 0.96 mm maximum support-ankle drift. The live avatar uses separate garment and arm forms with a runtime procedural cloth finish. The shoulder, hand and sneaker silhouettes are simplified, and their treatment is conspicuous in the close views. The reference images call for a continuous human silhouette, looser textile drape, visible hardware and selective orange trim.

The room measures 1,027,256 bytes and 31,228 triangles. The camera already has collision-tested tracking and a timed handoff. Warm practical lights and cool fill establish the palette. Reflections, recessed lighting, the window's city depth and small workstation details are future environment work. Trophy and certificate imagery is reference material. No personal claims, awards or likenesses were added.

Chrome headful captures cover [studio entry](baseline-studio.jpg), [workstation](baseline-desk.jpg), [boot](baseline-boot.jpg), [desktop](baseline-desktop.jpg) and [375 px entry](baseline-375.jpg). The desktop gained focus and Exit returned focus to movement. The room GLB, avatar GLB, manifest and original Blender file were backed up in `/tmp/srujan-quality/backup` with SHA-256 hashes. The room, avatar and original Blender files match those hashes.

## Baseline performance

Chrome 159 with Apple M5 Metal, 1280 × 820 viewport, local production preview, moving for 660 samples per tier. Readiness was observed at 1,355 ms. The last GLB finished at 747 ms and the GLBs transferred 1,862,640 bytes. Offscreen rendering produced zero draws in the measured window.

| Quality | Canvas | p50 / p95 frame interval | Draws per frame | Triangles per frame | JS heap before / after |
| --- | --- | --- | --- | --- | --- |
| Low | 1152 × 580 | 8.3 / 9.2 ms | 80.12 | 57,549 | 14.7 / 16.1 MB |
| High | 2304 × 1160 | 8.3 / 9.0 ms | 126.19 | 91,829 | 18.4 / 17.4 MB |

The [raw baseline](baseline-profile.jsonl) measures the current app. These samples do not establish a long-session memory trend or physical phone performance.

## Character study for review

[Four views](character-four-view.jpg) · [Front](character-front.jpg) · [Side](character-side.jpg) · [Back](character-back.jpg) · [Seated](character-seated.jpg) · [Facial close-up](character-face.jpg)

The candidate uses continuous anatomical topology, individually modeled fingers, original scalp geometry, charcoal and graphite fabrics, cargo bellows pockets, orange drawcords and headphone rings. The editable source includes the standing and seated poses and procedural Blender surface details. The review GLB uses its base topology and vertex colors. Baked material maps, separate garment patterns, refined sneakers and a watch remain part of the production pass. The preview uses a generic face and a presentation seat.

- [Editable Blender source](../../../art/source/blender/character-study/character-study.blend)
- [Review GLB](../../../art/exports/review/character-study/character-study.glb)
- [Candidate manifest](character-study.json)
- [Build script](../../../art/source/blender/character-study/build_study.py)

The human base and eye geometry come from [Blender Studio's CC0 Human Base Meshes bundle](https://developer.blender.org/docs/release_notes/3.6/asset_bundles/). The input was [v1.4.1](https://mirror.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip), SHA-256 `811f43accbb31a88266d932f8f5563b2d13586fca0ba2693aad1f5fe582b3515`. The archive was opened with auto-execution disabled using Blender 5.2.5. Blender and Sculta MCP tools were unavailable here, so the character study used local Blender Python. No reference photos were supplied to an external service.

Khronos glTF validation reported zero errors and zero warnings. Its informational diagnostics flag 29 unused UV attributes. Three.js loaded the skin and pose clip. Measured sole bounds were +2.9 mm standing and −0.4 mm seated, against a neutral presentation floor. The draft contains 46,770 triangles and 32 primitives. Production animation retargeting, in-studio seat and button contact, atlas baking, draw-call batching and candidate performance are pending visual approval. The scene and environment work remain at the existing baseline.
