# ADR 0022 — Eleven projects, and room for them in the Workshop

**Status:** Accepted. The owner asked on 2026-12-26 for more projects from GitHub, and named Buy N Build as the main one.

## Decision

1. **Seven projects join the four**: Buy N Build, VAJRA, AuditLoop, MEGHA-DRISHTI, LiveWall, AuLens and Smart Vision Assist. Buy N Build leads the list and hangs on the first large display.
2. **Facts come from each project's repository and live site.** Team work is credited as team work, results are named as the project's own report, and demo data is called demo data. No awards or results are claimed, because none have been confirmed.
3. **Screenshots are real.** AuditLoop has no hosted demo, so its pictures come from its own saved demo, run on the development PC. Smart Vision Assist has none yet, so its display shows words.
4. **The room is not baked again.** Blender built four large displays, named after the first projects shown there. `workshopPlan.ts` says which project hangs on each. The other seven get smaller screens drawn in the browser: one on the back of each standing display, and two stands with a screen on both sides.
5. **The tour films only the four large displays**, so it still lasts about a minute. This changes [ADR 0016](0016-guided-tour-and-link-preview.md), which filmed every project.
6. **Bright pages are turned down on the large displays.** Those were set by dark screenshots, and a white page glared.

## Consequences

- The stands and small screens are not mirrored in the floor, whose shader has no texture slots left, and the baked light does not know them. Each stand draws its own shade.
- Buy N Build links to its website and not to its repository. The owner can add the link.
- A project's own bench keeps its monitor and tools, whatever hangs beside it.
