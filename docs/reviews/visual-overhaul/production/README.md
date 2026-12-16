# Production character pass

The owner approved the proportions and silhouette from the four-view study. The live studio on `codex/phase-9` loads the new asset separately from the original avatar. The character still uses the approved anatomical base and a generic face.

- [Front](front.jpg), [side](side.jpg), [back](back.jpg), [seated](seated.jpg), and [face](face.jpg)
- [Studio entry](studio-studio.jpg), [workstation approach](studio-desk.jpg), [PC startup](studio-boot.jpg), [desktop](studio-desktop.jpg), and [375 px studio](studio-375.jpg)
- [Editable Blender file](../../../../art/source/blender/character-production/character-production.blend) and [runtime GLB](../../../../art/exports/studio/avatar-production.glb)

The hoodie has a fitted kangaroo pocket, stitched welts and hem, ribbed neckline, draped hood, and orange drawcords. The sneakers have independent sculpted uppers, a layered gum outsole and ivory midsole, orange counters and side detailing, and laces projected onto the leather surface. Blender retains editable clothing objects and procedural surface relief. The runtime uses vertex colors and PBR material factors. Procedural bump and cloth relief have no baked texture maps in this GLB.

The six active studio actions were sampled from the existing avatar and remapped in model space. Two-bone solves preserve the source foot path and adapt the right wrist to the power button. The seated pose places both hands near the lap, and an anatomical skin-weight correction prevents outer trouser vertices from following the forearms. Running, turning in place, typing and mouse handling are separate animation work because the source asset has no such clips.

## Rebuild

Use Blender 5.2.5 and the [CC0 bundle documented in the audit](../README.md). From the repository root, run:

```bash
git show 1d6587e:art/exports/studio/avatar.glb > /tmp/studio-motion-source.glb
node art/source/blender/character-production/sample-studio-motion.mjs \
  /tmp/studio-motion-source.glb /tmp/studio-motion.json
/Applications/Blender.app/Contents/MacOS/Blender -b /path/to/human_base_meshes_bundle.blend \
  --disable-autoexec --python-exit-code 1 \
  --python art/source/blender/character-study/build_study.py -- /tmp/studio-character /tmp/studio-motion.json
node scripts/check-character-production.mjs /tmp/studio-character/character-production.glb
```

## Checks

The [asset check](asset-check.json) passed all six clips, normalized skin weights and manifest totals. The export is 1,926,500 bytes, 46,190 triangles and 18 draws. Across 65 pose samples, support-ankle drift was 1.13 mm and the lowest seated-transition sole was 1.64 mm above the floor. The right wrist came within 37.6 mm of the power-button anchor, inside the existing 45 mm tolerance. Khronos reported zero errors and zero warnings. Blender logs a warning about an unparented armature during export because the two skinned meshes are scene roots in the GLB. The exported skins and clips passed both the validator and the Three.js checks.

The kit, lint scoped to the main checkout, old studio asset checker and production build passed. Headful Chrome verified the final character's approach, startup, desktop focus and return to movement, and captured the mobile layout. The profile uses the M5 Mac and Chrome described in the baseline. Physical iPhone performance and Safari still require separate checks.

## Final build performance

Chrome 159 on an Apple M5, 1280 × 820 viewport at DPR 2. The measured local build was ready in 940 ms. GLBs transferred 3,033,940 bytes total and finished loading at 542 ms. [Raw profile](profile.jsonl)

| Tier | Moving p95 | Draws per frame | Triangles per frame |
| --- | --- | --- | --- |
| Low | 9.2 ms | 86.13 | 85,201 |
| High | 9.1 ms | 138.21 | 147,133 |

The offscreen sample recorded zero draws. The full 33-test Chrome suite passed before the final skin-weight correction. The exact corrected build was checked again for the movement, keyboard handoff, 3D computer pointer activation and touch-control paths.
