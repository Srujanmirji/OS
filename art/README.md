# Phase 5 prop review

The desk, monitor, PC, keyboard, and mouse are original prop candidates. They use the studio's walnut and charcoal direction. The playable studio now loads these props on entry and keeps its existing collision shapes and monitor plane. If a prop cannot load, the studio shows a notice and falls back to the greybox props. The Blender room and avatar are documented below.

Open /art/review/ on the Vite dev server to render the five GLBs together in Three.js. The saved render, Sculta four-view sheets, and screenshots from the playable studio at 375 px and 1280 px are in art/previews/review. The asset manifest records scene units, dimensions, origin conventions, triangle counts, file sizes, and interactive node names.

To rebuild, set SCULTA_CLI to the reviewed Node CLI path and run bash scripts/export-review-props.sh. This batch was authored with Sculta 0.4.8-dev from the local checkout at bdf85539a2b458ba50e2acd92ec8a15d3bbc048b. The renderer exports Y-up GLB directly from Sculta's Z-up source. No manual axis rotation is needed. Run node scripts/check-review-props.mjs to validate the exports against the manifest and the existing interaction anchors. For visual or placement changes, also verify the playable entry and cinematic handoff in Chrome.

The keyboard's 60 keycaps share one GPU-instanced mesh. Khronos glTF Validator 2.0.0-dev.3.10 reported zero errors and zero warnings, with informational diagnostics for its unsupported instancing extension. The current Three.js loader rendered that extension and the expected keycaps in Chrome. The Sculta engine is a build tool and is absent from the production bundle.

The final room and avatar are ready for in-engine art signoff.

## Blender room and original avatar

The editable source is art/source/blender/studio.blend. The shell, chair, walnut wall slats, bookcase, and original stylized avatar now load in the playable studio. The source contains a named review camera, lights, eight gameplay reference anchors, and the placed Sculta props. Web exports keep the props separate to preserve the original screen and interaction ownership.

- Rebuild with bash scripts/export-blender-studio.sh using Blender 5.2.5 LTS. Set BLENDER_BIN to use a different reviewed executable path.
- Verify names, skin weights, animation clips, seat clearance and button reach with node scripts/check-blender-studio.mjs.
- Open /art/review/avatar.html on the Vite dev server for the front, profile, back, and seated turnaround.
- Review the actual studio screenshots in art/previews/review and record final art signoff before Phase 6.

## Phase 9 · After Hours

The original lamp, plant, floor shading and window geometry are in art/source/blender/after_hours.py and the editable studio.blend. The window is a shallow skyline relief. The floor and side walls extend behind the player boundary to hide the edge of the set. No external imagery or downloaded models were used. The room uses vertex colours without texture maps. The same studio export command rebuilds both GLBs. The initial After Hours iteration retained the Phase 5 avatar export. See [in-engine captures and performance](../docs/reviews/phase-9/after-hours/README.md).


## Phase 9 · Room and avatar refinement

The updated room and avatar use the existing Blender build command. The original shapes for the desk accessories, chair, wall panels and framed relief live in `art/source/blender/studio_details.py`. The avatar clothing and hair use cross-sections defined in `avatar.py` and lofted by `geometry.py`. The original skeleton, animation contract and gameplay anchors remain in place. No external models, textures or personal photographs were used. See the [turnaround, rendered room and test evidence](../docs/reviews/phase-9/refinement/README.md).

## Srujan Universe campus

The plaza, four buildings, planting, and skyline are original Blender assets. Rebuild the editable scene and campus GLB with `bash scripts/export-blender-universe.sh`, then run `node scripts/check-blender-universe.mjs`. The export reads the same building footprints and tree positions used by the runtime. [Source, captures, and measurements](../docs/reviews/srujan-universe/u3/README.md)

## Chaha stall, auto and tea seller

These are drawn and painted by the repository's own scripts in `art/source/street/`, without Blender ([ADR 0025](../docs/decisions/0025-street-things.md)). From the repository root:

- `node --no-deprecation art/source/street/build.mjs auto` or `stall`
- `node art/source/street/seller/build.mjs`, then `node art/source/street/seller/check.mjs`
- `node scripts/check-street.mjs`

They need Google Chrome on the computer, and download nothing. The stall and the auto use no outside models, photos or scans. The board's letters are drawn with Noto Sans Kannada, kept in `art/source/street/fonts`, and Archivo, the site's own font. The seller is reshaped from the project's own avatar, so its CC0 sources in `studio-manifest.json` are his too; his clothes, kettle and glass are the scripts' own. The number plate is invented and there is no maker's badge.
