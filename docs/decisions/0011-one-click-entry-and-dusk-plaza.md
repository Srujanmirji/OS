# ADR 0011 — One-click entry and the dusk plaza

**Status:** Accepted. The owner approved the look from test renders on 2026-12-23. Changes steps 2 to 4 of [0010](0010-srujan-universe.md).

## Context

"Enter Srujan Universe" only switched on walking, and "Use computer" refused until the avatar stood near the desk, so most visitors would not reach the plaza. The 3D also sat in a box above a row of buttons, and the plaza had flat light, no sky and no shadows.

## Decision

1. **One click.** "Enter Srujan Universe" walks the avatar along a clear route to the chair, trying a detour around the front of the desk (a few corners behind the furniture still ask the visitor to step out first), then runs the existing sit, boot and handoff phases. It is the same `start` event in the same state machine. "Walk there myself" keeps the manual route, where E, "Use computer" and clicking the PC still need the computer in reach.
2. **Full screen in page flow.** The studio section is one viewport tall and spans the page. It is not a fixed overlay and does not use the Fullscreen API, so vertical swipes and the wheel still scroll the page.
3. **Floating controls.** One bar holds Settings, Skip to info and Leave. A round map drawn from the plaza's own inlay replaces the row of travel buttons.
4. **Dusk light.** A gradient sky, a reflection probe baked from it, a low sun with shadows, lamp and door lights, and stone that mirrors the plaza.
5. **Two tiers.** High draws the mirror, shadows and point lights. Low drops all three and the probe, and gives its puddles a plain sheen. In Auto, touch devices always get low in the plaza, and a slow desktop steps down.

## Consequences

- Cancelling a one-click entry returns to the entry buttons. Cancelling a manual entry returns to walking.
- The mirror is a second scene pass, which `docs/12-PERFORMANCE.md` advised against. It is limited to the high tier at 960×540 and measured inside the draw budget.
- `campus.glb` materials are cached between visits, so shader uniforms live in one module-level holder (`src/universe/campusMaterials.ts`). A per-mount holder goes black on the second visit; a hardware test covers this.
- Building interiors are still text panels.
