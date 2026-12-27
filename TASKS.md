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
- [x] P5-01 Approve avatar direction (original stylized character, no likeness references)
- [x] P5-02 Create Sculta hard-surface assets
- [x] P5-03 Refine Blender environment
- [x] P5-04 Rig and retarget avatar
- [x] P5-05 Optimize and validate GLB
- [x] P5-06 Approve in-engine visuals

### Phase 5 prop review
- PASS: five Sculta-authored prop candidates exported in strict mode with watertight source parts. Editable sources, named GLBs, four-view PNGs, and the Three.js review are under art/. No third-party models or textures were used.
- PASS: `node scripts/check-review-props.mjs` verified dimensions, base origins, triangle/draw counts, and separate monitor and power meshes within 1 cm of the existing world anchors.
- PASS: Khronos glTF Validator reported zero errors and zero warnings. It emitted informational notices for the keyboard's instancing extension. The Chrome Three.js review rendered the instanced keycaps successfully. The five GLBs total 78,084 bytes and 7,608 triangles prior to the preview renderer's shadow passes.
- PASS: lint, typecheck, production build, and kit validation. Browser preview evidence is in art/previews/review/studio-props-three.png.
- The Phase 5 gate is open for prop approval, Blender availability, an approved avatar direction/reference set, authored clips, and final room integration. No photo was read or uploaded and no system tool or MCP configuration was changed.

### Phase 5 runtime prop integration
- The five GLBs load together on studio entry. Replaced the matching greybox visuals, preserving the physics and screen/PC anchors. The monitor still renders the live boot texture and the computer still accepts scene clicks and keyboard interaction. A failed export keeps the playable greybox and reports the fallback.
- PASS: all 25 Playwright tests, including a direct-route check with no prop downloads, a deliberately failed PC GLB, the 3D PC click, and cinematic and desktop regressions. Asset validation, typecheck, lint, build, and kit checks also passed.
- Browser evidence: playable-studio-375.png and playable-studio-1280.png under art/previews/review. The 78,084-byte prop payload is studio-only. The landing JavaScript was 76.19 kB gzip and the lazy studio JavaScript was 1,111.55 kB gzip.
- Final art gate pending: Blender room assembly and licensed/approved avatar design and clips. The placeholders are still visible for the room shell and character.

### Phase 5 Blender room and original avatar
- Installed official Apple Silicon Blender 5.2.5 LTS at /Applications/Blender.app. The downloaded DMG matched the published SHA-256 and the Blender Foundation signature verified. No MCP or profile changes.
- Built the editable Blender studio with its room, chair, prop placement, review camera, and original stylized avatar. Browser GLBs contain a skinned avatar with Idle, Walk, SitDown, SeatedIdle, PowerOn, and StandUp clips. No photo references or third-party animation assets.
- PASS: Khronos validation for the room and avatar reported zero errors and zero warnings. Three.js checked all eight anchor transforms, skin and clip presence, floor clearance during sit/stand, and wrist reach within 4.5 cm of the PC button. Room plus avatar are 552,192 bytes.
- PASS: 25 Playwright tests, production build, typecheck, lint, kit checks, and axe at 375 px and 1280 px. See art/previews/review/avatar-turnaround.png, furnished-studio.png, and avatar-at-console.png for visual review.
- PASS: 20 consecutive full-motion Chrome cycles walked or repositioned, sat, powered on, entered the desktop, stood, and regained movement. The regular suite also covered 20 reduced-motion cycles.
- The owner approved continuing after the in-engine room and avatar review. Phase 5 gate passed.

## 06 Polish
- [x] P6-01 Add optional hotspots and sound
- [x] P6-02 Implement quality tiers
- [x] P6-03 Measure real device performance
- [x] P6-04 Fix regressions

### Phase 6 verification
- PASS: optional bookshelf and keyboard notes, opt-in original startup cue, and saved Auto/Low/High graphics controls. Audio starts muted and closes when the tab is hidden. Rendering stops offscreen, on hidden tabs, and behind the desktop.
- PASS: hardware-accelerated Chrome on the Apple M5 MacBook Pro. While walking, p95 frame intervals were 9.0 ms on Low and 8.9 ms on High. WebGL recorded 67 and 92 draws per frame respectively, with zero offscreen draws. A 390 px mobile emulation on the same Mac measured 10.1 ms p95 and observed startup in 971 ms at simulated 40 Mbps / 60 ms.
- PASS: 29 Playwright tests, TypeScript, lint, production build, and kit validation. The responsive polish pass and axe scans at 375 px and 1280 px found no violations or horizontal overflow. The startup test also verified audio opt-in and mute on reload.
- Phase 6 gate passed on the physical Mac. Launching Safari on the paired iPhone timed out, so physical mobile performance remains unverified. See docs/decisions/0007-studio-quality-and-sound.md for reproducible profiling steps and limits.

## 07 Content
- [x] P7-01 Source-check project facts and links for the review draft
- [x] P7-02 Approve the HTML resume and public social links
- [x] P7-03 Review achievements and experience for inclusion
- [x] P7-04 Owner content signoff

### Phase 7 local content review
- Added a local draft with SRUJAN OS, Vision3D, Trust Analyzer, and Tanvo case studies, a short profile, a skills list, and public GitHub and LinkedIn links. The direct pages and desktop apps share the same content.
- Three external project landing pages and four GitHub repositories returned HTTP 200. The LinkedIn URL is corroborated by the owner profile README. Its crawler request was refused. Backend demo functionality and ownership claims beyond the source documents were not asserted.
- PASS: 32 Playwright tests ran successfully, with a follow-up four-test focused run after an image markup cleanup. Content validation, typecheck, lint, build, and kit validation passed. Chrome checks at 375 px and 1280 px found zero axe issues or horizontal overflow in Projects, the SRUJAN OS case study, Resume, and Contact.
- Owner approved the current draft for release with the HTML resume and public GitHub and LinkedIn links. The approved scope omits a resume PDF, direct email, and unverified education, experience, and achievements. See docs/reviews/phase-7-content.md.

## 08 Release
- [x] P8-01 Run all automated tests
- [x] P8-02 Manual browser/device accessibility review (spoken VoiceOver skipped at owner request)
- [x] P8-03 Deploy a protected staging build and check headers/routes
- [x] P8-04 Resolve P0/P1 findings (none identified in tested scope)
- [x] P8-05 Owner approval and production release
- [x] P8-06 Document rollback

### Phase 8 verification
- PASS: Clean npm install with strict peer resolution, npm audit (zero advisories), TypeScript, lint, production build, kit validation (16 skills and 19 required docs), both project 3D validators, and 33 Playwright tests in desktop Chrome. The production CSP test exercised Rapier WebAssembly and all seven GLBs.
- PASS: Gitleaks found zero findings in Git history and the production output.
- PASS: After the skip-link focus fix, all 33 Chrome tests passed again. Chrome and Playwright WebKit passed accessibility and overflow checks on six direct routes at five widths. Native desktop Safari passed the complete studio-to-OS handoff, Resume app, keyboard exit, and direct resume navigation.
- PASS: Khronos glTF validation reported zero errors and zero warnings across all seven exports. Vercel CLI built Preview output locally and emitted the expected route and header rules, all seven GLBs, and the exact application revision.
- PASS: Ten more animated interruptions preserved movement focus. A five-minute Chrome movement run ended with one canvas, stable JavaScript listener and DOM node counts, and zero page errors.
- PASS: The protected hosted staging build is ready at https://srujan-92npz3gn2-srujan-mirjis-projects.vercel.app. Six routes returned HTTP 200 with the expected security headers when authenticated. Build revision, PNG MIME, missing-asset 404, metadata cache policy, and immutable caching for all seven GLBs passed. Hosted Chrome completed the studio-to-OS handoff, opened Resume, and returned focus on exit. The direct resume passed at 375px.
- PASS: Signed-out checks on the deployment returned HTTP 302. Vercel reports authentication for all deployments, automatic domain assignment disabled, and zero automation credentials. The configured production domain returned HTTP 404.
- PASS for visual rendering: Native iOS Safari loaded the direct resume and rendered the 3D studio on the compact iPhone SE simulator.
- PARTIAL: With VoiceOver enabled, native macOS Safari passed skip-link focus, Quick Access navigation, and the named Contact links. The audio retry captured unrelated speech and silence, so the page announcements remain unverified. Restored and verified the prior VoiceOver setting.
- PASS: Native Firefox completed the studio-to-desktop journey, Resume app, Escape and focus restoration, and direct Resume-to-Contact navigation. Safari at 200% page zoom passed keyboard navigation from Resume to Contact and Back with focus restoration.
- PASS within remotely testable scope: Fresh typecheck, lint, build, kit and asset checks, 33 Chrome tests, npm audit, and both secret scans passed. No P0/P1 findings in this scope. Eight public links returned HTTP 200. LinkedIn still returned HTTP 999 to the automated checker. The staged runtime matches the current application files and remains access-protected.
- PASS: Physical iPhone 14 Pro Max Safari on iOS 27.2.1 passed direct Resume, landing and scroll entry, touch movement, and the computer-to-desktop handoff. The guest desktop Resume app displayed its content, and Exit to studio completed the return animation and restored the studio controls.
- SKIPPED at owner request: Spoken VoiceOver announcements remain unverified. QA is closed for the tested scope.
- PASS: Owner approved launch. Pushed main at `ccbcaed`, promoted tested revision `1987674` to https://srujan-os-beta.vercel.app and verified public routes, headers, assets, studio handoff, Resume and exit focus. The generated URL remains protected. See docs/reviews/phase-8-release.md for the publication and rollback sequence.

