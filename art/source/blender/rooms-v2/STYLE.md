# Room kit

Rooms are modelled by Python scripts in Blender 5, baked with Cycles and drawn by `src/universe/interiors/RoomShell.tsx`.
The aim is a frame that passes for a modern open-world game: human scale, bevelled edges, worn materials, light that
comes from lamps you can see, and clutter that says who works here.

`institute.py` is the finished example. `samples.py` shows every part of the kit. Start by reading both.

## Add a room

You need three things of your own and no shared file:

| File | Holds |
|---|---|
| `art/source/blender/rooms-v2/<id>.py` | `SIZE = (width, height, depth)` and `build(room)`. Optional: `VIEWS`, `FINISHES`, `LICENCES`, `LIGHTMAP_PX`, `ID` |
| `art/exports/rooms/<id>/` | Written by the export. Your own textures go here too, as `<name>.webp` |
| `src/universe/interiors/<Room>.tsx` | Reads the manifest, paints the boards, returns `<RoomShell>` |

Ids are `institute`, `company`, `workshop`, `contact` and `studio`. The four building rooms are preloaded
from the plaza by id. The studio is not: it is the first screen, so call `preloadRoom('studio', high)` from its own code
if something can load ahead of it.

```bash
# Look first. Previews go through the game's camera and film. About 10 s, plus 8 s a view.
Blender -b --factory-startup --python-exit-code 1 --python art/source/blender/rooms-v2/build.py -- <id> \
  --tier high --no-bake --preview <folder> --views "door,Panel 1"

# Then bake, compress and check. About 2 minutes. --samples 64 for a rough one.
bash scripts/export-rooms.sh <id> [--preview <folder> --views door] [--samples 384]

node scripts/check-rooms.mjs                      # every exported room
python3 art/source/blender/rooms-v2/compare.py <preview.png> <screenshot.png> <out.png>
python3 art/source/blender/rooms-v2/textures.py <poly-haven-folder> [name ...]   # only to change shared textures
```

`Blender` is `/Applications/Blender.app/Contents/MacOS/Blender`. Set `PYTHONDONTWRITEBYTECODE=1` to keep the folder clean.
`ROOMS_DRAFT=1` lets the check pass with one tier.

```tsx
import manifest from '../../../art/exports/rooms/<id>/manifest.json' with { type: 'json' };
const room = readManifest(manifest);
const makePrints = () => ({ 'Panel 1': paint(1024, 656, draw), Exit: makeSign('Way out', 'Back to the plaza') });
const Scene = ({ high }) => <RoomShell room={room} high={high} prints={usePrints(makePrints)} />;
export const Company = { size: room.size, solids: room.solids, exhibits: [{ title, ...room.spots['Panel 1']! }], Scene };
```

- `RoomShell` brings lights and reflections. Add no lamps, fog or environment beside it. Moving things may sit beside it
  as ordinary meshes; take their places from `room.anchors`, and give them `castShadow` on High.
- Keep `makePrints` outside the component. A new object dresses the whole room again.
- If a download fails, `RoomShell` shows bare walls with the boards, so the room still works.
- A `RoomShell` may be moved, not turned. The studio's floor is not centred on its origin, so wrap it in a positioned group.

## Axes

Metres. X right, Z up. The door is at -Y, and visitors look towards +Y. In glTF that is (x, z, -y).
Inside `with room.wall("left"):` you face that wall: x runs right, z up, y = 0 is the wall and -y comes towards you.
`with room.at((x, y, z), yaw, tilt, roll):` places a part. Every part has its front at -y. Wall pieces have their back at y = 0.

## Room API

| Call | Does |
|---|---|
| `room.solid(centre, size)` | Collider. Furniture adds its own unless `solid=False` |
| `room.spot(name, (x, y), radius)` | Reading spot, facing +y of the current frame |
| `room.print(name, finish, x, z, w, h)` | Board the game paints. Finish `Print` is lit paper, `Screen` glows, `Sign` keeps exact colours |
| `room.anchor(name, at)` | Named place for something the game moves |
| `room.lamp`, `spotlight`, `area` | Light. `avatar=True` also lights the visitor (four at most); one `key=True` spot gives him his shadow |
| `room.lightmap(density)` | Texels per metre inside, relative to walls. 0.4 for clutter, 1.4 for floors and table tops |
| `room.high` | False while building Low, so a part can spend less |

Shapes: `box`, `bar`, `cushion`, `extrude`, `tube`, `curve`, `lathe` (`soft=True` rounds the profile), `disc`, `slab`,
`panel`, `picture`, `quad`. `tint="#hex"` colours one part and costs no draw, so tint before you add a finish.

