# U4 touch travel and accessibility

Tapping a visible building in the plaza travels to its verified doorstep. A horizontal swipe orbits the camera, and vertical swipes can scroll the page. The DOM map remains a keyboard and touch alternative. On arrival, a polite live region reports the destination and the map marks it as the current location.

A building panel puts Close building beside its title. Closing a panel restores focus to the door control, the map button in the failed-canvas fallback, or the movement area when the panel was opened using E. Back to studio keeps the existing return animation and restores studio movement focus.

## Browser QA

- A 390 × 844 Chrome touch-emulation test verified camera swiping, vertical scrolling, a facade tap to Institute, the arrival update, panel focus, map travel to Contact, and the return to studio.
- Keyboard-only walkthroughs at 320, 375, and 1280 CSS pixels verified the landing cue, PC handoff, map, arrival, building panel, Escape, and return focus. Focus outlines were visible, the sampled map target was at least 44 × 44 CSS pixels, and the document had no horizontal overflow. [Compact keyboard capture](keyboard-focus-375.jpg)
- Axe 4.11.1 reported zero violations in nine scans across entry, arrival, and the open panel at all three widths. The existing decorative scroll arrow still required manual contrast review. Its project token colors measured 6.97:1. [Raw keyboard and axe results](accessibility.jsonl)
- All 37 production Playwright tests passed in hardware-accelerated Chrome on the final build. The initial run finished with 36 passes and a suspended-frame test failure. The test harness now blocks callbacks queued before suspension, and the final rerun verified recovery. TypeScript, lint, production build, kit validation, and campus validation passed. Vite retained the shared 3D chunk-size warning.
- Physical iPhone performance and native touch checks were deferred at the owner’s request. The paired phone was unavailable when checked. Spoken VoiceOver behavior was outside this browser audit.
