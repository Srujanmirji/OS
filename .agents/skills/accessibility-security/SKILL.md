---
name: accessibility-security
description: Audit keyboard, screen reader, privacy, dependency and security boundaries.
---
# Accessibility Security
Use for the described task in SRUJAN OS. Read AGENTS.md at repository root and these documents (paths relative to this skill):
- `../../../docs/13-ACCESSIBILITY-SECURITY.md`
- `../../../docs/14-QA.md`

## Workflow
1. Run axe and manual keyboard checks. 
2. check secrets, URLs, terminal allowlist and licenses. 
3. verify CSP in preview. 
4. report severity and fix blockers. 
5. no blanket compliance claims. 

## Output contract
Return changed files, commands and observed results, screenshots or metrics where applicable, remaining risks, and gate verdict. Update TASKS.md with evidence. Do not claim tests ran when they did not. Do not silently change requirements, install global tools or publish assets.
