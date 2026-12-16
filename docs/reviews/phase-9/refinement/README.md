# After Hours · Workstation and character review

[First room](../after-hours/README.md) · [Current room](entry.jpg) · [Desk approach](desk.jpg) · [PC startup](boot.jpg) · [Avatar turnaround](avatar.png)

## Art review

The original teal jacket now has shaped fabric panels, a shoulder yoke, collar, cuffs and pocket. Tapered jeans, shoe details and a sculpted hairline preserve the stylized character. The turnaround shows the front, profile, back and seated pose in the local Three.js viewer. The same 15-bone rig drives the six existing clips.

The workstation adds compact speakers, a desk pad, notebook, pen, monitor bar, cable tray and a five-spoke chair. Inset wall seams, trim and a framed mountain relief frame the warm slats. A dusk gradient and smaller lit windows give the skyline more depth. The skyline remains a shallow relief. An inward-facing wall closes the set at the back of the camera space. The walkable area and gameplay anchors are unchanged.

The cove lights divide the light across the slats. Cooler light from the window shapes the jacket and chair. The monitor casts additional light when the display switches on. Only the directional light casts dynamic shadows on high quality.

## Chrome review frames

| Layout | Observations |
| --- | --- |
| 1280 × 820 high | [Spawn](entry.jpg), [approach](desk.jpg) and [boot](boot.jpg) from the local production build |
| 1440 × 900 high | [Entry](entry-1440.jpg), [artwork wall](left-1440.jpg) and [window wall](right-1440.jpg) after camera rotation |
| 375 × 812 low | [Entry](entry-375.jpg) and [approach](approach-375.jpg) with touch emulation |
| 390 × 844 low | [Entry](entry-390.jpg) and [approach](approach-390.jpg) with touch emulation |

At 375, 390 and 1440 px, axe 4.11.1 reported zero violations at studio entry. The primary controls were inside the viewport. Both emulated phones used keyboard movement followed by taps on Use computer and Exit to studio. Movement focus returned. An earlier 375 px run reported an undefined solveSimpleChallenge function. No reference was found in the application or bundle. The cause is unknown. The final runs at all three widths, including two at 375 px, logged no page errors.

## Asset verification

Blender 5.2.5 exported the editable scene and both GLBs. Blender logged an armature-parent warning during export because the pipeline temporarily detaches the skinned mesh for glTF. The source restores the parent. The runtime checks found valid skin weights and all clips. Khronos glTF Validator 2.0.0-dev.3.10 reported zero errors and warnings on all seven built assets.

The chair assembly uses floor-aligned axes so the wheel bounds touch Y=0. The first speaker cabinets overlapped the bottom screen corners. The narrower pair clears the display. The Blender validator now tests the accessory triangles against the display and a 4 cm power-button clearance, plus wheel height, wall orientation, avatar size and both manifest entries.

## Performance

Chrome 159 on Apple M5, Metal acceleration, 1280 × 820 at DPR 2. The local preview was ready at 912 ms. The seven GLBs transferred 1,515,408 bytes in total, 359,680 more than the first room. The lazy studio bundle still triggers Vite's size warning at 1,113 kB gzip.

| Moving sample | Canvas | Frame interval p50 / p95 | Draws per frame | Triangles per frame |
| --- | --- | --- | --- | --- |
| Low | 1152 × 580 | 8.3 / 9.1 ms | 76.12 | 48,115 |
| High | 2304 × 1160 | 8.3 / 9.0 ms | 121.18 | 73,169 |

The command `SRUJAN_PROFILE_MOVE=1 node scripts/profile-studio.mjs low high` sampled 660 intervals per tier and found zero offscreen draws in 600 ms. Physical phone performance, Safari 200% zoom and final owner signoff remain open before merge.

## Interaction test notes

One intermediate parallel run failed to activate the computer after detecting the pointer cursor. A moving edge was a possible cause. The test now probes the centre and two nearby points with the real pointer before one click. It still requires the guest desktop exit button to receive focus. Three consecutive focused runs passed with the refined test. No production hitbox or timing changes were made.

The avatar validator now checks the normalized weights of all 7,637 skinned vertices. The room validator checks that the end wall has inward normals and is single-sided so it cannot obscure the camera from behind.
