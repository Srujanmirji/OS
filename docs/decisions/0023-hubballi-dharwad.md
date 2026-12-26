# ADR 0023 — Hubballi–Dharwad: a place nobody else can copy

**Status:** Withdrawn by the owner on 2026-12-26: this is Srujan's own universe, not a city. The names on the Institute and in the interface are removed, and phases 3 and 4 are dropped. The red Institute, the stall, the auto and the live sky stay. What follows is the history.

Proposed. First written on 2026-12-26 and revised the same day, after its positions, sightlines and dates were checked. Phase 1 is built, and the owner approved it on 2026-12-26 after seeing its pictures. Phase 2 is built as changed by [ADR 0024](0024-chaha-seat-and-auto.md), and the owner chose to keep the auto after seeing its pictures. The owner approved the word on the board the same day. Phases 3 and 4 are not started.

## Goal

The plaza should be unmistakably Hubballi–Dharwad from the first picture, on a phone too. One bold thing does that: a laterite-red Institute carrying **ಹುಬ್ಬಳ್ಳಿ** and **ಧಾರವಾಡ** across its front. Everything after it stays quiet.

## Rules for every phase

1. **One phase at a time** (`AGENTS.md`). A phase starts when the one before it has passed its checks and the owner has seen it.
2. **Measure first.** High was last recorded at 361,057 triangles and 131 draws a frame (`TASKS.md`, campus v2), over the 300,000 triangles in `docs/12-PERFORMANCE.md`. Record draws and triangles on High and Low before the first edit. Low may not end above its own baseline, except for the 54 draws and 105,200 triangles the owner allowed Phase 2 on 2026-12-26. High may grow only by what a phase allows, and `TASKS.md` says by how much.
3. **The campus file is full.** `campus-v2.glb` has about 17 KB left of 3.5 MB, and Blender is not on this PC. New things are drawn in the browser, from simple shapes merged into one mesh, as `mergePainted` does in `PlazaLife.tsx`.
4. **New props stay out of the wet mirror and cast no live shadow.** They get a painted ground shade. **Changed since:** on High they are in the shadow picture that is drawn once, and the tea seller, who moves, casts a live one. Only the stall's bulb and the diyas may be mirrored.
5. **`Always dusk` never shows a festival.** Tests run in that mode.
6. Reduced motion stops everything that moves. Nothing flashes. What the world says in Kannada or by a picture is also said in text outside the canvas.
7. No real shop, temple, bus or college names, logos or idols. Unconfirmed facts are left out.
8. **Someone who reads Kannada approves every word** before it ships.

## Phase 1 — The red Institute

**Why first.** A 390 × 844 phone sees about 12.7° either side of the middle on arrival, which is the Institute and almost nothing else.

- **Walls:** multiply the stored vertex colour of the `Limestone` mesh by a dull laterite red, starting at `#b4472e` and settled by eye. Only for vertices with |x| < 7.5 and z from −27 to −17. **Do not change `materials.json`:** the Company uses 700 triangles of the same finish. Mark each geometry once painted, because the scene is cached and its finishes are applied again on every visit and quality change. High and Low are separate scenes.
- **Trim** (`Limestone trim`) stays pale.
- **Names:** one plane, 12.4 × 0.88 m at (0, 6.43, −17.86), on the empty band above the columns. ಹುಬ್ಬಳ್ಳಿ on the left, ಧಾರವಾಡ on the right, each at most 4.6 m wide. Pale letters on dark red, with a soft glow that follows `air.lamps`.
- **Font:** a small self-hosted subset of an open-licence Kannada font, with its licence file. Noto Sans Kannada is the candidate. The subset must keep the tables that join letters.
- **Labels:** the live city is called Hubballi–Dharwad in Settings and in `CityNote`.
- **Style:** `STYLE.md` says nothing on a facade but the signs is saturated. This phase changes that rule for the Institute only. Orange still belongs to the signs.
- **Pictures to take again:** `plaza-wide.webp`, `plaza-tall.webp`, `public/share.jpg`, and the `figure-*` cut-outs if they show the old stone.

