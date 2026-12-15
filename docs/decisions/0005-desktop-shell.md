# ADR 0005 — Desktop shell

**Status:** Accepted and implemented for Phase 4

Continue the studio's design system inside the frame established by the monitor handoff. Use Obsidian #080808 for the wallpaper, Charcoal #18181B for windows, Graphite #252529 for title bars and separators, Porcelain #F5F5F7 for primary text, Ash #A1A1AA for secondary text, and Signal Orange #FF6A00 for the focus ring and active app marker. Use Geist Sans for headings and body (24 px app heading, 16 px body). Use Geist Mono at 14 px for system labels. Retain the local system fallbacks.

On desktop, a thin status bar and bottom dock frame the window workspace. On a narrow viewport, the same launcher opens one full-width app with an explicit Back to apps action. Start with the dock visible and no windows open. Keep Exit to studio visible in either layout.

    Desktop                               Narrow viewport
    ┌ SRUJAN OS        Exit to studio ┐   ┌ SRUJAN OS   Exit to studio ┐
    │                                 │   │ Back to apps               │
    │   ┌ Projects       _ □ × ┐     │   │ Projects                   │
    │   │ Portfolio content    │     │   │ Portfolio content          │
    │   └──────────────────────┘     │   │                            │
    │ About  Projects  Resume  Contact│   │                            │
    └─────────────────────────────────┘   └────────────────────────────┘

The visual signature is the monitor's equipment label strip turned into a dock. A single orange position marker follows the active app, and the corresponding title bar shows focus. The workspace stays quiet behind the visitor's window.

The registry reuses /about, /projects, /resume, and /contact as direct entry points. The window reducer manages order, mode, and viewport bounds. The UI preserves the workspace during the studio session, provides native buttons and keyboard alternatives to pointer gestures, and restores focus to the launcher when a window closes. All desktop state lives in memory for the session. A direct page load does not need saved desktop state. Portfolio details still depend on owner-approved content.

Acceptance includes one window per app, focus and ordering, maximize and restore, drag and resize with viewport bounds, pointer cancellation, narrow-screen app navigation, and the original direct routes. Check visible keyboard focus, no trap, 44 px targets, and 375 px and 1280 px before the Phase 4 gate.
