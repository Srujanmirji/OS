# Phase 9 · Studio visual audit

Production baseline [SRUJAN OS](https://srujan-os-beta.vercel.app), runtime `1987674`, branch base `5126023`. Chrome through Playwright with SwiftShader, default settings and touch emulation at phone sizes. These captures establish composition only. They do not measure hardware FPS or physical touch usability.

| Viewport | Landing | Direct studio entry |
| --- | --- | --- |
| 375 × 812 | [Landing](landing-375.jpg) | [Studio](studio-375.jpg) |
| 390 × 844 | [Landing](landing-390.jpg) | [Studio](studio-390.jpg) |
| 1280 × 720 | [Landing](landing-1280.jpg) | [Studio](studio-1280.jpg) |
| 1440 × 900 | [Landing](landing-1440.jpg) | [Studio](studio-1440.jpg) |

At all four widths, document width matched the viewport. The landing loaded zero GLBs and no canvas. The studio loaded seven GLBs with one canvas. At 1280 × 720, enable movement, walk right then forward until Use computer is available, and press E to reproduce [approach](desk-1280.jpg), [boot](boot-1280.jpg) and [guest desktop](desktop-1280.jpg).

## Findings in priority order

1. Both phone captures cut off the lower edges of Enable movement and Use computer on direct entry. The page still scrolls. Fit the action row first, using the remaining dynamic viewport for the scene. At 720 px tall, quality and sound also extend below the fold. Keep auxiliary controls reachable and keep the focus outline.
2. The avatar masks the PC tower on approach. The orange shelf marker draws attention away from the dark monitor. Test a small horizontal camera offset before changing geometry. Frame the tower and screen together. Respect manual drag, camera collisions and reduced motion.
3. The even floor, hard shadow and exposed front slab make the room look like a model on a plinth. Frame out the slab edge and test a baked pool of warm light on the wood with soft contact shading under the chair. Keep the unpowered display dark.
4. Landing offers direct navigation but no visual preview of the room. Consider a small static crop of the approved in-engine room after the lighting pass. Preserve the lazy world load and the existing HTML routes.

## Proposed direction · After hours

A single task lamp grazes the walnut slats above the monitor. At boot the screen becomes the brightest surface and draws the camera into the desktop. The existing teal jacket separates the avatar from the warm desk.

| Role | Colour |
| --- | --- |
| Obsidian background | #080808 |
| Charcoal controls | #18181B |
| Walnut highlights | #C49A6C |
| Signal orange for focus and interaction | #FF6A00 |
| Porcelain text | #F5F5F7 |
| Ash secondary text | #A1A1AA |

Keep the existing Geist Sans stack for display (40–64 px), headings (32–40 px) and body (16 px), and Geist Mono for 14 px labels. Retain system fallbacks. Verify font availability before relying on exact metrics.

Frame the desk just off the avatar’s shoulder and reserve a stable strip below the scene for actions.

~~~
Desktop                               Phone
Studio                  Quick Access  Studio     Quick Access
┌──────────────────────────────────┐  ┌─────────────────────┐
│ lamp   monitor  PC       shelf   │  │ lamp   monitor  PC  │
│            chair                 │  │       chair         │
│       avatar       clear aisle   │  │ avatar      aisle   │
└──────────────────────────────────┘  └─────────────────────┘
Hint           Movement   Use PC      Movement        Use PC
Sound   Quality   Notes               Sound   Quality   Notes
~~~

## Acceptance for the first implementation

- Compare entry and approach at all four sizes, both quality tiers and reduced motion. Primary actions must fit on entry at normal zoom, stay at least 44 px square and remain reachable at 200% zoom. Test tab order, visible focus, escape and touch. Measure text contrast against rendered surfaces.
- Keep the existing 6 × 5 m walkable layout, colliders, seat transforms and monitor plane. Verify spawn, PC reach, cancellation, sit, boot, desktop, Resume and exit focus. Check the camera from both sides of the chair.
- Keep the landing free of 3D downloads. Follow docs/12-PERFORMANCE.md for the 8 MB low-tier transfer target and 100/200 draw call budgets. Measure both tiers on hardware before making performance claims.
- Follow docs/10-ASSETS-SCULTA-BLENDER.md for provenance and exports. Review blockout, avatar and final lighting separately. Run the project validators, TypeScript, lint, build and Playwright before merging. No production promotion in this phase without approval.
