# ADR 0021 — Chimes, colours of light and the plaza's answer

**Status:** Accepted. The owner asked for it on 2026-12-26, merged it and had the relay deployed the same day.

## What it changes

[ADR 0020](0020-other-visitors.md) said that visitors cannot affect, message or identify each other. They can now make a sound and a ring of light, and wake the plaza together. There is still no text, no name, no account and nothing kept, so it stays presence and not a game in the sense of the [PRD](../01-PRD.md).

## Decision

1. **A chime is one word with nothing in it.** Press C or the button. The relay uses the place it last heard, and tells only those in the same place. One person can chime every 1.2 seconds, and extra ones are ignored.
2. **Five colours, five notes.** "Your light" in Settings picks the colour of the figure, its trail and its rings. Until a visitor chooses, each visit gets one at random. Each colour has its own note from one scale, so any of them sound well together.
3. **The relay decides when the plaza answers**, so everyone sees it or nobody does. Two people must chime within 4 seconds, both within 8 metres of the middle. It then rests for 12 seconds.
4. **The answer:** three wide rings, a chord, birds that go up, and the four lamps swelling one after another, by day too. All four stand equally far from the middle, so the wave goes round and not outwards.
5. **Nothing flashes.** Each lamp swells slowly, once in 1.9 seconds. With reduced motion the rings stay where they are and fade, all lamps glow once together, and no birds fly.
6. **Sound stays the visitor's choice.** It is on by default since 2026-12-26 ([ADR 0018](0018-soundscape.md)). A chime never turns it back on. The first silent one says so.
7. **Old and new work together.** The relay announces its version. A new page sends an old relay only what it knows, and an old page ignores what is new.

## Consequences

- One person with two tabs can wake the plaza alone.
- Someone alone, or without a relay, still sees and hears their own chime.
- What happens while a text panel is open is not shown later.
- Low draws straight to the screen, where the film curve bleached the colours. They now start out deeper there, for the figures too.
