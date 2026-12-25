export const SKY_STORAGE_KEY = 'srujan.plaza.sky.v1';

/** Live unless the visitor chose otherwise. A browser that blocks storage counts as no choice. */
export function readsLiveSky() {
  try {
    return localStorage.getItem(SKY_STORAGE_KEY) !== 'dusk';
  } catch {
    return true;
  }
}

export function saveSky(isLive: boolean) {
  try {
    localStorage.setItem(SKY_STORAGE_KEY, isLive ? 'live' : 'dusk');
  } catch {
    // The choice still holds for this visit.
  }
}
