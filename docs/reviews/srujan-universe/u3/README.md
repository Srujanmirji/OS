# U3 campus art review

> Replaced by the textured campus in `art/source/blender/campus-v2/`. The figures below describe the old `campus.glb`. `scripts/export-blender-universe.sh` and the manifest now build and describe the new campus.

The After Hours campus uses a basalt plaza with bronze inlays and a lit path to each entrance. Institute has a limestone colonnade, Company a graphite and glass tower, Workshop a brick frontage with broad illuminated bays, and Contact a compact pavilion with a beacon. Planting and a distant skyline frame the routes without crossing the paths.

[Blender overview](overview.jpg) · [1280 px plaza](plaza-1280.jpg) · [375 px plaza](plaza-375.jpg) · [Compact project panel](panel-375.jpg)

[Institute](institute-facade-1280.jpg) · [Company](company-facade-1280.jpg) · [Workshop](workshop-facade-1280.jpg) · [Contact](contact-facade-1280.jpg)

## Source and checks

The [editable Blender file](../../../../art/source/blender/universe.blend) has separate collections for the plaza, buildings and landscape. Rebuild with `bash scripts/export-blender-universe.sh` using Blender 5.2.5 LTS. The generator reads the runtime footprints and tree positions. It uses the Blender glTF exporter for the Y-up conversion and exports standard metallic-roughness materials. The runtime avatar, lettering, and interaction hit areas remain separate. [Blender exporter documentation](https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html)

- The production GLB matches the source export byte for byte. It contains 845,976 bytes, 14,176 triangles, 45 mesh draws, 16 materials, and zero image textures. Ten named anchors match the runtime locations within 1 mm. Khronos glTF Validator found zero errors and zero warnings. Its ten informational notes refer to the intentional empty anchor nodes. [Asset manifest](../../../../art/universe-manifest.json) · [Geometry check](asset-check.json)
- The campus is requested only after the PC handoff. In the live browser run, it transferred 846,276 bytes including response overhead. The studio and plaza shared the same avatar GLB. If the campus asset fails, the plaza still works with the greybox and building panels.
- All 36 production Playwright checks passed in hardware-accelerated Chrome. Coverage included PC startup and handoff, returning to the studio, 20 reduced-motion round trips, and the failed-campus fallback. The handoff and failed-campus tests both passed again after adding visible trunks to the greybox. Four axe scans at 375 and 1280 px found zero violations. The existing decorative scroll arrow remained a manual contrast item. TypeScript, lint, kit validation and production build passed. The shared Three.js and Rapier bundle still triggers Vite's chunk-size warning.

## Moving preview sample

Chrome with Metal on Apple M5, 120 frames of forward walking per viewport. These are sample averages. [Browser measurements](browser-metrics.jsonl)

| Viewport | p95 frame interval | Mean draws/frame | Mean triangles/frame |
| --- | ---: | ---: | ---: |
| 375 px | 16.7 ms | 52.2 | 56,647 |
| 1280 px | 16.8 ms | 58.4 | 56,924 |

The measured draw and triangle averages fit the Low-tier planning budgets. The owner approved the campus art. Physical iPhone checks were deferred at the owner’s request during U4.
