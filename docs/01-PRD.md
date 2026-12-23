# Product requirements
## Goal
Build a memorable, usable portfolio that demonstrates real-time graphics and software engineering. Audience: recruiters, clients, peers. Primary action: explore projects or download resume; secondary action: explore studio.
## Journey
1. Landing: owner-approved portrait or initials placeholder, name, role, short intro, “Scroll to know more about me,” and Skip to info. Assets load progressively.
2. Scroll into Srujan Universe, a full-viewport play section. Enter Srujan Universe walks the avatar to the chair and continues into the plaza. Walk there myself activates controls and focuses the movement area instead. Camera stays behind the avatar. Ordinary page scrolling remains available outside the active controls.
3. Explore one room with WASD/arrows or touch joystick; mouse drag rotates camera. Furniture and walls collide. PC highlights only within range; E or click starts interaction.
4. Disable movement, approach the seat, align with the anchor, and animate sitting and power-on. The camera transitions into the monitor and hands off to the Srujan Universe plaza.
5. Explore the plaza on foot, fast-travel with the map, or tap a visible building on a touch device to travel to its doorstep. Enter Institute, Company, Workshop, and Contact at their doors to read their accessible portfolio panels. Return to the studio through the existing stand-up sequence.
6. Skip to info bypasses 3D from the landing or studio; `/projects`, `/resume`, `/contact` directly usable. Back/escape/reduced motion and unsupported GPU supported.
## MVP (P0)
Greybox room, placeholder rig, movement/collisions, follow camera, PC highlight, sit/stand/handoff, core four apps, direct links, mobile controls or accessible fallback, release tests. P1: final avatar and premium assets, secondary apps, interactive trophies/bookshelf, sound, quality settings. P2: live GitHub, day/night, optional AI assistant; no blocking dependencies.
## Success
A first-time tester can enter, reach PC, open project and resume without instruction beyond HUD. Quick access works without WebGL. No required registration; no misleading system permission prompts. Target budgets in performance doc; actual results must be measured.
## Non-goals
Open world, multiplayer, actual OS emulation, real login, real filesystem, mandatory backend, photorealistic face guarantee. Owner approves character concept and content.
