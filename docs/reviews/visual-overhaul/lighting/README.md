# After Hours materials and lighting

The first pass keeps the approved walnut, graphite, amber and cool evening palette. The warmer desk light makes the workstation the first point of attention. A cooler key from the window side gives the shoulder, glass and painted wall a clearer edge, with a distinct blue monitor spill during startup and handoff. The monitor still follows the existing boot and desktop states, including the power cue and reduced-motion path. Its geometry, camera target, and timing are unchanged.

[Previous room](../display/studio.jpg) · [New room](studio.jpg) · [Desk](desk.jpg) · [Window angle](window.jpg) · [Boot](boot.jpg) · [Desktop](desktop.jpg) · [375 px Low](375.jpg)

## Materials and rendering

- Separate procedural maps control base color variation, roughness and fine height relief for walnut, cloth, plaster, coated metal, chair leather and shoe rubber. The maps are at most 512 × 256, use mipmaps, and preserve authored vertex colors, rig weights, and the original GLB materials.
- High adds a prefiltered warm/cool environment probe for material reflections and a 1024 px shadow map. Low keeps contact shading and scene lighting with the existing lower rendering cost. Neither tier adds a postprocessing pass or a network image download.
- These are runtime finishes. Exported PBR texture baking, skin surface detail and more extensive ambient occlusion are outside this first pass. The GLBs and original Blender scenes did not change.

## Verification and performance

Room and character checks verified independent map channels, resource disposal, and retention of the production hoodie's skin and colors. The prop checker, kit check, lint scoped to the primary checkout, and production build passed. Chrome captures were inspected at 1280 px and 375 px, and the approach, monitor handoff, desktop focus, and return passed.

The [moving profile](profile.jsonl) used Chrome 159 with Metal on an Apple M5 at 1280 × 820. Low measured 9.0 ms p95 at 98.15 draws per frame. High measured 9.1 ms p95 at 143.22 draws. Offscreen rendering recorded zero draws. Total GLB transfer remained 3,432,964 bytes. Local readiness was observed at 1,073 ms. These are short desktop samples. Safari and physical phone verification are still open.

All 34 Playwright tests passed on the production build in hardware-accelerated Chrome using a temporary suite copy without the SwiftShader override. Keyboard and pointer handoff, boot audio, context loss, touch movement, and 20 reduced-motion handoffs passed. Repository test settings stayed as they were.
