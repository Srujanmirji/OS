# UI/UX and visual system
Direction: cinematic premium studio, restrained orange highlights, walnut and obsidian, semi-realistic avatar. Not neon overload. Tokens: background #080808, panel #18181B, raised #252529, accent #FF6A00, text #F5F5F7, secondary #A1A1AA, walnut #C49A6C. Test actual contrast (orange on white may fail); use accessible text combinations. Geist Sans and Geist Mono or licensed equivalents. 4/8/12/16/24/32/48 spacing; 8-16px radii; minimal shadows, subtle blur.
## Screens
Landing: portrait or initials, name, role, short bio, and scroll cue. Skip to info opens the direct portfolio links. Play: minimal top bar (exit, sound, quality), small control hint, interaction prompt near PC and fixed accessible equivalent. Desktop: top status bar, dark wallpaper, app launcher/dock, active window title bar, focus indication. Mobile: touch joystick only if device performs; OS full-screen app cards and back navigation. Fallback: clean standard portfolio matching tokens.
## UX rules
No mandatory pointer lock; drag camera only on intended surface. Scroll entry must not hijack page wheel; use explicit game focus and Esc/unfocus. No tiny interaction-only target: 44px touch target goal, keyboard controls, accessible DOM PC action. Quick access and resume visible in 1 action. Avoid auto-opening many windows; default desktop shows four primary apps. Preserve focus on window open/close. Avoid fake real system alerts. Optional sound off by default.
## Motion
Landing camera transition 0.8–1.2s, align ~0.4–1s, sit ~1–2s, boot ~1s, camera handoff ~0.8–1.2s; proposed durations tuned to clips. Reduced motion instantaneous or short fade. DOM motion 120–250ms. Do not use CSS blur over entire WebGL frame.
## Approval gates
Approve reference board, room blockout, avatar turnaround, final room render and desktop responsive mockups separately. Capture at 1440x900, 1280x720, 390x844. Do not treat concept art as actual asset or UI implementation.