- `architecture`: floor, ceiling, wall, reveal, moulding, skirting, cornice, casing, panelling, slats, window, outlook, door,
  coffers, beams, radiator, socket, switch.
- `furniture`: bookcase, books, stack, table, desk, round_table, cabinet, front, chair, office_chair, sofa, armchair, pillow, stool.
- `fittings`: desk_lamp, floor_lamp, table_lamp, pendant, globe, picture_light, downlight, strip, framed_panel, monitor,
  wall_screen, keyboard, mouse, laptop, plant, rug, curtain, mug, papers, notebook, pen_pot, vase, carton, cable, wall_clock.

## Scale

Door 2.1 to 2.3 m. Ceiling 3.4 to 4.2 m, and always above 3. Desk 0.74, chair seat 0.46, coffee table 0.45, worktop 0.9,
sill 0.9 to 1.0, switch 1.1, socket 0.3, dado 1.1. Skirting 0.15. Books 0.2 to 0.3 tall. Every edge a visitor can
get close to has a bevel: 3 to 6 mm on furniture, 8 to 12 mm on beams and stone.

## Materials

`finishes.json` is the table; each entry says what it is for. One finish is one draw. Add your own through `FINISHES`,
with a new name. Colours that worked:

| Part | Finish and tint |
|---|---|
| Walls | Plaster, `#7f8776` sage, `#8c9488` grey green. Never pure white and never saturated |
| Trim and ceiling | Painted wood `#dcd4c2`, Plaster `#e8e1d2` |
| Timber | Walnut for old rooms, Oak for new ones, Dark walnut for frames only: large areas of it go black |
| Leather | `#7b4d33` tan. Darker than `#5b3a28` loses its shape |
| Upholstery | Fabric `#6b6f62`, `#5d6a58`, `#4b5560` |
| Metal | Brass or Black metal, not both everywhere |

One accent per room. Signal orange belongs to signs. No logos, titles or names on props.
Keep thin metal at 12 mm across or more. Thinner bars break into dots at a few metres.

## Light

1. Dusk through the windows: `window(light=36)` per square metre, blue, from one or two sides.
2. The room's own lamps: `globe` or `pendant`, 85 to 105 W each, one for about 25 square metres.
3. Pools where the story is: `picture_light` 26 W over each board, `desk_lamp` 12 W, `floor_lamp` 46 W.
4. One `downlight(..., key=True)` near the middle, 90 W, for the visitor's shadow.

Aim for a median near 0.4 in the line `baked ... median`. Below 0.2 the film turns shade to black.
Every pool of light needs a lamp the visitor can see. Leave corners darker than the middle.

## Lightmap

- The bake stores B = E / pi, the light a white matte wall sends back: direct and bounced, with no surface colour.
- Files hold t = sqrt(B / (B + 1)) as plain data, not sRGB. The shader reads B = t² / (1 - t²) and adds pi × B as irradiance.
- UV1, 2048 px on High and 1024 on Low, no mipmaps, 3 px between charts, WebP quality 95. Below 95 colour bleeds between charts.
- Glowing and clear finishes take no lightmap and neither cast light nor block it. Pair each with a `lamp` or `area`.
- The room is never lit twice. Real-time lights give it only a highlight, the reflection probe gives only its mirror
  image, and the visitor's shadow takes away the key light's share.
- `furnace.py` is the calibration room and `test_units.py` compares lamp units with three.js.

`grade.py` copies `src/world/grade.ts`, the vignette and the camera. Change them together, or previews will lie.
Low has no vignette, so its corners are 10 to 30 steps brighter than a preview.

## Rules from the camera

- It follows 3.4 m behind, 0.62 m to the right and up to 2.2 m high. Nothing taller than 1.2 m may stand in that path
  at a reading spot. `check-rooms.mjs` tests it. Tables are fine.
- Hang boards with their bottom edge at 1.45 m or higher, or the visitor's head covers the text. Stand him 1.75 m away.
- From the door, all boards must be in view at 1280 px wide, and the main one at 375 px. Along the far wall works.
- Text needs 4.5:1 against the lit board. Dark ink on `#eadfc9` passes; orange text does not.

## Budgets

High 90,000 triangles, Low 35,000, 40 draws. 2.5 MB a visitor for one tier: GLB, lightmap and every texture used, even
shared ones (4 MB for the studio). The Institute uses 47,000 triangles, 26 draws and about 2.1 MB.

## Before you call it finished

Look from the door, from every reading spot, back towards the door and close to the furniture, on High and Low, and
at 375 px. Ask of each frame:

- Could you say who uses this room, and what they were doing five minutes ago?
- Does every light have a source? Does every object touch what it stands on?
- Is anything floating, repeated at the same angle, or perfectly aligned that a person would have moved?
- Is there one place the eye goes first?
