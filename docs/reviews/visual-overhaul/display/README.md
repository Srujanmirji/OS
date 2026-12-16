# After Hours cabinet display

The existing illuminated cabinet now holds an original fluted mineral-glaze vessel, a three-ring bronze study, and stacked paper folios. The pieces fit inside the original cabinet, and the Studio notes marker is available from its original spot. For a future personal display, use only owner-supplied and approved credentials or photographs.

[Cabinet close-up in Blender](cabinet.jpg) · [Desk approach](desk.jpg) · [Window angle](window.jpg) · [375 px layout](375.jpg)

The objects share four materials and are batched into one Blender object. They add one GLB mesh primitive over the previous books. The updated room measures 1,273,540 bytes, 38,404 triangles and 54 mesh primitives. Rebuild it with the existing [room exporter](../environment/README.md#source-and-export) and [cabinet source](../../../../art/source/blender/display_collection.py).

The room and kit checks, scoped lint and the production build passed. Khronos validation recorded [zero errors and warnings](glb-validation.json). The room checker verified that the new objects fit within the cabinet and that all eight interaction anchors held their original positions. The headed Chrome walkthrough passed the camera orbit, desk approach, boot, desktop focus and return to movement. At 375 px the page had no horizontal overflow.

In the [moving profile](profile.jsonl) on an Apple M5 in hardware-accelerated Chrome, both tiers measured 9.2 ms p95. Low averaged 98.15 draws and 94,146 triangles. High averaged 143.22 draws and 156,014 triangles. The sample recorded zero offscreen draws. The local build transferred 3,432,964 GLB bytes and reached ready at 1,209 ms.

All 34 Playwright tests passed in hardware-accelerated Chrome against the production build. The run used an isolated copy without the SwiftShader flags. Repository test settings and the other worktree were left as they were.
