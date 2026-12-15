---
name: character-controller
description: Implement third-person movement, Rapier collision, camera and touch controls.
---
# Character Controller
Use for the described task in SRUJAN OS. Read AGENTS.md at repository root and these documents (paths relative to this skill):
- `../../../docs/07-CONTROLS-PHYSICS.md`
- `../../../docs/03-ARCHITECTURE.md`

## Workflow
1. Use fixed-step capsule. 
2. normalize diagonal input. 
3. convert camera basis. 
4. reset focus keys. 
5. test collisions and camera casts. 
6. measure on real browser. 
7. no forced pointer lock. 

## Output contract
Return changed files, commands and observed results, screenshots or metrics where applicable, remaining risks, and gate verdict. Update TASKS.md with evidence. Do not claim tests ran when they did not. Do not silently change requirements, install global tools or publish assets.
