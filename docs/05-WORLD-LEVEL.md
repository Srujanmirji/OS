# World and level design
Proposed room dimensions 6m x 5m x 3m; Three.js Y-up, meters, floor y=0. Avatar height initially 1.75m placeholder, later match approved likeness. Desk approx 1.6x0.75x0.75m, chair seat ~0.45m high. Keep 1m clear aisle, spawn 2–3m from desk, PC easy to locate. One room, no stairs or jumping needed for MVP.
## Layout (XZ plan, provisional)
Spawn (0,2), desk center (0,-1.6), chair (0,-0.65), trophy shelf (-2,-1), bookcase (2,-1). Define safe walk region inside walls ±3x, ±2.5z. Furniture placements measured in engine; adjust after test. Screen faces +Z (toward chair). Collision boxes are simple, independent from visual meshes; use fixed bodies and floor collider. Avoid concave dynamic mesh colliders.
## Anchors
Named nodes: Spawn_Player, PC_Interact, Seat_Approach, Seat_Root, Seat_Exit, Monitor_Surface, Camera_Desktop, Power_Button. Store transforms in scene manifest; validate existence, orientation, reachability, safe capsule clearance. Monitor has separate named plane and UV, no baked UI. Keep chair stationary during MVP. Separate emissive monitor/fans to switch on.
## Art
Walnut desk, matte charcoal walls, acoustic slats, warm practical lamp, PC, keyboard, mouse, headset, shelves, framed certificates, trophies. Use warm area-light look baked into textures where possible; actual real-time lighting limited to few lights. Geometry detail only at camera-relevant angles; avoid unseen expensive surfaces. Use instancing for repeated keys/slats where it preserves interaction needs. Provide low-quality variant.
## Acceptance
Spawn/desk path clear, no collision leaks, camera doesn't clip walls, desktop camera can align screen, anchors survive export; 10 walk-to-PC trials without softlock.
