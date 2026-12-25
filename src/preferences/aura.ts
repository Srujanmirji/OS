import { AURAS } from '../../relay/room';

export const AURA_STORAGE_KEY = 'srujan.plaza.aura.v1';

/** One at random until the visitor chooses. Only a choice is kept. */
export function readAura() {
  try {
    const kept = localStorage.getItem(AURA_STORAGE_KEY);
    if (kept !== null && /^\d$/.test(kept) && Number(kept) < AURAS) return Number(kept);
  } catch {
    // A browser that blocks storage counts as no choice.
  }
  return Math.floor(Math.random() * AURAS);
}

export function saveAura(aura: number) {
  try {
    localStorage.setItem(AURA_STORAGE_KEY, String(aura));
  } catch {
    // The choice still holds for this visit.
  }
}