## 09 Studio visual refinement

- [x] P9-01 Audit production framing and record the [Phase 9 baseline](docs/reviews/phase-9/README.md). Chrome captured 11 frames across four viewports. Landing loaded no GLBs, studio loaded seven, and the desktop opened after keyboard movement and E. Phone controls extend below the initial viewport and the avatar obscures the PC on approach.
- [x] P9-02 Owner approved After Hours. Reviewed the first room framing in Chrome.
- [x] P9-03 Fit primary actions on phones and test shoulder framing without changing collision or interaction anchors.
- [x] P9-04 Review the lamp, walnut materials, contact shading and boot lighting in both quality tiers.
- [ ] P9-05 Recheck keyboard, touch, motion preferences, handoff, asset budgets and hardware performance before merge.

### Phase 9 first playable review

- PASS: Blender room export, both project 3D checks, all seven Khronos validations, kit check, TypeScript, lint, content and production build. Vite still warns about the lazy studio chunk.
- PASS: An early run missed the 3D computer click. After revising the camera, the click passed in two complete runs. All 33 Chrome tests passed on the final build, including touch action visibility, reduced motion, keyboard and pointer handoffs. The Strict Mode playback fix also passed a separate development movement check.
- PASS: Four entry widths had no axe violations. Apple M5 movement profiling measured 9.2 ms p95 on both tiers and no offscreen draws. See [the captures and measurements](docs/reviews/phase-9/after-hours/README.md).
- OPEN: Physical phone performance, Safari zoom, camera review near the window and final owner art signoff before merge. No public deployment.

### Phase 9 workstation and character refinement

- [x] P9-06 Refine the workstation, wheeled chair, wall finishes, artwork, skyline and warm lighting. Preserve the physical layout and the monitor transition.
- [x] P9-07 Refine the original avatar, retain the skeleton and six clips, and capture a [turnaround and in-engine review](docs/reviews/phase-9/refinement/README.md).
- PASS: Blender and Sculta asset validators, all seven Khronos validations, TypeScript, lint, content, kit and production build. Chair bounds and speaker clearance initially failed and were corrected in Blender. The armature-parent export warning and Vite size warning are recorded in the review.
- PASS: Apple M5 desktop moving p95 was 9.1 ms low and 9.0 ms high. Seven GLBs transferred 1,515,408 bytes. Axe found no issues on entry at 375, 390 and 1440 px. An early isolated page error at 375 px did not recur in the final emulated runs.
- PASS: All 33 Playwright tests passed in Chrome on the final build. The pointer handoff also passed three focused repeats after improving the test surface probe.
- OPEN: P9-05 still requires physical phone profiling, Safari zoom and review of the refined art. Production is unchanged.

### Phase 9 avatar redesign from the owner's concept
- [x] P9-08 Rebuild the avatar as a black S/OS hoodie, cargo pants, original high-top sneakers, headphones with orange light rings, watch, stubble and swept hair. Same skeleton and six clips. Decision: [0008](docs/decisions/0008-avatar-hoodie-redesign.md). Review: [turnaround](docs/reviews/phase-9/hoodie/turnaround.jpg).
- PASS: Blender export, `scripts/check-blender-studio.mjs` (12 meshes, 18,580 triangles, 755,244 bytes, 0.96 mm walk drift, seat clearance and power reach), Khronos validator 2.0.0-dev.3.10 reported zero errors and zero warnings on avatar.glb, TypeScript, lint, kit check and production build. All 33 Chrome Playwright tests passed again on the final export, after the headphone-glow colour change.
- PASS: Owner approved the redesigned avatar on 2026-12-16.
- PASS: Live studio in Chrome at 1280 × 820 on the dev build: [approach](docs/reviews/phase-9/hoodie/approach.jpg), [seated](docs/reviews/phase-9/hoodie/seated.jpg) and [boot](docs/reviews/phase-9/hoodie/boot.jpg). No clipping against the chair or desk and no page errors. The orange ring beside the bookshelf is an existing room prop.
- OPEN: The P9-05 items. The concept's gaming chair is not built. Committed on its own; concurrent room and studio edits from another session were left uncommitted.

### Phase 9 hoodie fit and material

- [x] P9-13 Round the shoulder profile, soften the sleeve silhouette, taper the ribbed cuffs and lift the hoodie to a warmer charcoal. The [turnaround](docs/reviews/phase-9/hoodie-fit/turnaround.png) and [studio view](docs/reviews/phase-9/hoodie-fit/studio.jpg) show the revised fit.
- Applied the changes to the approved asset from `ccab061` using `art/source/blender/refine_hoodie.py`. The Blender scene generator still describes a different avatar revision. To reproduce this release asset, export the baseline to a temporary path using `git show ccab061:art/exports/studio/avatar.glb` and pass the baseline and output paths to the Python script.
- PASS — Asset checker confirmed all six clips, seat clearance, button reach and 0.96 mm support-ankle drift. The revised export is 755,200 bytes with 18,580 triangles and 12 meshes. The rig, clip data, skin weights and topology match the approved export byte for byte. Khronos reported zero errors or warnings. Lint, kit validation and the production build passed. Chrome also passed an in-engine approach, boot, desktop focus and return-to-studio check during visual review.
- Chrome Playwright passed 32 of 33 in the full run. The sound test reached the monitor transition but exceeded its five-second desktop wait under software WebGL. The focused rerun passed after allowing ten seconds for the desktop, with the original oscillator and mute assertions.

### Premium visual overhaul character review

- [x] Capture the current art and performance baseline, verify the existing handoff and back up the source scene and runtime GLBs.
- [x] Create an editable, rigged character study from a licensed anatomical base and inspect front, side, back, seated and face renders. The review GLB passed Khronos validation with zero errors and warnings.
- [ ] Owner review of the [four-view study](docs/reviews/visual-overhaul/character-four-view.jpg). Production outfit and texture finishes, full motion retargeting and room integration remain open. See the [audit and performance report](docs/reviews/visual-overhaul/README.md).

### Approved character production pass

- [x] Owner approved the semi-realistic character proportions and silhouette.
- [x] Finish the hoodie and sneakers, retarget the six active studio clips, and use the new export in Phase 9. Preserve the original avatar exports and source scene.
- PASS — Khronos reported zero errors and warnings. Three.js checks measured 1.13 mm of support drift, a 1.64 mm minimum seated sole clearance and 37.6 mm wrist error at the power button. The edited studio passed the Chrome keyboard handoff and return. [Production evidence and rebuild commands](docs/reviews/visual-overhaul/production/README.md).
- OPEN — Running, turning in place, typing and mouse clips have no source animations yet. Procedural Blender surface relief is preserved in the editable source. The game asset uses vertex colors and PBR factors. Physical iPhone and Safari checks remain open.

### Studio motion extensions

