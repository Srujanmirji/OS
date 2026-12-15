# ADR 0002 — Phase 1 DOM shell

**Status:** Accepted and implemented for Phase 1  
**Date:** 2026-12-15

Use a compact, cinematic portfolio index that works before the studio scene exists. The landing leads with the owner's name, a single visible Quick Access entry point, and a Resume link. The linked portfolio pages share the same header and content column. Quick Access opens the DOM portfolio index. The HTML resume route shows profile details available in the content source and offers a PDF only when one is supplied.

Palette uses Obsidian `#080808` for the page, Charcoal `#18181B` for the index panel, Graphite `#252529` for rules and surfaces, Porcelain `#F5F5F7` for primary text, Ash `#A1A1AA` for secondary text, and Signal Orange `#FF6A00` for the active index marker and focus accents. Confirm text and focus contrast against their actual backgrounds. Display and body use Geist Sans where available, with a system sans fallback and no remote font request. Navigation uses Geist Mono or system monospace. Headings use 40–64 px on the landing and 32–40 px on direct pages, body uses 16–18 px, and short utility labels use 14 px.

The signature is a portfolio index that looks like a label strip on studio equipment. Four text rows share a continuous rule with one small orange active marker. The panel sits next to the owner's name on desktop and stacks immediately beneath it on mobile.

```text
SRUJAN OS                                     Resume
----------------------------------------------------
Srujan Mirji                 | Quick Access
                             | About
                             | Projects
                             | Resume
                             | Contact
```

The route resolver uses the documented URL structure. Views will share a validated content source with the later desktop. Phase 1 acceptance includes refreshed direct links, a functional HTML resume, missing-content states, and keyboard-only access with WebGL disabled. After implementation, inspect 375 px and 1280 px, verify visible focus throughout, run the required polish pass, and rerun the baseline checks.
