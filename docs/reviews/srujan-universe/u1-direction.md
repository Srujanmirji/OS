# Srujan Universe U1 landing direction

U1 introduces Srujan before visitors enter the studio. It covers the landing, scroll cue, and studio entry controls. The outdoor world starts in U2. See [ADR 0010](../../decisions/0010-srujan-universe.md) and the [visual system](../../04-UX-DESIGN.md).

## Composition

A portrait and name share a two-column layout on wide screens. At compact widths the portrait sits above the name. The scroll cue sits below the introduction and takes visitors to the playable character. The studio comes into view through normal page scrolling. An explicit Enter Srujan Universe control gives keyboard and touch users a predictable point to start movement. Skip to info stays available on both sides of the entry.

```text
Wide                            Compact
                  Skip to info  Skip to info
┌──────────┐                    ┌──────────┐
│ Portrait │  Srujan Mirji      │ Portrait │
│          │  Role and intro    └──────────┘
└──────────┘                    Srujan Mirji
                                Role and intro
Scroll to know more about me ↓  Scroll to know more about me ↓

Srujan Universe                 Srujan Universe
[Enter Srujan Universe]         [Enter Srujan Universe]
```

The visual signature is the sequence from the quiet portrait to the first clear view of the avatar in the After Hours studio. A narrow orange rule at the edge of the portrait ties into the studio lighting. When a portrait is unavailable, the same position can show the owner's initials as a placeholder.

## Design values

| Token | Value | Role |
| --- | --- | --- |
| Obsidian | `#080808` | Page background |
| Charcoal | `#18181B` | Portrait backing and studio settings surface |
| Graphite | `#252529` | Dividers |
| Porcelain | `#F5F5F7` | Name and primary copy |
| Ash | `#A1A1AA` | Role and secondary copy |
| Signal orange | `#FF6A00` | Portrait edge and keyboard focus |

Use the existing Geist Sans stack for a 40–64 px name, an 18 px role, and 16 px body at 1.55 line height. Use the existing Geist Mono stack at 14 px for the scroll cue and control labels. Against charcoal, the proposed foreground ratios are 16.27:1 for porcelain, 6.91:1 for ash, and 6.17:1 for orange. Viewport testing will verify the actual rendered states.

## Implementation and acceptance

- Use the existing portfolio role and bio as the initial copy, subject to owner edits. Add a local portrait only when the owner provides the file and authorizes its use.
- Keep the portfolio links usable with WebGL disabled. Keep the studio lazy and preserve normal scrolling, explicit movement focus, Escape, and reduced-motion behavior.
- Put quality and sound in Settings. Keep the PC approach, startup, monitor handoff, and return path in the existing interaction state machine.
- Check 375 and 1280 px visually, plus 320 px for overflow. Tab through the landing, Skip to info, studio entry, and settings. Verify the keyboard and touch entry paths and rerun Playwright, TypeScript, scoped lint, and production build.

Phase 9 physical iPhone checks remain outstanding. The owner directed work to continue after this proposal. U1 uses the initials placeholder and the existing portfolio bio.