- [x] Add the run and left/right pivot cycles, plus seated typing and mouse gestures. Retain the original six clips, room layout, camera timing, and accessible desktop handoff.
- PASS — Eleven GLB clips validated, with zero Khronos errors and warnings. Three Rapier movement tests passed. The Chrome visual walkthrough exercised turning, running, workstation handoff and return without page errors. [Motion review and contact evidence](docs/reviews/visual-overhaul/motion/README.md).
- PASS — All 34 tests passed in a hardware-accelerated Chrome rerun. The software-WebGL run was stopped after five timeouts and remains open. Moving p95 was 9.2 ms Low and 9.1 ms High on the Apple M5, with zero offscreen draws.

### Environment overhaul first pass

- [x] Build on the local Phase 9 room with a recessed walnut workstation wall, desk cabling, lighted shelves and a layered city window.
- PASS — Room GLB is 1,238,692 bytes, 36,424 triangles and 53 mesh primitives. All eight anchors, desk clearance and active avatar contact checks passed. Khronos reported zero errors and warnings. Chrome verified the monitor handoff, return, orbit and 375 px layout. [Environment review](docs/reviews/visual-overhaul/environment/README.md).
- OPEN — The ultrawide, glass-sided PC and verified display contents are outside this first pass. Safari and physical phone checks remain open.
- PASS — All 34 Playwright tests passed against the final build in hardware-accelerated Chrome. Moving p95 was 9.1 ms on both tiers. Low averaged 98.15 draws and 90,405 triangles per frame. Offscreen rendering recorded zero draws.

### Environment overhaul workstation pass

- [x] Replace the standard display with an ultrawide and build a glass-sided PC with modeled internals and startup fan lights. Preserve the transition, button and seat anchors.
- PASS — Strict Sculta exports, Khronos GLB validation, prop checks, room and avatar checks, kit validation, scoped lint, production build and Chrome handoff walkthrough. Local moving p95 was 9.0 ms on both tiers. [Workstation review](docs/reviews/visual-overhaul/workstation/README.md).
- OPEN — Verified cabinet contents, Safari and physical phone checks.
- PASS — All 34 Playwright tests passed on the final production build in hardware-accelerated Chrome, including the 20 reduced-motion cycles and touch controls.

### Environment overhaul cabinet display

- [x] Replace repeated book rows in the lit cabinet with original ceramic, bronze and paper studies. Preserve the cabinet footprint, notes marker and studio handoff.
- PASS — Room and kit checks, zero Khronos errors and warnings, scoped lint, production build and the Chrome walkthrough. [Cabinet renders and evidence](docs/reviews/visual-overhaul/display/README.md).
- OPEN — Verified awards and personal photos can be added when supplied and approved. Safari and physical phone checks remain open.
- PASS — All 34 Playwright tests passed in hardware-accelerated Chrome. Moving p95 was 9.2 ms on both quality tiers on the M5, with zero offscreen draws.

### Materials and lighting first pass

- [x] Separate surface color, roughness and height maps for the main studio finishes. Add a High-tier reflection probe, rebalance warm and cool lights, and tune monitor spill under the existing handoff.
- PASS — Finish lifecycle, production avatar, room and prop checks, kit validation, scoped lint, production build and the live Chrome handoff passed. Moving p95 was 9.0 ms Low and 9.1 ms High. GLB transfer and draw counts stayed at the prior baseline. [Captures and measurements](docs/reviews/visual-overhaul/lighting/README.md).
- OPEN — Portable baked texture maps, skin surface detail, Safari and physical phone QA.
- PASS — All 34 Chrome Playwright tests passed with hardware acceleration, including the 20 reduced-motion handoffs and pointer and keyboard PC activation.

### Avatar skin finish

- [x] Add fine skin relief and tune roughness using the production avatar’s existing UVs and colors. Preserve the rig, GLB and studio handoff.
- PASS — Asset and cleanup checks, kit validation, scoped lint, TypeScript and production build. [Close-up comparison and verification](docs/reviews/visual-overhaul/skin/README.md).
- PASS — All 34 Playwright tests passed on the final build in hardware-accelerated Chrome, including PC startup, the desktop handoff, 20 reduced-motion cycles and keyboard navigation at 375 and 1280 px.
- OPEN — The close-up still shows the existing uneven skin edge at the neckline. Portable baked textures, Safari and physical phone QA remain open.

### Avatar hoodie neckline

- [x] Soften the jagged skin-to-cotton transition along the collar opening in the production avatar. Rebuild the editable Blender source and GLB.
- PASS — Standing, back, and seated close-ups reviewed. The GLB remains 2,002,856 bytes with 46,190 triangles and 18 draws. Khronos reported zero errors and warnings. Avatar, studio, kit, TypeScript, scoped lint, and production build checks passed. [Comparisons and asset checks](docs/reviews/visual-overhaul/neckline/README.md).
- PASS — All 34 Playwright tests passed against the final production build in hardware-accelerated Chrome, including startup, handoff, return to the studio, and 20 reduced-motion cycles.
- OPEN — Some geometric faceting remains visible at the base of the neck in close-up. Portable baked textures, Safari and physical iPhone QA remain open.

### Phase 9 desktop Safari recheck

- PASS — Native Safari 27.2 rendered the latest studio on Low and High. The Low-tier keyboard PC handoff, guest Resume focus, and Exit to studio restored movement. High reached the guest desktop.
- PARTIAL — Direct Resume and the studio rendered at 200% page zoom. Escape after changing the zoom left the screen at “Returning to the studio…” during the check. Keep P9-05 open for the zoomed return and current-build physical iPhone performance. [Safari QA evidence](docs/reviews/visual-overhaul/safari/README.md).

### Phase 9 return recovery

- [x] Restore studio controls and focus if the 3D return animation stalls. Use the existing token to complete the transition after three seconds when frames are suspended.
- PASS — All 35 hardware-accelerated Chrome Playwright tests, including the suspended-frame regression, normal handoff and return, and 20 reduced-motion cycles. TypeScript, scoped lint, kit validation, and production build passed.
- OPEN — Native Safari rendered the revised studio, but the remote retest did not reach the PC reliably. The native 200% return and physical iPhone performance remain pending under P9-05. [Safari QA evidence](docs/reviews/visual-overhaul/safari/README.md).

### Phase 9 native Safari zoom verification

- PASS — Native Safari completed the PC handoff and both return paths at 200% page zoom on pushed revision `90b49ba`. Escape restored movement-area focus and Enable movement. After reopening the desktop, Resume focused its heading and Exit to studio restored movement focus and active controls. [Safari evidence](docs/reviews/visual-overhaul/safari/README.md).
- OPEN — The paired iPhone was reachable after retry. CoreDevice could not launch Safari because the phone was locked, and iPhone Mirroring requires first-time setup. Current-build physical iPhone performance remains unverified under P9-05.

### Phase 9 mobile performance follow-up

- PASS — On the pushed build, Chrome mobile emulation on the Apple M5 measured 9.3 ms moving p95 on Low and 9.2 ms on High, with 3,432,964 GLB transfer bytes and no offscreen draws. [Profile and setup](docs/reviews/visual-overhaul/mobile/README.md).
- OPEN — CoreDevice reached the paired iPhone 14 Pro Max but could not launch Safari because the phone was locked. No physical iPhone measurements were collected. P9-05 remains open.

### Phase 9 native iOS retest

- PASS — Physical iPhone 14 Pro Max Safari requested all seven GLBs on revision `90b49ba` (3,430,864 response-body bytes). Safari reported 2,100 transfer bytes on seven warm revalidations with no asset bodies resent.
- PASS — Native iPhone SE simulator Safari rendered the studio, avatar, primary controls, and direct Resume at the compact layout.
- OPEN — The physical iPhone did not deliver enough consecutive animation callbacks for a valid frame-time sample. Physical touch progression and movement performance remain open under P9-05. [Native iOS evidence](docs/reviews/visual-overhaul/mobile/README.md).

### Phase 9 physical iPhone frame comparison

- PASS — Foreground Safari on the iPhone 14 Pro Max completed a plain-page control and both idle studio tiers. Steady frame p95 was 17 ms on Low and 19 ms on High. The first Low window included loading and measured 48 ms p95. [Frame comparison and raw samples](docs/reviews/visual-overhaul/mobile/README.md).
- OPEN — Physical touch movement, current-build handoff, and sustained mobile performance remain open under P9-05. The cause of the earlier interrupted sampling is unconfirmed.

### Phase 9 compact touch handoff rehearsal

