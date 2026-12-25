import { useCallback, useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { readsSound, saveSound } from '../preferences/sound';
import { soundscape } from '../sound/soundscape';

/** A browser lets a page make sound from these on. A finger counts when it lifts. */
const gestures = ['pointerdown', 'pointerup', 'keydown'] as const;

/** On from the visitor's first click or key press in the world, unless they turned it off. Reading the page stays silent. */
export function useStudioSound(world: RefObject<HTMLElement | null>) {
  const [enabled, setEnabled] = useState(readsSound);

  function toggle() {
    const isOn = !enabled;
    setEnabled(isOn);
    saveSound(isOn);
    if (isOn) void soundscape.start();
    else soundscape.stop();
  }

  useEffect(() => {
    const element = world.current;
    if (!enabled || !element) return;
    const start = () => {
      // Escape, a modifier key or the start of a swipe does not count, and asking then would wait forever.
      if (!soundscape.isOn() && navigator.userActivation?.isActive !== false) void soundscape.start();
    };
    for (const gesture of gestures) element.addEventListener(gesture, start, { capture: true, passive: true });
    return () => { for (const gesture of gestures) element.removeEventListener(gesture, start, { capture: true }); };
  }, [enabled, world]);

  useEffect(() => {
    // A hidden tab is silent, and carries on when the visitor comes back.
    const onVisibility = () => { void soundscape.hold(document.hidden); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      soundscape.stop();
    };
  }, []);

  const boot = useCallback(() => soundscape.chime(), []);
  return { enabled, toggle, boot };
}
