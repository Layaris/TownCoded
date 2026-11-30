import { Component, Suspense, type ReactNode } from 'react';

class MeshFallback extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

export function GraphicAsset({ fallback, children }: { fallback: ReactNode; children: ReactNode }) {
  return (
    <MeshFallback fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </MeshFallback>
  );
}