- PASS — In Chrome touch emulation at 430 × 775 and DPR 3, the movement pad brought the avatar into PC range, Use computer opened the guest desktop, Resume displayed, and Exit to studio restored movement controls and focus. [Mobile QA evidence](docs/reviews/visual-overhaul/mobile/README.md).
- OPEN — The physical iPhone was unavailable for the manual touch lap. Current-build physical touch progression and sustained performance remain open under P9-05.

### Phase 9 window-side camera clearance

- [x] Reproduce and correct the obscured camera angles when orbiting beside the window. Retract the desired camera position before the existing collision cast.
- PASS — All eight sampled headings retained a usable view in the Chrome replay. PC startup, animated monitor handoff, and return to movement also passed. [Before and after](docs/reviews/visual-overhaul/camera/README.md).
- PASS — All 35 Playwright tests passed in hardware-accelerated Chrome. TypeScript, scoped lint, kit validation, and production build passed.
- OPEN — Native Safari and physical iPhone camera verification remain open. The bookshelf still partially occludes the avatar at shallow angles.

### Phase 9 native Safari camera retest

- PASS — The pushed camera build rendered the window-side orbit in native macOS Safari. Three consecutive drags kept the studio visible at the observed angles. PC handoff and Exit to studio restored movement controls and focus. [Camera QA evidence](docs/reviews/visual-overhaul/camera/README.md).
- OPEN — Physical iPhone orbit, current-build touch handoff, and sustained mobile performance remain open under P9-05.

### Phase 9 compact touch orbit regression

- [x] Add Playwright coverage for the window-side camera at 375 × 810 using the movement pad and eight orbit drags.
- PASS — The pre-fix build reproduced the near-black obstruction. The corrected build passed the focused visual check in hardware-accelerated Chrome. [Camera QA evidence](docs/reviews/visual-overhaul/camera/README.md).
- PASS — All 36 Playwright tests passed in hardware-accelerated Chrome. The dedicated visual check reported a skip under SwiftShader. TypeScript, scoped lint, kit validation, and production build passed.
- OPEN — The paired iPhone was unreachable during this pass. The touch orbit, touch handoff, and sustained performance still need a physical-device lap.

### Phase 9 five-minute compact studio run

- PASS — The pushed build completed five minutes of touch-controlled movement in hardware-accelerated Chrome at a 390 × 844 mobile viewport. Minute p95 ranged from 9.0 to 9.3 ms, with a 158.2 ms longest frame. Post-GC heap fell, listeners stayed at 204, and Quick Access left zero offscreen draws. [Endurance evidence](docs/reviews/visual-overhaul/mobile/README.md).
- OPEN — The paired iPhone was unreachable. Physical touch orbit, handoff, and sustained performance remain open under P9-05.

### Srujan Universe U1 landing and studio entry

- Implemented the portrait slot with initials, existing bio, scroll cue, and Skip to info. Enter Srujan Universe explicitly focuses movement. Graphics and sound are under Settings. The former studio notes and marker are removed.
- PASS — Keyboard and visual review at 375 and 1280 px. Direct Resume also passed at 320 px. Six axe scans reported zero violations. Hardware-accelerated Chrome passed all 37 checks across the suite and the release-header rerun. TypeScript, lint, build, Impeccable scan and kit validation passed. [Captures and results](docs/reviews/srujan-universe/u1-checks.md).
- OPEN — The initial software-WebGL suite finished with 28 passes and 9 timeouts. The portrait needs an approved owner photo. Physical iPhone touch and performance checks remain open. U2 remains pending.

### Srujan Universe U2 plaza and PC handoff

- [x] Route the existing PC cinematic to the lazy plaza. Add walkable approaches, a signpost, Institute, Company, Workshop and Contact, map fast travel, accessible building panels, and Back to studio.
- PASS — All 35 production Playwright checks passed in hardware-accelerated Chrome, including the four building paths, fallback, interrupted handoffs, and 20 reduced-motion round trips. TypeScript, lint, production build, kit validation, and four axe scans passed.
- PASS — On Apple M5 Chrome, the greybox averaged 47.4–49.4 draws and about 47,000 triangles per frame over two 120-frame idle samples, with a 16.7 ms p95 interval. The plaza added no GLB requests. [U2 captures, results and budget](docs/reviews/srujan-universe/u2/README.md).
- OPEN — Owner-supplied education, experience, email and résumé PDF remain pending. Physical phone validation and U3 final art remain open.

### Srujan Universe U3 Blender campus

- [x] Build final Blender art for the plaza, Institute, Company, Workshop, and Contact. Export the campus as one lazy GLB with separate Rapier colliders and a playable greybox on asset failure.
- PASS — All 36 production Playwright checks passed in hardware-accelerated Chrome. PC handoff, 20 reduced-motion round trips, and the failed-campus fallback passed. TypeScript, lint, kit validation, and production build passed.
- PASS — The 845,976-byte GLB matched the packaged export. Khronos reported zero errors or warnings, and the runtime checker confirmed all ten anchors. Two moving Chrome samples averaged 52.2–58.4 draws per frame and fewer than 57,000 triangles per frame. [U3 captures and QA](docs/reviews/srujan-universe/u3/README.md).
- PASS — Owner approved the U3 campus art.

### Srujan Universe U4 touch travel and accessibility

- [x] Tap a visible building to travel to its doorstep. Keep horizontal camera drags, vertical page scroll, and the DOM map available.
- [x] Announce arrivals and expose the current map location. Place Close building beside the heading and restore focus on panel close and studio return.
- PASS — Keyboard and reflow checks passed at 320, 375, and 1280 px. Nine axe scans reported zero violations. [Screenshots and accessibility results](docs/reviews/srujan-universe/u4/README.md).
- PASS — All 37 production Playwright tests passed in hardware-accelerated Chrome, including tap-to-travel, scroll, the animated PC handoff, 20 reduced-motion round trips, and suspended-frame recovery. TypeScript, lint, build, kit, and campus validation passed.
- DEFERRED — Physical iPhone touch and performance were skipped at the owner's request after the Mac reported the phone as unavailable. Spoken VoiceOver behavior was not measured.

### Srujan Universe release candidate

