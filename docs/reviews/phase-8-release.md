# Phase 8 release evidence

The release candidate is on the local `codex/release-preview` branch. The approved content uses the HTML resume and the public GitHub and LinkedIn profiles. The staged build is ready on a Vercel deployment URL with authentication required. The production domain is unassigned.

## Checks

| Check | Result |
| --- | --- |
| Dependencies and secrets | Clean npm install with strict peer resolution, zero npm audit advisories, and zero Gitleaks findings in Git history or the production build. |
| Build and kit | TypeScript, lint, content validation, and the Vite production build passed. The original kit validator found all 16 skills and 19 required documents. |
| Asset integrity | Both project validators passed, including eight anchors, six avatar clips, seat clearance, and the power-button reach. The Khronos validator reported zero errors and zero warnings for all seven GLBs. |
| Runtime and local HTTP | All 33 Chrome tests passed after the skip-link fix. The suite covers the 3D entry, movement, handoff, desktop, escape and context loss, 20 complete reduced-motion cycles, touch emulation, and the WebGL-free portfolio. A new test verifies the production CSP with real WebAssembly, GLBs, direct paths, PNG MIME, and release revision metadata. |
| Narrow layouts and keyboard | The 320px audit identified that the focused Skip to content link partially covered the home link. The link now occupies its own row when focused. Chrome and Playwright WebKit found zero axe findings or horizontal overflow in six routes at 320, 375, 390, 1280, and 1440px with WebGL disabled. Both initial and first keyboard-focus states were scanned. Keyboard traversal to the HTML resume is covered at 375px and 1280px. |
| Five-minute movement and interruption run | PASS in Chrome with software WebGL. Ten animated interruptions returned focus to movement. Five minutes of repeated movement kept one canvas and 191 tracked JavaScript listeners. The post-GC JavaScript heap started at 12.44 MiB, reached 12.68 MiB, and ended at 12.67 MiB. DOM nodes started and ended at 157. No page errors occurred. GPU memory and real-device performance were outside this measurement. |
| Native desktop Safari | PASS. The native browser completed movement, cinematic handoff, the desktop Resume app, and return to the studio via Escape. The direct resume route and the Skip to content target also worked using Safari’s keyboard navigation. |
| Native iOS Safari simulator | PASS for visual rendering. On an iPhone SE (3rd generation) simulator using iOS 26.5, the direct resume was readable and the studio rendered the avatar, room, and mobile-width controls. The simulator pass covered rendering only. |
| VoiceOver on macOS | PARTIAL. With VoiceOver enabled, native Safari showed the Resume heading, moved keyboard focus to the main region through Skip to content, and reached Contact through Quick Access. Safari exposed the Contact heading and correctly named GitHub and LinkedIn links. The session could not record system audio, so spoken output remains unverified. VoiceOver was restored to off and verified in System Settings. |
| Physical mobile devices | NOT RUN. The owner is working remotely and the physical iPhone is away from the Mac. Android hardware was unavailable. |
| Hosted verification | PASS. Vercel built revision `198767408e5d044fdfe6f5b8b1031c7b818a3fd5` using the Production environment with domain assignment disabled. Authenticated requests to six portfolio routes returned HTTP 200 with the expected CSP, frame, MIME, referrer, and permissions headers. PNG and GLB MIME checks passed. The seven hashed GLBs have immutable caching, release metadata has `no-store`, and an unknown asset returned HTTP 404. Hosted Chrome passed studio movement, computer handoff, Resume, keyboard exit, and narrow resume focus with no page errors or CSP violations. |
| Hosting protection | PASS. Vercel reports authentication for all deployments and has no production alias target. The deployment asks signed-out visitors to log in, and the configured production domain returns HTTP 404. The temporary test credential was revoked. An immediate retry with the old credential did not return the expected authentication status. Subsequent checks confirmed zero automation credentials in the project and sign-in redirects for signed-out requests and an unregistered credential. |
| Native desktop Firefox | PASS for the manual journey. The official browser loaded the 3D studio, accepted movement and computer interaction, opened the guest desktop and its Resume app, and returned movement focus on Escape. The direct resume, skip link, keyboard navigation to Contact, and named social links also passed. Automated Firefox profile startup remains unavailable. |
| Safari page zoom | PASS at 200% in a private window. Resume content and the Quick Access links remained navigable. Skip to content focused the main region, Contact opened by keyboard, and Back restored focus to the Contact link on Resume. |
| Vercel local build | PASS. The Vercel CLI produced Preview build output in an isolated checkout. The output includes the direct route rewrites, CSP and cache headers, all seven GLBs, and the exact application revision `caf39dedc3fdf2ac540d92d6830a54fffe0681ba`. |
| Hosted CI | NOT RUN. The pull request workflow was added locally. |

[Open protected staging](https://srujan-92npz3gn2-srujan-mirjis-projects.vercel.app) · [Vercel build record](https://vercel.com/srujan-mirjis-projects/srujan-os/BuANL9AY3xfky6UyKhFxj1kpMe4L)

The lazy studio bundle is approximately 1.11 MB gzip. Vite emits a size warning for that chunk. The initial portfolio entry bundle is approximately 79 KB gzip. Locally the essential portfolio routes and desktop remained usable when WebGL was disabled or lost.

## Publication and rollback

1. Complete the manual browser/device accessibility pass and resolve any P0/P1 findings. Keep the tested revision recorded in `/version.json`.
2. The staged artifact is ready for owner review. After the QA gate passes and the owner authorizes public release, confirm the desired public hostname and authentication scope before promoting the build. Verify the production status, headers, MIME, cache controls, and revision immediately after publication. [Vercel deployment promotion](https://vercel.com/docs/deployments/promoting-a-deployment)
3. Record the current production deployment and revision before routing traffic to a replacement. Use Vercel's Instant Rollback to return to the immediately previous production deployment on Hobby, then smoke-test `/`, `/resume`, a direct project URL, and the studio entry. The first publication has no eligible rollback target. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)
