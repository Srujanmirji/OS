# ADR 0014 — He walks through the door

**Status:** Proposed. Built locally at the owner's request on 2026-12-24 and waiting for the owner's review. Replaces only the plain fade into a room from [0012](0012-building-interiors.md).

## Context

Entering a building was a fade. The owner asked for the character to open the door and walk in.

## Decision

1. **The walk is a function of time.** `src/universe/entrance.ts` holds one table of doors and works out any moment of the walk: where he is, how far the leaf is open and how far his hand has gone. It uses neither React nor Three.js, so `scripts/check-entrance.mjs` can check every frame. The phases are `approach`, `reach`, `open`, `cover` and `done`.
2. **Real leaves.** Each door leaf is its own node in the campus GLB with its origin on the hinge, in both qualities. The Institute, Workshop and Contact doors are pushed open by the handle. The Company's glass doors slide by themselves.
3. **The arm is solved, not animated.** Two-bone inverse kinematics puts the palm on the moving handle, on the hand nearest to it. No clip was added, so the avatar file is unchanged.
4. **The room is entered at the cut.** Until then the visitor is still in the plaza. E, Escape, a click, a tap or the Skip button cuts at once. So do a hidden page, a pause, and a limit of 6 seconds. Travelling elsewhere or leaving cancels the walk and shuts the door.
   Later visits open with his hand already at the door, and take 0.9 seconds. See [0015](0015-shorter-waits.md).
5. **Coming out** shows him leaving the open door, which closes behind him. Movement keys take over once he is clear of the wall.
6. **Reduced motion** and a campus file that did not load keep the plain fade.

## Consequences

- A door that moves in the art must also move in the table. `scripts/check-blender-universe.mjs` fails if a hinge is off by 2 mm or a handle by 35 mm.
- The split costs draws: High went from 46 to 58 and Low from 44 to 55, against a limit of 60. Any further finish has to replace another.
- An open door borrows the light of the building across the plaza, because adding a light would recompile every material.
- The static shadow map keeps the closed door's shadow.
