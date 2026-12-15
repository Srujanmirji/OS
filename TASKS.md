# Implementation backlog
All tasks initially pending. Mark checked only with evidence. Phase gates in docs/15-ROADMAP.md.

## 00 Setup
- [x] P0-01 Preflight and approve tools
- [x] P0-02 Review peer ranges and pin versions
- [x] P0-03 Initialize git and app
- [x] P0-04 Install reviewed local skills/MCP if approved
- [x] P0-05 Run clean baseline build

### Initial Phase 0 audit — 2026-12-15 (historical)
- `bash scripts/preflight.sh`: completed; Node 24.18.0, npm 11.16.0, Git 2.54.0, Python 3.15.3, Codex 0.178.0-alpha.5 and uv 0.13.13 found; Blender not on PATH or in the checked standard app location.
- `python3 scripts/check-kit.py`: FAIL (`AssertionError: 0`); `.agents/skills/` is absent, so the required 16 project-local skills and subsequent kit assertions are unverified.
- Existing Git origin is `wrong-nebula/sculta`; root package and lockfile belong to Sculta 0.4.8-dev. Existing modified/untracked planning files must be preserved. `npm ls --depth=0` fails due to absent Sculta dev dependency `@anomaly/tear`; this is not an SRUJAN OS app baseline.
- `node bin/sculta.mjs --version`: 0.4.8-dev. Codex lists an enabled Sculta MCP whose configured entry path does not exist; MCP connection and modeling smoke test NOT RUN. Playwright MCP is configured; Blender MCP was not listed. Configured does not imply working.
- npm registry metadata reviewed for React 19.3.1, React DOM 19.3.1, Three 0.187.0, Fiber 9.8.2, Drei 10.7.9, Rapier 2.2.0, Vite 8.4.4 and Vite React plugin 6.3.1. Their queried direct peer ranges are mutually compatible; full transitive resolution, installation and runtime compatibility NOT TESTED. Node 24.18.0 meets the queried Vite engine range.
- Proposed app location: separate `app/` directory, subject to owner confirmation because this checkout is a Sculta repository. Proposed exact versions and tool choices require approval under the start prompt. No application, dependency installation, global configuration change or external upload performed.
- Blockers: missing original skills; ownership/location of the overlaid kit; prerequisite approval. Clean app `npm ci`, typecheck, lint, tests and build NOT RUN. Do not advance to Phase 1.

### Initial Phase 0 foundation — 2026-12-15 (historical)
- The owner authorized proceeding. The app lives in the separate `/Users/srujanmirji/srujan-os-app` Git repository. See `docs/decisions/0001-app-foundation.md` there for the stack decision.
- PASS: `npm ci --strict-peer-deps` and `npm ls --depth=0` on Node 24.18.0 and npm 11.16.0. npm reported zero known vulnerabilities and a non-blocking install-script notice for optional `fsevents`.
- PASS: `npm run typecheck`, `npm run lint`, and `npm run build`. The scaffold's production entry was 68.54 kB gzip.
- PASS: `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`, one production startup test in installed Chrome 159 at 1280×720. It verified HTTP 200, the mounted heading, and absence of uncaught page errors. WebGL, physics, and the portfolio journey are outside this smoke test.
- FAIL: `python3 scripts/check-kit.py` still reports zero of 16 original skills. An independent check verified the 19 numbered Markdown docs and all three JSON templates in the app repository. Sculta and Blender MCP changes and art smoke tests remain deferred.
- Gate remains open on P0-04. Phase 1 requires successful kit validation or the owner's written exception.

### Recovered kit verification — 2026-12-15
- PASS: ZIP integrity and safe member paths checked. Restored 16 archived `.agents/skills/*/SKILL.md` files. All 19 numbered docs, four prompts, six templates, two scripts, and `AGENTS.md` matched the archive byte for byte. The existing `TASKS.md` kept every original task and all prior evidence.
- PASS: `python3 scripts/check-kit.py` verified all 16 skills, 19 docs, JSON templates, and skill references. Read-only preflight completed. Optional Blender and Sculta MCP integration remains deferred.
- PASS: `npm run typecheck`, `npm run lint`, `npm run build`, and `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` reproduced the Phase 0 result before Phase 1 edits. One Chrome startup test passed and the entry stayed at 68.54 kB gzip.
- Phase 0 gate passed. The foundation ADR, package manifest, lockfile, and startup test are intact.

## 01 DOM shell
- [x] P1-01 Create design tokens and accessible layout
- [x] P1-02 Implement routes and content validation
- [x] P1-03 Add quick access and resume fallback
- [x] P1-04 Test no-WebGL path

### Phase 1 verification — 2026-12-15
- Implemented the tokenized responsive DOM shell, Quick Access, directly addressable portfolio pages, unavailable-page recovery, and HTML resume fallback. The content check runs before every build and rejects duplicate project slugs, unsafe links, and invalid PDF paths or files.
- PASS: `python3 scripts/check-kit.py`, `npm run typecheck`, `npm run lint`, `npm run build`, and `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e`. Seven tests passed, including direct route reloads with WebGL disabled, visible keyboard focus and resume navigation at 375 px and 1280 px, and content validation. Entry size was 70.31 kB JS and 1.17 kB CSS gzip.
- PASS: Impeccable polish pass and frontend-ui restraint review. Chrome screenshots inspected at both widths. The detector reported zero findings. Axe 4.14.1 reported zero violations across six route states at each width. The shell has one theme.
- Phase 1 local gate passed. Owner-approved portfolio details and a PDF are still pending. Production host rewrites, CSP, and the full release accessibility and device matrix remain later release checks.

