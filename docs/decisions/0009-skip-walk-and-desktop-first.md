# ADR 0009 — Optional walk, phone numbers before more art, desktop as the hero

**Status:** Proposed. Needs owner approval before any scope change.

## Context

Review on 2026-12-16 of the whole idea. The studio walk and the monitor handoff are memorable, and the Quick Access links, direct routes and no-WebGL fallback already let visitors bypass the 3D. Three risks remain:

1. **The walk takes time before any work is visible.** A visitor scrolls, enables movement, walks to the desk and presses E. That is roughly 20 to 30 seconds before the guest desktop. Quick Access leaves the studio for plain pages, and nothing today takes a visitor straight to the guest desktop.
2. **Weight and mobile performance are unmeasured.** About 1.1 MB of gzipped JavaScript plus about 2 MB of models. P9-05 (physical phone profiling and Safari zoom) is still open, and more art keeps being added before it closes.
3. **The room is a familiar setup.** The avatar and S/OS marks are what make it personal. The desktop content decides whether visitors stay.

## Proposal

1. **Skip to desktop.** Add a "Go to desktop" control beside "Enable movement" in the studio toolbar. It opens the existing `GuestDesktop` without the walk, through one new event in `src/interactions/sequence.ts`, so the single state machine still owns the handoff. Exit from the desktop returns to `explore` at the usual safe position. Reduced-motion users get a cut instead of the camera move. The walk stays the default for anyone who wants it.
2. **Freeze new studio art until P9-05 passes.** Record physical-phone frame times and load sizes against `docs/12-PERFORMANCE.md` first. Further art (props, avatar detail) waits for those numbers.
3. **Desktop first for the next phase.** Spend the next polish work on the project, resume and contact apps inside the guest desktop, not the room.

## Consequences

- Item 1 changes PRD journey steps 2 to 4 (the walk becomes optional). It needs owner approval and an update to `docs/01-PRD.md`, plus a Playwright test that reaches the desktop with the skip control by keyboard and by touch.
- Item 2 pauses P9 art tasks, such as the pending avatar choice and any further chair or prop work, after they are committed.
- Nothing in this record changes code yet.
