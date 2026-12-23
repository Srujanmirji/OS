# U5 — One-click entry and the dusk plaza

Decision: [ADR 0011](../../../decisions/0011-one-click-entry-and-dusk-plaza.md). Captured 2026-12-23 from the production build in headless Chrome 159 with Metal on the owner's Mac.

| Desktop, high tier | Phone size, low tier |
|---|---|
| ![Entry](entry-1280.jpg) | ![Entry](entry-375.jpg) |
| ![Plaza](plaza-1280.jpg) | ![Plaza](plaza-375.jpg) |
| ![Door](door-1280.jpg) | ![Door](door-375.jpg) |

| Measure | High | Low | Budget |
|---|---|---|---|
| Draw calls per frame, all passes, at spawn | 168 | 64 | 200 / 100 |
| Triangles per frame, all passes, at spawn | 156,378 | 58,802 | 300k / 100k |
| Frame time p95 (vsync-capped) | 16.7 ms | 16.7 ms | 16.7 / 33.3 ms |

- One click to plaza controls: about 4.7 s, including the walk.
- Software rendering, low tier: 50 ms median plaza frame, the same as before this change on a canvas almost twice as large.
- No horizontal overflow at 320, 375, 667, 820, 844 and 1280 px. Every studio control is at least 44 px tall at the five touch sizes.
- Contrast: 13.6:1 for the top bar over the brightest door view, 14.7:1 for the entry text.
- Tests: 41 of 41 passed in hardware Chrome.

Draw calls were counted by wrapping the WebGL draw functions, before the low tier lost its reflection probe and one light. That change adds no draws.

**Not measured:** a physical phone, Safari, Firefox, and spoken screen-reader output.
