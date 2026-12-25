export const SOUND_STORAGE_KEY = 'srujan.plaza.sound.v1';

/** On unless the visitor turned it off. A browser that blocks storage counts as no choice. */
export function readsSound() {
  try {
    return localStorage.getItem(SOUND_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function saveSound(isOn: boolean) {
  try {
    localStorage.setItem(SOUND_STORAGE_KEY, isOn ? 'on' : 'off');
  } catch {
    // The choice still holds for this visit.
  }
}
