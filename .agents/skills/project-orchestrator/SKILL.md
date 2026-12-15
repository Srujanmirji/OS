---
name: project-orchestrator
description: Plan milestones, audit requirements and coordinate phase gates.
---
# Project Orchestrator
Use for the described task in SRUJAN OS. Read AGENTS.md at repository root and these documents (paths relative to this skill):
- `../../../docs/01-PRD.md`
- `../../../docs/03-ARCHITECTURE.md`
- `../../../docs/15-ROADMAP.md`

## Workflow
1. Read TASKS.md and git status. 
2. choose one unblocked task. 
3. map requirements to tests. 
4. record assumptions in ADR. 
5. run gate and update evidence. 
6. stop on unresolved blockers. 

## Output contract
Return changed files, commands and observed results, screenshots or metrics where applicable, remaining risks, and gate verdict. Update TASKS.md with evidence. Do not claim tests ran when they did not. Do not silently change requirements, install global tools or publish assets.
