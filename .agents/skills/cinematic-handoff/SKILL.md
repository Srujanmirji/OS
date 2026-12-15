---
name: cinematic-handoff
description: Implement scroll entry, PC interaction, sit/boot and monitor-to-DOM transition.
---
# Cinematic Handoff
Use for the described task in SRUJAN OS. Read AGENTS.md at repository root and these documents (paths relative to this skill):
- `../../../docs/08-INTERACTION-CINEMATIC.md`
- `../../../docs/03-ARCHITECTURE.md`

## Workflow
1. Use one state machine and cancellable token. 
2. check range/LOS. 
3. align to seat. 
4. play clips. 
5. transfer camera ownership. 
6. focus DOM. 
7. handle interrupts/timeouts. 
8. test 20 cycles and reduced motion. 

## Output contract
Return changed files, commands and observed results, screenshots or metrics where applicable, remaining risks, and gate verdict. Update TASKS.md with evidence. Do not claim tests ran when they did not. Do not silently change requirements, install global tools or publish assets.
