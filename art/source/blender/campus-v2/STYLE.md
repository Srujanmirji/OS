# Campus v2 art direction

Blue hour after rain, on a real university and business campus. The sky is cool and dim, stone and brick are lit from low angles, and every warm light has a visible source. Rooms behind the glass are furnished. Each building must be recognisable as a black silhouette. **The signature is lit rooms reflected in wet paving**, so keep glass near eye level and leave the ground in front of it clear.

## The four buildings

| | Institute, 13 x 8 m | Company, 8 x 8 m | Workshop, 12 x 10 m | Contact, 7 x 7 m |
|---|---|---|---|---|
| Character | Contemporary-classical campus hall | Slim office tower | Maker studio | Garden pavilion |
| Silhouette | Long, level and symmetrical: colonnade, deep cornice, set-back attic | Tall and vertical: fins past the roof line, one or two cut-out terraces | Sawtooth of three north lights | Thin floating roof and one slender mast |
| Height | 8.5 to 9.5 m | 17 to 19 m | 5.5 m eaves, 7.5 m peaks | 4.6 m roof, mast to 11 m |
| Main finishes | Limestone, Limestone trim, Granite plinth and steps, Bronze doors | Clear glass, Blue glass, Blackened steel, Bronze entrance | Brick, Corten, Blackened steel, Granite plinth | Walnut, Clear glass, Board concrete, Concrete roof |
| Ground floor | Columns on the footprint edge, wall recessed 1.2 m or more, three granite steps | 4.5 m glazed lobby with the reception visible | Glazed workshop door about 4 x 3.2 m beside the entrance | Glass corner, walnut core, solid walnut or glazed door |
| Rooms | library, classroom, office | lobby below; office, meeting, late shift above | workshop, late shift | lounge, lobby |
| Light | Column uplights, soffit downlights, wall lights | Floors lit unevenly, terrace strip lights, lobby glow | Gooseneck and wall lights, glowing roof lights | Warm walnut soffit with a strip at its edge, amber mast tip |
| Avoid | Pediment kitsch, columns at even spacing across the door | A uniform grid with every window lit | Clean new brick with no pipes or vents | A second storey |

**Plaza.** Dark granite slabs with herringbone paths, flush kerbs, granite planters with real mulch and shrubs, benches, bollard lights, bins and bike racks. Keep the round centre with a bronze inlay. **City.** Towers of three or four heights and widths with setbacks, crowns and gaps, 43 m or more from the centre. Fade them with vertex tint and leave the west low for the afterglow.

Orange (`#ff6a00`) belongs to the signs. Lamps are amber. Nothing else on a facade is saturated, except the Institute: the game paints its `Limestone` walls laterite red and hangs a dark red band with the city names above its columns (`src/universe/laterite.ts`, ADR 0023). Its `Limestone trim` stays pale.

## Fixed by gameplay

- Origin at the footprint centre on the ground; door on Blender -Y, which exports as glTF +Z. Take sizes from `kit.size(id)`.
- **Sign.** The game draws a 3.2 x 1 m sign centred 3.39 m up, 0.328 m outside the footprint. `m.sign_and_door(title, depth)` builds its plate and both anchors. Nothing may stand in front of the plate, columns stay at |x| >= 2.0 m beside it, and anything above it starts at 4.15 m or higher.
- The collider is the whole footprint box, so recesses, steps and columns belong **inside** the footprint. Outside it, parts lower than 2.4 m may project 0.12 m at most. Report anything bigger as a needed collider. Canopies outside the footprint need no collider at 4.15 m and above.
- `grounds.py` owns `Spawn_Plaza` (0, -4, 0) and `Plaza_Signpost` (-6.9, 3.6, 0) in Blender coordinates. The game and the check script repeat both. Its plates hang above 2.5 m, over the follow camera, and the check script fails if one covers a door sign on a straight approach. Keep the four 3.9 m wide paths clear. Take tree and lamp positions from `kit.planting` and `kit.lamps`, already converted to Blender (x, y), because the game has colliders there.
- **Follow camera.** It rides about 2.2 m up, 5 m behind the player. Inside the campus no leaves may hang between 1.5 and 2.95 m (`CANOPY` in `grounds.py`). Colliders for slim things such as trunks, lamps and the signpost end below 1.25 m: they stop the player without yanking the camera in.
- **Rooms.** Interiors stay inside the footprint and never overlap; `kit.finish()` refuses both. At a glazed corner the front facade owns the corner room: the side glazes that stretch with `rooms_per_floor=0` or `interior=False` and starts its own rooms behind it. On the 8 m tower keep rooms 3.2 m deep or less.
- Ground surfaces have a top and **no underside**: use `slab()` or `box(omit="bottom")`. The puddle mirror looks up from below. Keep stacked surfaces 8 mm or more apart.

