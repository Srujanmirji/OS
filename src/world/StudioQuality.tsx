import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

/**
 * Reports frame times so Auto can pick a tier. Once High has proved too slow here, Low is
 * left alone: it always looks fast enough to climb back, so the room would swap looks forever.
 */
export function StudioQuality({ active, high, report }: { active: boolean; high: boolean; report: (p90: number) => void }) {
  const samples = useRef<number[]>([]);
  const elapsed = useRef(0);
  const warmed = useRef(false);
  const triedHigh = useRef(false);
  const settled = useRef(false);

  useEffect(() => {
    samples.current = [];
    elapsed.current = 0;
    warmed.current = false;
    triedHigh.current = false;
  }, [active]);

  useFrame((_, seconds) => {
    if (!active || seconds <= 0) return;
    const sample = Math.min(seconds, 0.25);
    elapsed.current += sample;
    if (warmed.current) samples.current.push(sample * 1000);
    if (elapsed.current < 1.25) return;
    elapsed.current = 0;
    if (!warmed.current) {
      warmed.current = true;
      return;
    }
    const frames = samples.current.sort((a, b) => a - b);
    const p90 = frames[Math.floor((frames.length - 1) * 0.9)];
    samples.current = [];
    if (triedHigh.current && !high) settled.current = true;
    triedHigh.current = high;
    if (p90 !== undefined && (high || !settled.current)) report(p90);
  });

  return null;
}