**Passes when**
- Both names can be read at 1280 × 720 on High and 390 × 844 on Low, at dusk, noon and night. They come to about 20 pixels tall on a phone, so **test this before anything else. If they cannot be read, stop and rethink.**
- Painting twice gives the same colour, and a vertex on the Company does not change (one small test).
- The four door signs look as before, and the plaza still opens if the font fails.
- It adds at most 1 draw (2 on High with the mirror).

**What was built differently**
- The names sit nearer the middle, at 34.5% and 65.5% of the band. Further apart, he hid ಧಾರವಾಡ in the wide landing picture. The tall one still shows only ಹುಬ್ಬಳ್ಳಿ.
- The band uses the same unlit material as the door signs, so it needs no new shader. It does not brighten with `air.lamps`, and it did not look like a screen at noon.
- The red is lighter than `#b4472e`, which turned almost black at dusk. `src/universe/laterite.ts` holds the value. It paints vertices by their distance from the Institute instead of a box.
- The arrival card and the screen-reader arrival message say Hubballi–Dharwad, so the names are also in English text.
- Landing pictures: the old camera was recovered by matching the old pictures, today's plaza was rendered from there, and the unchanged `figure-*` cut-outs were laid over it.
- Font: Noto Sans Kannada, weight 800, from Google Fonts with only the letters of the two names (5,456 bytes, SIL OFL 1.1). Phase 2 replaced it with one that also has the letters of ಚಹಾ (6,140 bytes). Phase 3 needs a new subset.

## Phase 2 — A chaha stall and one parked auto

**Built differently from the list below:** the auto stands at (4.8, 0, −14), turned −35°, on the other side of the path, because the stall hid it at (−8.5, −17). *Chaha* stands beside ಚಹಾ on the board, not below it, so both can be larger on a low board. Walking behind the stall made the camera jump 1.06 m in one frame, so outdoors it now also looks towards where he walks and closes in early.

- **Stall:** centre **(−5.5, 0, −14)**, 2.4 m wide, 1.8 m deep, at most 2.5 m high, facing the plaza. Its right edge is at x = −4.3, clear of the Institute's sign, door and columns. A computer sees all of it on arrival and a phone about half. Counter, sloped awning, kettle, glasses, one warm bulb that follows `air.lamps`, and slow steam. The board says **ಚಹಾ**, with *Chaha* below it, the local word. **Changed on 2026-12-26:** the owner asked for somebody to serve the tea, so a seller now pours chaha behind the counter ([ADR 0025](0025-street-things.md)).
- **Auto:** one, parked, centre **(−8.5, 0, −17)**, turned about 35°. Black, with a thin yellow band low down, as in the one photo found of autos at Hubballi station. An invented number, no maker's badge, no engine sound.
- **Colliders:** one box each, in `GroundColliders`. The stall's covers its whole awning, so the camera never passes through the cloth. `campus-colliders.json` is not touched.
- **Sound:** a quiet `'kettle'` hum near the stall. `mixer.ts` needs its own branch for it, or it is silent.
- **Room for it:** try up to 3 draws and 3,000 triangles for both on High, and settle the limit against the baseline. On Low the stall takes the patrol drone's place, if the owner agrees. **Measured since:** that saves nothing on arrival, because the drone is not in the phone's view. [ADR 0024](0024-chaha-seat-and-auto.md) proposes a new limit instead, and a better place for the auto.

**Passes when**
- He can walk to the Institute by keys and by touch, cannot walk through either, and the camera does not jump beside them.
- The Institute's sign, door and both names are fully visible from the arrival point, and the tour is unchanged.
- The stall looks right from 2 m, not only from far away.
- **The owner recognises the auto as Hubballi's from two unlabelled pictures. If not, it is left out** and the stall ships alone.

## Phase 3 — Kannada shop boards and the indoor map

- **Boards:** the 16 shops around the plaza get generic local trades, Kannada first and larger, English below. Only the name strips in `city-d`, `city-e`, `city-low-d` and `city-low-e` change. `ground_textures.py city` needs Pillow, which is not on this PC, and Pillow needs Raqm to join Kannada letters. A browser script that repaints the strips avoids both. If it is used, `STYLE.md` must say to run it after `ground_textures.py city`.
- **Map:** an ink survey sheet of Hubballi–Dharwad in the Institute, in the manner of `InstituteDrawings.ts`: the road between the cities, the railway, **Unkal Lake, Nrupatunga Betta**, JCET and Tanvo. No room is baked again. Positions come from a source, or the sheet says it is not to scale.

