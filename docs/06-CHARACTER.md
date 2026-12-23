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
- **Size:** 44,960 triangles, 5 draws (Skin, Shirt, Trousers, Gear, Hair), 66 bones, 1.725 m, about 3.1 MB including 15 WebP maps. Limits: 45,000 triangles, 6 draws, 4 MB, 2048 px.
- **Always clothed:** body faces under the clothes are deleted before export, so only the head, open collar and hands have skin.
- **Maps are separate files** because the site's CSP blocks `blob:` and `data:` images. The GLB names them by relative path and `AnimatedAvatar.tsx` maps those names to Vite's hashed files. Quantized with `KHR_mesh_quantization`, which needs no decoder.
- **Clips (18):** Idle, IdleB, Walk, WalkBack, StrafeLeft, StrafeRight, Run, Sprint, TurnLeft, TurnRight, SitDown, SitDownLeft, PowerOn, Typing, Mouse, SeatedIdle, StandUp, StandUpLeft. All in place, facing -Z. The `Left` pair is for sitting from the left of the chair. IdleB, WalkBack, the strafes and Sprint are exported but not played yet.
- **Sources and licences:** listed under `activeAvatar.thirdParty` in `art/studio-manifest.json`; everything shipped is CC0.

Rebuild, from the repository root, with Blender 5.2 and the CC0 packs unzipped outside the repository:
1. `body/build_body.py` builds `character-v2.blend`; `body/check_deform.py` checks stretching.
2. `motion/retarget.py` bakes the clips into `character-v2-animated.blend`; `motion/check_motion.py` and `motion/check_clipping.py` check them; `motion/strips.py` renders them for review.
3. `export_avatar.py` writes the GLB, maps and JSON. Then copy changed strides into `src/world/avatar-fit.ts` and changed sizes into the manifest.
4. `node scripts/check-character-production.mjs` checks the shipped files.
