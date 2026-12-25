# ADR 0023 — Hubballi–Dharwad: local place, plan and real-date festivals

**Status:** Proposed (implementation blueprint). Recorded on 2026-12-26 for phased implementation.

## Goal

Root **Srujan Universe** unmistakably in **Hubballi–Dharwad**—turning an anonymous campus skyline into a place nobody else can copy:
- A steaming **chai stall (`ಚಹಾ · CHAI`)** on the plaza edge with warm spatial kettle sound.
- **Black-and-yellow auto-rickshaws** cruising the perimeter avenue beyond the campus wall.
- **Unkal Lake (`ಉಣಕಲ್ ಕೆರೆ`)** and **Nrupatunga Betta (`ನೃಪತುಂಗ ಬೆಟ್ಟ`)** on the western afterglow horizon, with the twin-city **BRTS corridor** light ribbon toward Dharwad.
- **Terracotta diyas (`ದೀಪಗಳು`) at Diwali** and **gulaal colour at Holi** on their actual Indian calendar dates in `Asia/Kolkata`.
- A drawn architectural & cartographic **Plan of Hubballi–Dharwad** hung indoors, plus bilingual **Kannada + English street shopfronts** in the city atlas.

---

## Non-Negotiable Constraints & Budgets

1. **PRD & AGENTS.md compliance** (`docs/01-PRD.md`, `AGENTS.md`, `docs/14-QA.md`):
   - Primary portfolio journey, Quick Access, direct no-WebGL routes (`/about`, `/projects`, `/resume`, `/contact`), keyboard navigation, and `prefers-reduced-motion` must remain 100% intact.
   - Nothing is fabricated: no trademarked or real third-party shop names (generic trades only), no invented achievements, and festival states follow real `Asia/Kolkata` dates when `Live from Hubballi–Dharwad` is active.
   - No strobing or rapid flashing anywhere (`docs/decisions/0017-living-city.md`, `0021-chimes.md`).
2. **Static Campus GLB Budget (`scripts/check-blender-universe.mjs`, `art/universe-manifest.json`)**:
   - Current `campus-v2.glb`: `3,482,772 / 3,500,000` bytes (`~17 KB` left), High `177,861 / 180,000` triangles (`2,139` left), Low `56,864 / 60,000` triangles, High `58 / 60` draws (`2` left), total download `6,679,528 / 7,000,000` bytes (`~320 KB` left).
   - **Rule:** Do **not** bloat `campus-v2.glb` or add new finish entries to `art/source/blender/campus-v2/materials.json`. Build the new outdoor pieces as compact procedural Three.js/GLSL modules (following `src/universe/PlazaLife.tsx` and `src/universe/interiors/WorkshopMachines.tsx`) and keep any regenerated `city-d.webp` / `city-e.webp` textures within the 7.0 MB total download cap.
3. **Coordinate & Clearance Rules (`art/source/blender/campus-v2/STYLE.md`, `grounds.py`)**:
   - Blender `(x, y, z)` maps to Three.js game `(x, z_blender, -y_blender)` (`Y` is up in game coordinates).
   - `Spawn_Plaza` is `[0, 0, 4]`; `Plaza_Signpost` is `[-6.9, 0, -3.6]`.
   - All four `3.9 m`-wide approach paths (`|x| < 1.95 + 0.35` or `|z| < 1.95 + 0.35` out to each doorstep) must remain 100% clear of colliders.
   - Nothing may stand in front of the four `3.2 × 1.0 m` door signs (`y = 3.39 m`) along approach sightlines.
   - Patrol drone circles `[9.1, -9.1]` at radius `3.4 m`, height `4.0 m`.

---

## Phased Architecture & File Plan

### Phase 1 — Twin-City Naming & Real-Date Festival Calendar
- **Files**:
  - `src/universe/festivals.ts` *(new)*
  - `src/universe/climate.ts`
  - `src/universe/useLiveCity.ts`
  - `src/universe/CityNote.tsx`
  - `src/experience/StudioEntry.tsx`
- **Specification**:
  - Keep `HUBBALLI` coordinates at `15.36° N, 75.12° E`, `timeZone: 'Asia/Kolkata'`, and update display copy to **Hubballi–Dharwad** (`Live from Hubballi–Dharwad` in Settings; `Hubballi–Dharwad` in `CityNote`, keeping any existing test selectors or updating `tests/city.spec.ts` intentionally).
  - Implement `festivalAt(timeMs: number): 'diwali' | 'holi' | null` using `Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' })` (`YYYY-MM-DD`) against an explicit multi-year Panchanga table (2026–2036):
    - **Diwali** (3-day window — Naraka Chaturdashi, Lakshmi Puja, Balipratipada):
      - `2026`: `2026-11-07` .. `2026-11-09`
      - `2027`: `2027-10-28` .. `2027-10-30`
      - `2028`: `2028-10-16` .. `2028-10-18`
      - `2029`: `2029-11-04` .. `2029-11-06`
      - `2030`: `2030-10-25` .. `2030-10-27`
      - *(extend cleanly through 2036)*
    - **Holi** (2-day window — Holika Dahan & Rangwali Holi):
      - `2026`: `2026-03-03` .. `2026-03-04`
      - `2027`: `2027-03-22` .. `2027-03-23`
      - `2028`: `2028-03-11` .. `2028-03-12`
      - `2029`: `2029-02-28` .. `2029-03-01`
      - `2030`: `2030-03-19` .. `2030-03-20`
      - *(extend cleanly through 2036)*
  - When `isLive` is `false` (`Always dusk`), `city.festival` is `null` so the baseline dusk plaza stays identical for all non-city tests.
  - When active, `CityNote` appends a quiet line or phrase (`Diwali` / `Holi`) without clutter.

