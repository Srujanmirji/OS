import { useCallback, useEffect, useState } from 'react';
import { soundscape } from '../sound/soundscape';

/** Off on every new page, until the visitor asks for it. */
export function useStudioSound() {
  const [enabled, setEnabled] = useState(false);

  async function toggle() {
    if (soundscape.isOn()) {
      soundscape.stop();
      setEnabled(false);
    } else if (await soundscape.start()) setEnabled(true);
  }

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
