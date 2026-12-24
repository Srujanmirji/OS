# ADR 0010 — Srujan Universe

**Status:** Direction accepted by the owner on 2026-12-16. Each phase still needs its own go-ahead and gate. Supersedes the proposed [0009](0009-skip-walk-and-desktop-first.md) where they overlap.

## Journey

1. **Landing.** The owner's photo, name and a short description, with the cue "Scroll to know more about me". Nothing about the studio, the OS or controls is shown here.
2. **Scroll.** Scrolling hands straight over to the playable character. The title reads "Enter Srujan Universe". The studio toolbar wording (studio notes, "Enable movement" and similar labels) is reduced to what play and accessibility need.
3. **Studio.** Unchanged: walk to the desk, sit, power on.
4. **PC → Srujan Universe.** The monitor handoff leads into an outdoor 3D world instead of the guest desktop. The same character walks around a central plaza with signposts and four buildings:
   - **Institute** (school and college): education.
   - **Company office:** work experience.
   - **Workshop:** projects, using the existing project entries.
   - **Contact building:** email, links and resume.
5. **Buildings.** Walking up to a door and pressing E (or tapping) opens a DOM panel with that building's content. There are no 3D interiors in the first version.
6. **Getting around.** A corner map with fast travel to each building. On phones, tapping a building travels there.
7. **Escape hatches.** "Skip to info" stays visible at every stage and opens the plain pages. `/about`, `/projects`, `/resume` and `/contact` keep working without WebGL.

## Deliberately left for later

NPCs, a companion character, day and night, collectibles, sound beyond the existing cue, and building interiors. Add them only after the four buildings look good and phone performance is measured.

## Constraints

- **Photo:** the owner supplies the photo file and gives explicit permission before it is added (AGENTS.md).
- **Content:** `src/content/portfolio.json` has no education or experience entries and no email or resume PDF. The Institute, Company and Contact buildings need the owner's real details. Nothing is invented; an empty building shows a marked placeholder.
- **Architecture:** React DOM for panels and the fallback, Three.js only for the world. The interaction state machine in `src/interactions/sequence.ts` owns every handoff (studio → world → panel → back). No frame-rate state goes through React.
- **Performance:** the world loads lazily after the handoff (since [0015](0015-shorter-waits.md), once the studio is ready), and its budget is set against `docs/12-PERFORMANCE.md` before buildings get final art.

## Phases

| Phase | Scope | Needs from the owner |
|---|---|---|
| U1 | Landing with photo and description, scroll straight into the character, "Enter Srujan Universe", simplified studio UI | Photo and permission; the description text; confirmation of the visual direction |
| U2 | World greybox: plaza, four placeholder buildings, signposts, door panels, map and fast travel, return path, tests | Education, experience and contact details |
| U3 | Blender art for the plaza and four buildings in the existing export pipeline, plus asset checks | Art signoff |
| U4 | Phone tap-to-travel, profiling on real phones, accessibility and release gate | Phone testing |

## Consequences

- PRD journey steps 1 to 5 change. `docs/01-PRD.md` is updated in U1 and U2 as each phase lands.
- The guest desktop is no longer the destination after the PC. Its app content is reused in the building panels.
- Open Phase 9 work (the avatar choice and the uncommitted gaming chair) should be committed or dropped before U1 starts, so the phases don't mix.
