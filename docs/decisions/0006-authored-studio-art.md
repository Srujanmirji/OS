# ADR 0006 — Authored studio art and original avatar

**Status:** Implemented. Owner approved continuing after the in-engine art review.

The approved character direction is an original low-poly figure with a teal studio jacket, charcoal trousers, and cream shoes. The figure uses an authored armature and local clips. No human likeness references or imported motions are required.

Blender 5.2.5 LTS assembles the room against the TypeScript collision and anchor layout and saves an editable .blend. The room and avatar export as separate Y-up GLBs. The Sculta props remain separate and the browser still owns the live monitor surface. The exported room retains named anchors for review. The runtime uses the original authoritative anchors and hides their reference copies.

Animation sampling follows the existing interaction clock. Walking advances with capsule displacement. The sat body is positioned visually while the physics capsule remains parked safely outside the chair. The seat arc has a small floor clearance margin, and the authored power clip reaches the existing button. Missing art falls back to the greybox layer with a visible notice.

The runtime geometry and animation assets load only on studio entry. The room, avatar, and five props total 630,276 bytes before HTTP transfer encoding and contain 20,736 triangles before any renderer passes. The standalone avatar file is 338,116 bytes. Production frame rates require the separate device gate.
