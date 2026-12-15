# Asset production and export
## Sculta (hard-surface)
Inspect official README, license and setup runbook before installing. Test npm WASM locally (`node -v`, `npx -y sculta-3d --version`) after approval. Native or npm MCP optional; review npm package provenance and pin a reviewed version. Example config in 11-TOOLS-MCP.md. Use declarative Sculta-Pipe for PC case, fans, monitor bezel, desk, keyboard keycaps, shelves, lamp base. Use meters, named parts, strict boolean checks, render previews, export GLB. Store .sculta sources under art/source; never bypass strict failures. Example CLI after package review:
```sh
npx -y sculta-3d eval --strict --out pc.glb --render pc.png pc.sculta
```
Check CLI help for version-specific syntax. Sculta is not the primary human modeling/animation tool. Texture, transparency and rig round trips may be limited; import into Blender for final art. Do not distribute Sculta engine with site by default; review GPL obligations for any engine distribution.
## Blender
Install official Blender and inspect trusted add-on if MCP desired. Use bpy scripts under art/source/scripts, deterministic names, separate collections ENV/FURNITURE/ELECTRONICS/AVATAR/ANCHORS. Set metric units, apply transforms carefully before rigging, validate normals/UVs, PBR metallic roughness, remove unused materials. Preserve screen and button as separate nodes. Use baked lighting when suitable. Export glTF 2.0 GLB (selected assets/animation settings verified), avoid unsupported shader nodes. Blender Z-up to glTF Y-up handled by exporter; inspect in engine, no double conversion. Save source before optimization.
## Optimization
Use glTF Transform inspect and validator, then targeted dedup/prune/compression with version-reviewed CLI. Keep named anchors and animated nodes; compare optimized vs original in engine. Meshopt or Draco not both by default; configure loader decoder. KTX2 requires compatible encoder and runtime loader; fallback WebP/PNG where appropriate. Avoid destructive flatten/join on rig, anchors, or interactive parts. Verify material colors and clips.
## Delivery
Each asset has source, GLB, preview, triangle count, texture size, byte count, dimensions, license/source, anchor/clip names, test status. Use templates/asset-manifest.json. Final owner approves render and in-engine view.
