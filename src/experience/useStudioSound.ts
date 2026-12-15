import { useCallback, useEffect, useRef, useState } from 'react';

export function useStudioSound() {
  const context = useRef<AudioContext | null>(null);
  const [enabled, setEnabled] = useState(false);

  const disable = useCallback(() => {
    const audio = context.current;
    context.current = null;
    setEnabled(false);
    if (audio) void audio.close().catch(() => undefined);
  }, []);

  async function toggle() {
    if (context.current) {
      disable();
      return;
    }

    if (!window.AudioContext) return;
    let audio: AudioContext | null = null;
    try {
      audio = new AudioContext();
      context.current = audio;
      await audio.resume();
      if (context.current === audio && audio.state === 'running') setEnabled(true);
    } catch {
      if (context.current === audio) disable();
    }
  }

  useEffect(() => {
    const onVisibility = () => { if (document.hidden) disable(); };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      const audio = context.current;
      context.current = null;
      if (audio) void audio.close().catch(() => undefined);
    };
  }, [disable]);

  const boot = useCallback(() => {
    const audio = context.current;
    if (!audio || audio.state !== 'running' || document.hidden) return;
    // Original two-tone cue, synthesized locally after an explicit gesture.
    const at = audio.currentTime + 0.04;
    for (const [offset, hz] of [[0, 392], [0.1, 523.25]] as const) {
      const oscillator = audio.createOscillator();
      const envelope = audio.createGain();
      const start = at + offset;
      oscillator.type = 'sine';
      oscillator.frequency.value = hz;
      envelope.gain.setValueAtTime(0.001, start);
      envelope.gain.exponentialRampToValueAtTime(0.075, start + 0.025);
      envelope.gain.exponentialRampToValueAtTime(0.001, start + 0.16);
      oscillator.connect(envelope).connect(audio.destination);
      oscillator.addEventListener('ended', () => {
        oscillator.disconnect();
        envelope.disconnect();
      }, { once: true });
      oscillator.start(start);
      oscillator.stop(start + 0.17);
    }
  }, []);

  return { enabled, toggle, boot };
}
