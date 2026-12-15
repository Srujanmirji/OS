---
name: qa-release
description: Run functional, visual and deployment gates with evidence.
---
# Qa Release
Use for the described task in SRUJAN OS. Read AGENTS.md at repository root and these documents (paths relative to this skill):
- `../../../docs/14-QA.md`
- `../../../docs/16-DEPLOYMENT.md`

## Workflow
1. Run actual CI commands. 
2. test core journey and interruption. 
3. inspect real devices if available. 
4. log failures and screenshots. 
5. no public deployment without owner signoff. 
6. prepare rollback. 

## Output contract
Return changed files, commands and observed results, screenshots or metrics where applicable, remaining risks, and gate verdict. Update TASKS.md with evidence. Do not claim tests ran when they did not. Do not silently change requirements, install global tools or publish assets.