## Budgets

| Module | High triangles | Low triangles | Finishes |
|---|---|---|---|
| Each building | 25,000 | 8,000 | 12 |
| Grounds: plaza, trees, street furniture and city | 110,000 | 34,000 | 17 |

The whole campus must stay within 180k / 60k triangles, 60 draws and a 7 MB download. The current figures are in `art/universe-manifest.json`; only about 0.3 MB, 2,000 High triangles and two draws are left, so **do not add finishes or textures without removing others.**

High draws `Core` + `HighOnly`; Low draws `Core` + `LowOnly`. Bevelled boxes, tubes and turned parts create both versions themselves. Put parts that Low can lose inside `with m.high():`. A plain part lands in `Core`. The sample bay draws 33% of its triangles in Low, which is just enough at full budget, so check the Low count early.

**Moving doors.** Build a leaf inside `with m.leaf("Name_Leaf", hinge):`, or pass `opens` to `m.door()`. The export gives it a `Name_Leaf_High` and a `Name_Leaf_Low` node with the origin on the hinge. Each finish on a leaf costs a draw. Hinges and handles are repeated in `src/universe/entrance.ts`, and the check script compares them.

## Working

```bash
B="/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 --python campus.py --"
$B preview institute --out DIR --sky kloppenheim_07_puresky_1k.hdr --views eye,three-quarter,close   # add --low, --fast
$B export company --out /tmp/company.glb                       # one module, unpacked
bash ../../../../scripts/export-blender-universe.sh             # the whole campus, packed
node ../../../../scripts/check-blender-universe.mjs --print     # figures for the manifest
```

`build_campus.py` builds `institute.py`, `company.py`, `workshop.py`, `contact.py` and `grounds.py`, which calls `city.py`. Each has `build(kit)` returning `kit.finish(m)`; see `sample_bay.py`. Name a building's module and sign with its title from `buildings.ts`, such as `kit.module("Institute")`. Build everything through the module, since the export ignores loose Blender objects. Openings are `(centre x, bottom z, width, height)` and are cut by `m.wall()` before `m.window()` or `m.door()` fills them. Judge every facade at eye level first, then check the sides and roof in the three-quarter view, then Low.

Details that make it real: 10 to 15 mm bevels on stone, 200 mm or deeper reveals, a plinth where walls meet the ground, a coping where they meet the sky, and a pipe, vent, light or closer wherever a real building has one. Repeat windows, never rooms.

The street shops are sixteen pictures painted by `shops.py` into the city atlas, with generic trade names only. `city.py` always places whole shops, so no name is cut at a corner.

## Runtime contract

- `materials.json` drives both the previews and `src/universe/campusTextures.ts`, matched by material name. Its `note` explains colour spaces and UVs. The GLB has no images, because the site's security policy blocks the `blob:` URLs that GLTFLoader makes from embedded ones.
- High shows `HighOnly` and Low shows `LowOnly`, never both. Low downloads only colour maps, and takes each finish's `low` override, because it has no environment map, no shadows and a smaller city atlas.
- `"ground": true` marks finishes that the puddle mirror must not draw. `Strip light` is one: thin bright lines break into speckle when mirrored. `Paving`, `Light paving` and `Asphalt` get the wet shader.
- Building heights in `buildings.ts` drive the click picker and colliders. The check script compares them with the art.
- `campus-colliders.json` comes from `grounds.colliders()`. The game reads it, so anything solid added to the walking area needs a box there. The check script fails when a planter box leaves its wall.
- `scenes[0].extras.lights` lists suggested lamps. The game does not use them yet; the baked glows carry the effect.

Texture sources: Poly Haven, CC0 (`granite_tile`, `brushed_concrete`, `concrete_slab_wall`, `herringbone_pavement`, `american_walnut_veneer`). Everything else is generated by `textures.py`, `ground_textures.py`, `shops.py` and `rooms.py`.