- PASS — Pushed U4 `4fbd7ab` to `codex/srujan-universe-u4` and staged that revision in a protected Vercel preview.
- PASS — Six hosted routes, eight byte-matched GLBs, asset MIME and cache rules, missing-asset handling, and signed-out preview protection passed. The public production revision was verified separately. [Release candidate and rollback evidence](docs/reviews/srujan-universe/u4/release-candidate.md).
- RESOLVED — [Initial Linux verification](https://github.com/Srujanmirji/OS/actions/runs/49797192437) had 15 failures. Fixed slow cinematic timing, PC approach and click coverage, sound assertions, and software-renderer test budgets.
- PASS — [Linux verification](https://github.com/Srujanmirji/OS/actions/runs/51359712650) passed at `eb887cc` with 37 tests passed and the hardware-only orbit skipped. Local hardware Chrome passed all 38. Local headless Chromium passed 37 with the same skip. The deliberately slow frame probe reached the plaza and returned control to the studio. Pushed the verified commit to `codex/srujan-universe-u4` and confirmed the remote SHA.
- OPEN — Public release approval and owner-supplied content remain pending. Physical iPhone checks are skipped as directed.

### Srujan Universe U5 one-click entry and dusk plaza

- [x] Walk to the chair and enter the plaza from one button. Keep "Walk there myself" for manual control.
- [x] Fill the viewport, float the controls, and replace the travel buttons with a round plaza map.
- [x] Relight the plaza at dusk with shadows and mirrored wet stone on the high tier, and a lighter low tier.
- PASS — All 41 Playwright tests passed in hardware Chrome, including a two-visit reflection check. TypeScript, lint and build passed. [Captures and measurements](docs/reviews/srujan-universe/u5/README.md).
- OPEN — Physical phone, Safari and Firefox are unmeasured. Building interiors remain text panels.

### Srujan Universe U6 building interiors and plaza life

- [x] Build a walkable room for each building: Institute, Company, Workshop and Contact. Text comes from `portfolio.json`. See [ADR 0012](docs/decisions/0012-building-interiors.md).
- [x] Connect the rooms to the doors, with reading, exit and a text-panel fallback when a room fails to draw.
- [x] Add ambient plaza life and a browser tab icon.
- PASS — All 45 Playwright tests passed in hardware Chrome. TypeScript, lint and build passed.
- RESOLVED — Code review found that losing the 3D view inside a room left phones without the map, and two smaller key-hint and focus faults. All three are fixed; three new tests cover the map, focus after the loss, and the key hint.
- PASS — Four rounds through all four rooms left texture, buffer, framebuffer and program counts unchanged. Rooms measured 29 to 57 draws and 66k to 133k triangles, shadows and avatar included.
- OPEN — Owner review of the rooms, software-rendering run, physical phone, Safari and Firefox. The four room files are 507 to 643 lines, over the 400-line target.

### Srujan Universe U7 plaza signage interface

- [x] Restyle the interface as the plaza's signage: Archivo type, night plates, cream reading boards. See [ADR 0013](docs/decisions/0013-plaza-signage-interface.md).
- [x] Put a still of the real plaza behind the name on the first screen, and replace the round map with a street sign.
- [x] Restyle About, Projects, Resume, Contact and the directory to match.
- PASS — All 45 Playwright tests passed in hardware Chrome. TypeScript, lint and build passed. [Captures and measurements](docs/reviews/srujan-universe/u7/README.md).
- RESOLVED — GitHub's check on the rooms failed once on a 15-second click limit and was cancelled once at its 15-minute cap. On the software renderer the 20-cycle plaza test took 59 s before the rooms and 71 s after. The job limit is now 30 minutes and that test allows 30 seconds a step on the runner. The new limits are untested on GitHub.
- OPEN — Owner review, GitHub's software-rendering run, physical phone, Safari and Firefox. The owner's photo is still missing; the avatar stands in on the first screen.
- RESOLVED — GitHub's first run with the 30-minute limit finished in 20 minutes with 40 passed, 3 failed and 2 skipped. The three failures were timeouts in two four-room tests and one studio movement check. All three passed on a local software renderer in 27 s, 17 s and 7 s. Their limits on the runner are now 180 s per test and 45 s for the movement check. Untested on GitHub until this change runs there.

### Realistic avatar
- PASS — New clothed avatar with 18 clips in the studio and plaza: 44,960 triangles, 5 draws, 3.1 MB with maps, no CSP error under the production headers. `check-character-production.mjs`, `check-blender-studio.mjs`, TypeScript, lint and the production build pass. [Captures](docs/reviews/realism/character).
- PASS — The camera no longer shows the inside of his head on its way to and from the monitor.
- PASS — Walk, run and chair sequence measured in the running game at 60 and 120 Hz: planted shoes slide 0 to 2 mm in most steps and up to 22 mm in steps that start, turn or change speed, and the soles stand within 0.1 mm of the drawn ground in the studio, the four rooms, the plaza slabs and the asphalt. The plaza walks at 132 steps a minute (it was 283) and then plays the run. Sitting takes 1.6 s, the power button 1.2 s, typing 1.5 s and standing 1.4 s.
- OPEN — For about 0.1 to 0.2 s a sole can dip 6 to 9 mm into the ground in the first step of the entry walk or when he spins round at speed. When he runs into a wall, a hand and a knee can pass through it.
- OPEN — Owner approval of the likeness. All 31 movement, interaction and contact Playwright tests pass on a hardware GPU. On the software renderer only six browser tests were run: the chair, walk-in, context-loss and return tests pass, and the 20-cycle plaza test times out locally both before and after this change. The other spec files, Safari, Firefox and a physical phone were not run.

### Avatar hair, arms and face pass

- [x] Rebuild the hair as locks that fall away from a crown whorl, with strand relief and per-strand roughness, so the back of the head no longer reads as a polished cap with a bald spot.
- [x] Hang the arms closer with relaxed elbows, thumbs forward and gathered, curled fingers, in every standing and moving clip.
- [x] Narrow the lips, shape the upper lip, soften the parting line, and feather the hairline. Run the pinstripes over the yoke.
- PASS — 44,992 triangles, 5 draws, 3.1 MB with maps, 1.725 m. `check_motion.py`, `check_deform.py`, the three avatar and studio check scripts, TypeScript, lint and build pass. [Before and after](docs/reviews/realism/character/hair-arms-before-after.jpg), [close-ups](docs/reviews/realism/character/close-ups.jpg).
- [x] Second review of the hair and hands: remove the crown whorl that looked like a scar under the door lamps, curl the hanging hands with the fingers together, bring idle wrists from 128 mm to about 75 mm ahead of the hips, and narrow the jog's elbows from 31 to about 25 degrees. PASS — 44,958 triangles, clipping, motion and locomotion checks. [Four doors, before above after](docs/reviews/realism/character/door-hair-before-after.jpg), [hands close up](docs/reviews/realism/character/hands-close.jpg), [hands and stride](docs/reviews/realism/character/hands-and-stride.jpg). Still open: the nape is near black under the lamps, the avatar is flat on Low quality at the doors, and the shoulder pinstripes curve.
- PASS — `check_clipping.py` now tests sleeves against the torso with a 12 mm limit. The previous export failed it in Mouse, PowerOn, Typing, Run and Sprint (13 to 41 mm); all 18 clips pass now. Idle sits at the limit, inside the soft cloth under the arm.
- PASS — `check-character-production.mjs` now fails when a sleeve ends before the wrist. An intermediate export had lost its cuffs and passed every older check.
- PASS — Movement, contact, interaction and studio Playwright files in hardware Chrome with longer limits: 35 passed, 1 skipped, 1 failed. The failure is the 20-cycle focus test, which ran out of time on a busy Mac (load 14), as the build from before this pass also does. With the limits CI uses it passes in 5.2 minutes. The other spec files were not run.
- OPEN — Owner review. The chair strips in the captures folder were taken before this pass.

### Srujan Universe U8 contact, prompts and hints

- [x] Make Contact work: copy the email with a spoken and visible confirmation, a selection fallback, a mail link, and GitHub and LinkedIn in new tabs. The same actions are on a console with an email screen, a desk phone and two lit signs in the room, on its reading panel, and on `/contact`.
- [x] Show a keycap prompt only beside a door or object. E presses the control that is on screen.
- [x] Show movement hints once a session. They fade after the visitor moves or after 9 seconds, and return with the ? button or key.
- [x] Name each place on arrival with a sign card, still under reduced motion.
- [x] Keep the studio's entry text off the avatar on phones, and frame every Institute and Company board from the door down to 16:10.
- PASS — TypeScript, lint and build. The five contact tests passed in Chrome. A scripted walk checked every contact action, both clipboard refusals, focus return, 320 to 390px overflow and reduced motion on the served build with the production headers.
- NOT RUN — The full Playwright suite, Safari, Firefox and physical phones.
- RESOLVED — An independent review found the camera pressed against the avatar at the LinkedIn sign, a title card that replayed after closing a board, and a phone arrival with no whole contact object. Email and both signs now share the centre of the Contact room, inside the view of a 375px screen, and no reading spot there has furniture between the avatar and the camera.
- OPEN — A 375x812 screen sees about 36 degrees across, so Institute and Company still arrive with only the boards nearest the centre in view.

### Srujan Universe U12 walking through the door

- [x] Split the door leaves into their own hinged nodes in both qualities, with the closed look unchanged.
- [x] Walk, reach, open and step through at all four buildings, with a skip, and a shorter walk out. See [ADR 0014](docs/decisions/0014-walking-through-the-door.md).
- PASS — High 177,861 triangles in 58 draws, Low 56,864 in 55, 6.68 MB. The avatar file is unchanged.
- PASS — `scripts/check-entrance.mjs`: planned time from the usual spot is 2.7 s at the Institute, 2.0 s at the Company and 2.2 s at the Workshop and Contact. He keeps at least 0.25 m from the leaf, measured from his centre line, and the handle stays within reach while he holds it.
- PASS — `tests/entrance.spec.ts` in Chrome: all four doors, four ways to skip, reduced motion, travelling away, a hidden page, leaving halfway, and room files that fail or arrive late.
- OPEN — Owner review, physical phone, Safari and Firefox.

### Srujan Universe U9 textured campus

- [x] Rebuild the four buildings, the plaza and the surrounding city in Blender with tiled textures. See the [style guide](art/source/blender/campus-v2/STYLE.md) and [captures](docs/reviews/campus-v2/).
- [x] Load a High and a Low version from one file, and start the download during the walk to the computer.
- [x] Match colliders to benches, planters, lamps, bollards and the signpost.
- PASS — `scripts/check-blender-universe.mjs` checks geometry, bounds, anchors, building heights, clear paths, textures and budgets. It now also runs on GitHub. It was confirmed to fail on a file with wrong bounds.
- PASS — High 177,861 triangles in 46 draws, Low 56,864 in 44. Total art 6.57 MB.
- PASS — Frame time with vsync off, hardware Chrome on the development Mac at 1280 x 720: High 3.8 to 4.7 ms median (old campus 2.6 to 4.1), Low 1.5 to 2.4 ms (old 1.2 to 1.8). Other work was running on the Mac at the time.
- PASS — Review fixes: matt leaves, sharper signs centred on phones, a signpost clear of the Workshop path and the camera, colliders that follow the planters, shrubs and bikes, relief on the nearest city block, a varied lawn, and no thin light strips in the puddle mirror.
- PASS — Second review: the signpost no longer covers the Workshop sign, leaves and trunks no longer block or pull in the camera, hedges are solid, and the lawn has mowing stripes and planted beds. The street has sixteen illustrated shops and fuller trees, and the second line on the signs is larger. The check script now fails on low leaves and on a signpost plate in front of a door sign; both checks failed on the previous campus.
- PASS — All four doors reached with real key presses. A missing campus file or texture falls back to the plain plaza with a message.
- RESOLVED — The first-screen stills in `src/app/hero/` were recaptured with the new plaza and character. See U10.
- PASS — Wet stone reflects lamps as smooth streaks. While walking, speckled ground pixels fell from 5.4% to 2.1%, against 1.5% with no reflections at all.
- PASS — High plaza view: 159 to 131 draws and 619,044 to 361,057 triangles per frame, by drawing still shadows once and mirroring the Low campus. Frame times were not measurable on the busy Mac.
- PASS — Holding Shift sprints in the plaza at 4.7 m/s, tested in `tests/movement.spec.ts`. There is no touch sprint.
- PASS — The skyline's lit bands sit in their parapets.
- OPEN — Playwright suite not run on this branch. Owner review, physical phone, Safari and Firefox are pending.

### Srujan Universe U10 homepage title card

- [x] Replace the first screen, which still showed the old character and building. The name stands in the dusk sky and the avatar stands in front of it, as a cut-out of the same in-engine render. Key lights were added for the picture only; they are not in the live plaza.
- PASS — Checked at nine sizes from 320x568 to 2560x1080 with no sideways overflow. [Captures](docs/reviews/homepage/title-card.jpg).
- PASS — Small text measures at least 4.8:1 on the rendered picture. At most 1.2% of the name's edge falls under 3:1, where it crosses lamps. Every keyboard stop shows a 3px ring and is at least 44px high. Reduced motion removes the opening move.
- PASS — Full Playwright suite in hardware Chrome: 56 passed. Four outdated expectations were corrected first: the studio's front limit now comes from the wall itself, and the studio loads three models, not seven.
- PASS — The SRUJAN OS project pictures were retaken from the running site. The walking hint is narrower, so it no longer covers the name over a door, and it hides while he walks in.
- PASS — Full Playwright suite in hardware Chrome with the door entrance merged: 68 passed. All eight asset checks used for this work pass.
- OPEN — Safari, Firefox and a physical phone.

### Srujan Universe U13 shorter waits

- Decision and reasons: [ADR 0015](docs/decisions/0015-shorter-waits.md). The door times listed under U12 are now 2.4 s at the Institute, 1.8 s at the Company and 2.0 s at the Workshop and Contact, and 0.9 s on later visits.
- PASS — Measured in Chrome on an Apple M5: "Enter Srujan Universe" to the plaza takes 5.9 to 6.1 s (8.4 s before), and 0.8 s with Skip once the files are in. The Institute door takes 2.9 s on the first visit and 1.8 s later (3.4 s before on every visit).
- PASS — On a 20 Mbit/s line, Skip reaches a finished plaza in 2.6 s, with no plain blocks shown.
- PASS — Full Playwright suite: 69 passed and 2 failed. Both failures expected the campus to load only after the handoff, which 0015 changes. They were updated, and the three affected files then passed, 39 of 39. The full suite was not repeated.
- OPEN — A pause remains behind the fade at each change of place. The final repeat of the pause measurements and the picture tour was stopped at the owner's request.
- OPEN — Downloads were not reduced: about 17 MB on High and 12 MB on a phone.
- OPEN — Safari, Firefox and a physical phone.
- RELEASED — Owner approved merge and deploy on 2026-12-24 with two door tests timed out on GitHub. Revision `8a388c6` is live at https://srujan-os-beta.vercel.app, built locally and uploaded, because `.vercelignore` leaves out `art/source/`, which holds the campus materials table. The previous deployment is `dpl_FzPXvDct2J3PbXbXoALYGuaw1gVo`.
- RESOLVED — On the live site at phone size, two of three slow visits ended in "The plaza could not load". The 12-second limit covered both the code's download and the scene's 7-second wait for its art. Loading now has 30 seconds. A new test delays both, fails on `8a388c6` and passes with the fix. 45 related tests pass. Not deployed yet.
- GitHub's first run of this fix failed five door tests. Four waited a fixed 15 seconds for a button that came just after. In the fifth, the walk ended before the test could press the map. The waits now scale on GitHub, and the test presses Skip, the map and Leave from inside the page during the walk. With software drawing and an 8x slower processor, one old test failed the same way and the new ones passed. The fifth failure did not reproduce locally. The second run left two failures, both from timing the skip from the start of the walk, which counted the runner's own delay. It is now timed from the press: 9 ms for Skip and 65 ms for a hidden page, with a 14x slower processor. All 16 door tests pass in hardware Chrome.

### Srujan Universe U14 shader freezes

- [x] Hold the picture until a place's shaders are built, instead of stopping the page. See point 8 of [ADR 0015](docs/decisions/0015-shorter-waits.md).
- Total time the page was frozen, old build to new, in hardware Chrome on the Windows development PC at local speeds. Medians of 3 visits each on High; ranges of 2 visits each on Low.
  - High: studio 2.2 s to 0.4 s, plaza 1.5 s to 0.5 s, Institute door and room 1.2 s to 0.3 s. Longest single freeze 1.4 s to about 0.2 s.
  - Low: studio 1.0-2.0 s to 0.2-0.3 s, plaza 1.0-1.1 s to 0.3 s, Institute door and room 1.8-1.9 s to 0.3 s.
  - Waits are shorter as well. High: studio 2.3 s to 1.7 s, plaza 2.0 s to 1.6 s, Institute door 3.7 s to 2.6 s.
- PASS — Studio, plaza, all four rooms and the way back look the same side by side on High, with no console errors.
- PASS — TypeScript, lint, build, all nine `scripts/check-*.mjs` and `check-kit.py`.
- PASS — Full Playwright suite in hardware Chrome: 71 passed, 1 skipped.
- RESOLVED — The first full run failed three tests. Two were a fault in this change: E was ignored for a moment after the first arrival in the plaza. The third counted the studio's models before the plaza's own had started to download, and now counts only the studio's.
- NOT COMPARED — A run with `--fully-parallel`, which draws many 3D scenes at once, failed nine tests. It was not repeated on the old build.
- OPEN — Freezes of 0.1 to 0.2 s remain, from sending large pictures to the graphics card and from making reflections.
- OPEN — Safari, Firefox, a physical phone, and the live site. Not deployed.

### Srujan Universe U15 guided tour, link preview and Vercel build

- [x] Fix the Vercel build. `.vercelignore` left out `materials.json`, which the campus textures import. The failure was reproduced on `main`, and a build from only the files Vercel receives now passes.
- [x] Add a 60-second guided tour and a link preview. See [ADR 0016](docs/decisions/0016-guided-tour-and-link-preview.md).
- PASS — The tour reached its last stop in about 60 s in hardware Chrome on the Windows development PC, at 1280x720 and at a 390x844 phone size, with no console errors. Every shot was looked at on both; 844x390 and 320x568 were looked at in part.
- PASS — TypeScript, lint, build, all nine `scripts/check-*.mjs` and `check-kit.py`.
- PASS — Full Playwright suite in hardware Chrome: 77 passed, five of them new in `tests/tour.spec.ts`.
- RESOLVED — The new test found that the tour ran on behind an open Settings menu. It now waits.
- OPEN — The preview card in a real chat app, a real Vercel deployment, GitHub's software renderer, Safari, Firefox and a physical phone. Not deployed.

### Srujan Universe U16 living city

- [x] The plaza follows the sun and weather in Hubballi, and one tower lights a window for each piece of public GitHub work this week. See [ADR 0017](docs/decisions/0017-living-city.md).
- PASS — With real answers on 2026-12-25 at 10:32 pm: 25°C, overcast, 234 windows with 28 from the past day, and no console errors.
- PASS — Looked at 14 combinations of hour, weather, quality and screen in hardware Chrome on the Windows development PC, with a set clock and made-up answers.
- PASS — "Always dusk" against the plaza before this change: mean difference 0.17 of 255, in one view on High.
- PASS — Changing the sky while standing in the plaza caused no task over 50 ms on High.
- PASS — TypeScript, lint, build, all `scripts/check-*.mjs`, `check-kit.py` and a build from only the files Vercel receives.
- PASS — Full Playwright suite in hardware Chrome: 83 passed, 1 failed. The failure was the keyboard order in Settings, which has a new control. The test now expects it, and that file and the seven new tests in `tests/city.spec.ts` pass. The whole suite was not run again.
- OPEN — The rooms, studio and first page stay at dusk, so a visitor can walk from daylight into a room with an evening view.
- OPEN — Frame rate in heavy rain, GitHub's software renderer, Safari, Firefox, a physical phone and a deployment.

### Srujan Universe U17 soundscape

- [x] Synthesised footsteps, weather, thunder, drone, printer and doors, with no audio files. Off until the visitor turns it on. See [ADR 0018](docs/decisions/0018-soundscape.md).
- PASS — Footsteps in `check-locomotion.mjs`: the same count at 30, 60 and 120 fps at a steady walk and sprint, and never closer than 0.2 s.
- PASS — `tests/soundscape.spec.ts`, 7 tests. Six check the mix from offline renderings and the weather codes. One walks the real plaza and through the Workshop door in Chrome.
- PASS — TypeScript, lint, build, all `scripts/check-*.mjs`, `check-kit.py` and a build from only the files Vercel receives.
- PARTIAL — Full Playwright suite in hardware Chrome, twice: 90 passed and 1 failed each time, a different timing test each time (`studio.spec.ts` "art is lazy", `studio-camera.spec.ts` "touch orbit"). Two other checkouts were running tests on the same PC. Run in turns with `main`, "touch orbit" failed 1 of 3 on both, and "art is lazy" passed all 3 on both.
- PASS — The owner listened to a 40-second demo made by the real mixer and approved it. The levels were set by measurement.
- OPEN — Safari, Firefox, a physical phone and the cost of sound on one.

### Srujan Universe U18 cohesive light and smaller downloads

- [x] The studio window and all four rooms follow the plaza's sky, and a visit downloads less. See [ADR 0019](docs/decisions/0019-cohesive-light.md).
- PASS — Full visit, with code and models compressed as the host sends them: High 17.95 to 16.18 MB, phone 12.18 to 10.12 MB. Before the plaza on a phone: 8.39 to 6.71 MB.
- PASS — "Always dusk" against the build before this change, studio, plaza and four rooms: mean difference under 1 of 255 on High. The same at phone size, except the Institute, where on-screen text had faded at a different moment.
- PASS — Looked at noon, golden hour, rain and night in the studio and all four rooms on High, and noon at phone size, in hardware Chrome on the Windows development PC, with a set clock and made-up weather. No console errors.
- PASS — TypeScript, lint, build, all `scripts/check-*.mjs`, `check-kit.py` and a build from only the files Vercel receives.
- PASS — Full Playwright suite in hardware Chrome: 87 passed, three of them new in `tests/city.spec.ts`.
- PASS — After merging the soundscape: TypeScript, lint, build, all check scripts, and the full Playwright suite in hardware Chrome, 94 passed.
- PASS — The studio window reflects the new light after the sky changes. Noon switched to dusk now differs from a fresh dusk by a mean of 0.080 of 255, the same as two fresh loads. It was 0.217 before.
- OPEN — The owner's resume PDF and achievements. The pages show both as soon as they are added.
- OPEN — Frame rate with the new light, GitHub's software renderer, Safari, Firefox, a physical phone and a deployment.

### Srujan Universe U19 other visitors

- [ ] Whoever else is on the site walks in the plaza and the rooms as a figure of light. The relay in `relay/` is deployed and this branch uses it. It is on for visitors once the site is published. See [ADR 0020](docs/decisions/0020-other-visitors.md).
- PASS — Three Chrome windows met through the real relay on Cloudflare's local runtime, two of them went into the Workshop, and the count fell as each left. No console errors.
- PASS — The relay refused another site's origin, cut 200 messages at once to 28, closed a connection that sent text, held one address to 6 places, and told the others when a connection broke.
- PASS — 31 made-up figures on High in hardware Chrome on the Windows development PC: frame p50/p95 11.1/16.8 ms, against 11.1/16.7 ms alone. Making the figure took two tasks of about 0.1 s, once.
- PASS — TypeScript, lint, build, all `scripts/check-*.mjs` and `check-kit.py`.
- PASS — Full Playwright suite in hardware Chrome: 91 passed, including the seven new tests in `tests/visitors.spec.ts`.
- PASS — Two Chrome windows met through the deployed relay on 2026-12-25, with this build served under the site's real address and its security headers. No console errors.
- PASS — The deployed relay accepted the site and refused another origin. In three runs all 180 positions arrived, in about 0.17 s, the slowest in 0.96 s.
- PASS — Full Playwright suite again with the relay's address in place: 91 passed. The tests never contact the real relay.
- PARTIAL — Full Playwright suite after combining with the soundscape: 97 passed, 1 failed (`studio-camera.spec.ts` "touch orbit"). Repeated alone, it failed 5 of 10 on `main` and 5 of 10 here.
- OPEN — The published site, visitors on different networks, daylight, phones, Safari, Firefox and GitHub's software renderer.

### Srujan Universe U20 chimes and the plaza's answer

- [x] Visitors chime, choose the colour of their light, and wake the plaza when two chime together in the middle. See [ADR 0021](docs/decisions/0021-chimes.md).
- PASS — Two Chrome windows met through the real `relay/worker.ts` under `wrangler dev`: colours, chimes and one answer reached both.
- PASS — Looked at dusk, noon, night and reduced motion at 1280 px, and 390 and 320 px phones, on the Windows development PC.
- PASS — The first chime caused no task over 50 ms on Low.
- PASS — TypeScript, lint, build, all `scripts/check-*.mjs`, `check-kit.py` and a build from only the files Vercel receives.
- PASS — Full Playwright suite in hardware Chrome: 104 passed, 1 failed. The failure was in what the page says when the first to chime also hears the answer. It now says both, and `tests/visitors.spec.ts` passes. The full suite was not run again.
- PASS — An independent review found six defects, all fixed. The worst left birds hanging in the air when the answer was cut short.
- PASS — "touch orbit" in `studio-camera.spec.ts` now closes the menu that lay over its drags and allows the screenshot its time. It passed 6 of 6, and the camera goes round. Before, it failed on and off and never turned.
- RELEASED — Owner approved on 2026-12-26. Relay `f9a60596` and revision `18e5310` are live at https://srujan-os-beta.vercel.app. Two Chrome visitors met there, chimed, and the plaza answered once.
- PASS — Sound is on from the first click or key press in the world, as the owner asked, and turning it off is remembered. See [ADR 0018](docs/decisions/0018-soundscape.md). Full Playwright suite in hardware Chrome: 105 passed. Not released yet.
- OPEN — Nobody has listened to the chimes critically yet.
- OPEN — Safari, Firefox and a physical phone.

### Srujan Universe U21 more projects

- [x] Seven projects from GitHub join the site, with Buy N Build first. See [ADR 0022](docs/decisions/0022-more-projects.md).
- PASS — Facts checked against each repository and live site. Screenshots are real, taken on 2026-12-26.
- PASS — Looked at the Workshop on High and Low at 1280 px and on a 390 px phone, and at the project pages at 1280 and 375 px. No page scrolls sideways.
- PASS — An independent review checked every claim against the code, not the READMEs. Twelve were corrected, and the two stands moved clear of the phone tour.
- PASS — Full Playwright run on Chrome with a real GPU: 105 passed.
- OPEN — Smart Vision Assist has no working model file in its repository, and the page says so. The owner can commit the real one.
- OPEN — A real screenshot of Smart Vision Assist, from the owner.
- OPEN — Safari, Firefox and a physical phone.

### Srujan Universe U22 Hubballi–Dharwad (Phase 2 built, waiting for the owner)

- [x] Record the Hubballi–Dharwad architecture decision and phased implementation blueprint in [ADR 0023](docs/decisions/0023-hubballi-dharwad.md).
- [x] Revise the plan after checking its positions, sightlines and dates. The lake and moving autos are left out.
- [x] Phase 1: The Institute in laterite red, with ಹುಬ್ಬಳ್ಳಿ and ಧಾರವಾಡ across its front, and the live city called Hubballi–Dharwad.
- [x] Phase 2: A chaha stall by the Institute path and one parked auto. Built on 2026-12-26; the owner recognised the auto from its two pictures the same day, so it is kept, and approved the word on the board.
  - PASS: Arrival cost, headless Chrome with hardware WebGL: High 139 to 143 draws and 360,601 to 363,429 triangles. Low 50 to 54 draws and 102,197 to 105,009 triangles, inside the owner's limit of 54 and 105,200. Only 191 triangles are left on Low for the bench of step 2.
  - PASS: Download grows by 3,260 bytes of gzipped script and style, and 684 bytes of font.
  - PASS: Types, lint, the nine asset checks, the kit check and all 107 browser tests. The walking and tap tests fail when the two boxes are taken out.
  - PASS: Walking behind the stall moved the camera 1.06 m in one frame. It now looks ahead outdoors, and the largest step was 0.25 m in a 21 ms frame. Sprinting, and on a phone, the largest step was 0.33 m, and walking past the older buildings is unchanged. Turning the view by dragging can still move it about 1 m in a frame beside the auto, as it already did beside the older buildings (up to 1.18 m).
  - PASS: Three independent reviews found parts that floated, a bulb that did not light and a ground shade too faint to see. These are fixed and checked in new pictures at dusk, noon and night on High, and dusk on Low.
  - OPEN: The auto's back is still very dark at night, and its number plate does not dim. The kettle's sound was tested but not listened to. Frame rate, a physical phone, Safari and Firefox were not tested.
- [x] Sit at the stall and drink a chaha, and see other visitors sitting ([ADR 0024](docs/decisions/0024-chaha-seat-and-auto.md), steps 2 and 3). Built on 2026-12-26. The relay did not change.
  - PASS: Arrival on Low with the realistic stall, auto, seller and bench, headless Chrome with hardware WebGL: 52 draws and 104,199 triangles upright at noon, dusk and night, inside the owner's limit of 54 and 105,200. High 124 draws and 372,989 triangles.
  - OPEN: A phone held sideways sees more of the plaza: 54 draws and 105,443 triangles, 243 (0.2%) over the limit. It was 63 draws before all the plaza signs became one shape.
  - PASS: Fixed after review: Sit and then Get up before the next picture left the page stuck, and the message about turning the phone covered the Sit, Get up and Enter buttons. Both have a test, and the first one fails when the fault is put back.
  - PASS: Types, lint, the asset checks, the walking check and all 117 browser tests on the final build. In a film taken frame by frame, his hand closes on the glass without passing through it.
  - OPEN: A physical phone, Safari, Firefox, a screen reader and the frame rate were not tested.
- [x] A ride in the auto for one person, with Go, Stop and Get out ([ADR 0026](docs/decisions/0026-shared-auto.md), step 2).
  - PASS: The road clears everything solid by 0.35 m or more on the way out and all round (`scripts/check-ride.mjs`). The arrival view costs the same as before: 52 draws and 104,199 triangles on an upright phone, 54 and 105,443 sideways, 124 and 372,989 on High. Types, lint, the asset checks and all 122 browser tests pass. A film of a full lap was looked at.
  - MEASURED: While driving, up to 145 draws and 471,000 triangles on High, and 53 draws and 107,000 triangles on an upright phone.
  - OPEN: The hood mostly hides him unless the view is dragged. The wheels do not spin. A physical phone, Safari, Firefox, a screen reader and the frame rate were not tested.
- [ ] Two passengers in the auto. The owner must first accept shared play and a relay update.
- [x] The owner withdrew the city theme on 2026-12-26: the names and the Kannada font are gone from the site, and phases 3 and 4 are dropped. The red Institute, the stall, the auto and the live sky stay.
- [x] The home pictures and the link preview no longer show the city names. They were taken again in today's plaza, so the stall shows beside the Institute.
- [x] The site moved to `www.srujanmirji.in`. The relay accepts it since 2026-12-26 and no longer accepts the old address, which is gone.
  - PASS: Two visitors met on the live site, and a foreign site was refused (403). 121 of 122 browser tests passed.
  - OPEN: The test that parks the auto for reduced motion failed once in the full run, then passed 8 of 8 repeats. The cause is not known.
- PASS — The owner confirmed the spelling of ಹುಬ್ಬಳ್ಳಿ and ಧಾರವಾಡ and approved the red Institute (2026-12-26).
- PASS — Phase 1 (2026-12-26, Chrome on this PC's GPU): both names read at 1280 × 720 High and 390 × 844 Low, at dusk, noon and night. The plaza opens with the font blocked, using the device's own Kannada font.
- PASS — Phase 1 cost on arrival, before and after: High 137 to 139 draws and 360,597 to 360,601 triangles; Low 49 to 50 draws and 102,195 to 102,197 triangles. The 2 triangles on Low are the names band.
- PASS — Phase 1 checks: typecheck, lint, build, every `scripts/check-*.mjs`, `check-kit.py`, and all 106 Playwright tests.
- PASS — On a phone the live city note is wider now, so a lone visitor sees both names: the note ends at 161 px and the band starts at 169 px, with the longest weather word and GitHub activity. After this style change, the city, shell, visitors, quality and tour tests were run again.
- OPEN — On a phone, the note covers both names while other people are in the plaza.
- OPEN — Phase 1 was not tried on a real phone. Load time and memory were not measured again.
- PASS — Plan baseline checks on `feat/hubballi-dharwad` (2026-12-26): `python scripts/check-kit.py` (16 skills, 19 docs), `node scripts/check-content.mjs`, `npm run typecheck`, and `npm run lint`.

### Srujan Universe U23 home page redesign

- [x] New first screen, studio card and work cards from the owner's picture (ADR 0027). Lora Bold added under its open licence.
- [x] The home pictures and the link preview were taken again for the new layout.
  - PASS: All 128 browser tests, typecheck, lint, build, the kit check and 9 asset and content checks (2026-12-27, Chrome on this PC).
  - PASS: Text contrast is at least 4.5:1, except the large bold role line, which is 4.4:1 at 1024 px wide (large text needs 3:1).
  - OPEN: Not tried on a real phone.
- [x] About, Projects, Resume, Contact, the project pages and the missing page match the home page (ADR 0027).
  - PASS: Typecheck, lint, build, the kit check and 9 asset and content checks. No sideways scroll at 320, 375, 844 and 1280 px, visible focus at every Tab stop, and measured text contrast of at least 4.8:1 (2026-12-27).
  - OPEN: The full browser run passed 127 of 128. `tests/chaha.spec.ts:140` stopped short on a walk, then passed 10 of 10 on its own. The cause is not known.
  - OPEN: Not tried on a real phone.

### Srujan Universe U24 found on Google

- [x] Every page has its own title, description, address tag and link preview text in the HTML. `sitemap.xml`, `robots.txt` and `404.html` are built (`src/content/pages.ts`, `vite.config.ts`).
  - PASS: All 130 browser tests, typecheck, lint, build, the kit check and 9 asset and content checks (2026-12-27). The old title code was removed after that run; the 20 page tests passed again.
  - OPEN: Vercel routing is not checked yet. The local tests do not use `cleanUrls`. Open every kind of address on the preview before merging, `/projects` above all.
  - OPEN: The owner adds the site to Google Search Console and submits the sitemap.
