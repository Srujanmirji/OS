# Srujan Universe release candidate

The [verified application revision](https://github.com/Srujanmirji/OS/commit/eb887ccaa34d5d3429ffd215c8f9ad8b49b06814) passed Linux CI and all 38 hardware Chrome tests. The [Linux results](#linux-ci-follow-up) include one hardware-only skip. Public release awaits owner approval.

## Earlier protected preview

The following hosted checks covered `4fbd7ab`, before the cinematic timing change in `eb887cc`. [Protected preview](https://srujan-f8iugu6lw-srujan-mirjis-projects.vercel.app) · [Vercel deployment](https://vercel.com/srujan-mirjis-projects/srujan-os/732jvCdQGtbW3LVo6HHCLyWfLF4b)

- A clean source archive passed the strict npm install, lint, content and TypeScript checks, production build, kit validation, and campus geometry checks. npm reported zero vulnerabilities during install. Gitleaks found no secrets in the four U1–U4 commits, the local build, or the Vercel prebuilt output.
- Hosted preview verification returned HTTP 200 for the landing page, About, Projects, a direct project detail, Resume, and Contact. All six returned the configured security headers. The hosted image MIME passed, and a missing GLB returned HTTP 404.
- All eight hosted GLBs matched the Vercel build byte for byte and returned binary glTF MIME and immutable cache headers. The hosted version JSON matched the pushed revision and returned `no-store`.
- Signed-out preview requests redirected to sign-in with HTTP 302. The CLI created a temporary automation credential during the HTTP verification. It was revoked, and a follow-up confirmed zero automation credentials.
- On 2026-12-23 the [public version endpoint](https://srujan-os-beta.vercel.app/version.json) returned revision `198767408e5d044fdfe6f5b8b1031c7b818a3fd5` on deployment `dpl_BuANL9AY3xfky6UyKhFxj1kpMe4L`. It remains the recorded rollback target for any future promotion.
- The PC handoff and return were exercised in [U4's local production suite](README.md). The hosted check covered HTTP responses and build artifacts. Physical iPhone verification was skipped at the owner's request.
- Public release still requires explicit approval of the candidate and its remaining content placeholders. Education, experience, contact email, résumé PDF, and portrait are awaiting owner input.

## Initial Linux verification

Linux CI passed the install, kit and studio validators, typecheck, lint, and build. Headless Chromium finished with **21 passes, 15 failures, and one skip**. Eleven interaction failures stopped at the shared walk-to-PC eligibility assertion. The four studio failures involved screenshot capture, an asset-fallback wait, and the graphics-settings test. The window-side visual test skipped on the software renderer. This initial run blocked Linux verification. [GitHub Actions verification](https://github.com/Srujanmirji/OS/actions/runs/49797192437)

A focused local SwiftShader probe used one worker, Low graphics, and a 640 px desktop viewport in the isolated archive. The animated handoff test again failed at the PC-approach assertion. The compact touch test completed its first round trip, then timed out while tapping Use computer for the second trip. The probe did not alter the branch or deployed candidate.

## Linux CI follow-up

**Passed on 2026-12-23.** [Linux verification](https://github.com/Srujanmirji/OS/actions/runs/51359712650) ran on the validation branch at `eb887ccaa34d5d3429ffd215c8f9ad8b49b06814`. Strict install, kit, studio checks, TypeScript, lint, build and Playwright passed in 6m55s. The browser suite took 6.3 minutes with 37 passes and one hardware-only orbit skip. The U4 branch was fast-forwarded after success. A remote lookup confirmed the same SHA. The earlier protected preview evidence refers to `4fbd7ab`.

### Verification history

The verification configuration runs one browser worker on CI so software WebGL contexts have the runner to themselves. CI uses a narrower default viewport and longer assertion budgets while the explicit 320, 375, and 1280 px checks retain their original widths. The interaction tests exercise Low graphics under SwiftShader. The graphics settings test still verifies Auto, Low, and High. The PC approach measures its strafe from render-frame intervals, and the sound test opens Settings via its keyboard control before checking playback and reset. [Playwright CI worker guidance](https://playwright.dev/docs/ci#workers) · [Playwright timeout configuration](https://playwright.dev/docs/test-timeouts)

The corrected configuration passed all 37 local Chrome tests with the CI settings enabled, including the hardware-rendered window-side camera check. The earlier local software run passed 36 tests and exposed a Settings click race. The keyboard disclosure interaction resolved that remaining failure in both the focused sound run and the complete rerun.

The first Linux rerun improved to 34 passes, two failures, and the existing hardware-only skip. Sound reached the monitor transition before its 10-second assertion expired. The mouse test found the PC under the cursor, but the click did not start the handoff. The follow-up lets the audio test wait for the full slow-rendered cinematic and checks an actual mouse click on a settled PC surface before asserting plaza focus. [First Linux rerun](https://github.com/Srujanmirji/OS/actions/runs/49801161658)

The [next Linux run](https://github.com/Srujanmirji/OS/actions/runs/49802739049) passed the PC click test but timed out on the round trips and sound. A [separate verification](https://github.com/Srujanmirji/OS/actions/runs/49817549142) of the same revision passed sound and exhausted the 90-second test budget on return 18 of 20. The software CI loop now allows 210 seconds total and bounds each click at 15 seconds. Each lap still verifies plaza focus, studio focus and PC availability. The sound check verifies exactly two oscillators at boot and again after arrival, then checks mute on reload. The canvas failure case starts at 1280 × 720 and checks keyboard focus on the fallback map before resizing to 375 px.

Local verification of `f9d2084` passed the kit, review props, Blender studio and campus validators, TypeScript, lint and production build. Vite still warns about a large 3D chunk. The Mac Chrome software run passed 34 tests. The browser closed during the loop, the context-loss test stalled before boot and the suspended-frame test missed the transient return status. With hardware WebGL and one worker, the complete Chrome suite passed 37 of 37 in 1.8 minutes. A separate SwiftShader rerun using Playwright's matching Chromium headless shell passed all three previously failing cases in 1.1 minutes.

The [Linux run of `f9d2084`](https://github.com/Srujanmirji/OS/actions/runs/51357082860) passed the loop and sound. It recorded 33 passes, three failures and one hardware-only skip. Both the animated entry and context-loss tests showed the studio fallback before the expected handoff. In the click failure, the computer remained in reach but outside the sampled points.

The studio previously credited at most 100 ms per frame to each clip, so at 750 ms per frame the sit animation could outlast the six-second phase timeout. Both clocks now credit at most 250 ms per frame. The six-second timeout, suspended-frame recovery, motion preferences and interaction state machine are unchanged. A deterministic timing test covers ordinary frames, long pauses and the 750 ms case. The mouse test measures the canvas after scrolling and searches the case's wider projected range while still requiring a real click and plaza focus.

Local verification of `eb887cc` passed TypeScript, lint, build, kit and asset validators. Playwright's matching headless Chromium with CI settings passed 37 tests in 3.1 minutes and skipped the hardware-only window orbit. Hardware Chrome passed all 38 in 1.6 minutes. A separate production-build probe delayed animation callbacks by at least 740 ms during the interaction. It observed chair alignment at 0.01 s, seating at 2.31 s, startup at 4.61 s, monitor entry at 6.90 s and plaza focus at 10.23 s. Escape restored studio controls and focus after frame delivery returned to normal. This controlled test measured the handoff under simulated frame delays.
