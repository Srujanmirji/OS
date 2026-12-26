import { useCallback, useEffect, useState } from 'react';
import type { KeyboardEvent, ReactNode } from 'react';

const READING_MS = 9000;
const AFTER_MOVING_MS = 1800;

/** `intro` shows itself and fades. `open` was asked for, so it stays until it is closed. */
type Mode = 'intro' | 'open' | 'closed';

export function wasSeen(key: string) {
  try { return sessionStorage.getItem(key) !== null; } catch { return false; }
}

export function markSeen(key: string) {
  try { sessionStorage.setItem(key, 'seen'); } catch { /* Blocked storage only means the hint shows again. */ }
}

/** Movement help that introduces itself once a session. The introduction waits until `live`, when the visitor could act on it. */
export function useControlsHint(area: 'studio' | 'plaza', live: boolean) {
  const key = `srujan.hint.${area}.v1`;
  const [mode, setMode] = useState<Mode>(() => wasSeen(key) ? 'closed' : 'intro');
  const [moving, setMoving] = useState(false);
  const shown = mode === 'open' || (mode === 'intro' && live);

  useEffect(() => {
    if (!live || mode !== 'intro') return;
    const timer = window.setTimeout(() => {
      markSeen(key);
      setMode('closed');
    }, moving ? AFTER_MOVING_MS : READING_MS);
    return () => window.clearTimeout(timer);
  }, [live, mode, moving, key]);

  const toggle = useCallback(() => {
    markSeen(key);
    setMode(shown ? 'closed' : 'open');
  }, [key, shown]);

  /** Handles the ? key, and Escape while the visitor has the help open. */
  function onKey(event: KeyboardEvent) {
    const closes = event.key === 'Escape' && mode === 'open';
    if (!closes && (event.key !== '?' || event.repeat)) return false;
    event.preventDefault();
    event.stopPropagation();
    toggle();
    return true;
  }

  return { shown, moved: useCallback(() => setMoving(true), []), toggle, onKey };
}

/** The help button with its text beside it. Hidden text stays in the page, because the movement area is described by it. */
export function ControlsHint({ id, shown, onToggle, children }: {
  id: string; shown: boolean; onToggle: () => void; children: ReactNode;
}) {
  return (
    <div className="controls-hint" data-shown={shown || undefined}>
      <button
        type="button" className="controls-help" aria-label="Controls" aria-expanded={shown} aria-controls={id} aria-keyshortcuts="?"
        onPointerDown={(event) => event.preventDefault()} onClick={onToggle}
      >
        <kbd aria-hidden="true">?</kbd>
      </button>
      <p id={id} className="world-hint">{children}</p>
    </div>
  );
}
