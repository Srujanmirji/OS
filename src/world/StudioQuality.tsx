import { useFrame } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

export function StudioQuality({ active, report }: { active: boolean; report: (p90: number) => void }) {
  const samples = useRef<number[]>([]);
  const elapsed = useRef(0);
  const warmed = useRef(false);

  useEffect(() => {
    samples.current = [];
    elapsed.current = 0;
    warmed.current = false;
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
    if (p90 !== undefined) report(p90);
  });

  return null;
}
