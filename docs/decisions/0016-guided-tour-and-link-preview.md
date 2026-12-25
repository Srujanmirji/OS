# ADR 0016 — A 60-second tour and a link preview

**Status:** Proposed. The owner asked for both on 2026-12-25. Built locally; waiting for the owner's review.

## Context

Seeing the whole portfolio means walking into four buildings. A recruiter with a minute to spare will not. And a link to the site, pasted into a chat or a post, showed no picture or description.

## Decision

1. **A guided tour, offered and never forced.** "Take the 60-second tour" sits with the studio's entry buttons and goes straight to the plaza. The plaza offers it too, away from the doors. The journey in the [PRD](../01-PRD.md) stays the main way in.
2. **Ten shots, about 60 seconds.** Plaza, education, three roles, four projects, contact. The words come from `portfolio.json`. A shot's time starts once its place can be seen.
3. **The visitor stays in charge.** Pause, Next and End tour are always there. Escape, a movement key or a press on the picture ends it where it stands and gives him the controls. An open Settings menu holds it.
4. **It ends with links**: resume, email, GitHub, LinkedIn.
5. **The camera works its shots out** from each board's place and size in the room manifests, so it fits any screen and follows the boards if they move. On a phone it passes along boards that do not fit together. With reduced motion the shots are still pictures with cuts between them.
6. **One link preview for every page**, written into `index.html` by the build from `portfolio.json`. The picture, `public/share.jpg`, is a capture of the site's own first screen.

## Consequences

- A new project or role needs its board in the room before it can be filmed. `tests/tour.spec.ts` fails when a board is missing or out of the picture.
- `public/share.jpg` must be captured again when the first screen changes. It is 1200 by 630 without the header and the scroll cue.
- All routes share one HTML file, so `/resume` shows the same preview as the first page.
