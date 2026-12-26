# ADR 0018 — A soundscape without audio files

**Status:** Accepted. The owner asked for it on 2026-12-25 and approved a 40-second demo the same day. It replaces two points of [ADR 0007](0007-studio-quality-and-sound.md): that nothing loops, and that hiding the tab turns sound off.

## Decision

1. **Every sound is synthesised** with the Web Audio API from noise and oscillators, in `src/sound/synths.ts`. There are no downloads and no licences to track.
2. **Sound is on from the visitor's first click or key press in the world.** The owner asked for this on 2026-12-26. Before that, it stayed off until turned on. Browsers allow no sound earlier, and someone who only reads the page hears nothing. Turning it off in Settings is remembered on that device. The button in Settings is now called "Sound", because it covers more than the studio.
3. **The world reports and the mixer decides.** The scene says that a foot landed, a door moved or where the drone is. `soundscape.ts` ignores it while sound is off. `mixer.ts` knows nothing of React or Three.js, so tests render it offline and measure the samples.
4. **Footsteps come from the feet.** The animator reports when a shoe meets the ground, so steps keep time at any speed and frame rate.

| Place | Underfoot | Echo |
|---|---|---|
| Studio, Contact | Wood | None |
| Plaza | Stone, with a splash that follows how wet it is | None |
| Institute | Wood, because its floor is parquet | Long |
| Workshop | Concrete | Short |
| Company | Concrete | None |

5. **Weather follows Hubballi.** Rain and wind grow with `climate.rain`, and a calm day keeps a faint breeze. Indoors they are quieter and duller. Weather codes from 95 bring distant thunder every 16 to 45 seconds. It is never seen, because the site must not flash. "Always dusk" has the breeze only.
6. **The drone, the printer, the doors and the chaha stall's kettle have a place** through `PannerNode`, heard from the camera. The printer's pitch follows the speed of its head. With reduced motion the head stands still and only its fan is heard.
7. **A world that stands still is silent**: while a text panel is open, off screen, or in a hidden tab. Sound carries on when the visitor returns.

## Consequences

- Wind follows the rain, not a measured wind speed. Open-Meteo has one, if a dry gale should be heard.
- The levels were set by A-weighted measurement of offline renderings. The owner then approved them by ear, from the demo.
- Rendering 40 seconds with everything in it took 2.0 seconds on the development PC, about 5% of one core. A phone has not been measured.
