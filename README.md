# SRUJAN OS | Project starter kit
Version 1.0 planning baseline • 2026-12-15

A scroll-entry, third-person interactive 3D studio with a real HTML desktop portfolio. This repository contains the planning kit and the Phase 0 app foundation.

## Run the Phase 0 foundation

Use Node 24.18.0 and npm 11.16.0. Run `npm ci` and `npm run dev`.
Run `npm run typecheck`, `npm run lint`, and `npm run build` to validate the baseline.
With Google Chrome installed, run `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` after building.
For Playwright-managed Chromium, run `npx playwright install chromium` once and omit `PLAYWRIGHT_CHANNEL`.

## Start here
1. Extract the ZIP, including hidden `.agents/` files, into a new project folder. Open it in Codex on your Mac.
2. Read `AGENTS.md`, `docs/01-PRD.md`, `docs/02-TECH.md` and `docs/03-ARCHITECTURE.md`.
3. Paste `prompts/00-START-HERE.md` into Codex. Review its environment checks and proposed dependency versions.
4. Build the greybox first, then prove movement, chair interaction and desktop handoff before investing in custom art.
5. Work through `docs/15-ROADMAP.md` and `prompts/01-PHASE-PROMPTS.md`. Update `TASKS.md` and evidence after every phase.

Run `bash scripts/preflight.sh` for read-only local tool checks; `python3 scripts/check-kit.py` validates the included kit. Neither installs software.

## Contents
- `docs/`: product, architecture, art, game mechanics, UI, assets, quality, deployment and learning plans.
- `.agents/skills/`: original project-local Codex skills, each with a SKILL.md.
- `prompts/`: bootstrap, phased work, asset generation and release review prompts.
- `templates/`: asset inventory, content seed, interaction schema, decision and test evidence templates.
- `scripts/`: read-only preflight and kit validation.
- `TASKS.md`: milestone backlog.

## Non-negotiable experience
Scroll enters game mode; the visitor controls the character; approach PC and click or press E; character automatically aligns and sits; PC boots; camera enters monitor; real interactive OS appears. Exit returns to exploration. Quick access bypasses 3D at any time. No mandatory authentication, no fake desktop screenshots.

The supplied design is a proposed baseline; approve the likeness and art direction before final production. No real photos, credentials, models, resume, or paid assets are bundled. See TASKS.md for current environment and validation evidence.

# OS
