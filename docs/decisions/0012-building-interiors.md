# ADR 0012 — Rooms inside the buildings

**Status:** Proposed. The owner asked for this work on 2026-12-23 and will review the rooms before release. Extends [0010](0010-srujan-universe.md) and [0011](0011-one-click-entry-and-dusk-plaza.md).

## Context

Each building opened a text panel at its door. The owner's original idea was places visitors walk into to learn about school, work and projects.

## Decision

1. **Entering a building moves the avatar into a room.** The same canvas, avatar and controls continue. The plaza is hidden, not unloaded.
2. **The text panel stays.** "Read details" (or E) opens it anywhere in the room, so nobody has to find a spot on the floor. Standing at a display names that display. "Back to plaza" is always visible.
3. **Rooms share one contract**, `src/universe/interiors/types.ts`: size, solid furniture, exhibits and a scene. Text comes from `portfolio.json`.
4. **Rooms are procedural.** They add no models, images or licences.
5. **Rooms sit 60 m below the plaza** over a permanent floor, so the two never collide and arriving early never means falling.
6. **A room that fails to draw** returns the visitor to the door and opens the text panel.

## Consequences

- Reading a building takes one more step than before. "Skip to info" still goes straight to the text.
- The plaza lights and mirror are removed indoors, so each room lights itself. A short fade covers the change.
- `docs/12-PERFORMANCE.md` budgets apply to rooms as well.
