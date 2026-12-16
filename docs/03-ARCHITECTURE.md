# Architecture
```text
src/
  app/            routes, providers, error boundary
  experience/     entry, state machine, orchestration
  world/          canvas, room, lighting, colliders, quality
  character/      controller, input, animation, avatar
  interactions/   registry, range/LOS, chair choreography
  camera/         follow, collision, transition
  universe/       plaza scene, building registry, and DOM map and panels
  apps/           about, projects, resume, contact, skills
  content/        validated portfolio data
  shared/         accessible components, tokens, utilities
  stores/         experience, desktop, preferences
  tests/          unit, integration, e2e
public/models/ public/textures/ public/audio/ public/resume/
art/source/ art/exports/ art/previews/
```
## Ownership
App shell and direct routes are DOM. Canvas lazy loads behind landing; physics owns player pose in explore; animation rig is visual child. Controller owns camera in explore, GSAP owns camera in transition (never both). Store holds mode, selected interaction, quality, preferences; physics state/ref updates in fixed frame loops, not global React state. The plaza owns its canvas and DOM controls after the monitor handoff. Pause the studio canvas while the plaza is active, release plaza resources on exit, and resume the studio for its return animation. No mandatory WebGL on direct routes.
## State machine
LANDING -> LOADING -> EXPLORE -> ALIGN -> SIT -> BOOT -> HANDOFF -> UNIVERSE -> EXIT -> EXPLORE. Skip to info bypasses both canvases and opens the direct portfolio links. ERROR -> FALLBACK. Cancel before handoff returns safe spawn; exit from direct route returns landing. Every transition uses cancellable token; stale callbacks ignored; single interaction lock. Timeout enters fallback, never blank screen. Reduced motion skips choreography. Back/escape exits appropriate focused layer, not unrelated window. Invariants: movement enabled only EXPLORE and focused; plaza visible only in UNIVERSE; no active pointer capture when leaving world; input resets on blur/visibilitychange.
## Data contracts
Asset manifest and interaction contract in templates; validate at build. Use stable IDs and local content. Routes `/`, `/projects`, `/projects/:slug`, `/resume`, `/contact`, `/about` share app content with OS. Route changes update history deliberately; game movement never pushes history. Preferences versioned in localStorage; safe defaults if storage denied. No PII analytics by default.
## Error handling
Canvas error boundary, WebGL capability/context loss, loader progress with timeout and retry, fallback DOM. Failed asset cannot prevent resume/contact. Clean up timelines, listeners, audio, physics, GPU resources. Handle React StrictMode double mount. ADR for major design decisions.