## 02 Greybox
- [x] P2-01 Build room and anchor manifest
- [x] P2-02 Add capsule controller and collision
- [x] P2-03 Add keyboard and touch controls
- [x] P2-04 Add follow camera collision
- [x] P2-05 Test ten traversals

### Phase 2 verification — 2026-12-15
- PASS: TypeScript, ESLint, production build, kit validation, and 12 Playwright tests in Chrome. Studio coverage includes lazy scroll entry, focused keyboard movement and Escape, emulated touch movement and release, and direct studio entry with WebGL unavailable.
- PASS: Ten deterministic Rapier traversals used both aisles to reach the desk, stopped at furniture, and retreated. A separate test checked diagonal normalization and corner containment.
- Inspected the animated greybox from two desktop angles and at 375 px. The mobile polish pass moved the joystick inside the viewport and aligned its accessible name with its visible label. The final axe scan reported zero violations at 375 px and 1280 px.
- Landing JavaScript was 72.88 kB gzip. The lazy studio chunk was 1.095 MB gzip. Vite warned about its minified size. Hardware frame rates, final GLB export, model likeness, and cinematic PC interaction remain later-phase checks.
- Phase 2 gate passed. See `docs/decisions/0003-greybox-movement.md` for the controller and camera decisions.

## 03 Interaction
- [x] P3-01 Implement state machine and cancellation
- [x] P3-02 Add PC selection and highlights
- [x] P3-03 Add align and sit clip
- [x] P3-04 Add boot and monitor handoff
- [x] P3-05 Implement exit/stand
- [x] P3-06 Test twenty cycles and interrupts

### Phase 3 verification — 2026-12-15
- PASS: TypeScript, ESLint, production build, kit validation, and all 18 Playwright tests in Chrome. Browser coverage included a 3D monitor click, the E shortcut, far-range guidance, animated sit/boot/handoff/stand, resize during handoff, and simulated WebGL context loss.
- PASS: 20 reduced-motion browser cycles completed with guest and exploration focus restored. Escape cancelled alignment, sitting, boot, and handoff in the live scene. State tests covered stale callbacks, duplicate requests, range hysteresis, and blocked line of sight.
- PASS: Visual inspection and the polish detector at 375 px and 1280 px. Axe reported zero findings for the guest desktop at both widths. Recorded the animated loop to a local WebM. The lazy studio chunk was 1.097 MB gzip and still produces Vite's minified chunk-size notice.
- Phase 3 gate passed in the local browser. The guest panel uses real links and a working exit; the dock, windows, app registry, and finished character art are later work.

## 04 Desktop
- [x] P4-01 Create app registry and dock
- [x] P4-02 Build window reducers and pointer controls
- [x] P4-03 Build About/Projects/Resume/Contact
- [x] P4-04 Mobile full-screen apps and keyboard focus
- [x] P4-05 Test persistence and direct routes

### Phase 4 verification
- The dock opens About, Projects, Resume, and Contact using the same content views as the direct routes. Windows support stacking, minimize, maximize, restore, close, drag, and resize. Keyboard controls provide the same placement operations, and closing a window returns focus to its launcher.
- PASS: TypeScript, lint, production build, kit validation, and all 24 Playwright tests in Chrome. Verified drag and resize, changes cancelled on blur, maximize/minimize/reopen, viewport clamping, focus return, workspace preservation on studio exit and re-entry, and direct route navigation. The 20-cycle handoff and real scene click regression tests also passed.
- PASS: polished at 375 px and 1280 px in local Chrome, including a tap through the compact launcher. Axe 4.14.1 reported zero violations at both widths. The first-run pixel-target handoff test was separated from the repeated cycle and now locates the target using pointer hit-testing.
- Phase 4 local gate passed. Only approved content is shown. A supplied resume PDF, published projects, and verified contact information are still pending. The lazy studio bundle retains its existing Vite size notice.

## 05 Final art
- [ ] P5-01 Approve avatar references
- [ ] P5-02 Create Sculta hard-surface assets
- [ ] P5-03 Refine Blender environment
- [ ] P5-04 Rig and retarget avatar
- [ ] P5-05 Optimize and validate GLB
- [ ] P5-06 Approve in-engine visuals

## 06 Polish
- [ ] P6-01 Add optional hotspots and sound
- [ ] P6-02 Implement quality tiers
- [ ] P6-03 Measure real device performance
- [ ] P6-04 Fix regressions

## 07 Content
- [ ] P7-01 Verify all project facts and links
- [ ] P7-02 Add approved resume and contact
- [ ] P7-03 Review achievements and experience
- [ ] P7-04 Owner content signoff

## 08 Release
- [ ] P8-01 Run all automated tests
- [ ] P8-02 Manual browser/device accessibility pass
- [ ] P8-03 Deploy preview and check headers/routes
- [ ] P8-04 Resolve P0/P1 findings
- [ ] P8-05 Owner approval and production release
- [ ] P8-06 Document rollback
