# ADR 0019 — One light inside and out, and smaller downloads

**Status:** Proposed. The owner asked on 2026-12-25 for the plaza's live light in the studio window and the rooms, and for smaller downloads. Built locally; waiting for the owner's review.

## Decision: light

1. **The rooms and the studio follow the plaza's sky.** The rooms' lightmaps were baked at blue hour, and stay. `daylight.ts` adds to them in the shader. At blue hour and "Always dusk" it adds nothing, so the original look is kept.
2. **By day, light enters through the windows.** Each room lists its windows in `windows.ts`. A surface gets light from each one by distance and direction, plus a soft share from the walls, in the sky's own colour. Corners the bake left dark stay dark.
3. **The painted views change with the hour.** `skies.py` marks where the sky is in each picture. By day the sky takes the plaza's colours, the city brightens and lit windows fade. At night both darken.
4. **The studio asks nobody for the weather.** It goes by the clock, and by the weather only if the plaza has already asked for it. This keeps the privacy promise of [0017](0017-living-city.md).
5. **One setting covers all of it.** "Plaza sky" is now called "Sky outside".

## Decision: downloads

1. **Low has its own campus file**, without the parts only High draws. `split-campus.mjs` writes it.
2. **The avatar is compressed** with Meshopt, to within 0.1 mm. `pack-avatar.mjs` writes it, and Blender's export stays as it was.
3. **Lightmaps, the hair and the views outside the windows are saved again, smaller.** Side by side with the old build at dusk, the rooms differ by less than 1 of 255 on average.

A full visit went from 17.95 to 16.18 MB on High, and from 12.18 to 10.12 MB on a phone. Before the plaza, a phone now needs 6.71 MB instead of 8.39.

Not done: Draco or a newer Meshopt mode, because the rooms and campus were already compressed and gain about 4%. KTX2 saves graphics memory, but its files are usually larger than the WebP ones used here; this was not measured.

## Consequences

- Daylight has no sharp sunbeams or new shadows. Those need the rooms baked again by day, in Blender, with a second set of lightmaps to download.
- Lamps stay on by day.
- The first page's picture still shows dusk.
- After a change to the campus, run `split-campus.mjs`. After a change to the avatar, run `pack-avatar.mjs`. The asset checks fail if either file is out of date, or if a window in `windows.ts` has no glass in the model.
