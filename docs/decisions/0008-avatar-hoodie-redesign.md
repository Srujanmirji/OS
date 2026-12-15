# 0008 Avatar redesign from the owner's concept turnaround
Status: accepted. Owner approved the turnaround on 2026-12-16. Date: 2026-12-16.

## Context
The teal-jacket avatar was authored without likeness references. The owner supplied a generated concept turnaround (front, side, back, seated) of a black S/OS hoodie, cargo pants, orange and white sneakers, headphones with orange light rings, a watch and wavy dark hair, and asked for the avatar to be redesigned to match.

## Decision
- The concept image is a reference only (docs/06-CHARACTER.md). Every mesh is authored in `art/source/blender/avatar.py`; nothing is traced or imported from the image.
- The skeleton, bone names, rest pose and six clips are unchanged, so movement, seating and monitor-handoff anchors are untouched.
- The sneakers are an original high-top shape with no swoosh or other third-party mark. The S/OS and /S marks are the owner's own.
- The gaming chair in the concept is out of scope (room.glb) and stays a separate step.
- The earlier "authored without likeness references" claim no longer applies. Likeness approval is the owner's, per docs/06 acceptance.

## Consequences
Avatar GLB grows from 468,772 to 755,244 bytes and from 11,120 to 18,580 triangles, with 12 draw calls (was 9). All remain inside docs/12 budgets. Standing height is 1.7552 m (was 1.7525 m).
