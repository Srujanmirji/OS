# After Hours environment overhaul

## First pass

This pass builds on the local Phase 9 room, including the racing chair, rug, walnut floor, and cloth and wood finishes. It adds a framed walnut work alcove, shallow chamfered slats with baked cove shading, upper and lower diffuser strips, and a cable harness behind and below the desk. The right cabinet has recessed shelf lighting and warm back panels. The city view has independent near and distant geometry, varied rooflines, amber and cool windows, and deeper mullions and sills. All dressing is original. The existing avatar and six-metre room footprint carry through this pass.

The additions stay outside the active aisle, and no blockers, collider dimensions, interaction anchors, or monitor timing were changed. The existing wall artwork and gaming chair were preserved. Inset lighting and city materials stay bounded by the existing room silhouette.

[Before](baseline-studio.jpg) · [Studio](studio.jpg) · [Desk approach](desk.jpg) · [Window angle](window.jpg) · [Boot](boot.jpg) · [Desktop](desktop.jpg) · [375 px studio](375.jpg)

## Source and export

- [Editable room Blender scene](../../../../art/source/blender/studio-room.blend)
- [Runtime room GLB](../../../../art/exports/studio/room.glb)
- [Room-only exporter](../../../../art/source/blender/export_room.py)

The room-only exporter reads the same gameplay anchors and block bounds as Three.js. It writes a review scene with the existing Sculta props and separate Blender preview lights. Exporting this scene does not re-export an avatar. The previous room, editable source and manifest were backed up with hashes in `/tmp/srujan-env/baseline`.

```sh
node --input-type=module -e 'import { anchors, blocks } from "./src/world/room.ts"; console.log(JSON.stringify({ anchors, blocks }));' > /tmp/studio-room-layout.json
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --disable-autoexec \
  --python-exit-code 1 --python art/source/blender/export_room.py -- \
  /tmp/studio-room-layout.json /tmp/studio-room-review
```

The final room is 1,238,692 bytes, 36,424 triangles and 53 mesh primitives. The [Khronos report](glb-validation.json) shows zero errors and zero warnings for the room and the active avatar. The room validator passed all eight anchor transforms, camera-wall normals, screen and power-button clearance, floor contact, shelf bounds and separated city layers. An intermediate city GLB rendered pale building silhouettes because vertex colours could not drive the emissive factor as intended. The final export uses vertex colours for facade shading and separate emissive materials for lit panes, and was inspected in Chrome.

The final browser review verified the desk approach, camera orbit, boot, desktop focus, exit to movement and the 375 px layout with no horizontal overflow. TypeScript passed in the production build, as did scoped lint, kit validation, and the two Blender asset checks and Sculta prop validation.

This begins the environment work. The ultrawide monitor, glass-sided PC with visible internals, and a verified achievements or personal-photo display remain separate work. Phone emulation was reviewed. Physical phone and Safari approval remain open.

## Performance

[Local moving profile](profile.jsonl) on an Apple M5 with Chrome 159 and Metal, at 1280 × 820 with DPR 2. The full studio transferred 3,321,732 GLB bytes and was ready at 929 ms. The previous local studio transferred 3,110,296 bytes.

| Quality | p95 frame interval | Draws per frame | Triangles per frame |
| --- | --- | --- | --- |
| Low | 9.1 ms | 98.15 | 90,405 |
| High | 9.1 ms | 150.23 | 152,336 |

The offscreen sample recorded zero draws. Low quality stayed inside the project's 100-draw target in this sample, with about two draws of headroom. These measurements do not establish performance on physical phones.

All 34 Playwright tests passed against the final production build in hardware-accelerated Chrome, including 20 reduced-motion cycles, interruption, pointer and keyboard handoff, context loss and touch controls. The suite used an isolated copy of the tests with the SwiftShader override removed. Repository test settings were preserved.

Before push, the staged environment snapshot passed the asset and kit checks, lint, build and four targeted Chrome tests covering keyboard and pointer handoff, 20 reduced-motion cycles and mobile touch movement.
