# ADR 0025 — How the auto, the stall and the tea seller are made

**Status:** Built on 2026-12-26, at the owner's request to make the auto and the stall realistic and to have somebody serve the tea. It replaces the plain shapes of [ADR 0024](0024-chaha-seat-and-auto.md) step 1.

## Decision

Model, paint and bake them with scripts in `art/source/street/`, run by Node and the Chrome already on the computer. Blender is not on this computer. Shapes drawn while the page loads could not carry worn paint, rust and soft shade.

- `kit.mjs` makes shapes, `paint.mjs` paints wear, `bake.mjs` works out the soft shade, and `pack.mjs` writes the files.
- Each thing has a near, a middle and a far shape in one file, and its pictures beside it as WebP. Pictures inside a GLB become `blob:` addresses, which the site's security policy blocks.
- High uses a colour, a shade and a relief picture. Low uses one picture with the light painted in.
- The seller is the project's own CC0 avatar, reshaped, aged and dressed. `sellerMotion.ts` moves him through one 8 second pour. He stands still for people who asked for less motion.
- No lamp was added. The bulb's warmth is worked out in the material.

## Limits

`scripts/check-street.mjs` holds them: 115,000 near, 27,000 middle and 3,903 far triangles for everything together, 2.6 MB on High and 1.4 MB on Low. It also fails if a thinner shape loses a part, which happened once: the far auto had no roof.

## Known faults

- He never lets go of the glass, and nobody takes it from him.
- Up close he reads as a good game character, not a photo.
- If a street file fails to load, the plaza still opens, but the stall's solid box, its bulb glow and its steam stay.
- No real photo of a Hubballi stall was found to work from. The owner's own would help.
