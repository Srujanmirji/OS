import { Component, Suspense } from 'react';
import type { ReactNode } from 'react';

type Props = { children: ReactNode; fallback: ReactNode; onFailure: () => void };

class AssetBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onFailure(); }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

export function StudioAsset({ children, fallback, onFailure }: Props) {
  return (
    <AssetBoundary fallback={fallback} onFailure={onFailure}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </AssetBoundary>
  );
}
