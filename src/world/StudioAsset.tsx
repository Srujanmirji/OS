import { Component, Suspense, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

type Props = { children: ReactNode; fallback: ReactNode; onFailure: () => void };

class AssetBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

/** Longest a scene stays back for its art. After that plain shapes stand in until it arrives. */
const PATIENCE_MS = 7000;
const ignore = () => undefined;

/** Whether the wait for a scene's art has gone on long enough. Call it outside the Suspense that waits. */
export function usePatience() {
  const [isOver, setOver] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setOver(true), PATIENCE_MS);
    return () => window.clearTimeout(timer);
  }, []);
  return isOver;
}

/** Suspends the scene around it for as long as `children` do. If their files fail, it lets the scene go on. */
export function HoldScene({ children }: { children: ReactNode }) {
  return <AssetBoundary fallback={null} onFailure={ignore}>{children}</AssetBoundary>;
}

export function StudioAsset({ children, fallback, onFailure }: Props) {
  return (
    <AssetBoundary fallback={fallback} onFailure={onFailure}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </AssetBoundary>
  );
}
