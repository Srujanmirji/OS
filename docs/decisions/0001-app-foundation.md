# ADR 0001 — Standalone Vite app foundation

**Status:** Accepted for Phase 0 foundation  
**Date:** 2026-12-15

The original kit was layered over a Sculta Git checkout. The web app has its own Git repository and lockfile. The numbered planning docs, prompts, templates, and validation scripts were copied into it. The start prompt and phase roadmap still govern delivery. The original kit validator checks for 16 project-local skills; their source remains unavailable.

Use Vite and the React plugin with strict TypeScript. The exact package versions live in `package.json` and the lockfile. Node 24.18.0 is the baseline already present on the Mac. TypeScript is pinned to 6.0.3 to fit the published peer range of typescript-eslint 8.76.0. React DOM owns the shell and fallback. Three, Fiber, Drei, and Rapier are installed for compatibility checks. The initial DOM bundle has no world imports. The approved journey and module boundaries remain defined by the PRD and architecture docs.

Defer Zustand, GSAP, Lucide, Vitest, Testing Library, and optional art and audio tools until their first phase of use. Blender and Sculta MCP setup are separate from the web app's install. The full app gate and the kit validator result are tracked in `TASKS.md`.
