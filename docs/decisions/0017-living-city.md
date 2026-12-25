# ADR 0017 — A living city

**Status:** Proposed. The owner asked for it on 2026-12-25: the time of day and weather match Hubballi, and windows light up with real GitHub activity. The [PRD](../01-PRD.md) lists both as P2. Built locally; waiting for the owner's review.

## Decision

1. **The sun is worked out, not fetched.** `climate.ts` finds its height over Hubballi from the clock and blends four looks: night, blue hour (the original), golden hour and day. The look is renewed every five minutes, along with shadows and reflections.
2. **Weather comes from Open-Meteo**, every 15 minutes: cloud, rain, fog and temperature. A thunderstorm is heavy rain without lightning, because the site must not flash.
3. **One tower stands for GitHub.** The tower behind the Institute has 300 windows, as many as the public events GitHub will list. One is lit for each public event of the past seven days, and those of the past day are orange. Watching a project and deleting a branch do not count. A "+" means the list ended before the week did.
4. **Nothing is made up.** A note on the plaza says what the sky and windows stand for. Without weather the sky is fair and the note gives only the time. Without GitHub the tower keeps its painted windows and the note says nothing about it.
5. **The visitor can choose "Always dusk"** in Settings. The plaza then looks as it was designed and asks nobody for anything.
6. **The visitor's browser asks both services directly.** There is no server and no key. The content security policy names these two addresses and no others.

## Privacy

Entering the live plaza shows the visitor's IP address to Open-Meteo and GitHub, as any request does. No cookies, page address or other details are sent, and nothing about the visitor is stored except the sky they chose.

## Consequences

- The sun's direction is staged. It rises and sets to the north, on either side of the Institute, because that is where a visitor looks. Its height is real.
- The first page keeps its dusk picture. The rooms and the studio kept their dusk light too, until [0019](0019-cohesive-light.md).
- GitHub answers one address 60 times an hour. A visit uses up to 12 in that time.
- Open-Meteo is free for non-commercial use and asks for credit, which is in Settings. A commercial site needs a paid plan.
- `ActivityTower.tsx` knows where `city.py` puts the tower. Change one and the other must follow.
- Tests run at dusk without the network. `tests/city.spec.ts` covers the live plaza with made-up answers.
