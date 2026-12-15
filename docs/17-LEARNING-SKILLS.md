# Human skills and learning map
Learn by building small proof-of-concepts before final integration.
| Domain | Learn | Proof of mastery |
|---|---|---|
| Web | TypeScript, React hooks, routing, state, CSS, accessibility | direct routes and app shell |
| 3D math | vectors, matrices, quaternions, coordinate spaces, rays | camera-relative movement and screen projection |
| Three.js/R3F | scene graph, lights, PBR, GLTFLoader, useFrame, disposal | optimized room and avatar |
| Physics | capsule, colliders, timestep, casts, collision layers | wall/furniture collision |
| Animation | skeletal rig, skinning, clips, blending, root motion, IK | natural sit/stand |
| Blender | modeling, modifiers, UVs, PBR, rigging, glTF export | named anchor GLB |
| Sculta | pipe DSL, boolean, bevel, strict validation | PC case preview + GLB |
| GSAP | timelines, easing, ScrollTrigger, cleanup | deterministic handoff |
| Game UX | input, HUD, interaction range, feedback, mobile | first-time play test |
| Desktop UI | focus, drag/resize, responsive layout | usable window manager |
| Optimization | profiling, mesh/texture compression, draw calls | measured budget report |
| QA/security | Vitest, Playwright, axe, CSP, licensing | release evidence |
| Git/deploy | commits, CI, preview, rollback | preview and signed-off release |

Study order: React/TS -> basic Three/R3F -> greybox/physics -> animation -> interaction -> UI -> asset pipeline -> performance/QA. Use project-local agent skills for recurring workflows; they do not replace human judgment or guarantee correct outputs.