**Passes when**
- Old and new pictures differ only inside the 16 strips, `check-blender-universe.mjs` passes and the download stays under 7.0 MB.
- The door signs are still the brightest boards on arrival.
- The map can be read at reading distance, and its content is also in text.

## Phase 4 — Two festivals, ready by mid-March 2027

`festivals.ts` holds one short table. Each row has a start, an end, a source and whether the owner has confirmed it. **An unconfirmed row shows nothing, and so does a year that is not listed.** Days are counted in `Asia/Kolkata`.

| Festival | Days | Source | Confirmed |
|---|---|---|---|
| Colour day (Rangapanchami) | 26 March 2027 | Worked out, see below | **Not yet** |
| Deepavali | 28–30 October 2027, main night the 29th | Drik Panchang; Karnataka holiday list | Dates checked, owner to approve |

- **Why 26 March.** Calendars give Saturday 27 March. Hubballi played a day before the calendar in [2025](https://hubballitimes.com/police-department-prepared-for-peaceful-holi-celebrations-n-shashikumar) (18 March) and [2026](https://hubballitimes.com/holi-no-chigari-buses-today/) (7 March). Confirm it from the owner, or from the police notice about a week before.
- **Dharwad's day** is not confirmed. The 2026 bus notice names both cities. Ask the owner.
- **National Holi (22 March 2027) shows nothing**, because it is not Hubballi's main colour day.
- **Colour day:** soft patches of coloured powder on the paving, off the four paths, and the plaza's shared answer to a chime takes those colours. The relay is not touched.
- **Deepavali:** about 64 small clay lamps in one draw, on the planter rims and the stall's counter. They swell slowly, as in `PlazaAnswer.tsx`.
- `CityNote` names the festival. Both effects stay mounted with nothing to draw on other days, so a festival does not cause a stutter.

**Passes when**
- With a fixed clock, nothing shows a minute before or after, and a visitor in another time zone sees the same.
- `Always dusk`, an unconfirmed row and an unlisted year show nothing.
- With reduced motion the lamps are steady. Paths and doors stay clear.
- It adds at most 2 draws on High and 1 on Low while a festival runs.

## Left out, and why

Sightlines were measured on `campus-v2.glb`, counting leaves as solid.

- **Unkal Lake and Nrupatunga Betta outdoors.** From the arrival point 0% of a lake 62–116 m away can be seen, and at most about 28% from the two edge spots tried. Hedge, trees and city blocks stand in front. They go on the indoor map.
- **Moving autos.** The 43.2 m lane runs through tree trunks. The 46.5 m lane is clear, but from the arrival point the hedge hides everything up to 1 m high.
- **The stall at (15.8, 8.6).** It is 90° to the right on arrival, and the picture ends at 41°.
- **The bus corridor's lights**, which would be hidden like the lake.
- **Festival dates for 2028–2036.** Add a year when it has been checked.

## What only the owner can settle

1. The red Institute, which changes the first screen and the link picture. **Approved 2026-12-26.**
2. The Kannada, word by word. **ಹುಬ್ಬಳ್ಳಿ and ಧಾರವಾಡ confirmed 2026-12-26.** The words of later phases are still open.
3. The colour day in Hubballi, and in Dharwad.
4. A slightly higher limit for phones, instead of the stall in place of the drone ([ADR 0024](0024-chaha-seat-and-auto.md)).
5. A few of their own photos of a chaha stall, an auto and a shop street, for reference only.

## Checks before each phase is called done

`python scripts/check-kit.py`, every `scripts/check-*.mjs`, typecheck, lint, build and the full Playwright run. Look at real Chrome pictures on High at 1280 × 720 and Low at 390 × 844. Write the measured draws, triangles and download in `TASKS.md`, with what was not tested.

## Known weak points

- The shapes stay European. Without Blender, the Institute is still a classical hall and the skyline is still office blocks.
- The windows inside the rooms are baked pictures and will show the old stone and shops.
- The stall and auto are simple shapes beside a baked campus, and may look plain.
- Positions here are calculated and have not been seen on screen.
