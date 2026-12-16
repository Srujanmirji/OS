# Phase 9 desktop Safari check

Native Safari 27.2 on the Mac, using the local Vite production build of `b682981` with the local hoodie neckline export. The served avatar was `avatar-production-DWi0SMTE.glb`. The Safari WebDriver session was unavailable because remote automation was disabled. Testing continued through Safari’s native UI.

| Check | Result |
| --- | --- |
| Low graphics | Pass. The room and avatar rendered. Keyboard movement reached the PC. E started the animated sequence, the guest desktop focused Exit to studio, and opening Resume focused its heading. Clicking Exit to studio restored movement focus and controls. |
| High graphics | Pass through entry to guest desktop. Safari rendered the room with High graphics and reached the desktop after Use computer. |
| 200% page zoom | Partial. Safari’s Page Menu confirmed 200%. The direct Resume route remained readable, and the studio rendered at the enlarged layout. Escape after changing zoom from Safari’s Page Menu initiated a return but stayed at “Returning to the studio…” during the check. A fresh attempt did not complete a full 200% return. Keep the zoomed handoff gate open. |
| Physical iPhone performance | Not run for this build. |

The initial windowed preview showed controls against a blank canvas. A temporary instrumented copy reported `document.visibilityState === 'hidden'` and no animation-frame callbacks. After Safari switched to a fullscreen foreground space, visibility became `visible`, frames resumed, and the unmodified preview rendered on Low and High. That result isolates the initial blank canvas from a shader or asset-load failure in the tested run. The 200% return stall was observed on the unmodified preview, so its cause remains unconfirmed.

The browser QA pass changed no application or asset files. Auto graphics and the default zoom were restored on the test preview before closing its tabs.
