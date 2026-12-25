# ADR 0020 — Other visitors in the plaza

**Status:** Proposed. [ADR 0021](0021-chimes.md) lets visitors chime, so they can now affect the plaza together. The owner asked for it on 2026-12-25: whoever else is on the site walks in the plaza as a figure of light, with no chat and no accounts. The relay was deployed on 2026-12-25 to `srujan-universe-relay.srujanmirji10.workers.dev`. The site that uses it is not published yet.

## Conflict with the PRD

The [PRD](../01-PRD.md) lists multiplayer and a mandatory backend as non-goals. This is presence, not play: visitors cannot affect, message or identify each other. The relay is optional. Without it the site makes no request and works as before.

## Decision

1. **A relay of our own** in `relay/`, on Cloudflare Workers with one Durable Object. Vercel serves files and cannot hold the connections open. A hosted service such as Supabase or Ably would put a key and a client library in the page.
2. **Four numbers are sent**: place, x, z and heading, at most 8 times a second and only while he moves. The relay checks them, rounds them to a centimetre and passes on numbers it wrote itself, so no text from a visitor reaches another.
3. **Limits:** 32 people, 6 connections for each address, 12 messages a second. Other sites are refused. A script can fake the site's name, so the worst it can do is add figures, within those limits.
4. **The figure is the visitor's own avatar**, melted into one shell of at most 4,096 points, with its walk and run recorded in a texture. It is made in the browser when the first other visitor appears, so it adds no download. Three draws cover everyone.
5. **They are drawn 0.24 seconds late**, so there is nearly always a next position to walk towards.
6. **The note says so.** With two or more people it gives the number and that they see the visitor too. Alone, it says nothing.
7. **"Explore alone"** in Settings leaves the relay, for this and later visits.

## Privacy

The relay sees each visitor's IP address, as any server does. It counts connections by it while they last, and neither stores nor logs it. The number given to a visitor is random and new for each connection. A hidden tab leaves the plaza.

## Consequences

- The count is of open tabs, not of people. One person with two tabs counts twice.
- The free plan gives 100,000 requests a day, and 20 messages count as one. That is about 70 hours of walking a day, for all visitors together. Past it the ghosts stop until 00:00 UTC and nothing else does.
- With reduced motion the figures glide without steps or trails.
- Figures pass through closed doors and through each other.
