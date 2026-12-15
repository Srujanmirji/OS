export type Quality = 'low' | 'high';
export type QualityMode = 'auto' | Quality;

export const QUALITY_STORAGE_KEY = 'srujan.studio.quality.v1';

export type Adaptation = { quality: Quality; slow: number; fast: number };

export function parseQuality(value: string | null): QualityMode {
  return value === 'low' || value === 'high' ? value : 'auto';
}

// Each sample represents an entire render window, not a single dropped frame.
export function adaptQuality(state: Adaptation, p90Ms: number): Adaptation {
  if (state.quality === 'high') {
    const slow = p90Ms > 24 ? state.slow + 1 : 0;
    return slow >= 3 ? { quality: 'low', slow: 0, fast: 0 } : { ...state, slow, fast: 0 };
  }

  const fast = p90Ms < 18.5 ? state.fast + 1 : 0;
  return fast >= 8 ? { quality: 'high', slow: 0, fast: 0 } : { ...state, slow: 0, fast };
}
