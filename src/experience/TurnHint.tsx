import { useEffect, useState } from 'react';
import { markSeen, wasSeen } from './ControlsHint';

const KEY = 'srujan.hint.turn.v1';

/** Asks for a sideways phone once a session. A page cannot turn an iPhone itself, and some people keep the rotation locked, so it only asks. */
export function TurnHint({ onClose }: { onClose: () => void }) {
  const [isClosed, setClosed] = useState(() => wasSeen(KEY));
  useEffect(() => {
    if (isClosed) return;
    const sideways = window.matchMedia('(orientation: landscape)');
    const close = () => { markSeen(KEY); setClosed(true); };
    sideways.addEventListener('change', close);
    return () => sideways.removeEventListener('change', close);
  }, [isClosed]);
  if (isClosed) return null;
  return (
    <div className="turn-hint">
      <p>Turn your phone sideways for a wider view.</p>
      <button type="button" onClick={() => { markSeen(KEY); setClosed(true); onClose(); }}>Continue like this</button>
    </div>
  );
}
