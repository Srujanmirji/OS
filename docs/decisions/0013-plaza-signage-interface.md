# ADR 0013 — The interface is the plaza's signage

**Status:** Proposed. The owner approved a mockup on 2026-12-24 and will review the built screens before release. Replaces the visual direction in [04-UX-DESIGN.md](../04-UX-DESIGN.md); behaviour from [0010](0010-srujan-universe.md) to [0012](0012-building-interiors.md) is unchanged.

## Context

The owner said the interface looked bad next to the 3D world. A review found four causes: the first screen was a black page with an empty initials box, the stylesheet named Geist but no font file was ever shipped, project lists were plain underlined text, and the round map covered the scene on phones.

## Decision

1. **One idea: controls and text look like signs in the plaza.** Night plates with an orange lower edge for navigation, cream boards for reading, matching the signs and display boards in the 3D scene.
2. **Palette.** Night `#14151C`, plate `#1E2029`, board `#F6E9D2`, dim `#CDBFA9`, lamp `#FFB35C`, signal `#FF6A00`, ink `#1A1712`, soft `#5B4A38`. Orange marks actions and the current place only.
3. **Type.** Archivo variable (SIL Open Font License 1.1), self-hosted under `src/app/fonts/` with its licence. Names and places use the wide, heavy cut; body text uses the regular width. In-world signs wait for the font, then use the same face.
4. **First screen.** A still of the real plaza, captured from the running app, sits behind the name. The avatar stands in until the owner supplies a photo; a supplied photo appears as a framed portrait above the name.
5. **Map.** A street sign with one plate for each building replaces the round map. It sits at the lower left on a computer and runs along the bottom edge on touch screens. The moving position marker is removed.
6. **Reading panels and pages** use ruled rows with one arrow, never cards.

## Consequences

- The stills in `src/app/hero/` must be recaptured when the plaza's look changes.
- The font adds one 90 kB request. Text renders in the system face until it arrives.
- Measured contrast: board on night 15.2:1, dim on night 10.1:1, night on signal 6.3:1, ink on board 14.9:1, soft on board 7.1:1.
