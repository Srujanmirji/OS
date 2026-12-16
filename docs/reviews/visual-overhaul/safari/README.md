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

## Return recovery follow-up

The normal return still completes on a 3D frame. If frames are suspended during the return, a three-second timer completes the same transition through its existing token. Movement controls and focus now restore without waiting for another frame.

The production build passed all 35 Playwright tests in hardware-accelerated Chrome. The new regression holds back animation-frame callbacks after the desktop opens, sends Escape, and checks that movement controls and focus recover. The suite also covered the regular animation, interrupted transitions, and 20 reduced-motion cycles. TypeScript, scoped lint, kit validation and the production build passed.

Native Safari rendered the revised studio after switching back to its tab, but the remote retest did not establish consistent keyboard movement to the PC. The 200% native Safari return and current-build iPhone performance remain open.

The same regression failed against the previous production build as expected. After Escape, “Returning to the studio…” appeared and the movement release control remained absent at the five-second assertion deadline.

## Native Safari 200% retest

The local production preview reported revision `90b49bad020d8604e8d1ec3c6219f70f32eb76d3`, matching the pushed Phase 9 branch. Native Safari entered the 3D room, walked to the PC, and reached the guest desktop with keyboard focus on Exit to studio.

- Changed zoom while the guest desktop was open. Safari’s Page Menu displayed 200%. Escape displayed the return status, then restored the studio with focus on the movement area and Enable movement available.
- Reopened the guest desktop at 200% with Use computer. Resume opened and focused its heading. Exit to studio restored the focused movement area, Release movement, and the PC reach indicator.
- The fresh production build passed content validation and TypeScript. Vite retained its existing large-chunk warning. The seven packaged GLBs total 3,430,864 bytes before HTTP encoding.

The Mac discovered the paired physical iPhone 14 Pro Max. The first CoreDevice query had a connection reset. A retry connected, and launching Safari failed because the phone was locked. iPhone Mirroring opened its first-time setup. Current-build iPhone frame times and transfer measurements remain unverified. P9-05 stays open.

The suspended-frame regression also passed against this exact pushed build in hardware-accelerated Chrome, using the committed test source with only the software-rendering override removed in the temporary test copy.
