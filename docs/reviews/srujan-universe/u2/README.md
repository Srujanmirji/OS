# U2 plaza and PC handoff

`codex/srujan-universe-u2` builds on the U1 landing at `079aa4f`. It uses the earlier greybox geometry and sign textures from commit `89f3306`, adapted to the current studio and production avatar. Both source checkouts were left in place.

The PC still runs the approach, sit, power and monitor sequence. The monitor now opens the plaza and focuses its movement area. The map fast-travels to the four named doorsteps. Each building opens a DOM portfolio panel. Workshop and Contact show the existing public content, and Institute and Company have explicit placeholders. Back to studio runs the existing stand-up sequence and restores movement focus. The map can open panels directly if the plaza fails to load.

[375 px plaza](plaza-375.jpg) · [1280 px plaza](plaza-1280.jpg) · [Workshop approach](workshop-1280.jpg) · [Compact panel](panel-375.jpg)

## Checks

- All 35 production Playwright checks passed in hardware-accelerated Chrome. Coverage includes the animated handoff, all four buildings, walking to a doorstep, fast travel, 20 reduced-motion round trips, Escape focus restoration, interrupted transitions, failed plaza loading, and return with animation frames suspended.
- Reviewed the plaza and Workshop approach at 375 and 1280 CSS pixels. Axe reported zero violations across four scans. The existing U1 decorative scroll arrow remained a manual contrast item and measured 6.97:1 on obsidian.
- Production build, TypeScript, lint, kit validation and the Git whitespace check passed. Vite reported its existing large shared Three.js and Rapier chunk warning.

## Greybox budget

The plaza requests its own 8.60 kB JavaScript chunk only after the PC handoff. It measured 3.10 kB gzip in Vite and 3,405 transfer bytes in the local preview. The avatar was shared with the studio. All seven GLBs observed by the end of the visit were the existing studio asset requests. The plaza itself uses procedural geometry and canvas sign textures.

| CSS width | Sample | Mean draws per frame | Mean triangles per frame | p95 interval |
| --- | --- | ---: | ---: | ---: |
| 375 px | 120 idle frames | 47.4 | 46,984 | 16.7 ms |
| 1280 px | 120 idle frames | 49.4 | 47,009 | 16.7 ms |

These samples used Chrome on Apple M5. They fit within the Low-tier planning budgets of 100 draws and 100,000 triangles per frame at the sampled view. The [raw measurements](metrics.jsonl) include the actual canvas dimensions. Final art needs a new moving sample at representative views and physical phone verification.

Education, work history, email, and a résumé PDF still need owner-supplied content. Physical phone validation remains open.
