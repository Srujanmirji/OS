---
name: asset-optimization
description: Optimize and validate GLB, textures, animation clips and loading.
---
# Asset Optimization
Use for the described task in SRUJAN OS. Read AGENTS.md at repository root and these documents (paths relative to this skill):
- `../../../docs/10-ASSETS-SCULTA-BLENDER.md`
- `../../../docs/12-PERFORMANCE.md`

## Workflow
1. Measure original. 
2. inspect glTF. 
3. choose lossless transforms first. 
4. preserve anchors/rig. 
5. configure decoders. 
6. compare appearance and clips. 
7. record byte/triangle/drawcall changes. 

## Output contract
Return changed files, commands and observed results, screenshots or metrics where applicable, remaining risks, and gate verdict. Update TASKS.md with evidence. Do not claim tests ran when they did not. Do not silently change requirements, install global tools or publish assets.
