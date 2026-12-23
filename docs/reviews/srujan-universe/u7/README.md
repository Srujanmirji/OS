# U7 plaza signage interface

Captured on 2026-12-24 from the production build in hardware Chrome. Each sheet shows 1280×800 above 375×812.

- [First screen, studio entry and plaza](first-screen-studio-plaza.jpg)
- [A door and two reading boards](door-and-boards.jpg)
- [Directory, Projects and Resume](directory-and-pages.jpg)

| Check | Result |
|---|---|
| Playwright, hardware Chrome | 45 of 45 passed |
| First-screen text contrast at 320, 375, 768, 1024, 1280 and 1920 px wide | Lowest 6.3:1, measured on the rendered page against the brightest 1% of pixels behind each line |
| Keyboard | Every stop on Projects, Contact, the plaza and an open board showed a 3 px focus ring |
| Tap targets | None under 44 px in the plaza with a board open |
| Horizontal overflow | None at 375 and 1280 px |

Not measured: GitHub's software-rendering run, a physical phone, Safari and Firefox.
