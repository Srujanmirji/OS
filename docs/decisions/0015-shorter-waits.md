# ADR 0015 — Shorter waits

**Status:** Proposed. Built locally on 2026-12-24 after the owner said the site felt slow and asked to make it fast. Waiting for the owner's review.

## Context

Measured in Chrome on an Apple M5, frames were quick and the waits were not: 8.4 s from "Enter Srujan Universe" to the plaza, about 3.4 s into the Institute on every visit, and a pause at each change of place. A profile put those pauses down to pictures being unpacked on the main thread and shaders being built one after another.

## Decision

1. **The trip can be skipped.** A Skip button, or E, goes straight to the plaza from any part of the walk, the chair or the boot. He is seated behind the scenes, so Leave still stands him up beside the desk.
2. **The trip is shorter to watch.** He walks at 1.7 m/s, and the camera moves to the monitor while the computer starts. Sitting takes 1.4 s against 1.7 s as captured, which is as far as it goes without looking rushed.
3. **The campus is fetched once the studio is ready**, not on the way to the chair. This changes [0010](0010-srujan-universe.md). It costs about 4.7 MB on High for a visitor who never goes in. With the browser's data saver on, it still waits for the click.
4. **A place stays back until its art is in**, for 7 seconds at most. Without this, Skip on a slow line showed the plain blocks.
5. **Later visits to a building start with his hand at the door.** The first visit keeps the whole walk.
6. **Pictures are unpacked off the main thread** in Chromium. Other browsers keep the old path until they have been checked.
7. **A place's shaders go to the driver together**, before its first frame.
8. **Nothing is drawn until those shaders are built** (added 2026-12-25). Handing them over together was not enough: drawing straight afterwards still made the page wait for each one. The canvas now keeps its last picture, for 6 seconds at most, while the page stays usable. The loading text and the fade stay up until the new place can be seen, and pictures go to the graphics card a few at a time. See `src/world/drawGate.ts`.

## Consequences

- Art was not recompressed. The host already sends models and code compressed, so a full visit is 17 MB on High and 12 MB on a phone, not the 26 MB an uncompressed preview shows. The next cut would be visible, or would need a separate campus file for Low. [0019](0019-cohesive-light.md) has since made that file.
- Unpacked pictures stay in memory while the page is open.
