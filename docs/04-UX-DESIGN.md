# UI/UX and visual system
Direction: the interface is the plaza's signage, per [ADR 0013](decisions/0013-plaza-signage-interface.md). Night plates and cream boards, one orange signal, semi-realistic avatar. Not neon overload. Tokens: night #14151C, plate #1E2029, board #F6E9D2, dim #CDBFA9, lamp #FFB35C, signal #FF6A00, ink #1A1712, soft #5B4A38. Test actual contrast; use accessible text combinations. Archivo variable, self-hosted. 8/16/24/48 spacing; square corners; shadows only under floating signs and boards.
## Screens
Landing: portrait or initials, name, role, short bio, and scroll cue. Skip to info opens the direct portfolio links. Play: minimal top bar (exit, sound, quality), small control hint, interaction prompt near PC and fixed accessible equivalent. Desktop: top status bar, dark wallpaper, app launcher/dock, active window title bar, focus indication. Mobile: touch joystick only if device performs; OS full-screen app cards and back navigation. Fallback: clean standard portfolio matching tokens.
## UX rules
No mandatory pointer lock; drag camera only on intended surface. Scroll entry must not hijack page wheel; use explicit game focus and Esc/unfocus. No tiny interaction-only target: 44px touch target goal, keyboard controls, accessible DOM PC action. Quick access and resume visible in 1 action. Avoid auto-opening many windows; default desktop shows four primary apps. Preserve focus on window open/close. Avoid fake real system alerts. Optional sound off by default.
## Motion
Landing camera transition 0.8–1.2s, align ~0.4–1s, sit ~1–2s, boot ~1s, camera handoff ~0.8–1.2s; proposed durations tuned to clips. Reduced motion instantaneous or short fade. DOM motion 120–250ms. Do not use CSS blur over entire WebGL frame.
## Approval gates
Approve reference board, room blockout, avatar turnaround, final room render and desktop responsive mockups separately. Capture at 1440x900, 1280x720, 390x844. Do not treat concept art as actual asset or UI implementation.