### Phase 2 — The Plaza Chai Stall (`ಚಹಾ · CHAI`)
- **Files**:
  - `src/universe/ChaiStall.tsx` *(new)*
  - `src/universe/UniverseCanvas.tsx`
  - `src/sound/synths.ts`, `src/sound/mixer.ts`
- **Specification**:
  - **Position**: Place in an open plaza corner pocket clear of all four paths, planters (`±13.5`), benches (`radius 9.35`), bike rack (`[-18.2, -8.1]`), signpost (`[-6.9, -3.6]`), and door-sign sightlines—for example `[15.8, 0, 8.6]` facing the central medallion, verified with a route-clearance check.
  - **Geometry & Draws (at most 2 draws)**:
    1. Merged vertex-painted `MeshStandardMaterial` (`mergeGeometries`, freed on unmount): weathered blue-and-teak wooden counter, sloped awning on slim steel poles, brass samovar/kettle, glass biscuit jars, wooden stool/crate, and tray of cutting-chai glasses.
    2. Fascia & atmosphere: small `CanvasTexture` board reading **`ಚಹಾ · CHAI`** (font stack: `'Nirmala UI', 'Noto Sans Kannada', Archivo, system-ui, sans-serif`), a warm hanging bulb whose emissive tracks `air.lamps`, and soft rising **kettle steam** wisps (`AdditiveBlending` or soft alpha shader, frozen under `reducedMotion()` and omitted on `Low` if needed).
  - **Physics & Spatial Audio**:
    - Add a matching `<CuboidCollider>` in `UniverseCanvas.tsx` (kept compact or `< 1.25 m` / properly boxed so the follow camera never snags awkwardly).
    - Add a quiet `'kettle'` hum kind to `mixer.ts` / `synths.ts` (`soundscape.hum('kettle', spot)`): gentle low-level simmer audible only within ~4.5 m of the stall.

### Phase 3 — Black-and-Yellow Auto-Rickshaws
- **Files**:
  - `src/universe/PlazaAutos.tsx` *(new)*
  - `src/universe/PlazaLife.tsx`
- **Specification**:
  - Author a crisp low-poly vertex-painted auto-rickshaw (`~350–450` tris): golden-yellow lower body & front mudguard, black canvas hood, windscreen frame, 3 wheels, single round centre headlamp, and red tail-lamps.
  - Render 4–6 autos in **1 instanced opaque draw** (+ **1 instanced additive headlamp/taillamp draw** scaled by `air.lamps` on `High`), travelling smoothly along the outer asphalt perimeter road (`|x|, |z| ≈ 43.2 m`, outside the `39.75 m` campus wall and clear of street tree trunks at `42.3–43.7 m`, or at `46.5 m` in the avenue lane).
  - Under `reducedMotion()`, autos remain stationary in their lane (`time` does not advance).

### Phase 4 — Unkal Lake & Nrupatunga Betta Outlook
- **Files**:
  - `src/universe/UnkalHorizon.tsx` *(new)*
  - `src/universe/UniverseCanvas.tsx`
- **Specification**:
  - Place in the open north-west / west afterglow sector (`direction (-0.55, -1)` in game `XZ`, distance `62–116 m`, where `city.py` already keeps towers low):
    - **Unkal Lake**: Flat water plane/arc (`y ≈ -0.04` outside the campus) with a custom `ShaderMaterial` sampling `duskHorizon()`, subtle wind ripples (`air.time`), solar/lunar water sheen, and a curved string of tiny warm embankment lights (`air.lamps`).
    - **Nrupatunga Betta**: Broad Deccan hill ridge rising behind the lake (`radius ~112 m`), catching height-aware horizon fog (`HORIZON`) with a warm hilltop pavilion pinpoint light after dusk.
    - **Twin-City BRTS Ribbon**: Distant warm/white moving headway lights linking Hubballi toward Dharwad along the base of the ridge (static under `reducedMotion()`).

### Phase 5 — Diwali Diyas & Holi Gulaal
- **Files**:
  - `src/universe/FestivalEffects.tsx` *(new)*
  - `src/universe/campusMaterials.ts`
  - `src/universe/SrujanUniverse.tsx`
  - `src/universe/UniverseCanvas.tsx`
