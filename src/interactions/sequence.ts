export type Phase = 'waiting' | 'loading' | 'explore' | 'align' | 'sit' | 'boot' | 'handoff' | 'universe' | 'exit' | 'fallback';
export type Sequence = { phase: Phase; token: number };

type Event =
  | { type: 'load' | 'ready' | 'start' | 'exit' | 'cancel' | 'fail' }
  | { type: 'complete'; phase: Phase; token: number };

const nextPhase: Partial<Record<Phase, Phase>> = {
  align: 'sit', sit: 'boot', boot: 'handoff', handoff: 'universe', exit: 'explore',
};

export function transition(state: Sequence, event: Event): Sequence {
  const { phase, token } = state;
  switch (event.type) {
    case 'load': return phase === 'waiting' ? { phase: 'loading', token } : state;
    case 'ready': return phase === 'loading' ? { phase: 'explore', token } : state;
    case 'start': return phase === 'explore' ? { phase: 'align', token: token + 1 } : state;
    case 'exit': return phase === 'universe' ? { phase: 'exit', token } : state;
    case 'cancel':
      return phase === 'align' || phase === 'sit' || phase === 'boot' || phase === 'handoff' || phase === 'exit'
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

export const timing = { sit: 0.9, boot: 0.75, handoff: 0.95, exitCamera: 0.7, stand: 0.75 } as const;
export type Advance = (event: Event) => void;
