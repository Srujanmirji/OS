# Character and avatar pipeline
Owner supplies 6–10 consenting reference photos: front, sides, 3/4, full body, neutral lighting, outfit. Keep originals outside public and Git. Obtain explicit approval before external upload. Strip metadata for shared copies. Design a semi-realistic, recognizable avatar; no promise of photorealism. Generated concept images are references, not mesh.
## Pipeline
Approve front/side/back turnaround; use licensed human base or image-to-mesh service; retopologize and UV in Blender; refine face/hair/clothes; rig humanoid skeleton; normalize scale and rest pose; skin and inspect deformation; import licensed Mixamo/custom clips; retarget; export GLB. Hair cards or simplified mesh, avoid expensive transparent layers. Keep source .blend and license info private or in art source.
## Clip contract
Idle, Walk, Run (optional), TurnLeft/Right (optional), SitDown, SeatedIdle, PowerOn, Typing (optional), StandUp. Use consistent skeleton, names, loop flags, forward axis; locomotion in-place; extract or remove unwanted root motion. Preserve root trajectory for authored sit clip only if controller uses matching transform; otherwise in-place plus scripted alignment. Freeze capsule motion during choreography. Crossfade locomotion ~0.15–0.25s; avoid foot sliding by matching gait speed. Test hand/seat contact across camera angles. IK or authored adjustment for seat and button.
## Acceptance
Correct likeness approved by owner; no texture loss, flipped normals, T-pose or severe skin clipping. 20 repeated walk/sit/stand cycles, no drift or stuck transitions. Exported clips inspected in glTF viewer and actual Three.js runtime. Target budget in performance doc. Placeholder allowed through core loop gate only; disclose status.

## Current avatar (December 2026)
`art/exports/studio/avatar-v2.glb`, with its maps in `art/exports/studio/avatar-v2/` and clip timings in `avatar-motion.json`. It replaces `avatar-production.glb`, which stays in the repository.

- **Look:** South Asian man in his twenties, black brushed-up hair, thin moustache and stubble, black rectangular sunglasses, navy pinstripe shirt tucked into charcoal trousers, belt, dark sneakers. Proportions, hair and outfit were matched by eye to one photo from the owner. That photo is not in the repository and no texture comes from it. His eyes are hidden in it, so no eye likeness is claimed. Owner approval of the likeness is still open.
- **Size:** 44,958 triangles, 5 draws (Skin, Shirt, Trousers, Gear, Hair), 66 bones, 1.725 m, about 3.1 MB including 15 WebP maps. Limits: 45,000 triangles, 6 draws, 4 MB, 2048 px.
- **Hair:** 8,836 triangles of cards, grouped into locks that share a guide line and sweep over the crown in one gentle turn, over a matt dark shell. There is deliberately no whorl centre: under the door lamps, which hang straight overhead, one read as a scar. Card edges use alpha-to-coverage, so they soften only where the frame is multisampled. The normal map leans strand by strand and roughness varies per strand, which breaks up the highlight. Do not use `KHR_materials_anisotropy` here: with it the hair's outline flashed single white pixels in the plaza, and without it none appeared.
- **Always clothed:** body faces under the clothes are deleted before export, so only the head, open collar and hands have skin.
- **Maps are separate files** because the site's CSP blocks `blob:` and `data:` images. The GLB names them by relative path and `AnimatedAvatar.tsx` maps those names to Vite's hashed files. Quantized with `KHR_mesh_quantization`, which needs no decoder.
- **Clips (18):** Idle, IdleB, Walk, WalkBack, StrafeLeft, StrafeRight, Run, Sprint, TurnLeft, TurnRight, SitDown, SitDownLeft, PowerOn, Typing, Mouse, SeatedIdle, StandUp, StandUpLeft. All in place, facing -Z. The `Left` pair is for sitting from the left of the chair. No speed in the game reaches Sprint yet.
- **Speeds:** the studio walk is 1.7 m/s, the plaza opens at 1.5 m/s and breaks into a 3.2 m/s run, and the walk to the chair is 1.5 m/s. They live in `src/character/locomotion.ts`. The clips were captured at about 1.3 m/s (Walk) and 3.1 m/s (Run); steps lengthen first, and cadence stays within 1.2 times the capture.
- **Ground contact:** the physics body floats up to 20 mm over its collider, so the canvases place the drawn body on the visible floor instead. In the plaza a ray finds it, because the slabs stand 27 mm above the flat collider and the asphalt lies 40 mm below it.
- **Sources and licences:** listed under `activeAvatar.thirdParty` in `art/studio-manifest.json`; everything shipped is CC0.

Rebuild, from the repository root, with Blender 5.2 and the CC0 packs unzipped outside the repository:
1. `body/build_body.py` builds `character-v2.blend`; `body/check_deform.py` checks stretching.
2. `motion/retarget.py` bakes the clips into `character-v2-animated.blend`; `motion/check_motion.py` and `motion/check_clipping.py` check them, including sleeves against the torso; `motion/strips.py` renders them for review.
3. `export_avatar.py` writes the GLB, maps and JSON. Then copy changed strides into `src/world/avatar-fit.ts` and changed sizes into the manifest. `node scripts/check-locomotion.mjs` plays the exported clips through the real animator and fails if planted shoes slide or sink.
4. `node scripts/check-character-production.mjs` checks the shipped files.
