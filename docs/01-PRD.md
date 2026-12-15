# Product requirements
## Goal
Build a memorable, usable portfolio that demonstrates real-time graphics and software engineering. Audience: recruiters, clients, peers. Primary action: explore projects or download resume; secondary action: explore studio.
## Journey
1. Landing: live character or poster, name, short intro, scroll cue, Quick Access and Resume links. Assets load progressively.
2. Scroll into a full-viewport play section; explicit focus/Enter controls activate keyboard only after user intent. Camera moves behind avatar. Scroll is not locomotion.
3. Explore one room with WASD/arrows or touch joystick; mouse drag rotates camera. Furniture and walls collide. PC highlights only within range; E or click starts interaction.
4. Disable movement, approach seat via validated short path, align with anchor, animate sitting and power-on, simulated guest login. Camera transitions to screen; switch to HTML OS at matching frame.
5. Desktop apps: About, Projects, Resume, Contact, Skills, Achievements, Experience. Windows draggable/resizable on desktop, full-screen on touch. Exit OS restores exploration at safe position after stand animation.
6. Quick Access bypasses 3D from any stage; `/projects`, `/resume`, `/contact` directly usable. Back/escape/reduced motion and unsupported GPU supported.
## MVP (P0)
Greybox room, placeholder rig, movement/collisions, follow camera, PC highlight, sit/stand/handoff, core four apps, direct links, mobile controls or accessible fallback, release tests. P1: final avatar and premium assets, secondary apps, interactive trophies/bookshelf, sound, quality settings. P2: live GitHub, day/night, optional AI assistant; no blocking dependencies.
## Success
A first-time tester can enter, reach PC, open project and resume without instruction beyond HUD. Quick access works without WebGL. No required registration; no misleading system permission prompts. Target budgets in performance doc; actual results must be measured.
## Non-goals
Open world, multiplayer, actual OS emulation, real login, real filesystem, mandatory backend, photorealistic face guarantee. Owner approves character concept and content.
