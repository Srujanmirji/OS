export type Phase = 'waiting' | 'loading' | 'explore' | 'align' | 'sit' | 'boot' | 'handoff' | 'universe' | 'exit' | 'fallback';
export type Sequence = { phase: Phase; token: number };

type Event =
  | { type: 'load' | 'ready' | 'start' | 'skip' | 'exit' | 'cancel' | 'fail' }
  | { type: 'complete'; phase: Phase; token: number };

const nextPhase: Partial<Record<Phase, Phase>> = {
  align: 'sit', sit: 'boot', boot: 'handoff', handoff: 'universe', exit: 'explore',
};

/** The scripted way to the plaza, which the visitor can skip. */
export const isArriving = (phase: Phase) => phase === 'align' || phase === 'sit' || phase === 'boot' || phase === 'handoff';

export function transition(state: Sequence, event: Event): Sequence {
  const { phase, token } = state;
  switch (event.type) {
    case 'load': return phase === 'waiting' ? { phase: 'loading', token } : state;
    case 'ready': return phase === 'loading' ? { phase: 'explore', token } : state;
    case 'start': return phase === 'explore' ? { phase: 'align', token: token + 1 } : state;
    case 'skip': return isArriving(phase) ? { phase: 'universe', token: token + 1 } : state;
    case 'exit': return phase === 'universe' ? { phase: 'exit', token } : state;
    case 'cancel':
      return isArriving(phase) || phase === 'exit'
        ? { phase: 'explore', token: token + 1 } : state;
    case 'fail': return phase === 'fallback' ? state : { phase: 'fallback', token: token + 1 };
    case 'complete': {
      const next = nextPhase[phase];
      return event.token === token && event.phase === phase && next ? { phase: next, token } : state;
    }
  }
}

export function canReachPC(wasEligible: boolean, distance: number, visible: boolean) {
  return visible && distance <= (wasEligible ? 1.7 : 1.5);
}

// Seconds. The avatar's clips were captured at 1.7, 1.3, 1.53 and 1.5, so much shorter looks fast-forwarded.
// The camera moves in on the monitor through boot and handoff together, and only the start of the last clip is seen.
export const timing = { sit: 1.4, boot: 1, handoff: 0.5, exitCamera: 0.7, stand: 1.4 } as const;

// Keep the monitor and pose clocks together on slow renderers. At 2 fps the
// longest entry phase still finishes in seven frames, well before the 12 s watchdog.
// A long pause cannot skip an entire clip or its power cue on resume.
export function cinematicDelta(seconds: number) {
  return Math.min(seconds, 0.25);
}

export type Advance = (event: Event) => void;
