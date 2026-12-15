# Phase 8 release evidence

The release candidate is on the local `codex/release-preview` branch. The approved content uses the HTML resume and the public GitHub and LinkedIn profiles. The project has no production deployment.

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
| Physical devices and screen readers | NOT RUN. The paired physical iPhone reported unavailable. No Android hardware was available, and a screen-reader pass remains open. |
| Hosted verification | BLOCKED. Vercel project `srujan-os` uses Vite, Node 24.x, and Standard Protection. The dry run confirmed required runtime files and excluded source Blender files, local build output, and environment files. Vercel refused its first deployment with `first_deployment_production`. No hosted URL exists, so hosted routes, headers, cache policies, MIME types, and the release revision are pending. |
| Firefox | BLOCKED locally. The bundled Firefox refused its profile in headless mode, and the headed launch did not complete. |
| Vercel local build | PASS. The Vercel CLI produced Preview build output in an isolated checkout. The output includes the direct route rewrites, CSP and cache headers, all seven GLBs, and the exact application revision `caf39dedc3fdf2ac540d92d6830a54fffe0681ba`. |
| Hosted CI | NOT RUN. The pull request workflow was added locally. |

The lazy studio bundle is approximately 1.11 MB gzip. Vite emits a size warning for that chunk. The initial portfolio entry bundle is approximately 79 KB gzip. Locally the essential portfolio routes and desktop remained usable when WebGL was disabled or lost.

## Publication and rollback

1. Complete the manual browser/device accessibility pass and resolve any P0/P1 findings. Keep the tested revision recorded in `/version.json`.
2. For a new Vercel project, the platform documents staging with automatic domain assignment disabled. Use that workflow only after authorizing a production-target build. Verify access protection, hostname and alias state, security headers, direct paths, image and GLB MIME, cache controls, and the revision before any public promotion. [Vercel deployment promotion](https://vercel.com/docs/deployments/promoting-a-deployment)
3. Record the current production deployment and revision before routing traffic to a replacement. Use Vercel's Instant Rollback to return to the immediately previous production deployment on Hobby, then smoke-test `/`, `/resume`, a direct project URL, and the studio entry. The first publication has no eligible rollback target. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)
