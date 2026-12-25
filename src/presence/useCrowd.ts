import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { createCrowd, relay } from './crowd';

/** The other visitors, while `isOpen`. `others` is how many there are. */
export function useCrowd(isOpen: boolean) {
  const crowd = useMemo(createCrowd, []);
  useEffect(() => isOpen && relay ? crowd.enter(relay) : undefined, [crowd, isOpen]);
  return { crowd, others: useSyncExternalStore(crowd.subscribe, crowd.count) };
}