- **Specification**:
  - **Diwali (`city.festival === 'diwali'`)**:
    - Single `InstancedBufferGeometry` (`~140–180` diyas on `High`, `~64` on `Low`): small terracotta oil bowls with warm amber shader flames lining the four granite planter ledges, the outer brass ring of the central medallion (`radius ~7.05 m`, off the walking paths), the Institute entrance steps edge, and two diyas on the Chai Stall counter.
    - Visible in `WetStoneMirror` so puddles reflect warm rows of light.
    - Smooth sinusoidal breathe (`0.85..1.0`), zero rapid flicker, completely steady when `reducedMotion()` is true.
  - **Holi (`city.festival === 'holi'`)**:
    - Add uniform `uHoli` (`0` normally, `1` on Holi) to `wetShader` in `src/universe/campusMaterials.ts`: procedurally scatter soft, organic **gulaal pigment drifts** (magenta/gulabi, turmeric yellow, marigold orange, indigo) across the paving stone using existing `uNoise` channels so zero new textures are downloaded.
    - In `FestivalEffects.tsx`, emit a gentle, slow-settling cloud puff of coloured gulaal particles near the plaza medallion when a visitor chimes (`crowd.watch`), skipped when `reducedMotion()` is true.

### Phase 6 — Indoor "Plan of Hubballi–Dharwad" & Bilingual Street Shopfronts
- **Files**:
  - `src/universe/interiors/HubballiDharwadPlan.ts` *(new)*
  - `src/universe/interiors/Institute.tsx` (or `Company.tsx`)
  - `art/source/blender/campus-v2/shops.py`
- **Specification**:
  - **Indoor Survey Print (`HubballiDharwadPlan.ts`)**:
    - Procedural `CanvasTexture` drawn in the sepia-ink, bevel-mounted architectural style of `src/universe/interiors/InstituteDrawings.ts`:
      - Depicts the **Hubballi–Dharwad** twin-city corridor (PB Road / BRTS spine NW to Dharwad), **Unkal Lake** with copper-plate water hatching, **Nrupatunga Betta** contour lines, railway junction lines, compass rose, scale bar, and factual markers for **JCET, Hubballi** and **Tanvo**, titled **`HUBBALLI–DHARWAD · ಹುಬ್ಬಳ್ಳಿ–ಧಾರವಾಡ`**.
      - Mount on an existing room print (e.g. `Drawing` in `Institute.tsx`, either pairing the elevation and city plan as a diptych on one mounted sheet or dedicating the sheet cleanly) with **zero room GLB rebake**.
  - **Bilingual Street Shopfronts (`art/source/blender/campus-v2/shops.py`)**:
    - Update `SHOPS` in `shops.py` to 16 generic Hubballi–Dharwad street trades with bilingual Kannada + English fascia titles (e.g. `ಚಹಾ · Chai`, `ಪೇಢಾ · Pedha`, `ಖಾನಾವಳಿ · Meals`, `ಬೇಕರಿ · Bakery`, `ಪುಸ್ತಕ · Books`, `ಬಟ್ಟೆ · Cloth`, `ಹೂವು · Florist`, `ಔಷಧಿ · Pharmacy`, `ದರ್ಜಿ · Tailor`, `ಸೈಕಲ್ · Cycles`, `ಮುದ್ರಣ · Printer`, etc.) using a Kannada-capable font fallback (`Nirmala.ttc` / `NotoSansKannada` + `archivo.woff2`).
    - When Python with `numpy` and `Pillow` is available, run `python3 art/source/blender/campus-v2/ground_textures.py city` to refresh `city-d.webp`, `city-e.webp`, `city-low-d.webp`, and `city-low-e.webp`, and verify `node scripts/check-blender-universe.mjs` passes under `7.0 MB`.

---

## Verification & Release Gate

1. `python3 scripts/check-kit.py` (must still report 16 skills and 19 top-level `docs/*.md`).
2. `npm run typecheck`, `npm run lint`, and `npm run build` (plus Vercel-only file build check if `.vercelignore` paths are touched).
3. All `node scripts/check-*.mjs` checks, especially `node scripts/check-blender-universe.mjs` and `node scripts/check-entrance.mjs`.
4. `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`:
   - Existing 105+ tests pass without regression (`Always dusk` remains visually & behaviourally stable).
   - New tests in `tests/city.spec.ts` verify:
     - `Hubballi–Dharwad` live city note.
     - Fixed IST clock on Diwali (`2026-11-08T19:30:00+05:30`) mounts diyas and notes Diwali.
     - Fixed IST clock on Holi (`2026-03-04T11:00:00+05:30`) activates Holi state and notes Holi.
     - Chai stall collider leaves all four door approaches and tour shots clear; `prefers-reduced-motion` freezes auto-rickshaws, steam, and puffs.
   - Zero console/page errors and zero axe accessibility violations at `375 px` and `1280 px`.
5. Visual inspection of High and Low captures at dusk, noon, Diwali night, Holi day, Chai Stall, Unkal Lake horizon, and indoor Hubballi–Dharwad survey sheet; record measured frame/draw figures in `TASKS.md`.
