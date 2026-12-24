import { useCallback, useRef, useState } from 'react';
import { adaptQuality, parseQuality, QUALITY_STORAGE_KEY } from './quality';
import type { Adaptation, Quality, QualityMode } from './quality';

export function dataSaving() {
  return (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData === true;
}

function readPreference() {
  try {
    return parseQuality(window.localStorage.getItem(QUALITY_STORAGE_KEY));
  } catch {
    return 'auto';
  }
}

export function useStudioQuality() {
  const [mode, setMode] = useState<QualityMode>(readPreference);
  const [autoQuality, setAutoQuality] = useState<Quality>(() =>
    dataSaving() || matchMedia('(max-width: 700px), (pointer: coarse)').matches ? 'low' : 'high',
  );
  const adaptive = useRef<Adaptation>({ quality: autoQuality, slow: 0, fast: 0 });

  const chooseQuality = useCallback((next: QualityMode) => {
    setMode(next);
    adaptive.current.slow = 0;
    adaptive.current.fast = 0;
    try {
      window.localStorage.setItem(QUALITY_STORAGE_KEY, next);
    } catch {
      // The in-session preference works when storage is unavailable.
    }
  }, []);

  const reportSample = useCallback((p90: number) => {
    if (mode !== 'auto' || dataSaving()) return;
    const current = adaptive.current;
    const next = adaptQuality(current, p90);
    adaptive.current = next;
    if (current.quality !== next.quality) setAutoQuality(next.quality);
  }, [mode]);

  return { mode, quality: mode === 'auto' ? autoQuality : mode, chooseQuality, reportSample };
}
